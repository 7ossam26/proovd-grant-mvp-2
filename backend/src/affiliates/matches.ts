/**
 * Matches — the affiliates Admin sets for a Founder, and what each side says
 * (2026-11-16).
 *
 * ── What a match is ─────────────────────────────────────────────────────────
 * Admin sets affiliates for a Founder while approving them for payment
 * (Application review), each with the percentage they would earn. A match is
 * that fact, in records that already existed: the campaign↔affiliate
 * association (`campaign_affiliate_associations`) with a LIVE Admin offer
 * (`association_admin_offers`). Removing a match withdraws the offer; adding it
 * back offers again. The Admin panel's Matching stage reads the same offers.
 *
 * ── What each side does with it ────────────────────────────────────────────
 * The Founder sees their matches in their flow ("Choose your affiliates") and
 * accepts or passes on each. The affiliate sees the Founder's pitch in theirs
 * and accepts or passes. Both answers live in `affiliate_match_decisions`
 * (migration 0084). The partnership is on when both accepted; from then the
 * affiliate has a tracking link (minted inactive, as §14.2's acceptance mints
 * it — the launch rules decide when it goes live).
 *
 * ── What this is not ───────────────────────────────────────────────────────
 * It is not §14's formal decision (`affiliates/decisions.ts`): the deadline-
 * bound accept/decline/propose the listing fee opens, with its confirmations
 * and its compensation agreement. Nothing here writes a `proposal_versions` or
 * a compensation agreement, and nothing here moves an association's status.
 *
 * ── The Founder boundary (§11) ─────────────────────────────────────────────
 * A Founder never gets an affiliate's legal name, email or phone from here —
 * only what the affiliate shows publicly: handle, channel, audience, niche,
 * bio, and the profile picture Admin set for them. An affiliate gets the
 * Founder's first name and what the Founder wrote for their application, the
 * same things the pitch screens draw.
 *
 * ── Posts (2026-11-16) ─────────────────────────────────────────────────────
 * Once both sides accepted, the affiliate hands in each post they make for the
 * campaign. It goes in the record the launched Creator's posts already use
 * (`creator_post_submissions`, §17), so Admin sees every post beside the match
 * and checks it the same way.
 *
 * ── Admin decides a post, and the sim day (2026-11-19) ─────────────────────
 * Admin reads a handed-in post and accepts it or asks for a change
 * (`decideMatchPost`): §17's own check (`verifyPost`), reached from the match
 * instead of the launch panel. The first accepted post starts the campaign's
 * sim at day 1 (`campaign/sim.ts`), and every read here carries that day:
 * Admin's rows as `simDay`, the affiliate's pitch as `sim`.
 *
 * ── Admin removes an accepted post (2026-11-20) ────────────────────────────
 * An accepted post can be taken off afterwards (`removeMatchPost`): it becomes
 * `removed`, which every reader of accepted posts leaves out, the Founder's
 * own list among them. Admin's rows and the affiliate's own still carry it,
 * with that state, so neither loses sight of it; the list's count of posts
 * leaves it out. The affiliate's link and the campaign's sim day stay as they
 * were (`launch/post-verification.ts` says why).
 *
 * ── Admin moves an accepted post's picture (2026-11-20) ────────────────────
 * Admin's rows carry each accepted post's picture and where the dashboard's
 * frame looks across it, and Admin can slide it left or right
 * (`moveMatchPostStill`, `live/post-stills.ts`). The affiliate's own list
 * carries neither.
 */

import { formalPitchAssetCampaign } from './decisions.js';
import { pitchMedia } from './pitch-media.js';
import type { ObjectStorage } from '../storage/object-storage.js';
import { readPostUpload, validPostUpload } from '../live/post-media.js';
import { postUploadRef } from '../live/post-file-types.js';
import { randomBytes } from 'node:crypto';
import { and, asc, count, desc, eq, inArray, isNotNull, isNull, sql, type SQL } from 'drizzle-orm';
import type { Database } from '../db/client.js';
import { campaigns, campaignAffiliateAssociations, reservations } from '../db/schema/domain.js';
import { affiliateProspects, affiliateShowcases } from '../db/schema/affiliates.js';
import { affiliateSignupProfiles, currentAffiliateSignup } from '../db/schema/affiliate-signup.js';
import { affiliateMatchDecisions, associationAdminOffers } from '../db/schema/admin-founder-panel.js';
import { creatorBonuses, trackingLinks } from '../db/schema/decisions.js';
import { trackingLinkClicks } from '../db/schema/attribution.js';
import { campaignVetting, founderClaimProfiles } from '../db/schema/vetting.js';
import { campaignBuild } from '../db/schema/build.js';
import { campaignAssets, campaignWorkspace } from '../db/schema/workspace.js';
import { secureTokens } from '../db/schema/tokens.js';
import { campaignDrafts, founderProspects } from '../db/schema/invitations.js';
import { auditEvents } from '../db/schema/integrity.js';
import { creatorPostSubmissions } from '../db/schema/launch.js';
import { creatorRequests } from '../db/schema/creator-requests.js';
import { inspectMedia } from '../storage/media.js';
import type { TokenService } from '../auth/token-service.js';
import type { AuditWriter } from '../auth/audit.js';
import { paletteHexes, readCampaignPageContent, type CampaignPagePlan } from '../campaign/page-content.js';
import { CAMPAIGN_RUN_DAYS } from '../campaign/logic.js';
import { readSimDay } from '../campaign/sim.js';
import { FIRST_POST_CHECK_KEYS } from '../launch/logic.js';
import { removeAcceptedPost, verifyPost } from '../launch/post-verification.js';
import { keptXPost, xPostAddress, type KeptXPost } from './x-post.js';
import { keptEpisode, type KeptEpisode } from './podcast-episode.js';
import { MOST_PAGE_VIDEOS, pageVideoOf, type PageVideo } from './page-videos.js';
import { askForPostIcons, postIconFor } from './post-icons-kept.js';
import { adminPostStillAddress, articleSummary, heldStillOf, holdPagePicture, softBlurOf, isStillPosition, pictureCropOf, readPageMedia, setPostStillCrop, setPostStillPosition, stillForList, type ArticleSummary, type PictureCrop, type PictureLayout } from '../live/post-stills.js';
import type { WebGet } from './public-web.js';
import { recordAdminOffer, withdrawAdminOffer, type PanelActor } from '../founders/panel/service.js';
import { assignProspectToCampaign } from './workspace/mutations.js';
import { transitionAssociation } from './recruitment.js';
import { AFFILIATE_CLAIM_PATH } from './invitation.js';
import { channelTileOf } from './signup.js';
import { directoryAudience } from './audience.js';
import { correctOwnProfileField } from './creator-settings.js';
import { EMPTY_SHOWCASE, type AffiliateShowcase } from './showcase-shape.js';
import { readShowcase, readShowcases, readSitePicture } from './showcase.js';
import { keepSiteIcons, readSiteIcons, wantsSiteIcon, type SiteIcons } from './site-icons-kept.js';
import { tellFounder } from '../founder-notifications/feed.js';

type Executor = Pick<Database, 'select' | 'insert' | 'update' | 'delete'>;

export type MatchDecision = 'accept' | 'pass';
export type MatchRefusal = { ok: false; code: string; message: string; next: string };

const NOTHING_CHANGED = 'Nothing has changed.';
const refuse = (code: string, message: string, next = NOTHING_CHANGED): MatchRefusal => ({ ok: false, code, message, next });

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const isId = (value: string) => UUID.test(value);
const text = (value: unknown): string | null => (typeof value === 'string' && value.trim() ? value.trim() : null);
const decisionOf = (value: string | null): MatchDecision | null => (value === 'accept' || value === 'pass' ? value : null);

/** The percentage a live offer carries: `3500` → `35`, `1250` → `12.5`. */
const percentOf = (basisPoints: number): number => basisPoints / 100;

/* ── The rows behind every view ───────────────────────────────────────────── */

interface MatchRow {
  associationId: string;
  campaignId: string;
  prospectId: string;
  addedAt: Date;
  offerBasisPoints: number;
  kitRevokedAt: Date | null;
  founderDecision: MatchDecision | null;
  affiliateDecision: MatchDecision | null;
  endedAt: Date | null;
}

/** Associations with a live Admin offer, oldest first — never a removed one. */
async function matchRows(db: Executor, where: SQL): Promise<MatchRow[]> {
  const rows = await db
    .select({
      associationId: campaignAffiliateAssociations.id,
      campaignId: campaignAffiliateAssociations.campaignId,
      prospectId: campaignAffiliateAssociations.prospectId,
      addedAt: campaignAffiliateAssociations.createdAt,
      offerBasisPoints: associationAdminOffers.offerBasisPoints,
      kitRevokedAt: campaignAffiliateAssociations.kitAccessRevokedAt,
      founderDecision: affiliateMatchDecisions.founderDecision,
      affiliateDecision: affiliateMatchDecisions.affiliateDecision,
      endedAt: affiliateMatchDecisions.endedAt,
    })
    .from(campaignAffiliateAssociations)
    .innerJoin(
      associationAdminOffers,
      and(
        eq(associationAdminOffers.associationId, campaignAffiliateAssociations.id),
        isNull(associationAdminOffers.supersededAt),
        isNull(associationAdminOffers.withdrawnAt),
      ),
    )
    .leftJoin(affiliateMatchDecisions, eq(affiliateMatchDecisions.associationId, campaignAffiliateAssociations.id))
    .where(
      and(
        where,
        isNotNull(campaignAffiliateAssociations.prospectId),
        sql`${campaignAffiliateAssociations.status}::text <> 'removed'`,
      ),
    )
    // Admin's order first (2026-12-01); anyone not placed yet after them, oldest first.
    .orderBy(
      asc(sql`coalesce(${campaignAffiliateAssociations.displayOrder}, 2147483647)`),
      asc(campaignAffiliateAssociations.createdAt),
      asc(campaignAffiliateAssociations.id),
    );
  return rows.map((row) => ({
    ...row,
    prospectId: row.prospectId!,
    founderDecision: decisionOf(row.founderDecision),
    affiliateDecision: decisionOf(row.affiliateDecision),
  }));
}

// A person can be on several campaigns. An archived run still has its history
// when opened by campaign id, but is no longer on the affiliate's current roster.
function currentMatchRows(db: Executor, where: SQL) {
  const current = db.select({ id: campaigns.id }).from(campaigns).where(isNull(campaigns.archivedAt));
  return matchRows(db, and(where, inArray(campaignAffiliateAssociations.campaignId, current))!);
}

/** Where a match stands, in one word. */
export type MatchState = 'waiting' | 'matched' | 'passed' | 'ended';
function stateOf(row: Pick<MatchRow, 'founderDecision' | 'affiliateDecision' | 'endedAt'>): MatchState {
  if (row.endedAt) return 'ended';
  if (row.founderDecision === 'pass' || row.affiliateDecision === 'pass') return 'passed';
  if (row.founderDecision === 'accept' && row.affiliateDecision === 'accept') return 'matched';
  return 'waiting';
}

/* ── The affiliate behind a match ─────────────────────────────────────────── */

interface AffiliateFacts {
  prospectId: string;
  name: string | null;
  handle: string | null;
  /** The channel tile (`youtube`…): the affiliate's own, else the one Proovd's record points at, else the §5.3 type. */
  platform: string | null;
  audience: string | null;
  niche: string | null;
  bio: string | null;
  email: string | null;
  hasAccount: boolean;
  /** The profile picture Admin set (a small data URL), or null. */
  photo: string | null;
  /** Where their channel is: the link on their record (theirs, else Admin's), when it is a web address. */
  channelLink: string | null;
}

/** A web address a Founder may open: http(s) only, never a script or another kind of link. */
function webAddress(value: string | null): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.toString() : null;
  } catch {
    return null;
  }
}

/** A public profile's address from its channel and handle, for the channels that have one (2026-11-17). */
function profileAddress(platform: string | null, handle: string | null): string | null {
  const name = (handle ?? '').trim().replace(/^@/, '');
  if (!/^[\w.-]{1,64}$/.test(name)) return null;
  if (platform === 'youtube') return `https://www.youtube.com/@${name}`;
  if (platform === 'tiktok') return `https://www.tiktok.com/@${name}`;
  if (platform === 'x') return /^[A-Za-z0-9_]{1,15}$/.test(name) ? `https://x.com/${name}` : null;
  if (platform === 'instagram') return `https://www.instagram.com/${name}/`;
  return null;
}

/** The links an affiliate's card draws with their site's own icon: their channel, their other platforms, their course. */
function iconLinksOf(who: AffiliateFacts | undefined, showcase: AffiliateShowcase): string[] {
  const own = who ? (who.channelLink ?? profileAddress(who.platform, who.handle)) : null;
  return [own, ...showcase.channels.map((channel) => channel.url), showcase.course?.url ?? null].filter(wantsSiteIcon);
}

/** Of the icons kept for an affiliate, the ones their card draws. */
function iconsOn(links: readonly string[], kept: SiteIcons | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  for (const link of links) {
    const icon = kept?.[link];
    if (typeof icon === 'string') out[link] = icon;
  }
  return out;
}

/**
 * Fetches and keeps the icons of an affiliate's links that have none kept yet (2026-12-03, migration 0124): after
 * Admin adds them or saves what they show, and the first time a Founder sees one added before. `readIcon` reads a
 * site's icon (`siteIconReader`).
 */
export async function keepAffiliateSiteIcons(db: Database, prospectId: string, readIcon: (url: string) => Promise<string | null>): Promise<void> {
  if (!isId(prospectId)) return;
  const [facts, showcases] = await Promise.all([affiliateFacts(db, [prospectId]), readShowcases(db, [prospectId])]);
  await keepSiteIcons(db, prospectId, iconLinksOf(facts.get(prospectId), showcases.get(prospectId) ?? EMPTY_SHOWCASE), readIcon);
}

/**
 * What is on file for each affiliate. Their own corrections (the signup
 * profile) come before what Proovd recorded when recruiting them.
 */
async function affiliateFacts(db: Executor, prospectIds: readonly string[]): Promise<Map<string, AffiliateFacts>> {
  const out = new Map<string, AffiliateFacts>();
  if (prospectIds.length === 0) return out;
  const ids = [...new Set(prospectIds)];
  const [prospects, profiles] = await Promise.all([
    db.select().from(affiliateProspects).where(inArray(affiliateProspects.id, ids)),
    db
      .select({
        prospectId: affiliateSignupProfiles.prospectId,
        legalName: affiliateSignupProfiles.legalName,
        publicHandle: affiliateSignupProfiles.publicHandle,
        email: affiliateSignupProfiles.email,
        channelType: affiliateSignupProfiles.channelType,
        audienceSize: affiliateSignupProfiles.audienceSize,
        audienceNiche: affiliateSignupProfiles.audienceNiche,
        bio: affiliateSignupProfiles.bio,
        channelReference: affiliateSignupProfiles.channelReference,
      })
      .from(affiliateSignupProfiles)
      .where(currentAffiliateSignup(inArray(affiliateSignupProfiles.prospectId, ids))),
  ]);
  const profileOf = new Map(profiles.map((profile) => [profile.prospectId, profile]));
  for (const prospect of prospects) {
    const profile = profileOf.get(prospect.id);
    out.set(prospect.id, {
      prospectId: prospect.id,
      name: text(profile?.legalName) ?? text(prospect.legalName),
      handle: text(profile?.publicHandle) ?? text(prospect.publicHandle),
      platform:
        text(profile?.channelType) ??
        channelTileOf(prospect.subtype, prospect.verificationEvidence as Record<string, string> | null) ??
        prospect.subtype ??
        null,
      audience: text(profile?.audienceSize) ?? text(prospect.audienceSize),
      niche: text(profile?.audienceNiche) ?? text(prospect.audienceNiche),
      bio: text(profile?.bio) ?? text(prospect.adminBio),
      email: text(profile?.email) ?? text(prospect.email),
      hasAccount: prospect.claimedUserId !== null,
      photo: text(prospect.photo),
      channelLink: webAddress(text(profile?.channelReference)) ?? webAddress(text(prospect.channelReference)),
    });
  }
  return out;
}

/* ── The posts an affiliate handed in ─────────────────────────────────────── */

/** A post handed in for one match, and where Proovd's check of it stands (§17). */
export interface MatchPost {
  id: string;
  url: string;
  /** Where it went up, as the affiliate said: `tiktok`, `instagram`, `youtube` or `other`; null when not said. */
  channel: string | null;
  submittedAt: string;
  /**
   * §17: `submitted` until Admin checks it, then `passed`, `correction_needed` or `rejected`.
   * `removed` is an accepted post Admin took off afterwards (2026-11-20).
   */
  status: string;
  /** The affiliate's own words about it (2026-11-30): a caption, and where and how it went out. Null when not written. */
  caption: string | null;
  description: string | null;
  /** How its picture is framed on a dashboard (2026-12-01, 0119); null is its middle, filling the frame. */
  stillCrop: PictureCrop | null;
  /** How its picture is framed in Active posts (2026-12-02, 0120); `stillCrop` is Live Posts'. */
  stillCropTile: PictureCrop | null;
  /**
   * The change Proovd asked for, in Admin's own words, while it is asked for (`correction_needed`, §17: the
   * correction is between Proovd and the affiliate); null otherwise (2026-12-02, the owner: "change requested: [The
   * change]").
   */
  correction: string | null;
}

