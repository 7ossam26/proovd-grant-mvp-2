/**
 * The Creator's notifications (2026-11-29): the list a Creator opens from the
 * bell on their homepage, beside the Founder's (`founder-notifications/`).
 *
 * ── Worked out, not written ─────────────────────────────────────────────────
 * The Founder's list is written as things happen (`tellFounder`). This one is
 * worked out each time it is read, from the records the homepage itself reads
 * (`affiliates/matches.ts`), because each of them already keeps the moment it
 * changed:
 *
 *  · pitch_new          Admin set them for a Founder: the first offer of the
 *                       match as it stands (`association_admin_offers`). A
 *                       percentage Admin changes before anyone accepted is the
 *                       same pitch; a match removed and set again is a new one.
 *  · founder_accepted   The Founder accepted, and so did the Creator: the
 *                       Founder's answer and its time (`affiliate_match_decisions`).
 *  · founder_passed     The Founder passed, whatever the Creator said.
 *  · post_passed        Proovd checked a post they handed in: accepted, sent
 *  · post_correction    back for a change, or rejected, at the time it was
 *  · post_rejected      checked (`creator_post_submissions.verified_at`).
 *  · campaign_live      A campaign they are partnered on went live
 *                       (`campaigns.campaign_live_at`), while they were.
 *  · partnership_ended  The Creator ended it (`ended_at`), or Proovd took a match
 *                       off that had become a partnership: the offer was
 *                       withdrawn after their link was minted, which happens
 *                       only once both sides accepted.
 *
 * Each has an id made from the record behind it, so it is the same id on
 * every read, and a changed answer is a new one (its time is in the id).
 *
 * ── What is kept ────────────────────────────────────────────────────────────
 * Only what was read (`creator_notification_reads`, per account and id).
 * Unread is everything in the list that has no row there. A partnership the
 * Creator ended themselves is listed already read: it is their own doing.
 *
 * ── What it is not ──────────────────────────────────────────────────────────
 * Not `routes/notifications.ts`, the history of emails Proovd sent, which keeps
 * no read state on purpose. And it only lists what the homepage shows: the
 * matches on campaigns that are not archived. A match Admin removed leaves the
 * list with it, apart from the ending of a partnership.
 */

import { and, asc, eq, inArray, isNotNull, isNull, sql } from 'drizzle-orm';
import type { Database } from '../db/client.js';
import { campaignAffiliateAssociations, campaigns } from '../db/schema/domain.js';
import { affiliateProspects } from '../db/schema/affiliates.js';
import { affiliateMatchDecisions, associationAdminOffers } from '../db/schema/admin-founder-panel.js';
import { trackingLinks } from '../db/schema/decisions.js';
import { creatorPostSubmissions } from '../db/schema/launch.js';
import { creatorNotificationReads } from '../db/schema/creator-notifications.js';
import { readCampaignPageContent } from '../campaign/page-content.js';

/* ── The contract the homepage reads ──────────────────────────────────────── */

export const CREATOR_NOTIFICATION_KINDS = [
  'pitch_new',
  'founder_accepted',
  'founder_passed',
  'post_passed',
  'post_correction',
  'post_rejected',
  'campaign_live',
  'partnership_ended',
] as const;

export type CreatorNotificationKind = (typeof CREATOR_NOTIFICATION_KINDS)[number];

export interface CreatorNotificationDetail {
  /** The match it is about: what `/api/creator/matches` calls a pitch's `id`. */
  associationId: string | null;
  /** The campaign's name, as the pitch shows it; null when it has none yet. */
  product: string | null;
  /** The Founder's first name, as the pitch shows it. */
  founder: string | null;
}

export interface CreatorNotificationView {
  id: string;
  kind: CreatorNotificationKind;
  /** ISO instant. */
  createdAt: string;
  read: boolean;
  detail: CreatorNotificationDetail;
}

/** How many the list shows. Unread counts all of them. */
export const CREATOR_NOTIFICATIONS_SHOWN = 50;

/** How many ids one request may name; more than any list has. */
const MOST_NAMED = 200;

/* ── What happened ────────────────────────────────────────────────────────── */

interface Happening {
  id: string;
  kind: CreatorNotificationKind;
  at: Date;
  associationId: string;
  campaignId: string;
  /** The Creator's own doing: listed as read from the start. */
  own: boolean;
}

interface Offer {
  id: string;
  associationId: string;
  offeredAt: Date;
  supersededAt: Date | null;
  withdrawnAt: Date | null;
}

/** One stretch of a match: from Admin setting it until Admin removed it, or until now. */
interface Run {
  first: Offer;
  /** The offer that was withdrawn to end it; null while it is still on. */
  withdrawn: Offer | null;
  live: boolean;
}

/** Offers oldest first, cut into the stretches a removal ends. */
function runsOf(offers: readonly Offer[]): Run[] {
  const runs: Run[] = [];
  let first: Offer | null = null;
  let live = false;
  for (const offer of offers) {
    first ??= offer;
    if (offer.withdrawnAt) {
      runs.push({ first, withdrawn: offer, live: false });
      first = null;
      live = false;
      continue;
    }
    if (!offer.supersededAt) live = true;
  }
  if (first) runs.push({ first, withdrawn: null, live });
  return runs;
}

