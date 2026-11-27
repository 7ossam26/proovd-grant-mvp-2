/**
 * The Founder's notifications (2026-11-19): the list a Founder opens on their
 * homepage, written to as things happen on their campaign.
 *
 * ── Telling never gets in the way of what happened ──────────────────────────
 * `tellFounder` is called after the thing it reports has committed: a backer's
 * reservation, an affiliate's answer, a post approved. It never throws. A feed
 * row that could not be written is logged and dropped, because a reservation
 * that failed over a notification would be a far worse thing to have built.
 * For the same reason it is never given a transaction: a failed statement
 * inside one would take the whole transaction with it.
 *
 * ── Once per thing ──────────────────────────────────────────────────────────
 * Every row names what it is about in `dedupe_key`, unique per campaign, so a
 * retried request or a redelivered webhook tells a Founder once.
 *
 * ── What a Founder switched off is not written ──────────────────────────────
 * A group turned off (Backers, Affiliates, Posts, Payouts) is checked here, as
 * the news arrives. Turning it back on starts from then; it does not bring
 * back what was missed as a pile of unread rows.
 */

import { and, count, desc, eq, inArray, isNull } from 'drizzle-orm';
import type { Database } from '../db/client.js';
import { founderNotificationPreferences, founderNotifications } from '../db/schema/founder-notifications.js';
import { campaignAffiliateAssociations, campaigns } from '../db/schema/domain.js';
import { founderClaimProfiles } from '../db/schema/vetting.js';
import { affiliateProspects } from '../db/schema/affiliates.js';
import { affiliateSignupProfiles, currentAffiliateSignup } from '../db/schema/affiliate-signup.js';
import logger from '../lib/logger.js';
import {
  FOUNDER_NOTIFICATION_GROUP_IDS,
  FOUNDER_NOTIFICATION_KINDS,
  groupOfKind,
  type FounderNotificationDetail,
  type FounderNotificationKind,
  type FounderNotificationPreferences,
} from './kinds.js';

type Executor = Pick<Database, 'select' | 'insert' | 'update'>;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isCampaignId = (value: string): boolean => UUID.test(value);

const ALL_ON: FounderNotificationPreferences = { backers: true, affiliates: true, posts: true, payouts: true };

/* ── Preferences ──────────────────────────────────────────────────────────── */

export async function readFounderNotificationPreferences(
  db: Executor,
  campaignId: string,
): Promise<FounderNotificationPreferences> {
  const [row] = await db
    .select({
      backers: founderNotificationPreferences.backers,
      affiliates: founderNotificationPreferences.affiliates,
      posts: founderNotificationPreferences.posts,
      payouts: founderNotificationPreferences.payouts,
    })
    .from(founderNotificationPreferences)
    .where(eq(founderNotificationPreferences.campaignId, campaignId))
    .limit(1);
  return row ?? { ...ALL_ON };
}

export type SavePreferencesResult =
  | { ok: true; preferences: FounderNotificationPreferences }
  | { ok: false; message: string };

/**
 * Switches groups on or off. Only the groups named change; anything that is
 * not a known group, or not a plain on or off, is refused rather than guessed.
 */
export async function saveFounderNotificationPreferences(
  db: Executor,
  input: { campaignId: string; patch: unknown; now?: Date },
): Promise<SavePreferencesResult> {
  const patch = input.patch;
  if (!patch || typeof patch !== 'object' || Array.isArray(patch)) {
    return { ok: false, message: 'Say which notifications to turn on or off.' };
  }
  const change: Partial<FounderNotificationPreferences> = {};
  for (const [key, value] of Object.entries(patch as Record<string, unknown>)) {
    if (!(FOUNDER_NOTIFICATION_GROUP_IDS as readonly string[]).includes(key)) {
      return { ok: false, message: `There is no notification setting called “${key}”.` };
    }
    if (typeof value !== 'boolean') return { ok: false, message: 'Each notification setting is either on or off.' };
    change[key as keyof FounderNotificationPreferences] = value;
  }
  if (Object.keys(change).length === 0) return { ok: false, message: 'Say which notifications to turn on or off.' };

  const now = input.now ?? new Date();
  await db
    .insert(founderNotificationPreferences)
    .values({ campaignId: input.campaignId, ...ALL_ON, ...change, updatedAt: now })
    .onConflictDoUpdate({ target: founderNotificationPreferences.campaignId, set: { ...change, updatedAt: now } });
  return { ok: true, preferences: await readFounderNotificationPreferences(db, input.campaignId) };
}

/* ── Telling ──────────────────────────────────────────────────────────────── */

export interface TellFounderInput {
  campaignId: string;
  kind: FounderNotificationKind;
  /** What this is about: one row per key, per campaign. */
  dedupeKey: string;
  detail?: FounderNotificationDetail;
  now?: Date;
}

/** Leaves out what was not given, so the stored detail is only what its sentence uses. */
function tidy(detail: FounderNotificationDetail | undefined): FounderNotificationDetail {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(detail ?? {})) {
    if (value !== null && value !== undefined && value !== '') out[key] = value;
  }
  return out as FounderNotificationDetail;
}

/**
 * Adds one piece of news to a campaign's list. True when a row was written;
 * false when it was already there, switched off, or could not be written.
 * Call it with the pool, after the thing it reports has committed.
 */