/** A submission row as a post. */
const postOf = (row: typeof creatorPostSubmissions.$inferSelect): MatchPost => ({
  id: row.id,
  url: row.postUrl,
  channel: row.channel,
  submittedAt: row.submittedAt.toISOString(),
  status: row.status,
  caption: row.caption,
  description: row.description,
  stillCrop: pictureCropOf(row.stillCrop),
  stillCropTile: pictureCropOf(row.stillCropTile),
  correction: row.status === 'correction_needed' ? row.correctionDetail : null,
});

/**
 * A post as Admin's own lists carry it (2026-11-20): with the picture a dashboard draws an accepted post by, so
 * Admin can see it and slide it left or right (`moveMatchPostStill`). The affiliate's own list has neither.
 */
export interface AdminMatchPost extends MatchPost {
  /**
   * Where an accepted post's still loads from in Admin's panel: its platform's own address, or Admin's route for
   * one Proovd holds. Null for a post with no picture, and for one that is not accepted.
   */
  still: string | null;
  /** How far across the still the dashboard's frame looks: 0 its left edge, 100 its right. Null is the centre. */
  stillX: number | null;
  /** The affiliate took it back themselves (2026-11-30): it is `removed`, and their own list leaves it off. */
  withdrawn: boolean;
  /**
   * An accepted post that is writing (2026-12-01): its title, where it is from and when, as its Founder's dashboard
   * draws its card, so Admin's look at how the post shows there (`FounderHomePreview`) says the same. Null otherwise.
   */
  article: ArticleSummary | null;
  /**
   * A post that went out on X, as X hands it over (2026-12-02): who posted it, its words and attachments, and the post
   * it quotes, so Admin's look at its card says what the Founder's will. Absent until it is read, and for any other post.
   */
  xPost?: KeptXPost;
  /** A podcast episode as Spotify and Apple say it (2026-12-02): its title, show, length and sound. Absent until read. */
  episode?: KeptEpisode;
  /** The video a community's post is shown by, chosen from its page (2026-12-02); absent for any other post. */
  chosenVideo?: PageVideo;
  /** A community post's own icon, on a community the dashboard has no mark for (2026-12-03): absent until it is kept. */
  siteIcon?: string;
}

/** An accepted post Admin took off afterwards: it is listed with that state and counts nowhere. */
const REMOVED = 'removed';
/** The only posts a dashboard draws, and so the only ones whose picture Admin is shown. */
const ACCEPTED = 'passed';

/** Every post handed in for these matches, newest first. */
async function postsOf(db: Executor, associationIds: readonly string[]): Promise<Map<string, AdminMatchPost[]>> {
  const out = new Map<string, AdminMatchPost[]>();
  if (associationIds.length === 0) return out;
  const rows = await db
    .select({
      id: creatorPostSubmissions.id,
      associationId: creatorPostSubmissions.associationId,
      url: creatorPostSubmissions.postUrl,
      channel: creatorPostSubmissions.channel,
      submittedAt: creatorPostSubmissions.submittedAt,
      status: sql<string>`${creatorPostSubmissions.status}::text`,
      // Where the still is, never the picture itself: a held one can be most of a megabyte.
      still: stillForList,
      stillX: creatorPostSubmissions.stillX,
      caption: creatorPostSubmissions.caption,
      description: creatorPostSubmissions.description,
      withdrawnAt: creatorPostSubmissions.withdrawnAt,
      article: creatorPostSubmissions.article,
      stillChosen: creatorPostSubmissions.stillChosen,
      stillCrop: creatorPostSubmissions.stillCrop,
      stillCropTile: creatorPostSubmissions.stillCropTile,
      correctionDetail: creatorPostSubmissions.correctionDetail,
      xPost: creatorPostSubmissions.xPost,
      episode: creatorPostSubmissions.episode,
      chosenVideo: creatorPostSubmissions.chosenVideo,
      siteIcon: creatorPostSubmissions.siteIcon,
      // Who made it, for a community post's icon where its own link gave none (2026-12-04).
      makerKind: sql<string | null>`${affiliateProspects.subtype}::text`,
      makerLink: affiliateProspects.channelReference,
      makerIcons: affiliateProspects.siteIcons,
    })
    .from(creatorPostSubmissions)
    .leftJoin(campaignAffiliateAssociations, eq(campaignAffiliateAssociations.id, creatorPostSubmissions.associationId))
    .leftJoin(affiliateProspects, eq(affiliateProspects.id, campaignAffiliateAssociations.prospectId))
    .where(inArray(creatorPostSubmissions.associationId, [...new Set(associationIds)]))
    .orderBy(desc(creatorPostSubmissions.submittedAt), desc(creatorPostSubmissions.id));
  for (const row of rows) {
    const list = out.get(row.associationId) ?? [];
    const accepted = row.status === ACCEPTED;
    list.push({
      id: row.id,
      url: row.url,
      channel: row.channel,
      submittedAt: row.submittedAt.toISOString(),
      status: row.status,
      caption: row.caption,
      description: row.description,
      // Its picture, as its affiliate chose it or as it was read from its page when it was handed in (2026-12-01):
      // Admin's to see while checking the post, so the look at how it will show on the dashboard has it.
      still: row.status === REMOVED ? null : adminPostStillAddress(row.id, row.still),
      stillX: accepted ? row.stillX : null,
      stillCrop: pictureCropOf(row.stillCrop),
      stillCropTile: pictureCropOf(row.stillCropTile),
      correction: row.status === 'correction_needed' ? row.correctionDetail : null,
      withdrawn: row.withdrawnAt !== null,
      // Its title, once its page has been read: on a post waiting to be checked too (2026-12-01), so Admin's look at
      // how it will show on the dashboard has it.
      // A post on X is never writing to read (2026-12-02): its page's title is only who posted it.
      article: row.withdrawnAt || xPostAddress(row.url) ? null : articleSummary(row.article),
      ...(() => { const xPost = row.withdrawnAt ? null : keptXPost(row.xPost); return xPost ? { xPost } : {}; })(),
      ...(() => { const episode = row.withdrawnAt ? null : keptEpisode(row.episode); return episode ? { episode } : {}; })(),
      ...(() => { const chosenVideo = row.withdrawnAt ? null : pageVideoOf(row.chosenVideo); return chosenVideo ? { chosenVideo } : {}; })(),
      ...(() => {
        const siteIcon = postIconFor(row, { kind: row.makerKind, link: row.makerLink, siteIcons: row.makerIcons });
        return siteIcon ? { siteIcon } : {};
      })(),
    });
    out.set(row.associationId, list);
  }
  // Their own icons, for community posts that have not been looked for yet (2026-12-03): kept in the background.
  askForPostIcons(rows);
  return out;
}

/** A post as the affiliate's own list carries it: what they handed in and where its check stands, and nothing of Admin's. */
const ownPost = (post: AdminMatchPost): MatchPost => ({
  id: post.id, url: post.url, channel: post.channel, submittedAt: post.submittedAt, status: post.status, caption: post.caption, description: post.description,
  stillCrop: post.stillCrop,
  stillCropTile: post.stillCropTile,
  correction: post.correction,
});

/* ── Admin: the affiliates set for one Founder ────────────────────────────── */

export interface AdminMatch {
  associationId: string;
  prospectId: string;
  name: string | null;
  handle: string | null;
  platform: string | null;
  audience: string | null;
  niche: string | null;
  /** What they would earn on each sale through their link. */
  percent: number;
  founderDecision: MatchDecision | null;
  affiliateDecision: MatchDecision | null;
  state: MatchState;
  /** Whether the affiliate has created their account yet. */
  hasAccount: boolean;
  addedAt: string;
  photo: string | null;
  /** The posts they handed in for this Founder, newest first. */
  posts: AdminMatchPost[];
  /** The campaign's sim day, 1 to 14: null until Admin accepts its first post. The same on every row of one campaign. */
  simDay: number | null;
}

export interface PoolAffiliate {
  prospectId: string;
  name: string | null;
  handle: string | null;
  platform: string | null;
  audience: string | null;
  hasAccount: boolean;
}

export interface CampaignMatches {
  matches: AdminMatch[];
  /** Every other affiliate on file, newest first: who can still be set. */
  pool: PoolAffiliate[];
}

export async function listCampaignMatches(db: Database, campaignId: string): Promise<CampaignMatches | null> {
  if (!isId(campaignId)) return null;
  const [campaign] = await db
    .select({ id: campaigns.id, simDay: campaigns.simDay })
    .from(campaigns)
    .where(eq(campaigns.id, campaignId))
    .limit(1);
  if (!campaign) return null;

  const rows = await matchRows(db, eq(campaignAffiliateAssociations.campaignId, campaignId));
  const everyone = await db
    .select({ id: affiliateProspects.id })
    .from(affiliateProspects)
    .orderBy(desc(affiliateProspects.createdAt))
    .limit(500);
  const [facts, posts] = await Promise.all([
    affiliateFacts(db, [...rows.map((row) => row.prospectId), ...everyone.map((row) => row.id)]),
    postsOf(db, rows.map((row) => row.associationId)),
  ]);
  const matched = new Set(rows.map((row) => row.prospectId));

  return {
    matches: rows.map((row) => {
      const who = facts.get(row.prospectId);
      return {
        associationId: row.associationId,
        prospectId: row.prospectId,
        name: who?.name ?? null,
        handle: who?.handle ?? null,
        platform: who?.platform ?? null,
        audience: who?.audience ?? null,
        niche: who?.niche ?? null,
        percent: percentOf(row.offerBasisPoints),
        founderDecision: row.founderDecision,
        affiliateDecision: row.affiliateDecision,
        state: stateOf(row),
        hasAccount: who?.hasAccount ?? false,
        addedAt: row.addedAt.toISOString(),
        photo: who?.photo ?? null,
        posts: posts.get(row.associationId) ?? [],
        simDay: campaign.simDay,
      };
    }),
    pool: everyone
      .filter((row) => !matched.has(row.id))
      .map((row) => {
        const who = facts.get(row.id);
        return {
          prospectId: row.id,
          name: who?.name ?? null,
          handle: who?.handle ?? null,
          platform: who?.platform ?? null,
          audience: who?.audience ?? null,
          hasAccount: who?.hasAccount ?? false,
        };
      }),
  };
}

/**
 * How many handed-in posts wait on Admin, campaign by campaign (2026-11-29): posts not checked yet, on the matches
 * `listCampaignMatches` lists (a live offer, never a removed association), so the number beside a Founder is the
 * number of posts their page offers to accept or send back. Archived campaigns are left out. One grouped read for
 * any number of campaigns, or for all of them when none are named. A campaign with none is not in the answer.
 */
export async function countPostsAwaitingAdmin(db: Executor, campaignIds?: readonly string[]): Promise<Map<string, number>> {
  const out = new Map<string, number>();
  const ids = campaignIds ? [...new Set(campaignIds)].filter(isId) : null;
  if (ids && ids.length === 0) return out;
  const rows = await db
    .select({
      campaignId: campaignAffiliateAssociations.campaignId,
      waiting: sql<number>`count(distinct ${creatorPostSubmissions.id})::int`,
    })
    .from(creatorPostSubmissions)
    .innerJoin(campaignAffiliateAssociations, eq(campaignAffiliateAssociations.id, creatorPostSubmissions.associationId))
    .innerJoin(
      associationAdminOffers,
      and(
        eq(associationAdminOffers.associationId, campaignAffiliateAssociations.id),
        isNull(associationAdminOffers.supersededAt),
        isNull(associationAdminOffers.withdrawnAt),
      ),
    )
    .innerJoin(campaigns, eq(campaigns.id, campaignAffiliateAssociations.campaignId))
    .where(
      and(
        sql`${creatorPostSubmissions.status}::text = 'submitted'`,
        isNotNull(campaignAffiliateAssociations.prospectId),
        sql`${campaignAffiliateAssociations.status}::text <> 'removed'`,
        isNull(campaigns.archivedAt),
        ids ? inArray(campaignAffiliateAssociations.campaignId, ids) : undefined,
      ),
    )
    .groupBy(campaignAffiliateAssociations.campaignId);
  for (const row of rows) if (row.waiting > 0) out.set(row.campaignId, Number(row.waiting));
  return out;
}

/** A percentage typed by Admin, as the basis points an offer stores. */
function basisPointsOf(percent: unknown): number | null {
  const value = typeof percent === 'number' ? percent : typeof percent === 'string' ? Number(percent.replace('%', '').trim()) : NaN;
  if (!Number.isFinite(value)) return null;
  const basisPoints = Math.round(value * 100);
  return basisPoints >= 10 && basisPoints <= 5000 ? basisPoints : null;
}

const OUT_OF_RANGE = () => refuse('out_of_range', 'Set a percentage between 0.1 and 50.', 'Nothing you entered was lost.');

/**
 * Sets an affiliate for a Founder's campaign at a percentage — or changes the
 * percentage of one already set. Works at any stage before the campaign is
 * archived, so Admin can do it while approving the Founder for payment.
 *
 * A percentage cannot change once either side has accepted it: what they
 * accepted is the number they saw. Remove the match and set it again instead,
 * which asks both sides afresh.
 */
export async function setCampaignMatch(
  db: Pick<Database, 'select' | 'delete' | 'transaction'>,
  who: PanelActor,
  input: { campaignId: string; prospectId: string; percent: unknown },
): Promise<{ ok: true; associationId: string } | MatchRefusal> {
  if (!isId(input.campaignId)) return refuse('not_found', 'There is no campaign at that address.');
  if (!isId(input.prospectId)) return refuse('not_found', 'There is no affiliate at that address.');
  const basisPoints = basisPointsOf(input.percent);
  if (basisPoints === null) return OUT_OF_RANGE();

  const [campaign] = await db
    .select({ id: campaigns.id, archivedAt: campaigns.archivedAt })
    .from(campaigns)
    .where(eq(campaigns.id, input.campaignId))
    .limit(1);
  if (!campaign) return refuse('not_found', 'There is no campaign at that address.');
  if (campaign.archivedAt) return refuse('archived', 'This campaign is archived, so its affiliates are a historical record.');

  const [existing] = await db
    .select({ id: campaignAffiliateAssociations.id, status: sql<string>`${campaignAffiliateAssociations.status}::text` })
    .from(campaignAffiliateAssociations)
    .where(
      and(
        eq(campaignAffiliateAssociations.campaignId, input.campaignId),
        eq(campaignAffiliateAssociations.prospectId, input.prospectId),
      ),
    )
    .limit(1);

  let associationId: string;
  if (existing) {
    if (['removed', 'declined', 'expired_no_acceptance', 'completion_disqualified'].includes(existing.status)) {
      return refuse('closed', 'This affiliate’s relationship with this campaign has ended, so they cannot be set for it again.');
    }
    associationId = existing.id;
  } else {
    const assigned = await assignProspectToCampaign(
      { db },
      {
        prospectId: input.prospectId,
        campaignId: input.campaignId,
        rosterIntent: 'initial_roster',
        recruitmentSource: 'Set for this Founder by Admin',
        whyRecruited: null,
        who,
      },
    );
    if (!assigned.ok) return refuse(assigned.code, assigned.message);
    associationId = assigned.associationId;
  }

  const [live] = await db
    .select({ id: associationAdminOffers.id, offerBasisPoints: associationAdminOffers.offerBasisPoints })
    .from(associationAdminOffers)
    .where(
      and(
        eq(associationAdminOffers.associationId, associationId),
        isNull(associationAdminOffers.supersededAt),
        isNull(associationAdminOffers.withdrawnAt),
      ),
    )
    .limit(1);

  if (live) {
    if (live.offerBasisPoints === basisPoints) return { ok: true, associationId };
    const [decided] = await db
      .select({ founder: affiliateMatchDecisions.founderDecision, affiliate: affiliateMatchDecisions.affiliateDecision })
      .from(affiliateMatchDecisions)
      .where(eq(affiliateMatchDecisions.associationId, associationId))
      .limit(1);
    if (decided?.founder === 'accept' || decided?.affiliate === 'accept') {
      return refuse(
        'already_accepted',
        'This percentage has already been accepted, so it cannot change underneath the people who accepted it.',
        'Remove the affiliate from this Founder and set them again to ask both sides afresh.',
      );
    }
  } else {
    // Set again after being removed: both sides are asked afresh.
    await db.delete(affiliateMatchDecisions).where(eq(affiliateMatchDecisions.associationId, associationId));
  }

  const offered = await recordAdminOffer(db, who, {
    campaignId: input.campaignId,
    associationId,
    offerBasisPoints: basisPoints,
    internalReason: live ? 'Percentage changed by Admin before anyone accepted it.' : 'Set for this Founder by Admin.',
  });
  if (!offered.ok) return refuse(offered.code, offered.message, offered.next);
  return { ok: true, associationId };
}

/** Reuse the Invite screen's selections for a fresh test run. Decisions belong to the previous run. */
export async function copyTestCampaignMatches(
  db: Executor & Pick<Database, 'transaction'>, who: PanelActor, previous: string, replacement: string,
) {
  const rows = await matchRows(db, eq(campaignAffiliateAssociations.campaignId, previous));
  const copied = [];
  for (const row of rows.filter(row => !row.endedAt)) {
    const result = await setCampaignMatch(db, who, {
      campaignId: replacement, prospectId: row.prospectId, percent: percentOf(row.offerBasisPoints),
    });
    if (!result.ok) throw new Error(result.message);
    const [content] = await db.select({
      whyRecruited: campaignAffiliateAssociations.whyRecruited, reviewedPresence: campaignAffiliateAssociations.reviewedPresence,
      senderName: campaignAffiliateAssociations.senderName, senderEmail: campaignAffiliateAssociations.senderEmail,
    }).from(campaignAffiliateAssociations).where(eq(campaignAffiliateAssociations.id, row.associationId));
    if (content) await db.update(campaignAffiliateAssociations).set(content).where(eq(campaignAffiliateAssociations.id, result.associationId));
    copied.push({ prospectId: row.prospectId, associationId: result.associationId });
  }
  return copied;
}