const POST_KIND: Record<string, CreatorNotificationKind> = {
  passed: 'post_passed',
  correction_needed: 'post_correction',
  rejected: 'post_rejected',
};

/** The §8 prospect a signed-in affiliate is, as `affiliates/matches.ts` finds it. Null for an account that is not one. */
async function prospectOf(db: Database, userId: string): Promise<string | null> {
  if (!userId) return null;
  const [row] = await db
    .select({ id: affiliateProspects.id })
    .from(affiliateProspects)
    .where(eq(affiliateProspects.claimedUserId, userId))
    .limit(1);
  return row?.id ?? null;
}

/** Everything in a Creator's list, newest first. */
async function happeningsOf(db: Database, userId: string, now: Date): Promise<Happening[]> {
  const prospectId = await prospectOf(db, userId);
  if (!prospectId) return [];

  // Where they are on a campaign that is not archived, as the homepage's matches are read.
  const places = await db
    .select({
      associationId: campaignAffiliateAssociations.id,
      campaignId: campaignAffiliateAssociations.campaignId,
      liveAt: campaigns.campaignLiveAt,
    })
    .from(campaignAffiliateAssociations)
    .innerJoin(campaigns, eq(campaigns.id, campaignAffiliateAssociations.campaignId))
    .where(
      and(
        eq(campaignAffiliateAssociations.prospectId, prospectId),
        isNull(campaigns.archivedAt),
        sql`${campaignAffiliateAssociations.status}::text <> 'removed'`,
      ),
    );
  if (places.length === 0) return [];
  const ids = places.map((place) => place.associationId);

  const [offers, decisions, posts, links] = await Promise.all([
    db
      .select({
        id: associationAdminOffers.id,
        associationId: associationAdminOffers.associationId,
        offeredAt: associationAdminOffers.offeredAt,
        supersededAt: associationAdminOffers.supersededAt,
        withdrawnAt: associationAdminOffers.withdrawnAt,
      })
      .from(associationAdminOffers)
      .where(inArray(associationAdminOffers.associationId, ids))
      .orderBy(asc(associationAdminOffers.offeredAt), asc(associationAdminOffers.id)),
    db
      .select({
        associationId: affiliateMatchDecisions.associationId,
        founderDecision: affiliateMatchDecisions.founderDecision,
        founderDecidedAt: affiliateMatchDecisions.founderDecidedAt,
        affiliateDecision: affiliateMatchDecisions.affiliateDecision,
        endedAt: affiliateMatchDecisions.endedAt,
      })
      .from(affiliateMatchDecisions)
      .where(inArray(affiliateMatchDecisions.associationId, ids)),
    db
      .select({
        id: creatorPostSubmissions.id,
        associationId: creatorPostSubmissions.associationId,
        status: sql<string>`${creatorPostSubmissions.status}::text`,
        verifiedAt: creatorPostSubmissions.verifiedAt,
      })
      .from(creatorPostSubmissions)
      .where(
        and(
          inArray(creatorPostSubmissions.associationId, ids),
          isNotNull(creatorPostSubmissions.verifiedAt),
          // `removed` is an accepted post Admin took off later: its check's time is gone with it, so it is left out.
          sql`${creatorPostSubmissions.status}::text in ('passed', 'correction_needed', 'rejected')`,
        ),
      ),
    db
      .select({ associationId: trackingLinks.associationId, createdAt: trackingLinks.createdAt })
      .from(trackingLinks)
      .where(inArray(trackingLinks.associationId, ids)),
  ]);

  const offersOf = new Map<string, Offer[]>();
  for (const offer of offers) offersOf.set(offer.associationId, [...(offersOf.get(offer.associationId) ?? []), offer]);
  const decisionOf = new Map(decisions.map((row) => [row.associationId, row]));
  const linkOf = new Map(links.map((row) => [row.associationId, row.createdAt]));
  const postsOf = new Map<string, typeof posts>();
  for (const post of posts) postsOf.set(post.associationId, [...(postsOf.get(post.associationId) ?? []), post]);

  const out: Happening[] = [];
  for (const place of places) {
    const { associationId, campaignId } = place;
    const add = (kind: CreatorNotificationKind, key: string, at: Date, own = false) =>
      out.push({ id: `${kind}:${key}`, kind, at, associationId, campaignId, own });
    const runs = runsOf(offersOf.get(associationId) ?? []);
    const linkedAt = linkOf.get(associationId) ?? null;

    // Proovd took off a match that had become a partnership: its link was minted during that stretch.
    for (const run of runs) {
      if (!run.withdrawn?.withdrawnAt || !linkedAt) continue;
      if (linkedAt >= run.first.offeredAt && linkedAt <= run.withdrawn.withdrawnAt) {
        add('partnership_ended', run.withdrawn.id, run.withdrawn.withdrawnAt);
      }
    }

    // The rest is about the match as it stands: one with a live offer, as the homepage lists it.
    const current = runs.find((run) => run.live);
    if (!current) continue;
    add('pitch_new', current.first.id, current.first.offeredAt);

    const decision = decisionOf.get(associationId);
    const founderAt = decision?.founderDecidedAt ?? null;
    const partnered = decision?.founderDecision === 'accept' && decision.affiliateDecision === 'accept';
    if (founderAt && partnered) add('founder_accepted', `${associationId}:${founderAt.getTime()}`, founderAt);
    if (founderAt && decision?.founderDecision === 'pass') add('founder_passed', `${associationId}:${founderAt.getTime()}`, founderAt);
    if (decision?.endedAt) add('partnership_ended', `${associationId}:${decision.endedAt.getTime()}`, decision.endedAt, true);

    const liveAt = place.liveAt;
    if (partnered && liveAt && liveAt <= now && (!decision?.endedAt || decision.endedAt > liveAt)) {
      add('campaign_live', associationId, liveAt);
    }

    for (const post of postsOf.get(associationId) ?? []) {
      const kind = POST_KIND[post.status];
      if (kind && post.verifiedAt) add(kind, post.id, post.verifiedAt);
    }
  }

  return out.sort((a, b) => b.at.getTime() - a.at.getTime() || (a.id < b.id ? 1 : a.id > b.id ? -1 : 0));
}