export async function tellFounder(db: Executor, input: TellFounderInput): Promise<boolean> {
  try {
    if (!isCampaignId(input.campaignId)) return false;
    const preferences = await readFounderNotificationPreferences(db, input.campaignId);
    if (!preferences[groupOfKind(input.kind)]) return false;
    const inserted = await db
      .insert(founderNotifications)
      .values({
        campaignId: input.campaignId,
        kind: input.kind,
        dedupeKey: input.dedupeKey,
        detail: tidy(input.detail),
        ...(input.now ? { createdAt: input.now } : {}),
      })
      .onConflictDoNothing({ target: [founderNotifications.campaignId, founderNotifications.dedupeKey] })
      .returning({ id: founderNotifications.id });
    return inserted.length === 1;
  } catch (error) {
    logger.warn({ err: error, campaignId: input.campaignId, kind: input.kind }, 'founder notification not recorded');
    return false;
  }
}

/**
 * News about a Founder rather than one campaign (their Stripe account): told
 * on each campaign of theirs that is not archived. Never throws.
 */
export async function tellFounderOnEveryCampaign(
  db: Executor,
  input: Omit<TellFounderInput, 'campaignId'> & { founderUserId: string },
): Promise<number> {
  try {
    const rows = await db
      .select({ campaignId: campaigns.id })
      .from(campaigns)
      .innerJoin(founderClaimProfiles, eq(founderClaimProfiles.campaignId, campaigns.id))
      .where(and(eq(founderClaimProfiles.claimedUserId, input.founderUserId), isNull(campaigns.archivedAt)));
    let told = 0;
    for (const row of rows) {
      const { founderUserId: _founder, ...rest } = input;
      if (await tellFounder(db, { ...rest, campaignId: row.campaignId })) told += 1;
    }
    return told;
  } catch (error) {
    logger.warn({ err: error, kind: input.kind }, 'founder notification not recorded');
    return 0;
  }
}

/**
 * An affiliate's public handle, by their place on a campaign: their own
 * correction first, then what Proovd recorded. Never their legal name, which a
 * Founder is not shown. Null when there is none, or it could not be read.
 */
export async function affiliateHandleOf(db: Executor, associationId: string): Promise<string | null> {
  try {
    const [row] = await db
      .select({ own: affiliateSignupProfiles.publicHandle, recorded: affiliateProspects.publicHandle })
      .from(campaignAffiliateAssociations)
      .innerJoin(affiliateProspects, eq(affiliateProspects.id, campaignAffiliateAssociations.prospectId))
      .leftJoin(affiliateSignupProfiles, currentAffiliateSignup(eq(affiliateSignupProfiles.prospectId, affiliateProspects.id)))
      .where(eq(campaignAffiliateAssociations.id, associationId))
      .limit(1);
    return row?.own?.trim() || row?.recorded?.trim() || null;
  } catch {
    return null;
  }
}

/* ── Reading ──────────────────────────────────────────────────────────────── */

export interface FounderNotificationView {
  id: string;
  kind: FounderNotificationKind;
  createdAt: string;
  read: boolean;
  detail: FounderNotificationDetail;
}

/** How many the list shows; older ones stay in the table. */
export const FOUNDER_NOTIFICATIONS_SHOWN = 40;

const isKind = (value: string): value is FounderNotificationKind =>
  (FOUNDER_NOTIFICATION_KINDS as readonly string[]).includes(value);

async function unreadCount(db: Executor, campaignId: string): Promise<number> {
  const [row] = await db
    .select({ unread: count() })
    .from(founderNotifications)
    .where(and(eq(founderNotifications.campaignId, campaignId), isNull(founderNotifications.readAt)));
  return Number(row?.unread ?? 0);
}

/** The newest first, and how many of all of them are unread. The caller checks the campaign is theirs. */
export async function readFounderNotifications(
  db: Executor,
  input: { campaignId: string },
): Promise<{ notifications: FounderNotificationView[]; unread: number }> {
  const rows = await db
    .select()
    .from(founderNotifications)
    .where(eq(founderNotifications.campaignId, input.campaignId))
    .orderBy(desc(founderNotifications.createdAt), desc(founderNotifications.id))
    .limit(FOUNDER_NOTIFICATIONS_SHOWN);
  const notifications = rows
    // A kind this build does not know (a row from a newer one) is left out rather than shown wordless.
    .filter((row) => isKind(row.kind))
    .map((row) => ({
      id: row.id,
      kind: row.kind as FounderNotificationKind,
      createdAt: row.createdAt.toISOString(),
      read: row.readAt !== null,
      detail: (row.detail ?? {}) as FounderNotificationDetail,
    }));
  return { notifications, unread: await unreadCount(db, input.campaignId) };
}

/**
 * Marks notifications read: the ones named, or all of them. Ids that are not
 * this campaign's change nothing. Returns how many are still unread.
 */
export async function markFounderNotificationsRead(
  db: Executor,
  input: { campaignId: string; ids?: readonly string[] | undefined; now?: Date },
): Promise<{ unread: number }> {
  const ids = input.ids?.filter((id) => UUID.test(id)).slice(0, 200);
  if (!input.ids || (ids && ids.length > 0)) {
    await db
      .update(founderNotifications)
      .set({ readAt: input.now ?? new Date() })
      .where(
        and(
          eq(founderNotifications.campaignId, input.campaignId),
          isNull(founderNotifications.readAt),
          ...(ids ? [inArray(founderNotifications.id, ids)] : []),
        ),
      );
  }
  return { unread: await unreadCount(db, input.campaignId) };
}