/** Takes an affiliate off a Founder's campaign: the offer is withdrawn, and both answers with it. */
export async function removeCampaignMatch(
  db: Database,
  who: PanelActor,
  input: { campaignId: string; associationId: string },
): Promise<{ ok: true } | MatchRefusal> {
  const withdrawn = await withdrawAdminOffer(db, who, {
    campaignId: input.campaignId,
    associationId: input.associationId,
    reason: 'Removed from this Founder’s affiliates by Admin.',
  });
  if (!withdrawn.ok) {
    return withdrawn.code === 'no_live_offer'
      ? refuse('not_found', 'That affiliate is not set for this Founder.')
      : refuse(withdrawn.code, withdrawn.message, withdrawn.next);
  }
  await db.delete(affiliateMatchDecisions).where(eq(affiliateMatchDecisions.associationId, input.associationId));
  return { ok: true };
}

/**
 * Admin's order for a Founder's affiliates (2026-12-01, the owner: "I want to order them from the admin by which
 * affiliate appears first"). `order` is the affiliates set for this campaign, first to last, by association; each
 * takes its place in it, in one transaction, with one audit row naming the order before and after. It must name
 * exactly the affiliates set now, so an order made over a list that has since changed is refused rather than half
 * applied.
 */
export async function orderCampaignMatches(
  db: Database,
  who: PanelActor,
  input: { campaignId: string; order: unknown },
): Promise<{ ok: true } | MatchRefusal> {
  if (!isId(input.campaignId)) return refuse('not_found', 'There is no campaign at that address.');
  const order = Array.isArray(input.order) && input.order.every((id) => typeof id === 'string' && isId(id)) ? (input.order as string[]) : null;
  if (!order || new Set(order).size !== order.length) {
    return refuse('invalid', 'The order must list each affiliate set for this Founder once.', 'Reload the list and move them again.');
  }
  const current = await matchRows(db, eq(campaignAffiliateAssociations.campaignId, input.campaignId));
  const before = current.map((row) => row.associationId);
  if (before.length !== order.length || !order.every((id) => before.includes(id))) {
    return refuse('stale', 'The affiliates set for this Founder changed while you were ordering them.', 'Reload the list and move them again.');
  }
  await db.transaction(async (tx) => {
    for (const [index, associationId] of order.entries()) {
      await tx
        .update(campaignAffiliateAssociations)
        .set({ displayOrder: index, updatedAt: new Date() })
        .where(and(eq(campaignAffiliateAssociations.id, associationId), eq(campaignAffiliateAssociations.campaignId, input.campaignId)));
    }
    await tx.insert(auditEvents).values({
      actor: who.actor,
      mfaContext: who.mfaContext,
      reauthContext: who.reauthContext,
      targetType: 'campaign',
      targetId: input.campaignId,
      action: 'affiliate.matches_reordered',
      internalReason: 'Admin set the order the Founder sees their affiliates in.',
      priorValue: { order: before },
      newValue: { order },
    });
  });
  return { ok: true };
}

/**
 * Whether any affiliate is set for this campaign now, not counting a
 * partnership that ended (2026-11-16). A Founder's invitation goes out only once
 * one is: their "It's a match" screen shows who was set, and it has nobody to
 * show before then.
 */
export async function hasAssignedAffiliate(db: Database, campaignId: string | null): Promise<boolean> {
  if (!campaignId || !isId(campaignId)) return false;
  const rows = await matchRows(db, eq(campaignAffiliateAssociations.campaignId, campaignId));
  return rows.some((row) => stateOf(row) !== 'ended');
}

/* ── Admin: everyone on the list ──────────────────────────────────────────── */

export interface AffiliateListRow {
  prospectId: string;
  name: string | null;
  handle: string | null;
  email: string | null;
  platform: string | null;
  audience: string | null;
  niche: string | null;
  hasAccount: boolean;
  /** How many Founders they are set for now. */
  founders: number;
  /** How many of those both sides have accepted. */
  partnerships: number;
  /** How many posts they have handed in, for every Founder together, leaving out any Admin removed. */
  posts: number;
  addedAt: string;
  photo: string | null;
}


/** Every affiliate on Proovd's list, newest first, with where their matches stand. */
export async function listAffiliateAudiences(db: Database): Promise<(string | null)[]> {
  const rows = await db.select({
    subtype: affiliateProspects.subtype, evidence: affiliateProspects.verificationEvidence,
    platform: affiliateSignupProfiles.channelType, profileAudience: affiliateSignupProfiles.audienceSize,
    audience: affiliateProspects.audienceSize, stats: affiliateShowcases.stats,
    channelAudience: sql<string | null>`${affiliateShowcases.reach}->>'audience'`,
  }).from(affiliateProspects)
    .leftJoin(affiliateSignupProfiles, currentAffiliateSignup(eq(affiliateSignupProfiles.prospectId, affiliateProspects.id)))
    .leftJoin(affiliateShowcases, eq(affiliateShowcases.prospectId, affiliateProspects.id));
  return rows.map(row => directoryAudience(
    text(row.platform) ?? channelTileOf(row.subtype, row.evidence as Record<string, string> | null) ?? row.subtype,
    row.stats, text(row.channelAudience), text(row.profileAudience) ?? text(row.audience),
  ));
}

export async function listAffiliateDirectory(db: Database): Promise<AffiliateListRow[]> {
  const everyone = await db
    .select({ id: affiliateProspects.id, createdAt: affiliateProspects.createdAt,
      stats: affiliateShowcases.stats, channelAudience: sql<string | null>`${affiliateShowcases.reach}->>'audience'` })
    .from(affiliateProspects)
    .leftJoin(affiliateShowcases, eq(affiliateShowcases.prospectId, affiliateProspects.id))
    .orderBy(desc(affiliateProspects.createdAt))
    .limit(1000);
  if (everyone.length === 0) return [];
  const ids = everyone.map((row) => row.id);
  const [facts, rows] = await Promise.all([
    affiliateFacts(db, ids),
    currentMatchRows(db, inArray(campaignAffiliateAssociations.prospectId, ids)),
  ]);
  const posts = await postsOf(db, rows.map((row) => row.associationId));
  const set = new Map<string, { founders: number; partnerships: number; posts: number }>();
  for (const row of rows) {
    const tally = set.get(row.prospectId) ?? { founders: 0, partnerships: 0, posts: 0 };
    tally.founders += 1;
    if (stateOf(row) === 'matched') tally.partnerships += 1;
    tally.posts += (posts.get(row.associationId) ?? []).filter((post) => post.status !== REMOVED).length;
    set.set(row.prospectId, tally);
  }
  return everyone.map((row) => {
    const who = facts.get(row.id);
    const tally = set.get(row.id);
    return {
      prospectId: row.id,
      name: who?.name ?? null,
      handle: who?.handle ?? null,
      email: who?.email ?? null,
      platform: who?.platform ?? null,
      audience: directoryAudience(who?.platform, row.stats, text(row.channelAudience), who?.audience),
      niche: who?.niche ?? null,
      hasAccount: who?.hasAccount ?? false,
      founders: tally?.founders ?? 0,
      partnerships: tally?.partnerships ?? 0,
      posts: tally?.posts ?? 0,
      addedAt: row.createdAt.toISOString(),
      photo: who?.photo ?? null,
    };
  });
}

/* ── Admin: one affiliate, across every Founder ───────────────────────────── */

export interface AffiliateCampaign {
  associationId: string;
  campaignId: string;
  campaignName: string;
  founderName: string | null;
  /** The Founder's own record in the Admin panel, to open from here. */
  founderProspectId: string | null;
  percent: number;
  founderDecision: MatchDecision | null;
  affiliateDecision: MatchDecision | null;
  state: MatchState;
  addedAt: string;
  /** The posts they handed in for this Founder, newest first. */
  posts: AdminMatchPost[];
  /** This campaign's sim day, 1 to 14: null until Admin accepts its first post. */
  simDay: number | null;
}

export interface AffiliateRecord {
  prospectId: string;
  name: string | null;
  handle: string | null;
  email: string | null;
  platform: string | null;
  audience: string | null;
  niche: string | null;
  bio: string | null;
  hasAccount: boolean;
  photo: string | null;
  /** Their channel's address as it is on file, to read their videos from. */
  channelLink: string | null;
  /** What they have to show a Founder: their videos, pictures and numbers. */
  showcase: AffiliateShowcase;
  /** Every Founder this affiliate is set for, oldest first. */
  campaigns: AffiliateCampaign[];
  /** Campaigns they are not set for yet, newest first: who they can still be set for. */
  open: { campaignId: string; campaignName: string; founderName: string | null }[];
}

/**
 * One affiliate as the Admin panel's Affiliates tab shows them: who they are,
 * every Founder they are set for and what each side said, and the campaigns
 * they could still be set for.
 */
export async function readAffiliateRecord(db: Database, prospectId: string): Promise<AffiliateRecord | null> {
  if (!isId(prospectId)) return null;
  const who = (await affiliateFacts(db, [prospectId])).get(prospectId);
  if (!who) return null;

  const [rows, campaignRows] = await Promise.all([
    currentMatchRows(db, eq(campaignAffiliateAssociations.prospectId, prospectId)),
    db
      .select({
        campaignId: campaigns.id,
        archivedAt: campaigns.archivedAt,
        simDay: campaigns.simDay,
        title: campaignBuild.title,
        product: founderProspects.productName,
        founderName: founderProspects.legalName,
        founderProspectId: founderProspects.id,
      })
      .from(campaigns)
      .leftJoin(campaignBuild, eq(campaignBuild.campaignId, campaigns.id))
      .leftJoin(campaignDrafts, eq(campaignDrafts.campaignId, campaigns.id))
      .leftJoin(founderProspects, eq(founderProspects.id, campaignDrafts.prospectId))
      // By the draft's creation, never the campaign row's own timestamp (§33.12.1).
      .orderBy(desc(campaignDrafts.createdAt)),
  ]);
  const campaignOf = new Map(campaignRows.map((row) => [row.campaignId, row]));
  const posts = await postsOf(db, rows.map((row) => row.associationId));
  const showcase = await readShowcase(db, prospectId);
  const nameOf = (row: (typeof campaignRows)[number] | undefined) =>
    text(row?.title ?? null) ?? text(row?.product ?? null) ?? 'Untitled campaign';
  const set = new Set(rows.map((row) => row.campaignId));

  return {
    prospectId,
    name: who.name,
    handle: who.handle,
    email: who.email,
    platform: who.platform,
    audience: who.audience,
    niche: who.niche,
    bio: who.bio,
    hasAccount: who.hasAccount,
    photo: who.photo,
    channelLink: who.channelLink,
    showcase,
    campaigns: rows.map((row) => {
      const campaign = campaignOf.get(row.campaignId);
      return {
        associationId: row.associationId,
        campaignId: row.campaignId,
        campaignName: nameOf(campaign),
        founderName: campaign?.founderName ?? null,
        founderProspectId: campaign?.founderProspectId ?? null,
        percent: percentOf(row.offerBasisPoints),
        founderDecision: row.founderDecision,
        affiliateDecision: row.affiliateDecision,
        state: stateOf(row),
        addedAt: row.addedAt.toISOString(),
        posts: posts.get(row.associationId) ?? [],
        simDay: campaign?.simDay ?? null,
      };
    }),
    open: campaignRows
      .filter((row) => row.archivedAt === null && !set.has(row.campaignId))
      .map((row) => ({ campaignId: row.campaignId, campaignName: nameOf(row), founderName: row.founderName })),
  };
}

/* ── Admin: an affiliate's profile picture ────────────────────────────────── */

/** A photo is resized in the browser before it is sent; anything bigger than this was not. The Founder's own picture's ceiling. */
const PHOTO_MAX = 200_000;
const PHOTO = /^data:(image\/(?:webp|jpeg|png));base64,([a-z0-9+/]+=*)$/i;

/** A picture the record can hold: a small PNG, JPEG or WebP whose bytes are what it says it is. */
export function isAffiliatePhoto(value: string): boolean {
  if (value.length > PHOTO_MAX) return false;
  const match = PHOTO.exec(value);
  if (!match) return false;
  const facts = inspectMedia(Buffer.from(match[2]!, 'base64'));
  return facts.detectedType === match[1]!.toLowerCase() && (facts.width ?? 0) > 1 && (facts.height ?? 0) > 1;
}

const BAD_PHOTO = () => refuse('invalid_value', 'Use a PNG, JPEG or WebP picture under 200 KB.', 'Nothing was changed. Choose another picture.');

/**
 * Sets the affiliate's profile picture, or takes it off (`photo: null`). The
 * trail records that a picture was set or removed, never the image itself.
 */
export async function setAffiliatePhoto(
  db: Database,
  who: PanelActor,
  input: { prospectId: string; photo: unknown },
): Promise<{ ok: true; photo: string | null } | MatchRefusal> {
  if (!isId(input.prospectId)) return refuse('not_found', 'There is no affiliate at that address.');
  const photo = input.photo === null || input.photo === '' ? null : typeof input.photo === 'string' ? input.photo.trim() : undefined;
  if (photo === undefined || (photo !== null && !isAffiliatePhoto(photo))) return BAD_PHOTO();

  const [prospect] = await db
    .select({ id: affiliateProspects.id, photo: affiliateProspects.photo })
    .from(affiliateProspects)
    .where(eq(affiliateProspects.id, input.prospectId))
    .limit(1);
  if (!prospect) return refuse('not_found', 'There is no affiliate at that address.');
  if ((prospect.photo ?? null) === photo) return { ok: true, photo };

  await db.transaction(async (tx) => {
    await tx
      .update(affiliateProspects)
      .set({ photo, updatedAt: new Date() })
      .where(eq(affiliateProspects.id, input.prospectId));
    await tx.insert(auditEvents).values({
      actor: who.actor,
      mfaContext: who.mfaContext,
      reauthContext: who.reauthContext,
      targetType: 'affiliate_prospect',
      targetId: input.prospectId,
      action: photo ? 'affiliate.photo_set' : 'affiliate.photo_removed',
      internalReason: photo ? 'Admin set the affiliate’s profile picture.' : 'Admin took the affiliate’s profile picture off.',
      priorValue: prospect.photo ? { photo: 'uploaded photo' } : null,
      newValue: photo ? { photo: 'uploaded photo' } : null,
    });
  });
  return { ok: true, photo };
}

/* ── Admin: a new affiliate, and their invitation link ────────────────────── */

/** The channel tiles the affiliate flow uses, and the §5.3 subtype each one is. */
const SUBTYPE_OF_PLATFORM: Record<string, (typeof affiliateProspects.$inferInsert)['subtype']> = {
  youtube: 'social_creator',
  tiktok: 'social_creator',
  instagram: 'social_creator',
  x: 'social_creator',
  podcast: 'podcast_host',
  newsletter: 'newsletter_blog_operator',
  community: 'community_owner',
  course: 'course_instructor',
  student: 'student_affiliate',
  niche_marketer: 'niche_marketer',
};

/** What §5.3's `platform` evidence input says for the social tiles. */
const SOCIAL_PLATFORM: Record<string, string> = { youtube: 'YouTube', tiktok: 'TikTok', instagram: 'Instagram', x: 'X' };

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Adds an affiliate to Proovd's list, with no campaign yet. They are set for a
 * Founder afterwards (`setCampaignMatch`), which is also when an invitation
 * link can exist — an invitation is tied to a campaign (§11).
 */
export async function createAffiliate(
  db: Database,
  who: PanelActor,
  input: Record<string, unknown>,
): Promise<{ ok: true; prospectId: string } | MatchRefusal> {
  const legalName = text(input['legalName']);
  const rawHandle = text(input['publicHandle']);
  const email = text(input['email'])?.toLowerCase() ?? null;
  const platform = text(input['platform']);
  if (!legalName) return refuse('invalid_value', 'Give the affiliate’s name.', 'Nothing was created.');
  if (!rawHandle) return refuse('invalid_value', 'Give the handle they are known by.', 'Nothing was created.');
  if (!email || !EMAIL.test(email)) return refuse('invalid_value', 'Give an email address their invitation can reach.', 'Nothing was created.');
  if (platform && !(platform in SUBTYPE_OF_PLATFORM)) {
    return refuse('invalid_value', 'Pick one of the listed channels.', 'Nothing was created.');
  }
  const publicHandle = rawHandle.startsWith('@') ? rawHandle : `@${rawHandle}`;

  const [duplicate] = await db
    .select({ id: affiliateProspects.id })
    .from(affiliateProspects)
    .where(sql`lower(${affiliateProspects.email}) = ${email}`)
    .limit(1);
  if (duplicate) {
    return refuse('duplicate', 'An affiliate with that email is already on the list.', 'Open their record instead. Nothing was created.');
  }

  const prospectId = await db.transaction(async (tx) => {
    const [created] = await tx
      .insert(affiliateProspects)
      .values({
        legalName: legalName.slice(0, 200),
        publicHandle: publicHandle.slice(0, 120),
        email,
        subtype: platform ? SUBTYPE_OF_PLATFORM[platform] : null,
        // Which social channel, kept where §5.3 keeps it, so the affiliate's own screens open on it.
        verificationEvidence: platform && SOCIAL_PLATFORM[platform] ? { platform: SOCIAL_PLATFORM[platform] } : null,
        channelReference: text(input['channelReference'])?.slice(0, 500) ?? null,
        audienceSize: text(input['audienceSize'])?.slice(0, 120) ?? null,
        audienceNiche: text(input['audienceNiche'])?.slice(0, 500) ?? null,
        adminBio: text(input['bio'])?.slice(0, 2000) ?? null,
        recruitmentSource: 'Added in the Admin panel',
        recruitingAdmin: who.actor,
        createdBy: who.actor,
      })
      .returning({ id: affiliateProspects.id });
    await tx.insert(auditEvents).values({
      actor: who.actor,
      mfaContext: who.mfaContext,
      reauthContext: who.reauthContext,
      targetType: 'affiliate_prospect',
      targetId: created!.id,
      action: 'affiliate.added',
      internalReason: 'Affiliate added to the list from the Admin panel, with no campaign yet.',
      priorValue: null,
      newValue: { publicHandle, platform },
    });
    return created!.id;
  });
  return { ok: true, prospectId };
}