/* ── Read state ───────────────────────────────────────────────────────────── */

async function readIdsOf(db: Database, userId: string, happenings: readonly Happening[]): Promise<Set<string>> {
  const ids = happenings.filter((happening) => !happening.own).map((happening) => happening.id);
  if (ids.length === 0) return new Set();
  const rows = await db
    .select({ id: creatorNotificationReads.notificationId })
    .from(creatorNotificationReads)
    .where(and(eq(creatorNotificationReads.userId, userId), inArray(creatorNotificationReads.notificationId, ids)));
  return new Set(rows.map((row) => row.id));
}

const unreadOf = (happenings: readonly Happening[], read: ReadonlySet<string>): number =>
  happenings.filter((happening) => !happening.own && !read.has(happening.id)).length;

/* ── What the routes call ─────────────────────────────────────────────────── */

const firstWord = (value: string | null | undefined): string | null => value?.trim().split(/\s+/)[0] || null;

/** The campaign's name and the Founder's first name, read the way the pitch reads them. */
async function campaignWords(db: Database, campaignIds: readonly string[]): Promise<Map<string, { product: string | null; founder: string | null }>> {
  const out = new Map<string, { product: string | null; founder: string | null }>();
  await Promise.all(
    campaignIds.map(async (campaignId) => {
      const content = await readCampaignPageContent(db, campaignId, () => '').catch(() => null);
      out.set(campaignId, { product: content?.name ?? null, founder: firstWord(content?.founder.name) });
    }),
  );
  return out;
}

/** The newest first, at most fifty, and how many of all of them are unread. Whose list it is comes from the session. */
export async function readCreatorNotifications(
  db: Database,
  input: { userId: string; now?: Date },
): Promise<{ notifications: CreatorNotificationView[]; unread: number }> {
  const happenings = await happeningsOf(db, input.userId, input.now ?? new Date());
  if (happenings.length === 0) return { notifications: [], unread: 0 };
  const read = await readIdsOf(db, input.userId, happenings);
  const shown = happenings.slice(0, CREATOR_NOTIFICATIONS_SHOWN);
  const words = await campaignWords(db, [...new Set(shown.map((happening) => happening.campaignId))]);
  return {
    notifications: shown.map((happening) => ({
      id: happening.id,
      kind: happening.kind,
      createdAt: happening.at.toISOString(),
      read: happening.own || read.has(happening.id),
      detail: {
        associationId: happening.associationId,
        product: words.get(happening.campaignId)?.product ?? null,
        founder: words.get(happening.campaignId)?.founder ?? null,
      },
    })),
    unread: unreadOf(happenings, read),
  };
}

/**
 * Marks notifications read: the ones named, or all of them. An id that is not
 * in this Creator's list changes nothing. Returns how many are still unread.
 */
export async function markCreatorNotificationsRead(
  db: Database,
  input: { userId: string; ids?: readonly string[] | undefined; now?: Date },
): Promise<{ unread: number }> {
  const now = input.now ?? new Date();
  const happenings = await happeningsOf(db, input.userId, now);
  const known = new Set(happenings.filter((happening) => !happening.own).map((happening) => happening.id));
  const chosen = input.ids === undefined ? [...known] : [...new Set(input.ids.slice(0, MOST_NAMED))].filter((id) => known.has(id));
  if (chosen.length > 0) {
    await db
      .insert(creatorNotificationReads)
      .values(chosen.map((notificationId) => ({ userId: input.userId, notificationId, readAt: now })))
      .onConflictDoNothing({ target: [creatorNotificationReads.userId, creatorNotificationReads.notificationId] });
  }
  return { unread: unreadOf(happenings, await readIdsOf(db, input.userId, happenings)) };
}