/**
 * A live invitation link for Admin to pass on by hand, as a Founder's can be.
 *
 * An invitation belongs to one campaign relationship (§11), and a person has
 * one signup, so the link is for the relationship their signup is on — else the
 * first campaign they were set for. Issuing rotates any earlier link. No email
 * is sent and none is implied.
 */
export async function affiliateInvitationTarget(db: Executor, prospectId: string): Promise<{ ok: true; associationId: string } | MatchRefusal> {
  if (!isId(prospectId)) return refuse('not_found', 'There is no affiliate at that address.');
  const [prospect] = await db
    .select({ id: affiliateProspects.id, claimedUserId: affiliateProspects.claimedUserId })
    .from(affiliateProspects)
    .where(eq(affiliateProspects.id, prospectId))
    .limit(1);
  if (!prospect) return refuse('not_found', 'There is no affiliate at that address.');
  if (prospect.claimedUserId) {
    return refuse('already_claimed', 'This affiliate already has an account, so they sign in instead of using an invitation.');
  }

  const [profile] = await db
    .select({ associationId: affiliateSignupProfiles.associationId })
    .from(affiliateSignupProfiles)
    .where(currentAffiliateSignup(eq(affiliateSignupProfiles.prospectId, prospectId)))
    .limit(1);
  const [first] = await db
    .select({ id: campaignAffiliateAssociations.id })
    .from(campaignAffiliateAssociations)
    .innerJoin(campaigns, eq(campaigns.id, campaignAffiliateAssociations.campaignId))
    .where(
      and(
        eq(campaignAffiliateAssociations.prospectId, prospectId),
        isNull(campaigns.archivedAt),
        sql`${campaignAffiliateAssociations.status}::text <> 'removed'`,
      ),
    )
    .orderBy(asc(campaignAffiliateAssociations.createdAt))
    .limit(1);
  const associationId = profile?.associationId ?? first?.id ?? null;
  if (!associationId) {
    return refuse(
      'no_campaign',
      'An invitation is tied to a campaign, and this affiliate is not set for any Founder yet.',
      'Set them for a Founder on that Founder’s Application review, then make the link.',
    );
  }

  return { ok: true, associationId };
}

export async function issueInvitationLink(
  db: Database,
  tokens: TokenService,
  who: PanelActor,
  input: { prospectId: string; appBaseUrl: string; reuse?: boolean },
): Promise<{ ok: true; url: string; expiresAt: string | null; associationId: string } | MatchRefusal> {
  return db.transaction(async tx => {
    const target = await affiliateInvitationTarget(tx, input.prospectId);
    if (!target.ok) return target;
    return issueAffiliateLinkForAssociation(tx, tokens, who, { ...input, associationId: target.associationId });
  });
}

export async function issueAffiliateLinkForAssociation(
  db: Executor, tokens: TokenService, who: PanelActor,
  input: { prospectId: string; associationId: string; appBaseUrl: string; reuse?: boolean },
): Promise<{ ok: true; url: string; expiresAt: string | null; associationId: string } | MatchRefusal> {
  const { associationId } = input;
  const [association] = await db
    .select({
      id: campaignAffiliateAssociations.id,
      status: sql<string>`${campaignAffiliateAssociations.status}::text`,
      invitationStatus: sql<string>`${campaignAffiliateAssociations.invitationStatus}::text`,
    })
    .from(campaignAffiliateAssociations)
    .innerJoin(campaigns, eq(campaigns.id, campaignAffiliateAssociations.campaignId))
    .where(and(eq(campaignAffiliateAssociations.id, associationId), eq(campaignAffiliateAssociations.prospectId, input.prospectId), isNull(campaigns.archivedAt)))
    .for('update')
    .limit(1);
  if (!association) return refuse('not_found', 'That campaign relationship no longer exists.');

  const [live] = await db
    .select()
    .from(secureTokens)
    .where(
      and(
        eq(secureTokens.scope, 'affiliate_invitation'),
        eq(secureTokens.associationId, associationId),
        isNull(secureTokens.revokedAt),
        isNull(secureTokens.claimedAt),
      ),
    )
    .limit(1);
  if (input.reuse && live && (!live.expiresAt || live.expiresAt > new Date())) {
    const raw = tokens.recoverAffiliateInvitationRaw(live);
    if (raw) return { ok: true, url: `${input.appBaseUrl}${AFFILIATE_CLAIM_PATH}/${raw}`, expiresAt: live.expiresAt?.toISOString() ?? null, associationId };
  }
  const actorId = who.actor.replace(/^user:/, '');
  const issued = live
    ? await tokens.rotate(live.lineageId, { actorId }, db)
    : await tokens.issue({ scope: 'affiliate_invitation', associationId }, { actorId }, db);
  if ('ok' in issued) return refuse('link_failed', 'The earlier link could not be replaced.', 'Try again. Nothing has changed.');

  // What sending the invitation does, without the email: the relationship is
  // `invited`, which is where the signup's own steps start from.
  if (association.status === 'prospect') {
    await transitionAssociation(associationId, 'prospect', 'invited', who.actor, db);
  }
  if (association.invitationStatus !== 'sent') {
    await db
      .update(campaignAffiliateAssociations)
      .set({ invitationStatus: 'sent', updatedAt: new Date() })
      .where(eq(campaignAffiliateAssociations.id, associationId));
  }
  await db.insert(auditEvents).values({
    actor: who.actor,
    mfaContext: who.mfaContext,
    reauthContext: who.reauthContext,
    targetType: 'affiliate_prospect',
    targetId: input.prospectId,
    action: 'affiliate.invitation_link_issued',
    internalReason: 'Invitation link issued for Admin to pass on by hand. No email was sent.',
    priorValue: null,
    newValue: { associationId, tokenVersion: issued.record.version, rotated: Boolean(live) },
  });

  return {
    ok: true,
    url: `${input.appBaseUrl}${AFFILIATE_CLAIM_PATH}/${issued.raw}`,
    expiresAt: issued.record.expiresAt?.toISOString() ?? null,
    associationId,
  };
}

/* ── Decisions, shared by both sides ──────────────────────────────────────── */

/** Both accepted: the affiliate gets their link, minted inactive as §14.2 mints it. */
async function onAnswer(tx: Executor, associationId: string, campaignId: string): Promise<void> {
  const [row] = await tx
    .select({ founder: affiliateMatchDecisions.founderDecision, affiliate: affiliateMatchDecisions.affiliateDecision })
    .from(affiliateMatchDecisions)
    .where(eq(affiliateMatchDecisions.associationId, associationId))
    .limit(1);
  if (row?.founder !== 'accept' || row.affiliate !== 'accept') return;
  await tx
    .insert(trackingLinks)
    .values({ associationId, campaignId, code: randomBytes(12).toString('base64url') })
    .onConflictDoNothing();
}

async function recordDecision(
  db: Database,
  side: 'founder' | 'affiliate',
  match: MatchRow,
  decision: MatchDecision,
): Promise<void> {
  const now = new Date();
  const set =
    side === 'founder'
      ? { founderDecision: decision, founderDecidedAt: now, updatedAt: now }
      : { affiliateDecision: decision, affiliateDecidedAt: now, updatedAt: now };
  await db.transaction(async (tx) => {
    await tx
      .insert(affiliateMatchDecisions)
      .values({ associationId: match.associationId, campaignId: match.campaignId, ...set })
      .onConflictDoUpdate({ target: affiliateMatchDecisions.associationId, set });
    await onAnswer(tx, match.associationId, match.campaignId);
  });
}

const BAD_DECISION = () => refuse('invalid_value', 'The answer is accept or pass.');

/* ── The Founder's side ───────────────────────────────────────────────────── */

export interface FounderMatch {
  associationId: string;
  handle: string | null;
  /** Their profile picture, as public as their handle. */
  photo: string | null;
  platform: string | null;
  /**
   * Their public channel, to open (2026-11-17): the link on their record, else
   * one built from a YouTube, TikTok or Instagram handle; null otherwise.
   */
  profileUrl: string | null;
  audience: string | null;
  niche: string | null;
  bio: string | null;
  /** What this affiliate earns on each sale through their link. */
  percent: number;
  /** The extra percent the Founder gifted them on their own sales (2026-11-29), or null. */
  bonus: number | null;
  decision: MatchDecision | null;
  /** The affiliate's own answer, once they have given one. */
  affiliateDecision: MatchDecision | null;
  state: MatchState;
  /**
   * What they have to show (2026-11-19): up to three videos or pictures, and
   * the numbers to weigh them by. As public as their handle.
   */
  showcase: AffiliateShowcase;
  /**
   * The icons of their links, kept once on their record (2026-12-03, migration 0124): each link's address to its icon.
   * A link not in it is drawn with its platform's own mark; the page never fetches a site's icon itself.
   */
  siteIcons: Record<string, string>;
  /** What they have asked of this Founder, newest first (2026-11-29). */
  requests: RequestView[];
  /** What has happened between them, oldest first (2026-11-29). */
  history: HistoryItem[];
  /** What they have sold and been clicked through their own link: the list is ordered by it (2026-11-29). */
  performance: MatchPerformance;
}

/**
 * The bonus a Founder gifted each affiliate, by match (2026-11-29). A gift is
 * §14.3's Creator-specific bonus with nothing to reach first (a threshold of
 * 0), offered from the Founder's homepage: extra percent on that affiliate's
 * own sales, from then on. One with a threshold counts once it is earned.
 */
export async function giftedBonuses(db: Database, associationIds: readonly string[]): Promise<Map<string, number>> {
  if (associationIds.length === 0) return new Map();
  const rows = await db
    .select({ associationId: creatorBonuses.associationId, percent: creatorBonuses.additionalPercent, threshold: creatorBonuses.threshold, earned: creatorBonuses.earnedPercent })
    .from(creatorBonuses)
    .where(inArray(creatorBonuses.associationId, [...associationIds]));
  const out = new Map<string, number>();
  for (const row of rows) {
    const percent = row.earned ?? (row.threshold === 0n ? row.percent : null);
    // A raise is a new offer beside the first (0113): the highest is the one that counts, as it does at close.
    if (percent !== null && percent > (out.get(row.associationId) ?? 0)) out.set(row.associationId, percent);
  }
  return out;
}

interface MatchExtras { requests: RequestView[]; history: HistoryItem[]; performance: MatchPerformance }
const NO_EXTRAS: MatchExtras = { requests: [], history: [], performance: { orders: 0, salesCents: 0, clicks: 0 } };

/** Each match's requests, history and performance, for the Founder's list. */
async function extrasOf(db: Executor, rows: readonly MatchRow[]): Promise<Map<string, MatchExtras>> {
  const ids = rows.map((row) => row.associationId);
  const [requests, performance] = await Promise.all([requestsOf(db, ids), performanceOf(db, ids)]);
  const history = await historyOf(db, rows, requests);
  return new Map(ids.map((id) => [id, {
    requests: requests.get(id) ?? [],
    history: history.get(id) ?? [],
    performance: performance.get(id) ?? NO_EXTRAS.performance,
  }]));
}

function founderMatch(row: MatchRow, who: AffiliateFacts | undefined, showcase: AffiliateShowcase = EMPTY_SHOWCASE, bonus: number | null = null, extras: MatchExtras = NO_EXTRAS, icons: Record<string, string> = {}): FounderMatch {
  return {
    associationId: row.associationId,
    handle: who?.handle ?? null,
    photo: who?.photo ?? null,
    platform: who?.platform ?? null,
    profileUrl: who ? (who.channelLink ?? profileAddress(who.platform, who.handle)) : null,
    audience: who?.audience ?? null,
    niche: who?.niche ?? null,
    bio: who?.bio ?? null,
    percent: percentOf(row.offerBasisPoints),
    bonus,
    decision: row.founderDecision,
    affiliateDecision: row.affiliateDecision,
    state: stateOf(row),
    showcase,
    siteIcons: icons,
    ...extras,
  };
}

/**
 * The affiliates Admin set for this campaign, as its Founder may see them. The caller checks the campaign is theirs.
 * `keepIcons` is told of each affiliate with a link whose icon was never fetched (one added before icons were kept),
 * to fetch and keep it once for the next time.
 */
export async function listFounderMatches(db: Database, campaignId: string, keepIcons?: (prospectId: string) => void): Promise<FounderMatch[]> {
  if (!isId(campaignId)) return [];
  const rows = await matchRows(db, eq(campaignAffiliateAssociations.campaignId, campaignId));
  const ids = rows.map((row) => row.prospectId);
  const [facts, showcases, bonuses, extras, icons] = await Promise.all([affiliateFacts(db, ids), readShowcases(db, ids), giftedBonuses(db, rows.map((row) => row.associationId)), extrasOf(db, rows), readSiteIcons(db, ids)]);
  return rows.map((row) => {
    const who = facts.get(row.prospectId);
    const showcase = showcases.get(row.prospectId);
    const links = iconLinksOf(who, showcase ?? EMPTY_SHOWCASE);
    const kept = icons.get(row.prospectId);
    if (keepIcons && links.some((link) => !kept || !(link in kept))) keepIcons(row.prospectId);
    return founderMatch(row, who, showcase, bonuses.get(row.associationId) ?? null, extras.get(row.associationId), iconsOn(links, kept));
  });
}

export async function founderSeesProspect(db: Database, userId: string, prospectId: string): Promise<boolean> {
  const campaigns = db.select({ id: founderClaimProfiles.campaignId }).from(founderClaimProfiles)
    .where(eq(founderClaimProfiles.claimedUserId, userId));
  const matches = await matchRows(db, and(eq(campaignAffiliateAssociations.prospectId, prospectId), inArray(campaignAffiliateAssociations.campaignId, campaigns))!);
  return matches.length > 0;
}

export async function recordFounderDecision(
  db: Database,
  input: { campaignId: string; associationId: string; decision: unknown },
): Promise<{ ok: true; match: FounderMatch } | MatchRefusal> {
  if (input.decision !== 'accept' && input.decision !== 'pass') return BAD_DECISION();
  if (!isId(input.campaignId) || !isId(input.associationId)) return refuse('not_found', 'That affiliate is not one of your matches.');
  const [match] = await matchRows(
    db,
    and(
      eq(campaignAffiliateAssociations.campaignId, input.campaignId),
      eq(campaignAffiliateAssociations.id, input.associationId),
    )!,
  );
  if (!match) return refuse('not_found', 'That affiliate is not one of your matches.');
  if (match.endedAt) return refuse('ended', 'This partnership has ended.');
  await recordDecision(db, 'founder', match, input.decision);
  const [after] = await matchRows(db, eq(campaignAffiliateAssociations.id, input.associationId));
  // The answer comes back as the list gives the match, with what they have to show: the screen puts it in the
  // profile's place, and one sent back without it would empty the card and the numbers until a reload.
  const [facts, showcases, bonuses, extras, icons] = await Promise.all([affiliateFacts(db, [match.prospectId]), readShowcases(db, [match.prospectId]), giftedBonuses(db, [match.associationId]), extrasOf(db, [after ?? match]), readSiteIcons(db, [match.prospectId])]);
  const who = facts.get(match.prospectId);
  const showcase = showcases.get(match.prospectId);
  const links = iconLinksOf(who, showcase ?? EMPTY_SHOWCASE);
  return { ok: true, match: founderMatch(after ?? match, who, showcase, bonuses.get(match.associationId) ?? null, extras.get(match.associationId), iconsOn(links, icons.get(match.prospectId))) };
}

/**
 * A bonus the Founder gifts one affiliate from their homepage (2026-11-29, the
 * owner: it has to reach the affiliate's own Money made). Extra percent on that
 * affiliate's own sales, from now until the campaign ends, and nobody else's:
 * kept as §14.3's Creator-specific bonus with nothing to reach first (a
 * threshold of 0), so the close counts it the same way. One per partnership;
 * once gifted it stays, so an affiliate is never told a percent that is then
 * taken back.
 */
export const GIFT_RANGE = { min: 3, max: 10 } as const;

function isUniqueViolation(error: unknown): boolean {
  let current: unknown = error;
  while (current instanceof Error) {
    if ((current as { code?: string }).code === '23505') return true;
    current = current.cause;
  }
  return false;
}

export async function giftMatchBonus(
  db: Database,
  input: { campaignId: string; associationId: string; percent: unknown; founderUserId: string },
): Promise<{ ok: true; bonus: number } | MatchRefusal> {
  if (!isId(input.campaignId) || !isId(input.associationId)) return refuse('not_found', 'That affiliate is not one of your matches.');
  const percent = input.percent;
  if (typeof percent !== 'number' || !Number.isInteger(percent) || percent < GIFT_RANGE.min || percent > GIFT_RANGE.max) {
    return refuse('out_of_range', `A bonus is a whole percent from ${GIFT_RANGE.min}% to ${GIFT_RANGE.max}%.`);
  }
  const [match] = await matchRows(
    db,
    and(eq(campaignAffiliateAssociations.campaignId, input.campaignId), eq(campaignAffiliateAssociations.id, input.associationId))!,
  );
  if (!match) return refuse('not_found', 'That affiliate is not one of your matches.');
  if (match.endedAt) return refuse('ended', 'This partnership has ended.');
  // Before they have answered too, it is part of what they are offered (2026-11-29: the owner gifted one who hadn't yet).
  if (stateOf(match) === 'passed') return refuse('not_matched', 'This affiliate is not working with you, so there is no one to gift a bonus to.');
  // A gifted bonus can be raised, never lowered (2026-11-29, the owner: "when I increase the bonus for an
  // affiliate it doesn't show"): the affiliate was told, so a raise is a new, higher offer beside it (0113).
  const given = await db.select({ percent: creatorBonuses.additionalPercent }).from(creatorBonuses).where(eq(creatorBonuses.associationId, match.associationId));
  const current = given.reduce((top, row) => Math.max(top, row.percent), 0);
  if (current === percent) return { ok: true, bonus: current };
  if (current > percent) return refuse('already_decided', `${current}% is already gifted to this affiliate.`, 'A gifted bonus can be raised, never lowered.');
  const actor = `founder:${input.founderUserId}`;
  try {
    await db.transaction(async (tx) => {
      await tx.insert(creatorBonuses).values({
        associationId: match.associationId,
        campaignId: input.campaignId,
        triggerUnit: 'attributed_subtotal_cents',
        threshold: 0n,
        additionalPercent: percent,
        maxCombinedPercent: Math.round(percentOf(match.offerBasisPoints) + percent),
        offeredBy: actor,
      });
      await tx.insert(auditEvents).values({
        actor,
        targetType: 'campaign_affiliate_association',
        targetId: match.associationId,
        action: 'decision.creator_bonus_offered',
        internalReason: current
          ? `Bonus raised from the Founder's homepage: from +${current}% to +${percent}% on this affiliate's own sales, from now until the campaign ends.`
          : `Bonus gifted from the Founder's homepage: +${percent}% on this affiliate's own sales from now until the campaign ends.`,
        priorValue: current ? { additionalPercent: current } : null,
        newValue: { additionalPercent: percent, threshold: '0' },
      });
    });
  } catch (error) {
    // The same percent saved a moment ago (a second press): it is gifted.
    if (isUniqueViolation(error)) return { ok: true, bonus: percent };
    throw error;
  }
  return { ok: true, bonus: percent };
}

/* ── What a Creator asks of the Founder, and what has happened between them ── */

/*
 * 2026-11-29, the owner: the affiliate "can request to send a message to the
 * founder at the bottom of the manage campaign page", and the Founder's Review
 * and History tabs in Creator Management "actually work". A request is a change
 * to the brand tone, a meeting, or a message; the Founder accepts, declines or
 * replies, once. History is read from the records themselves: the match, the
 * first post Proovd accepted, the first sale through their link, a bonus, and
 * each request.
 */

export const REQUEST_KINDS = ['tone', 'meeting', 'message'] as const;
export type RequestKind = (typeof REQUEST_KINDS)[number];
export type RequestStatus = 'open' | 'accepted' | 'declined' | 'replied';
export interface RequestView {
  id: string;
  kind: RequestKind;
  /** For a tone, the tone asked for. */
  detail: string | null;
  message: string;
  status: RequestStatus;
  reply: string | null;
  createdAt: string;
  answeredAt: string | null;
}
export interface HistoryItem {
  id: string;
  at: string;
  type: 'match' | 'post' | 'sale' | 'bonus' | 'request';
  /** A bonus's percent, a request's kind, or a tone asked for; null otherwise. */
  detail: string | null;
}
/** How they are doing through their own link: what the Founder's list is ordered by. */
export interface MatchPerformance { orders: number; salesCents: number; clicks: number }

/** At most this many asked and not yet answered, so a Founder is never flooded. */
const MOST_OPEN_REQUESTS = 5;
const COUNTED_RESERVATIONS = sql`${reservations.status}::text in ('reserved_active', 'pending_capture', 'captured')`;

function requestView(row: typeof creatorRequests.$inferSelect): RequestView {
  return {
    id: row.id,
    kind: row.kind as RequestKind,
    detail: row.detail,
    message: row.message,
    status: row.status as RequestStatus,
    reply: row.reply,
    createdAt: row.createdAt.toISOString(),
    answeredAt: row.answeredAt?.toISOString() ?? null,
  };
}

/** Each match's requests, newest first. */
async function requestsOf(db: Executor, associationIds: readonly string[]): Promise<Map<string, RequestView[]>> {
  const out = new Map<string, RequestView[]>();
  if (associationIds.length === 0) return out;
  const rows = await db.select().from(creatorRequests)
    .where(inArray(creatorRequests.associationId, [...associationIds]))
    .orderBy(desc(creatorRequests.createdAt), desc(creatorRequests.id));
  for (const row of rows) out.set(row.associationId, [...(out.get(row.associationId) ?? []), requestView(row)]);
  return out;
}

/** What each match has sold and been clicked through its own link. */
async function performanceOf(db: Executor, associationIds: readonly string[]): Promise<Map<string, MatchPerformance>> {
  const out = new Map<string, MatchPerformance>();
  if (associationIds.length === 0) return out;
  const ids = [...associationIds];
  const [sold, clicked] = await Promise.all([
    db.select({
      associationId: reservations.attributionAssociationId,
      orders: count(),
      cents: sql<string>`coalesce(sum(${reservations.rewardSubtotalCents}), 0)::text`,
    }).from(reservations)
      .where(and(inArray(reservations.attributionAssociationId, ids), COUNTED_RESERVATIONS))
      .groupBy(reservations.attributionAssociationId),
    db.select({ associationId: trackingLinkClicks.associationId, clicks: count() }).from(trackingLinkClicks)
      .where(and(inArray(trackingLinkClicks.associationId, ids), eq(trackingLinkClicks.outcome, 'attributed')))
      .groupBy(trackingLinkClicks.associationId),
  ]);
  for (const id of ids) out.set(id, { orders: 0, salesCents: 0, clicks: 0 });
  for (const row of sold) if (row.associationId) out.set(row.associationId, { ...out.get(row.associationId)!, orders: Number(row.orders), salesCents: Number(row.cents) });
  for (const row of clicked) out.set(row.associationId, { ...out.get(row.associationId)!, clicks: Number(row.clicks) });
  return out;
}

/** What has happened between the Founder and each match, oldest first. */
async function historyOf(
  db: Executor,
  rows: readonly MatchRow[],
  requests: Map<string, RequestView[]>,
): Promise<Map<string, HistoryItem[]>> {
  const out = new Map<string, HistoryItem[]>();
  const ids = rows.map((row) => row.associationId);
  if (ids.length === 0) return out;
  const [decided, posts, sales, bonuses] = await Promise.all([
    db.select({ associationId: affiliateMatchDecisions.associationId, founderAt: affiliateMatchDecisions.founderDecidedAt, affiliateAt: affiliateMatchDecisions.affiliateDecidedAt })
      .from(affiliateMatchDecisions).where(inArray(affiliateMatchDecisions.associationId, ids)),
    db.select({ associationId: creatorPostSubmissions.associationId, id: creatorPostSubmissions.id, at: sql<Date>`coalesce(${creatorPostSubmissions.verifiedAt}, ${creatorPostSubmissions.submittedAt})` })
      .from(creatorPostSubmissions)
      .where(and(inArray(creatorPostSubmissions.associationId, ids), sql`${creatorPostSubmissions.status}::text = 'passed'`))
      .orderBy(asc(sql`coalesce(${creatorPostSubmissions.verifiedAt}, ${creatorPostSubmissions.submittedAt})`)),
    db.select({ associationId: reservations.attributionAssociationId, id: reservations.id, at: sql<Date>`coalesce(${reservations.reservedAt}, ${reservations.createdAt})` })
      .from(reservations)
      .where(and(inArray(reservations.attributionAssociationId, ids), COUNTED_RESERVATIONS))
      .orderBy(asc(sql`coalesce(${reservations.reservedAt}, ${reservations.createdAt})`)),
    db.select({ associationId: creatorBonuses.associationId, id: creatorBonuses.id, at: creatorBonuses.createdAt, percent: creatorBonuses.additionalPercent })
      .from(creatorBonuses).where(inArray(creatorBonuses.associationId, ids)),
  ]);
  const when = (value: Date | string) => new Date(value).toISOString();
  for (const row of rows) {
    const id = row.associationId;
    const items: HistoryItem[] = [];
    const answers = decided.find((entry) => entry.associationId === id);
    if (stateOf(row) === 'matched' && answers?.founderAt && answers.affiliateAt) {
      items.push({ id: `match:${id}`, at: when(answers.founderAt > answers.affiliateAt ? answers.founderAt : answers.affiliateAt), type: 'match', detail: null });
    }
    const post = posts.find((entry) => entry.associationId === id);
    if (post) items.push({ id: `post:${post.id}`, at: when(post.at), type: 'post', detail: null });
    const sale = sales.find((entry) => entry.associationId === id);
    if (sale) items.push({ id: `sale:${sale.id}`, at: when(sale.at), type: 'sale', detail: null });
    // The bonus gifted, and each raise of it (0113), as Proovd recorded them.
    for (const bonus of bonuses.filter((entry) => entry.associationId === id)) {
      items.push({ id: `bonus:${bonus.id}`, at: when(bonus.at), type: 'bonus', detail: String(bonus.percent) });
    }
    for (const request of requests.get(id) ?? []) items.push({ id: `request:${request.id}`, at: request.createdAt, type: 'request', detail: request.kind === 'tone' ? `tone:${request.detail ?? ''}` : request.kind });
    out.set(id, items.sort((a, b) => a.at.localeCompare(b.at)));
  }
  return out;
}

export async function sendCreatorRequest(
  db: Database,
  input: { userId: string; associationId: string; kind: unknown; detail: unknown; message: unknown },
): Promise<{ ok: true; request: RequestView } | MatchRefusal> {
  const match = await ownMatch(db, input.userId, input.associationId);
  if (!match) return NOT_YOURS();
  if (stateOf(match) !== 'matched') return refuse('not_matched', 'You can write to the founder once you have both accepted.');
  const kind = REQUEST_KINDS.find((each) => each === input.kind);
  if (!kind) return refuse('invalid_value', 'Choose what it is about: the brand tone, a meeting, or a message.');
  const message = text(input.message);
  if (!message || message.length > 1000) return refuse('invalid_value', 'Write what you want to say, in up to 1,000 characters.');
  const detail = kind === 'tone' ? text(input.detail) : null;
  if (kind === 'tone' && (!detail || detail.length > 40)) return refuse('invalid_value', 'Say the tone you have in mind, in a word or two.');
  const [open] = await db.select({ count: count() }).from(creatorRequests)
    .where(and(eq(creatorRequests.associationId, match.associationId), eq(creatorRequests.status, 'open')));
  if (Number(open?.count ?? 0) >= MOST_OPEN_REQUESTS) {
    return refuse('too_many', `You have ${MOST_OPEN_REQUESTS} requests waiting on the founder.`, 'Wait for an answer before sending another.');
  }
  const [row] = await db.insert(creatorRequests).values({ associationId: match.associationId, campaignId: match.campaignId, kind, detail, message }).returning();
  return { ok: true, request: requestView(row!) };
}

export async function answerCreatorRequest(
  db: Database,
  input: { campaignId: string; associationId: string; requestId: string; answer: unknown; reply: unknown },
): Promise<{ ok: true; request: RequestView } | MatchRefusal> {
  if (!isId(input.campaignId) || !isId(input.associationId) || !isId(input.requestId)) return refuse('not_found', 'That request is not one of yours.');
  const answer = input.answer === 'accept' ? 'accepted' : input.answer === 'decline' ? 'declined' : input.answer === 'reply' ? 'replied' : null;
  if (!answer) return refuse('invalid_value', 'The answer is accept, decline or reply.');
  const reply = answer === 'replied' ? text(input.reply) : null;
  if (answer === 'replied' && (!reply || reply.length > 1000)) return refuse('invalid_value', 'Write your reply, in up to 1,000 characters.');
  const [row] = await db.update(creatorRequests)
    .set({ status: answer, reply, answeredAt: new Date() })
    .where(and(
      eq(creatorRequests.id, input.requestId),
      eq(creatorRequests.associationId, input.associationId),
      eq(creatorRequests.campaignId, input.campaignId),
      eq(creatorRequests.status, 'open'),
    ))
    .returning();
  if (row) return { ok: true, request: requestView(row) };
  const [exists] = await db.select({ id: creatorRequests.id }).from(creatorRequests)
    .where(and(eq(creatorRequests.id, input.requestId), eq(creatorRequests.associationId, input.associationId), eq(creatorRequests.campaignId, input.campaignId)));
  return exists ? refuse('already_decided', 'That request has been answered already.') : refuse('not_found', 'That request is not one of yours.');
}

/* ── The affiliate's side ─────────────────────────────────────────────────── */

export interface AffiliateProfile {
  firstName: string;
  handle: string;
  platform: string | null;
  audience: string;
  bio: string;
  email: string;
  /** The profile picture Admin set for them, or null. */
  photo: string | null;
}

export interface AffiliatePitch {
  /** The association id: what a decision is recorded against. */
  id: string;
  campaignId: string;
  product: string;
  founder: string | null;
  founderPhoto: string | null;
  tagline: string | null;
  problem: string | null;
  solution: string | null;
  story: string | null;
  competition: string | null;
  /** Percent of each sale through the affiliate's link. */
  commission: number;
  /** The extra percent the Founder gifted them on their own sales (2026-11-29), or null. */
  bonus: number | null;
  /** What they have asked the Founder, newest first, with each answer (2026-11-29). */
  requests: RequestView[];
  media: ReturnType<typeof pitchMedia>;
  shots: string[];
  logo: string | null;
  colors: string[];
  /** The brand voice words the Founder chose. */
  tones: string[];
  socials: { instagram?: string; tiktok?: string; x?: string; youtube?: string; discord?: string; website?: string };
  decision: MatchDecision | null;
  founderDecision: MatchDecision | null;
  state: MatchState;
  /** The affiliate's own link, once both sides accepted; `active` once it counts clicks. */
  link: { url: string; active: boolean } | null;
  /** Present once the campaign is live and the partnership is on. */
  running: { day: number; days: number; raised: number; clicks: number; sales: number; orders: number; rank: null } | null;
  /**
   * The campaign's sim (2026-11-19), once it has started and both sides
   * accepted: the day Admin has it on, how many days it has (always 14), and
   * this affiliate's place among the campaign's matches that have not ended,
   * counted from 0 in the order the Founder's own list has them. Their
   * dashboard works its numbers out from these. Apart from `running`.
   */
  sim: { day: number; days: number; place: number } | null;
  /** The posts they handed in for it, newest first. */
  posts: MatchPost[];
  /**
   * The campaign's goal (2026-11-29, the owner: "the affiliate should also know the goal in the pitch"): how many
   * backers it needs (its order threshold), and in how many days. Null while the Founder has set none.
   */
  target: { backers: number; days: number; creators: number } | null;
  /**
   * The campaign's plans, as its page sells them (2026-12-01, the owner: "add the pricing as well live preview style
   * and include it in the recap"): the page's own reader's, so the pitch and the page never disagree on a price.
   */
  plans: CampaignPagePlan[];
}

/** The §8 prospect a signed-in affiliate is. Null for an account that is not one. */
async function prospectOf(db: Executor, userId: string): Promise<string | null> {
  if (!userId) return null;
  const [row] = await db
    .select({ id: affiliateProspects.id })
    .from(affiliateProspects)
    .where(eq(affiliateProspects.claimedUserId, userId))
    .limit(1);
  return row?.id ?? null;
}

const firstWord = (value: string | null): string | null => value?.trim().split(/\s+/)[0] ?? null;

/**
 * Where the campaign is found, by kind: every link the Founder gave on the Socials step (Instagram, X, TikTok and
 * their website, 2026-11-30: X and the website used to be dropped), and their community. A link that is none of
 * the named places is their website; the community's link is never taken for it.
 */
function socialsOf(urls: readonly string[], community: string | null = null): AffiliatePitch['socials'] {
  const out: AffiliatePitch['socials'] = {};
  for (const url of [...urls, ...(community ? [community] : [])]) {
    let host: string;
    try {
      const parsed = new URL(url);
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') continue;
      host = parsed.hostname.replace(/^(www|m|mobile)\./, '');
    } catch {
      continue;
    }
    const on = (...names: string[]) => names.some((name) => host === name || host.endsWith(`.${name}`));
    if (on('instagram.com')) out.instagram ??= url;
    else if (on('tiktok.com')) out.tiktok ??= url;
    else if (on('x.com', 'twitter.com')) out.x ??= url;
    else if (on('youtube.com', 'youtu.be')) out.youtube ??= url;
    else if (on('discord.gg', 'discord.com')) out.discord ??= url;
    else if (url !== community) out.website ??= url;
  }
  return out;
}

const DAY = 86_400_000;

/**
 * Who is going for each campaign's goal (2026-11-30, the owner: "the goal across you and n creators"): its
 * matches that have not ended and that nobody passed on, by campaign.
 */
async function goingFor(db: Executor, campaignIds: readonly string[]): Promise<Map<string, string[]>> {
  const out = new Map<string, string[]>();
  if (campaignIds.length === 0) return out;
  for (const row of await matchRows(db, inArray(campaignAffiliateAssociations.campaignId, [...new Set(campaignIds)]))) {
    const state = stateOf(row);
    if (state === 'ended' || state === 'passed') continue;
    out.set(row.campaignId, [...(out.get(row.campaignId) ?? []), row.associationId]);
  }
  return out;
}

/**
 * Each match's place among its campaign's matches that have not ended, counted
 * from 0. The order is `matchRows`' own, which is the order the Founder's list
 * (`listFounderMatches`) returns them in, so both dashboards count alike.
 */
async function placesOf(db: Executor, campaignIds: readonly string[]): Promise<Map<string, number>> {
  const out = new Map<string, number>();
  if (campaignIds.length === 0) return out;
  const rows = await matchRows(db, inArray(campaignAffiliateAssociations.campaignId, [...new Set(campaignIds)]));
  const next = new Map<string, number>();
  for (const row of rows) {
    if (stateOf(row) === 'ended') continue;
    const place = next.get(row.campaignId) ?? 0;
    out.set(row.associationId, place);
    next.set(row.campaignId, place + 1);
  }
  return out;
}

/**
 * Who they are, as their own screens draw it.
 */
function profileFrom(facts: AffiliateFacts | undefined): AffiliateProfile {
  return {
    firstName: firstWord(facts?.name ?? null) ?? (facts?.handle ?? '').replace(/^@/, ''),
    handle: facts?.handle ?? '',
    platform: facts?.platform ?? null,
    audience: facts?.audience ?? '',
    bio: facts?.bio ?? '',
    email: facts?.email ?? '',
    photo: facts?.photo ?? null,
  };
}

/* ── The affiliate's own details (2026-11-20) ─────────────────────────────── */

/** The words an affiliate may change from their homepage's settings: each one a field `creator-settings.ts` names. */
const OWN_DETAILS = [
  { key: 'handle', fieldId: 'public_handle', label: 'Your handle', most: 64 },
  { key: 'audience', fieldId: 'audience_size', label: 'Your audience', most: 60 },
  { key: 'bio', fieldId: 'bio', label: 'Your bio', most: 600 },
] as const;
const OWN_DETAILS_REASON = 'Changed by the affiliate in their homepage settings.';

/**
 * What an affiliate changes about themselves in their homepage's settings
 * (2026-11-20; the owner: "make sure the affiliate can sign out and has
 * settings as well"): the handle, audience and bio a Founder reads, and their
 * profile picture.
 *
 * The words go through `correctOwnProfileField`, the one writer a claimed
 * profile has, so each change keeps its prior value, a correction row and an
 * audit event. That writer asks why; this screen keeps a thing as it is
 * changed and asks nothing, so the reason says where the change was made. A
 * word cannot be emptied here (that writer refuses it). The picture is the
 * one Admin can set (`setAffiliatePhoto`), held to the same limits, and they
 * may take it off. Whose record it is comes from the session alone.
 */
export async function saveOwnAffiliateDetails(
  db: Database,
  userId: string,
  input: Record<string, unknown>,
): Promise<{ ok: true; profile: AffiliateProfile } | MatchRefusal> {
  const prospectId = await prospectOf(db, userId);
  if (!prospectId) {
    return refuse('not_found', 'This account is not linked to an affiliate record.', 'Contact support and a person will check.');
  }
  const before = (await affiliateFacts(db, [prospectId])).get(prospectId);

  // Everything asked for is checked before anything is kept, so a refusal leaves the record as it was.
  const words: { fieldId: string; value: string }[] = [];
  for (const detail of OWN_DETAILS) {
    const given = input[detail.key];
    if (given === undefined) continue;
    const value = typeof given === 'string' ? given.trim() : '';
    if (!value) return refuse('invalid_value', `${detail.label} cannot be left empty.`);
    if (value.length > detail.most) return refuse('invalid_value', `${detail.label} can be ${detail.most} characters at most.`);
    if (value !== (before?.[detail.key] ?? null)) words.push({ fieldId: detail.fieldId, value });
  }
  let photo: string | null | undefined;
  if (input['photo'] !== undefined) {
    const given = input['photo'];
    photo = given === null || given === '' ? null : typeof given === 'string' ? given.trim() : undefined;
    if (photo === undefined || (photo !== null && !isAffiliatePhoto(photo))) return BAD_PHOTO();
  }

  for (const word of words) {
    const saved = await correctOwnProfileField(db, { userId, fieldId: word.fieldId, newValue: word.value, reason: OWN_DETAILS_REASON });
    if (!saved.ok) return refuse(saved.code === 'not_found' ? 'not_found' : 'invalid_value', saved.message);
  }
  if (photo !== undefined && photo !== (before?.photo ?? null)) {
    const next = photo;
    await db.transaction(async (tx) => {
      await tx.update(affiliateProspects).set({ photo: next, updatedAt: new Date() }).where(eq(affiliateProspects.id, prospectId));
      // As Admin's own change of it is recorded: that a picture was set or taken off, never the picture.
      await tx.insert(auditEvents).values({
        actor: `user:${userId}`,
        mfaContext: 'password_session_affiliate_role_verified',
        reauthContext: 'not_required_own_record',
        targetType: 'affiliate_prospect',
        targetId: prospectId,
        action: next ? 'affiliate.photo_set' : 'affiliate.photo_removed',
        internalReason: next ? 'The affiliate set their own profile picture.' : 'The affiliate took their own profile picture off.',
        priorValue: before?.photo ? { photo: 'uploaded photo' } : null,
        newValue: next ? { photo: 'uploaded photo' } : null,
      });
    });
  }
  return { ok: true, profile: profileFrom((await affiliateFacts(db, [prospectId])).get(prospectId)) };
}

/**
 * Everything the affiliate's flow and homepage draw: who they are, and every
 * Founder pitch they have been set for — waiting, answered, or running.
 */
export async function readAffiliateMatches(
  db: Database,
  userId: string,
  options: { appBaseUrl: string; assetUrl: (associationId: string, assetId: string) => string; now?: Date },
): Promise<{ profile: AffiliateProfile; pitches: AffiliatePitch[] } | null> {
  const prospectId = await prospectOf(db, userId);
  if (!prospectId) return null;
  const now = options.now ?? new Date();

  const profile = profileFrom((await affiliateFacts(db, [prospectId])).get(prospectId));

  const rows = await currentMatchRows(db, eq(campaignAffiliateAssociations.prospectId, prospectId));
  if (rows.length === 0) return { profile, pitches: [] };

  const associationIds = rows.map((row) => row.associationId);
  const campaignIds = [...new Set(rows.map((row) => row.campaignId))];
  const [campaignRows, vettingRows, buildRows, workspaceRows, linkRows, clickRows, orderRows] = await Promise.all([
    db
      .select({
        id: campaigns.id,
        status: sql<string>`${campaigns.status}::text`,
        liveAt: campaigns.campaignLiveAt,
        closeAt: campaigns.campaignCloseAt,
        simDay: campaigns.simDay,
      })
      .from(campaigns)
      .where(inArray(campaigns.id, campaignIds)),
    db
      .select({
        campaignId: campaignVetting.campaignId,
        problem: campaignVetting.problemText,
        solution: campaignVetting.solutionText,
        competition: campaignVetting.competitionText,
      })
      .from(campaignVetting)
      .where(inArray(campaignVetting.campaignId, campaignIds)),
    db
      .select({ campaignId: campaignBuild.campaignId, brandVoice: campaignBuild.brandVoice })
      .from(campaignBuild)
      .where(inArray(campaignBuild.campaignId, campaignIds)),
    db
      .select({ campaignId: campaignWorkspace.campaignId, story: campaignWorkspace.storyText })
      .from(campaignWorkspace)
      .where(inArray(campaignWorkspace.campaignId, campaignIds)),
    db
      .select({ associationId: trackingLinks.associationId, code: trackingLinks.code, active: trackingLinks.active })
      .from(trackingLinks)
      .where(inArray(trackingLinks.associationId, associationIds)),
    db
      .select({ associationId: trackingLinkClicks.associationId, clicks: count() })
      .from(trackingLinkClicks)
      .where(and(inArray(trackingLinkClicks.associationId, associationIds), eq(trackingLinkClicks.outcome, 'attributed')))
      .groupBy(trackingLinkClicks.associationId),
    db
      .select({
        associationId: reservations.attributionAssociationId,
        orders: count(),
        cents: sql<string>`coalesce(sum(${reservations.rewardSubtotalCents}), 0)::text`,
      })
      .from(reservations)
      .where(
        and(
          inArray(reservations.attributionAssociationId, associationIds),
          sql`${reservations.status}::text in ('reserved_active', 'pending_capture', 'captured')`,
        ),
      )
      .groupBy(reservations.attributionAssociationId),
  ]);
  const campaignOf = new Map(campaignRows.map((row) => [row.id, row]));
  const vettingOf = new Map(vettingRows.map((row) => [row.campaignId, row]));
  const buildOf = new Map(buildRows.map((row) => [row.campaignId, row]));
  const workspaceOf = new Map(workspaceRows.map((row) => [row.campaignId, row]));
  const linkOf = new Map(linkRows.map((row) => [row.associationId, row]));
  const clicksOf = new Map(clickRows.map((row) => [row.associationId, Number(row.clicks)]));
  const ordersOf = new Map(orderRows.map((row) => [row.associationId, row]));
  const posts = await postsOf(db, associationIds);
  const bonuses = await giftedBonuses(db, associationIds);
  const requests = await requestsOf(db, associationIds);
  // Only for a campaign whose sim has started: where each of its matches stands.
  const placeOf = await placesOf(
    db,
    campaignRows.filter((row) => row.simDay !== null).map((row) => row.id),
  );
  const going = await goingFor(db, campaignIds);

  const pitches: AffiliatePitch[] = [];
  for (const row of rows) {
    // The page's own reader, so the pitch and the campaign page never disagree
    // about the name, the visuals, the colours or who the Founder is.
    const content = await readCampaignPageContent(db, row.campaignId, (assetId) => options.assetUrl(row.associationId, assetId));
    if (!content) continue;
    const campaign = campaignOf.get(row.campaignId);
    const vetting = vettingOf.get(row.campaignId);
    const state = stateOf(row);
    const link = linkOf.get(row.associationId);
    const orders = ordersOf.get(row.associationId);
    const live = campaign?.status === 'live' && campaign.liveAt !== null && campaign.closeAt !== null;
    const days = live ? Math.max(1, Math.round((campaign!.closeAt!.getTime() - campaign!.liveAt!.getTime()) / DAY)) : 0;

    pitches.push({
      id: row.associationId,
      campaignId: row.campaignId,
      product: content.name ?? 'This campaign',
      founder: firstWord(content.founder.name),
      founderPhoto: content.founder.avatar,
      tagline: content.headline,
      problem: text(vetting?.problem),
      solution: text(vetting?.solution),
      story: text(workspaceOf.get(row.campaignId)?.story) ?? content.story,
      competition: text(vetting?.competition),
      commission: percentOf(row.offerBasisPoints),
      bonus: bonuses.get(row.associationId) ?? null,
      requests: requests.get(row.associationId) ?? [],
      media: row.kitRevokedAt ? { visuals: [], audio: null, transcript: null } : pitchMedia(content),
      shots: row.kitRevokedAt ? [] : content.visuals.filter((visual) => visual.kind === 'image').map((visual) => visual.src),
      logo: row.kitRevokedAt ? null : content.logo?.src ?? null,
      // The pitch's screens take plain colours only, so a gradient in the page's palette gives its first stop here.
      colors: paletteHexes(content.colors.join('\n')),
      // The Voice step stores the chosen words on its first line.
      tones: (buildOf.get(row.campaignId)?.brandVoice ?? '')
        .split('\n')[0]!
        .split(',')
        .map((word) => word.trim())
        .filter(Boolean)
        .slice(0, 6),
      socials: socialsOf(content.socials.map((social) => social.url), content.communityUrl ?? null),
      decision: row.affiliateDecision,
      founderDecision: row.founderDecision,
      state,
      link: link ? { url: `${options.appBaseUrl}/c/${link.code}`, active: link.active } : null,
      running:
        live && state === 'matched'
          ? {
              day: Math.min(days, Math.max(1, Math.floor((now.getTime() - campaign!.liveAt!.getTime()) / DAY) + 1)),
              days,
              raised: content.orderThreshold ? Math.min(100, Math.round((content.backers / content.orderThreshold) * 100)) : 0,
              clicks: clicksOf.get(row.associationId) ?? 0,
              sales: Number(orders?.cents ?? '0') / 100,
              orders: Number(orders?.orders ?? 0),
              rank: null,
            }
          : null,
      sim:
        state === 'matched' && campaign != null && campaign.simDay !== null
          ? { day: campaign.simDay, days: CAMPAIGN_RUN_DAYS, place: placeOf.get(row.associationId) ?? 0 }
          : null,
      posts: (posts.get(row.associationId) ?? []).filter((post) => !post.withdrawn).map(ownPost),
      target: content.orderThreshold
        ? {
            backers: content.orderThreshold,
            days: live ? days : CAMPAIGN_RUN_DAYS,
            // The other creators going for it with them.
            creators: (going.get(row.campaignId) ?? []).filter((id) => id !== row.associationId).length,
          }
        : null,
      plans: content.plans,
    });
  }
  return { profile, pitches };
}

/** One of the signed-in affiliate's own matches, or null. */
async function ownMatch(db: Database, userId: string, associationId: string): Promise<MatchRow | null> {
  if (!isId(associationId)) return null;
  const prospectId = await prospectOf(db, userId);
  if (!prospectId) return null;
  const [match] = await currentMatchRows(
    db,
    and(eq(campaignAffiliateAssociations.id, associationId), eq(campaignAffiliateAssociations.prospectId, prospectId))!,
  );
  return match ?? null;
}

const NOT_YOURS = () => refuse('not_found', 'That pitch is not one of yours.');

export async function recordAffiliateDecision(
  db: Database,
  input: { userId: string; associationId: string; decision: unknown },
): Promise<{ ok: true; state: MatchState } | MatchRefusal> {
  if (input.decision !== 'accept' && input.decision !== 'pass') return BAD_DECISION();
  const match = await ownMatch(db, input.userId, input.associationId);
  if (!match) return NOT_YOURS();
  if (match.endedAt) return refuse('ended', 'This partnership has ended.');
  await recordDecision(db, 'affiliate', match, input.decision);
  // The Founder's own list (2026-11-19): told when the answer is new or has changed, never for the same one given twice.
  if (match.affiliateDecision !== input.decision) {
    const who = (await affiliateFacts(db, [match.prospectId]).catch(() => null))?.get(match.prospectId)?.handle ?? null;
    await tellFounder(db, {
      campaignId: match.campaignId,
      kind: input.decision === 'accept' ? 'affiliate_accepted' : 'affiliate_passed',
      dedupeKey: `affiliate_answer:${match.associationId}:${input.decision}:${Date.now()}`,
      detail: { who, associationId: match.associationId },
    });
  }
  const after = await ownMatch(db, input.userId, input.associationId);
  return { ok: true, state: stateOf(after ?? match) };
}

/** The affiliate ends a partnership they had accepted. */
export async function endAffiliateMatch(
  db: Database,
  input: { userId: string; associationId: string },
): Promise<{ ok: true } | MatchRefusal> {
  const match = await ownMatch(db, input.userId, input.associationId);
  if (!match) return NOT_YOURS();
  if (match.affiliateDecision !== 'accept') return refuse('not_accepted', 'There is no partnership here to end.');
  if (match.endedAt) return { ok: true };
  const now = new Date();
  await db
    .update(affiliateMatchDecisions)
    .set({ endedAt: now, updatedAt: now })
    .where(eq(affiliateMatchDecisions.associationId, match.associationId));
  return { ok: true };
}

/* ── The affiliate hands in a post ────────────────────────────────────────── */

export async function canUploadMatchPost(db: Database, userId: string, associationId: string) {
  const match = await ownMatch(db, userId, associationId);
  return !!match && stateOf(match) === 'matched';
}

const POST_CHANNELS = new Set(['tiktok', 'instagram', 'youtube', 'x', 'newsletter', 'community', 'course', 'student', 'niche_marketer', 'podcast', 'other']);
const isWebAddress = (value: string): boolean => {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' || url.protocol === 'http:';
  } catch {
    return false;
  }
};

/**
 * A post the affiliate made for one of their partnerships, handed in so Proovd
 * sees it and can check it (§17). It goes in the record the launched Creator's
 * posts already use, so Admin checks it the same way. Unlike that route it does
 * not wait for the link to count clicks: a matched affiliate's link waits on the
 * launch rules, and their posts should be seen as they go up. Handing in the
 * same link again changes nothing.
 */
export async function submitMatchPost(
  db: Database,
  input: { userId: string; associationId: string; url: unknown; channel: unknown; caption?: unknown; description?: unknown; picture?: unknown; pictureCrop?: unknown; pictureCropTile?: unknown; video?: unknown },
  storage?: ObjectStorage,
  web?: WebGet,
): Promise<{ ok: true; post: MatchPost; campaignId: string; alreadyHandedIn: boolean } | MatchRefusal> {
  const match = await ownMatch(db, input.userId, input.associationId);
  if (!match) return NOT_YOURS();
  return handInPost(db, match, input, `user:${input.userId}`, storage, web);
}

/**
 * Admin hands a post in for an affiliate (2026-12-02, the owner: "you should also be able to post for an affiliate
 * from the admin dash"): as the affiliate would, for one of a Founder's partnerships that is on, recorded as Admin's.
 * It is checked as any post is: it waits for Accept or Ask for a change, as theirs do.
 */
export async function adminSubmitMatchPost(
  db: Database,
  input: { adminId: string; campaignId: string; associationId: string; url: unknown; channel: unknown; caption?: unknown; description?: unknown },
  storage?: ObjectStorage,
  web?: WebGet,
): Promise<{ ok: true; post: MatchPost; campaignId: string; alreadyHandedIn: boolean } | MatchRefusal> {
  const NOT_SET = () => refuse('not_found', 'That affiliate is not set for this Founder.', 'Reload the page. Nothing was handed in.');
  if (!isId(input.associationId) || !isId(input.campaignId)) return NOT_SET();
  const [match] = await currentMatchRows(db, and(eq(campaignAffiliateAssociations.id, input.associationId), eq(campaignAffiliateAssociations.campaignId, input.campaignId))!);
  if (!match) return NOT_SET();
  return handInPost(db, match, input, `admin:${input.adminId}`, storage, web);
}

/** A post handed in for one partnership, by its affiliate or by Admin for them (`actor`). */
async function handInPost(
  db: Database,
  match: MatchRow,
  input: { url: unknown; channel: unknown; caption?: unknown; description?: unknown; picture?: unknown; pictureCrop?: unknown; pictureCropTile?: unknown; video?: unknown },
  actor: string,
  storage?: ObjectStorage,
  web?: WebGet,
): Promise<{ ok: true; post: MatchPost; campaignId: string; alreadyHandedIn: boolean } | MatchRefusal> {
  if (stateOf(match) !== 'matched') {
    return refuse('not_matched', 'Posts are handed in once you and the founder have both accepted.', 'Nothing was handed in.');
  }
  const url = text(input.url);
  const upload = url?.startsWith('/api/post-media/');
  if (upload && !await validPostUpload(storage, match.associationId, url)) {
    return refuse('invalid_value', 'The file could not be verified. Choose the original file and try again.', 'Nothing was handed in.');
  }
  if (!url || url.length > 2000 || (!upload && !isWebAddress(url))) {
    return refuse('invalid_value', 'Paste the whole link to your post, starting with https://', 'Nothing was handed in.');
  }
  const channel = typeof input.channel === 'string' && POST_CHANNELS.has(input.channel) ? input.channel : null;
  const words = postWords(input);
  if (!words.ok) return refuse('invalid_value', words.message, 'Nothing was handed in.');
  const crop = framingOf(input.pictureCrop);
  const tileCrop = framingOf(input.pictureCropTile);
  if (crop === false || tileCrop === false) return refuse('invalid_value', 'How the picture is framed could not be read.', 'Nothing was handed in. Frame it again.');
  const picture = await chosenPicture(input.picture, match.associationId, storage, web);
  if (picture === false) {
    return refuse('unreadable', 'That picture could not be read.', 'Nothing was handed in. Choose another picture, or upload one.');
  }
  // What they said of its picture (2026-12-01, 0119): one they chose, or none; said nothing, it is read as before.
  const pictured = picture === undefined ? {} : { still: picture, stillChosen: true };
  // A community's post shown by a video from its page (2026-12-02, 0123): its poster is the picture above. Sent and
  // not one of the kinds a page is read for, nothing is handed in.
  const video = input.video === undefined || input.video === null ? null : pageVideoOf(input.video);
  if (input.video !== undefined && input.video !== null && !video) {
    return refuse('invalid_value', 'That video could not be read.', 'Nothing was handed in. Choose another, or a picture.');
  }
  const byAdmin = actor.startsWith('admin:');

  const [inserted] = await db
    .insert(creatorPostSubmissions)
    .values({
      associationId: match.associationId,
      campaignId: match.campaignId,
      postUrl: url,
      channel,
      caption: words.caption,
      description: words.description,
      ...pictured,
      ...(video ? { chosenVideo: video } : {}),
      ...(crop ? { stillCrop: crop } : {}),
      ...(tileCrop ? { stillCropTile: tileCrop } : {}),
      submittedAt: new Date(),
      submittedBy: actor,
    })
    .onConflictDoNothing({ target: [creatorPostSubmissions.associationId, creatorPostSubmissions.postUrl] })
    .returning();
  if (inserted) {
    await db.insert(auditEvents).values({
      actor,
      targetType: 'campaign_affiliate_association',
      targetId: match.associationId,
      action: 'creator_post.submitted',
      internalReason: byAdmin
        ? 'Post handed in by Admin for a matched affiliate, for Proovd to check as any post is (§17).'
        : 'Post handed in by a matched affiliate, for Proovd to see and check (§17).',
      priorValue: null,
      newValue: { submissionId: inserted.id, postUrl: url },
    });
    // The Founder's own list (2026-11-19): a post is in, and Proovd is checking it.
    const who = (await affiliateFacts(db, [match.prospectId]).catch(() => null))?.get(match.prospectId)?.handle ?? null;
    await tellFounder(db, {
      campaignId: match.campaignId,
      kind: 'post_submitted',
      dedupeKey: `post_submitted:${inserted.id}`,
      detail: { who, associationId: match.associationId },
    });
  }
  const [row] = inserted
    ? [inserted]
    : await db
        .select()
        .from(creatorPostSubmissions)
        .where(and(eq(creatorPostSubmissions.associationId, match.associationId), eq(creatorPostSubmissions.postUrl, url)))
        .limit(1);
  // The same link as a post they took back themselves (2026-11-30): it is theirs again, with what they wrote now,
  // and Proovd checks it again.
  if (!inserted && row?.withdrawnAt) {
    const [back] = await db
      .update(creatorPostSubmissions)
      .set({ withdrawnAt: null, status: 'submitted', channel: channel ?? row.channel, caption: words.caption, description: words.description, ...pictured, chosenVideo: video, stillCrop: crop ?? null, stillCropTile: tileCrop ?? null, updatedAt: new Date() })
      .where(eq(creatorPostSubmissions.id, row.id))
      .returning();
    await db.insert(auditEvents).values({
      actor,
      targetType: 'campaign_affiliate_association',
      targetId: match.associationId,
      action: 'creator_post.handed_in_again',
      internalReason: 'A post the affiliate had taken back was handed in again, for Proovd to check again (§17).',
      priorValue: { status: row.status, withdrawnAt: row.withdrawnAt.toISOString() },
      newValue: { submissionId: row.id, status: 'submitted' },
    });
    return { ok: true, campaignId: match.campaignId, alreadyHandedIn: false, post: postOf(back ?? row) };
  }
  // The same link as a post Admin removed (2026-11-20): answering "handed in" would say it is being checked again,
  // and it is not. Said plainly instead.
  if (!inserted && row?.status === REMOVED) {
    return refuse(
      'removed',
      'Proovd removed this post, so the same link cannot be handed in again.',
      'Nothing was handed in. Hand in a different post, or contact support and a person will check.',
    );
  }
  return {
    ok: true,
    campaignId: match.campaignId,
    alreadyHandedIn: !inserted,
    post: postOf(row!),
  };
}

/**
 * The picture an affiliate chose for a post as they handed it in (2026-12-01, the owner: a newsletter's picture
 * chosen from "all pics on that website", or uploaded "if for some reason you can't read any pic off", else "the
 * placeholder"): one of the page's, held as Proovd holds a still; one they uploaded, by its own address; null for
 * none; undefined where they said nothing, so it is read from the page as any post's is. False: it could not be had.
 */
async function chosenPicture(value: unknown, associationId: string, storage: ObjectStorage | undefined, web: WebGet | undefined): Promise<string | null | undefined | false> {
  if (value === undefined) return undefined;
  if (value === null) return null;
  if (typeof value !== 'string' || value.length > 2000) return false;
  if (value.startsWith('/api/post-media/')) {
    const ref = postUploadRef(value);
    return ref?.type.startsWith('image/') && await validPostUpload(storage, associationId, value) ? value : false;
  }
  if (!isWebAddress(value)) return false;
  return (await holdPagePicture(value, web)) ?? false;
}

/**
 * How a picture is framed, as it was sent: none (undefined or null), one (read), or false where it is not one. A
 * blurred copy is Proovd's to make (`cropMatchPostStill`), never one sent: it is left off.
 */
function framingOf(value: unknown): PictureCrop | null | undefined | false {
  if (value === undefined || value === null) return value;
  const crop = pictureCropOf(value);
  if (!crop) return false;
  const { blur: _sent, ...framed } = crop;
  return framed.backdrop === 'blur' ? { fit: framed.fit, x: framed.x, y: framed.y, zoom: framed.zoom } : framed;
}

/**
 * The picture a post is drawn by, as it is held (2026-12-04): its still, held here or uploaded or at its platform's
 * address, else the picture it was handed in as. Null where it has none, or it cannot be read.
 */
async function postPictureBytes(db: Database, submissionId: string, storage: ObjectStorage | undefined, web: WebGet | undefined): Promise<Buffer | null> {
  if (!isId(submissionId)) return null;
  const [row] = await db.select({ still: creatorPostSubmissions.still, postUrl: creatorPostSubmissions.postUrl })
    .from(creatorPostSubmissions).where(eq(creatorPostSubmissions.id, submissionId)).limit(1);
  if (!row) return null;
  const upload = async (value: string): Promise<Buffer | null> => {
    const ref = postUploadRef(value);
    return ref?.type.startsWith('image/') && storage ? await readPostUpload(storage, ref) : null;
  };
  const held = /^data:image\/[a-z+]+;base64,([A-Za-z0-9+/=]+)$/.exec(row.still ?? '');
  if (held) return Buffer.from(held[1]!, 'base64');
  if (row.still?.startsWith('/api/post-media/')) return upload(row.still);
  if (row.still && isWebAddress(row.still)) {
    const picture = await readSitePicture(row.still, web).catch(() => null);
    return picture?.ok ? picture.bytes : null;
  }
  return row.postUrl.startsWith('/api/post-media/') ? upload(row.postUrl) : null;
}

/**
 * The pictures on a page an affiliate is handing in as a post (2026-12-01): its newsletter's, for them to choose its
 * picture from. Only for one of their own partnerships, and only a public page's: empty where it could not be read.
 */
export async function listMatchPagePictures(
  db: Database,
  input: { userId: string; associationId: string; url: unknown },
  web?: WebGet,
): Promise<{ ok: true; pictures: string[]; videos: PageVideo[] } | MatchRefusal> {
  const match = await ownMatch(db, input.userId, input.associationId);
  if (!match) return NOT_YOURS();
  const url = text(input.url);
  if (!url || url.length > 2000 || !isWebAddress(url)) return refuse('invalid_value', 'Paste the whole link to your post, starting with https://');
  // Its videos too (2026-12-02): a community's post can be shown by one.
  const media = await readPageMedia(url, web);
  return { ok: true, pictures: media.pictures.slice(0, MOST_PAGE_PICTURES), videos: media.videos.slice(0, MOST_PAGE_VIDEOS) };
}

/** As many of a page's pictures as an affiliate is offered. */
const MOST_PAGE_PICTURES = 24;

/** One of those pictures, for the affiliate's browser to draw: only for one of their own partnerships, only a picture. */
export async function matchPagePicture(
  db: Database,
  input: { userId: string; associationId: string; url: unknown },
  web?: WebGet,
): Promise<{ ok: true; type: string; bytes: Buffer } | MatchRefusal> {
  const match = await ownMatch(db, input.userId, input.associationId);
  if (!match) return NOT_YOURS();
  const result = await readSitePicture(input.url, web);
  return result.ok ? result : refuse('unreadable', 'That picture could not be read.');
}

/* ── The affiliate's own words about a post, and taking it back (2026-11-30) ─ */

/** The longest caption and description an affiliate can write about a post. */
export const POST_CAPTION_MAX = 220;
export const POST_DESCRIPTION_MAX = 1500;

/** What they wrote about the post, tidied: each optional, each within its limit. */
function postWords(input: { caption?: unknown; description?: unknown }):
  | { ok: true; caption: string | null; description: string | null }
  | { ok: false; message: string } {
  const read = (value: unknown) => (typeof value === 'string' ? value.replace(/\r\n?/g, '\n').trim() : '');
  const caption = read(input.caption).replace(/\s+/g, ' ');
  const description = read(input.description);
  if ((input.caption !== undefined && input.caption !== null && typeof input.caption !== 'string')
    || (input.description !== undefined && input.description !== null && typeof input.description !== 'string')) {
    return { ok: false, message: 'Write the caption and the description as words.' };
  }
  if (caption.length > POST_CAPTION_MAX) return { ok: false, message: `Keep the caption to ${POST_CAPTION_MAX} characters. Yours is ${caption.length}.` };
  if (description.length > POST_DESCRIPTION_MAX) {
    return { ok: false, message: `Keep the description to ${POST_DESCRIPTION_MAX} characters. Yours is ${description.length}.` };
  }
  return { ok: true, caption: caption || null, description: description || null };
}

/**
 * Where a post can still be changed or taken back by its affiliate: waiting for Proovd, accepted, or sent back for
 * a change. A rejected post is under §17's enforcement review, and one Proovd removed is Proovd's: both stay as
 * they are.
 */
const THEIRS_TO_CHANGE = new Set(['submitted', 'passed', 'correction_needed']);

/** One of the signed-in affiliate's own posts, with the match it is on; a refusal when it isn't theirs to change. */
async function ownPostRow(db: Database, input: { userId: string; associationId: string; postId: string }) {
  const NO_POST = refuse('not_found', 'That post is not one of yours.', 'Reload the page to see your posts. Nothing has changed.');
  if (!isId(input.postId)) return { refusal: NO_POST } as const;
  const match = await ownMatch(db, input.userId, input.associationId);
  if (!match) return { refusal: NOT_YOURS() } as const;
  const [row] = await db
    .select()
    .from(creatorPostSubmissions)
    .where(and(eq(creatorPostSubmissions.id, input.postId), eq(creatorPostSubmissions.associationId, match.associationId)))
    .limit(1);
  if (!row || row.withdrawnAt) return { refusal: NO_POST } as const;
  if (!THEIRS_TO_CHANGE.has(row.status)) {
    return {
      refusal: refuse(
        'not_changeable',
        row.status === REMOVED ? 'Proovd removed this post, so it can’t be changed.' : 'Proovd is reviewing this post, so it can’t be changed or removed now.',
        'Nothing has changed. Contact support and a person will help.',
      ),
    } as const;
  }
  return { match, row } as const;
}

/**
 * An affiliate changes what they wrote about one of their posts, and where it went up (2026-11-30, the owner: "I
 * need to also be able to remove or edit the post"). The post itself, its link or file, is the submission's fact
 * and never changes (0020): a different one is handed in as a new post. Proovd's check of it stands as it is.
 */
export async function editMatchPost(
  db: Database,
  input: { userId: string; associationId: string; postId: string; caption?: unknown; description?: unknown; channel?: unknown; pictureCrop?: unknown; pictureCropTile?: unknown },
): Promise<{ ok: true; post: MatchPost } | MatchRefusal> {
  const found = await ownPostRow(db, input);
  if ('refusal' in found) return found.refusal!;
  const words = postWords(input);
  if (!words.ok) return refuse('invalid_value', words.message);
  // How its picture is framed (2026-12-01): left as it is unless said; null puts it back to the middle.
  const crop = framingOf(input.pictureCrop);
  const tileCrop = framingOf(input.pictureCropTile);
  if (crop === false || tileCrop === false) return refuse('invalid_value', 'How the picture is framed could not be read.', 'Nothing has changed. Frame it again.');
  const channel = typeof input.channel === 'string' && POST_CHANNELS.has(input.channel) ? input.channel : found.row.channel;
  const [row] = await db
    .update(creatorPostSubmissions)
    .set({ caption: words.caption, description: words.description, channel, ...(crop !== undefined ? { stillCrop: crop } : {}), ...(tileCrop !== undefined ? { stillCropTile: tileCrop } : {}), updatedAt: new Date() })
    .where(eq(creatorPostSubmissions.id, found.row.id))
    .returning();
  await db.insert(auditEvents).values({
    actor: `user:${input.userId}`,
    targetType: 'campaign_affiliate_association',
    targetId: found.match.associationId,
    action: 'creator_post.edited',
    internalReason: 'The affiliate changed what they wrote about a post they handed in. The post itself and Proovd’s check of it are unchanged.',
    priorValue: { submissionId: found.row.id, caption: found.row.caption, description: found.row.description, channel: found.row.channel },
    newValue: { submissionId: found.row.id, caption: words.caption, description: words.description, channel },
  });
  return { ok: true, post: postOf(row ?? found.row) };
}

/**
 * An affiliate takes one of their posts back (2026-11-30). A submission is never deleted (0020), so it becomes
 * `removed` (0098), as one Admin removed does, with when they took it back: it stops counting, the Founder no
 * longer sees it, and it is off their own list. Nothing else changes: a link paused for a change stays paused
 * until Proovd accepts a post. Handing the same link in again brings it back to be checked again.
 */
export async function withdrawMatchPost(
  db: Database,
  input: { userId: string; associationId: string; postId: string },
): Promise<{ ok: true } | MatchRefusal> {
  const found = await ownPostRow(db, input);
  if ('refusal' in found) return found.refusal!;
  const now = new Date();
  await db
    .update(creatorPostSubmissions)
    .set({ status: REMOVED, withdrawnAt: now, updatedAt: now })
    .where(and(eq(creatorPostSubmissions.id, found.row.id), isNull(creatorPostSubmissions.withdrawnAt)));
  await db.insert(auditEvents).values({
    actor: `user:${input.userId}`,
    targetType: 'campaign_affiliate_association',
    targetId: found.match.associationId,
    action: 'creator_post.withdrawn',
    internalReason: 'The affiliate took back a post they handed in. It no longer counts and is not shown to the Founder; nothing else changes.',
    priorValue: { submissionId: found.row.id, status: found.row.status },
    newValue: { submissionId: found.row.id, status: REMOVED, withdrawnAt: now.toISOString() },
  });
  return { ok: true };
}

/**
 * Admin changes what is written about a post (2026-12-02, the owner: "you should be able to edit this from the admin
 * dash"): its caption and its description, as its affiliate can, within the same limits. The post itself and Proovd's
 * check of it stay as they are. Not a post that was removed. In the audit trail with what it said before.
 */
export async function adminEditPostWords(
  db: Database,
  deps: { audit: AuditWriter },
  input: { submissionId: string; caption: unknown; description: unknown; actor: string },
): Promise<{ ok: true; post: MatchPost } | MatchRefusal> {
  const NO_POST = () => refuse('not_found', 'There is no post at that address.', 'Reload the affiliate to see the posts they handed in. Nothing has changed.');
  if (!isId(input.submissionId)) return NO_POST();
  const [row] = await db.select().from(creatorPostSubmissions).where(eq(creatorPostSubmissions.id, input.submissionId)).limit(1);
  if (!row) return NO_POST();
  if (row.status === REMOVED) return refuse('not_changeable', 'This post was removed, so what it says can’t be changed.', 'Nothing has changed.');
  const words = postWords(input);
  if (!words.ok) return refuse('invalid_value', words.message, 'Nothing has changed.');
  const [saved] = await db
    .update(creatorPostSubmissions)
    .set({ caption: words.caption, description: words.description, updatedAt: new Date() })
    .where(eq(creatorPostSubmissions.id, row.id))
    .returning();
  await deps.audit({
    action: 'creator_post.words_edited_by_admin',
    targetType: 'campaign_affiliate_association',
    targetId: row.associationId,
    internalReason: 'Admin changed what is written about a post: its caption and description. The post itself and Proovd’s check of it are unchanged.',
    priorValue: { submissionId: row.id, caption: row.caption, description: row.description },
    newValue: { submissionId: row.id, caption: words.caption, description: words.description },
    actorId: input.actor.replace(/^admin:/, '') || null,
  });
  return { ok: true, post: postOf(saved ?? row) };
}

/** The partnership a post that is still drawn somewhere belongs to: for Admin's upload of a new file for it. */
export async function postAssociationOf(db: Database, submissionId: string): Promise<string | null> {
  if (!isId(submissionId)) return null;
  const [row] = await db.select({ associationId: creatorPostSubmissions.associationId, status: creatorPostSubmissions.status })
    .from(creatorPostSubmissions).where(eq(creatorPostSubmissions.id, submissionId)).limit(1);
  return row && row.status !== REMOVED ? row.associationId : null;
}

/**
 * Admin replaces a post's picture (2026-12-03, the owner: "admin should be able to edit these and replace the image
 * itself"), with a picture Admin uploaded for it (`src`, one of its partnership's post files). It is the picture every
 * card of the post draws, held as a still is, as a picture its affiliate chose would be. What the post was handed in
 * as never changes (§17: the database refuses it), so a file stays the file they handed in and a link its link; a
 * video still plays, with the new picture as its cover. Any framing of the picture before goes. Its check and what is
 * written about it stay as they are. Not a post that was removed. In the audit trail with what it was.
 */
export async function adminReplacePostMedia(
  db: Database,
  deps: { audit: AuditWriter },
  storage: ObjectStorage | undefined,
  input: { submissionId: string; src: unknown; actor: string },
): Promise<{ ok: true; post: MatchPost } | MatchRefusal> {
  const NO_POST = () => refuse('not_found', 'There is no post at that address.', 'Reload the affiliate to see the posts they handed in. Nothing has changed.');
  if (!isId(input.submissionId)) return NO_POST();
  const [row] = await db.select().from(creatorPostSubmissions).where(eq(creatorPostSubmissions.id, input.submissionId)).limit(1);
  if (!row) return NO_POST();
  if (row.status === REMOVED) return refuse('not_changeable', 'This post was removed, so its picture can’t be changed.', 'Nothing has changed.');
  const ref = postUploadRef(input.src);
  if (!ref || !await validPostUpload(storage, row.associationId, input.src)) {
    return refuse('invalid_value', 'The file could not be verified. Choose the original file and try again.', 'Nothing has changed.');
  }
  if (!ref.type.startsWith('image/')) return refuse('invalid_value', 'Choose a picture for this post: a PNG, JPEG, WebP or GIF.', 'Nothing has changed.');
  const bytes = storage ? await readPostUpload(storage, ref) : null;
  const held = bytes ? await heldStillOf(bytes) : null;
  if (!held) return refuse('unreadable', 'That picture could not be read.', 'Nothing has changed. Choose another picture.');
  const [saved] = await db.update(creatorPostSubmissions)
    .set({ still: held, stillChosen: true, stillX: null, stillCrop: null, stillCropTile: null, updatedAt: new Date() })
    .where(eq(creatorPostSubmissions.id, row.id))
    .returning();
  await deps.audit({
    action: 'creator_post.picture_replaced_by_admin',
    targetType: 'campaign_affiliate_association',
    targetId: row.associationId,
    internalReason: 'Admin replaced the picture a post is drawn by. What it was handed in as, what is written about it and Proovd’s check of it are unchanged.',
    // The picture itself is not copied into the trail: whether one was held before, and the file the new one came from.
    priorValue: { submissionId: row.id, hadStill: row.still !== null, stillChosen: row.stillChosen },
    newValue: { submissionId: row.id, stillFrom: input.src },
    actorId: input.actor.replace(/^admin:/, '') || null,
  });
  return { ok: true, post: postOf(saved ?? row) };
}

/* ── Admin decides a post ─────────────────────────────────────────────────── */

/** The longest note Admin can send with "ask for a change". */
export const POST_CHANGE_DETAIL_MAX = 600;

/** How a post that was already decided is described back to Admin. */
const DECIDED_AS: Record<string, string> = {
  passed: 'accepted',
  correction_needed: 'sent back for a change',
  rejected: 'rejected',
  removed: 'accepted and then removed',
};

/**
 * Admin's decision on a post an affiliate handed in, after reading it: accept
 * it, or ask for a change and say what.
 *
 * Both are §17's own check (`verifyPost`), so everything that follows a check
 * follows these. Accept records every one of the seven checks as true, starts
 * the campaign's sim at day 1 if it has not started, and tells the Founder. Ask
 * for a change records what Admin wrote and pauses the affiliate's link, as a
 * correction always has. A post is decided once: a second decision is refused
 * and changes nothing. An accepted post can still be removed
 * (`removeMatchPost`).
 *
 * It answers with the campaign's sim day as it stands after the decision.
 */
export async function decideMatchPost(
  db: Database,
  deps: { audit: AuditWriter },
  input: { submissionId: string; outcome: unknown; detail: unknown; actor: string },
): Promise<{ ok: true; post: MatchPost; campaignId: string; associationId: string; simDay: number | null } | MatchRefusal> {
  if (input.outcome !== 'accept' && input.outcome !== 'ask_for_change') {
    return refuse('invalid_value', 'The decision is to accept the post or to ask for a change.', 'Nothing has changed. Choose one and try again.');
  }
  let detail: string | undefined;
  if (input.outcome === 'ask_for_change') {
    const written = typeof input.detail === 'string' ? input.detail.trim() : '';
    if (!written) {
      return refuse('invalid_value', 'Say what needs to change. The affiliate is sent what you write.', 'Nothing has changed. Write the change and try again.');
    }
    if (written.length > POST_CHANGE_DETAIL_MAX) {
      return refuse(
        'invalid_value',
        `Keep what needs to change to ${POST_CHANGE_DETAIL_MAX} characters or fewer. Yours is ${written.length}.`,
        'Nothing has changed. Shorten it and try again.',
      );
    }
    detail = written;
  }
  const NO_POST = () => refuse('not_found', 'There is no post at that address.', 'Reload the affiliate to see the posts they handed in. Nothing has changed.');
  if (!isId(input.submissionId)) return NO_POST();

  const result = await verifyPost(db, deps, {
    submissionId: input.submissionId,
    outcome: input.outcome === 'accept' ? 'passed' : 'correction_needed',
    // Accepting is passing all seven of §17's checks. Asking for a change records
    // none of them: the reason is what Admin wrote, not a ticked list.
    checklist: input.outcome === 'accept' ? Object.fromEntries(FIRST_POST_CHECK_KEYS.map((key) => [key, true])) : {},
    correctionDetail: detail,
    actor: input.actor,
  });

  if (result.status === 'not_found') return NO_POST();
  if (result.status === 'already_verified') {
    return refuse(
      'already_decided',
      `This post has already been decided: it was ${DECIDED_AS[result.submission.status] ?? 'decided'}.`,
      'Reload the affiliate to see where it stands. Nothing has changed.',
    );
  }
  if (result.status !== 'verified') {
    // Unreachable from here: an accept sends every check as true. Refused by name all the same.
    return refuse('invalid_value', 'The post could not be accepted, because not every check was recorded.', 'Nothing has changed. Try again.');
  }

  const row = result.submission;
  return {
    ok: true,
    campaignId: row.campaignId,
    associationId: row.associationId,
    simDay: await readSimDay(db, row.campaignId),
    post: postOf(row),
  };
}

/* ── Admin removes an accepted post (2026-11-20) ──────────────────────────── */

/** Why a post that is not accepted cannot be removed, by where it stands. */
const NOT_REMOVABLE: Record<string, string> = {
  submitted: 'This post has not been checked yet, so there is nothing accepted to remove.',
  correction_needed: 'This post was sent back for a change and was never accepted, so there is nothing to remove.',
  rejected: 'This post was rejected and was never accepted, so there is nothing to remove.',
};

/**
 * Admin removes a post it had accepted (the owner: "I need to be able to
 * remove posts from admin after accepting them").
 *
 * The post becomes `removed` (`removeAcceptedPost`, beside §17's check). From
 * then the Founder's dashboard does not list it, nothing counts it as an
 * accepted post, and the affiliate's own list says Proovd removed it. Who
 * removed it and when are on the post and in the audit trail. Nothing is asked
 * of Admin but the confirmation, so there is no reason to keep.
 *
 * Only an accepted post can be removed. One that was already removed is
 * answered as that, and nothing changes.
 *
 * The campaign's sim day is left where it is, also when this was its only
 * accepted post: the day moves only when Admin moves it. It answers with that
 * day, as a decision does.
 */
export async function removeMatchPost(
  db: Database,
  deps: { audit: AuditWriter },
  input: { submissionId: string; actor: string },
): Promise<{ ok: true; post: MatchPost; campaignId: string; associationId: string; simDay: number | null } | MatchRefusal> {
  const NO_POST = () => refuse('not_found', 'There is no post at that address.', 'Reload the affiliate to see the posts they handed in. Nothing has changed.');
  if (!isId(input.submissionId)) return NO_POST();

  const result = await removeAcceptedPost(db, deps, { submissionId: input.submissionId, actor: input.actor });
  if (result.status === 'not_found') return NO_POST();
  if (result.status === 'not_accepted') {
    return result.submission.status === REMOVED
      ? refuse('already_removed', 'This post has already been removed.', 'Reload the affiliate to see where it stands. Nothing has changed.')
      : refuse(
          'not_accepted',
          NOT_REMOVABLE[result.submission.status] ?? 'Only an accepted post can be removed.',
          'Nothing has changed.',
        );
  }

  const row = result.submission;
  return {
    ok: true,
    campaignId: row.campaignId,
    associationId: row.associationId,
    simDay: await readSimDay(db, row.campaignId),
    post: postOf(row),
  };
}

/* ── Admin moves an accepted post's picture (2026-11-20) ──────────────────── */

/**
 * Admin slides an accepted post's picture left or right, for the Founder's dashboard to draw it from there (the
 * owner: "sometimes it doesn't get the face so I wanna move it left or right"). `position` is how far across the
 * picture the frame looks, a whole number from 0 (its left edge) to 100 (its right), or null to put it back on the
 * centre.
 *
 * Only an accepted post's, since only those are drawn, and only where there is a picture. The move is in the audit
 * trail with where it was and where it went (`setPostStillPosition`). It answers with where the frame now looks.
 */
export async function moveMatchPostStill(
  db: Database,
  deps: { audit: AuditWriter },
  input: { submissionId: string; position: unknown; actor: string },
): Promise<{ ok: true; stillX: number | null } | MatchRefusal> {
  if (input.position !== null && !isStillPosition(input.position)) {
    return refuse(
      'invalid_value',
      'Where the picture sits is a whole number from 0, its left edge, to 100, its right edge, or nothing at all for the centre.',
      'Nothing has changed. Slide it again.',
    );
  }
  const result = await setPostStillPosition(db, deps, { submissionId: input.submissionId, position: input.position, actor: input.actor });
  if (result.status === 'not_found') {
    return refuse('not_found', 'There is no post at that address.', 'Reload the affiliate to see the posts they handed in. Nothing has changed.');
  }
  if (result.status === 'not_accepted') {
    return refuse(
      'not_accepted',
      'Only an accepted post is shown on a dashboard, so only an accepted post’s picture can be moved.',
      'Reload the affiliate to see where this post stands. Nothing has changed.',
    );
  }
  if (result.status === 'no_picture') {
    return refuse('no_picture', 'This post has no picture to move.', 'Nothing has changed.');
  }
  return { ok: true, stillX: result.position };
}

/**
 * Admin frames a post's picture (2026-12-01, the owner: "add the pic cropping editor to the affiliate and admin side
 * of all pics uploaded"), accepted or not yet: `setPostStillCrop`. Null puts it back to the middle.
 */
export async function cropMatchPostStill(
  db: Database,
  deps: { audit: AuditWriter },
  input: { submissionId: string; crop: unknown; actor: string; layout?: unknown },
  storage?: ObjectStorage,
  web?: WebGet,
): Promise<{ ok: true; layout: PictureLayout; crop: PictureCrop | null } | MatchRefusal> {
  if (input.layout !== undefined && input.layout !== 'live' && input.layout !== 'tile') {
    return refuse('invalid_value', 'Say which of the dashboard’s two places the framing is for: live or tile.', 'Nothing has changed.');
  }
  const layout: PictureLayout = input.layout === 'tile' ? 'tile' : 'live';
  const read = input.crop === null ? null : framingOf(input.crop);
  if (input.crop !== null && !read) {
    return refuse('invalid_value', 'How the picture is framed could not be read.', 'Nothing has changed. Frame it again.');
  }
  let crop: PictureCrop | null = read || null;
  // Shown whole on a soft blurred copy of itself (2026-12-04): Proovd makes the copy, from the picture it holds.
  if (crop && crop.fit === 'contain' && pictureCropOf(input.crop)?.backdrop === 'blur') {
    const bytes = await postPictureBytes(db, input.submissionId, storage, web);
    const blur = bytes ? await softBlurOf(bytes) : null;
    if (!blur) {
      return refuse('unreadable', 'The picture could not be read to blur it.', 'Nothing has changed. Choose a colour around it instead, or try again.');
    }
    crop = { ...crop, backdrop: 'blur', blur };
  }
  const result = await setPostStillCrop(db, deps, { submissionId: input.submissionId, crop, actor: input.actor, layout });
  if (result.status === 'not_found') {
    return refuse('not_found', 'There is no post at that address.', 'Reload the affiliate to see the posts they handed in. Nothing has changed.');
  }
  if (result.status === 'no_picture') return refuse('no_picture', 'This post has no picture to frame.', 'Nothing has changed.');
  return { ok: true, layout, crop: result.crop };
}

/** A campaign visual or logo an affiliate may load: one of their own matches' campaigns, stored and not removed. */
export async function affiliateAsset(
  db: Database,
  input: { userId: string; associationId: string; assetId: string },
): Promise<{ storageKey: string; contentType: string } | null> {
  if (!isId(input.assetId) || !isId(input.associationId)) return null;
  const match = await ownMatch(db, input.userId, input.associationId);
  if (match?.kitRevokedAt) return null;
  const campaignId = match?.campaignId ?? await formalPitchAssetCampaign(db, input.associationId, input.userId);
  if (!campaignId) return null;
  const [asset] = await db
    .select({ storageKey: campaignAssets.storageKey, contentType: campaignAssets.contentType })
    .from(campaignAssets)
    .where(
      and(
        eq(campaignAssets.id, input.assetId),
        eq(campaignAssets.campaignId, campaignId),
        eq(campaignAssets.state, 'stored'),
        isNull(campaignAssets.removedAt),
        // The page a matched creator sees plays the interview's recording too (2026-11-16).
        isNotNull(campaignAssets.approvedAt),
        inArray(campaignAssets.purpose, ['visual', 'workflow_shot', 'logo', 'interview_audio']),
      ),
    )
    .limit(1);
  return asset ?? null;
}
