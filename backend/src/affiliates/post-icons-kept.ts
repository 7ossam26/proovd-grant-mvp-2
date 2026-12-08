/**
 * A community post's icon (2026-12-03, migration 0125; the owner: "if it is no recognized community this should have
 * the favicon from the community link or the affiliate also it should be black, make sure the algorithm can recognize
 * if its reddit or facebook or twitch or kick and use their logos and their colors").
 *
 * The dashboard draws a community's post with that community's own logo and colour where it knows it (`knownCommunityOf`,
 * the same five the dashboard's cards know). Any other is drawn on black with the community's own icon: the favicon of
 * the post's own link, fetched once in the background and kept on the post; or failing that (a post handed in as a
 * file has no link of its own) the icon kept with its affiliate (`site-icons-kept.ts`), read each time the post is
 * listed (2026-12-04, the owner: "it still shows the chat bubble not the affiliates' website favicon"). Only the
 * post's own favicon is kept on the post, so the affiliate's icon is never copied over before it has been kept.
 * Pages draw what is kept and never ask a site.
 */
import { and, eq, isNull } from 'drizzle-orm';
import type { Database } from '../db/client.js';
import { creatorPostSubmissions } from '../db/schema/launch.js';
import { campaignAffiliateAssociations } from '../db/schema/domain.js';
import { affiliateProspects } from '../db/schema/affiliates.js';
import { channelPlatformOf } from './showcase-shape.js';
import { siteIconsOf, smallIcon } from './site-icons-kept.js';

/** The communities a post's card draws with their own logo and colour, by the address's site. */
const KNOWN: readonly (readonly [string, RegExp])[] = [
  ['discord', /(^|\.)(discord\.(com|gg)|discordapp\.com)$/],
  ['reddit', /(^|\.)(reddit\.com|redd\.it)$/],
  ['facebook', /(^|\.)(facebook\.com|fb\.com|fb\.me|fb\.gg)$/],
  ['twitch', /(^|\.)twitch\.tv$/],
  ['kick', /(^|\.)kick\.com$/],
];
/** Where a post went up, or what its maker is, that makes its card a community's message. */
const COMMUNITY_CHANNELS = new Set(['community', 'community_owner']);
/** Kept where its own link gave none, so the site is not asked again. */
const NONE = '';

const isWebLink = (url: string): boolean => /^https?:\/\//i.test(url);

const hostOf = (url: string): string | null => {
  try {
    return new URL(isWebLink(url) ? url : `https://${url}`).hostname.toLowerCase().replace(/^www\./, '') || null;
  } catch {
    return null;
  }
};

/** Which community a link is, of the five a card draws with their own logo; null for any other. */
export function knownCommunityOf(url: string): string | null {
  const host = hostOf(url);
  return host ? KNOWN.find(([, site]) => site.test(host))?.[0] ?? null : null;
}

/**
 * Whether a post's card is a community's message, as the dashboard decides it (`FounderHome.tsx`'s `roleOf`): where it
 * went up, or where it did not say (or said "somewhere else"), what its maker is.
 */
export function isCommunityPost(post: { channel: string | null }, makerKind: string | null = null): boolean {
  if (post.channel && post.channel !== 'other') return COMMUNITY_CHANNELS.has(post.channel);
  return makerKind !== null && COMMUNITY_CHANNELS.has(makerKind);
}

/** Whether a post's own link is looked at for its favicon: a community's message, on a page of a community no card knows. */
export function wantsPostIcon(post: { url: string; channel: string | null }, makerKind: string | null = null): boolean {
  return isWebLink(post.url) && isCommunityPost(post, makerKind) && knownCommunityOf(post.url) === null;
}

/** A kept icon, as a page may draw it: a picture, or nothing (none found, or not looked for yet). */
export const postIconOf = (value: string | null | undefined): string | null => (value && value.startsWith('data:image/') ? value : null);

/**
 * The icon kept with a post's affiliate that stands for the post's community: the one for the post's own site, else
 * their main link's, else a site of their own's, else any they have.
 */
function affiliateIconOf(postUrl: string, affiliate: { link: string | null; siteIcons: unknown }): string | null {
  const kept = Object.entries(siteIconsOf(affiliate.siteIcons)).filter((entry): entry is [string, string] => typeof entry[1] === 'string');
  if (kept.length === 0) return null;
  const pick = (test: (url: string) => boolean): string | undefined => kept.find(([url]) => test(url))?.[1];
  const host = isWebLink(postUrl) ? hostOf(postUrl) : null;
  const main = affiliate.link ? hostOf(affiliate.link) : null;
  return (host ? pick((url) => hostOf(url) === host) : undefined)
    ?? (affiliate.link ? pick((url) => url === affiliate.link) ?? (main ? pick((url) => hostOf(url) === main) : undefined) : undefined)
    ?? pick((url) => channelPlatformOf(url) === 'website')
    ?? kept[0]![1];
}

/**
 * The icon a post's card is drawn with: for a community's message on a community no card knows, the favicon kept for
 * its own link, else the icon kept with its affiliate. Null for any other post, and where neither is kept.
 */
export function postIconFor(
  post: { url: string; channel: string | null; siteIcon: string | null },
  affiliate: { kind: string | null; link: string | null; siteIcons: unknown },
): string | null {
  if (!isCommunityPost(post, affiliate.kind) || knownCommunityOf(post.url) !== null) return null;
  return postIconOf(post.siteIcon) ?? affiliateIconOf(post.url, affiliate);
}

/**
 * Fetches and keeps one post's own favicon, unless it has been looked for already. Returns what is kept. A post that
 * is not a community's message on a community no card knows, by where it went up or who made it, is left as it is.
 */
export async function keepPostIcon(db: Database, submissionId: string, readIcon: (url: string) => Promise<string | null>): Promise<string | null> {
  const [row] = await db.select({ url: creatorPostSubmissions.postUrl, channel: creatorPostSubmissions.channel, siteIcon: creatorPostSubmissions.siteIcon, makerKind: affiliateProspects.subtype })
    .from(creatorPostSubmissions)
    .leftJoin(campaignAffiliateAssociations, eq(campaignAffiliateAssociations.id, creatorPostSubmissions.associationId))
    .leftJoin(affiliateProspects, eq(affiliateProspects.id, campaignAffiliateAssociations.prospectId))
    .where(eq(creatorPostSubmissions.id, submissionId)).limit(1);
  if (!row) return null;
  if (row.siteIcon !== null) return postIconOf(row.siteIcon);
  if (!wantsPostIcon(row, row.makerKind ?? null)) return null;
  const own = isWebLink(row.url) ? await smallIcon(await readIcon(row.url).catch(() => null)) : null;
  await db.update(creatorPostSubmissions).set({ siteIcon: own ?? NONE })
    .where(and(eq(creatorPostSubmissions.id, submissionId), isNull(creatorPostSubmissions.siteIcon)));
  return own;
}

/**
 * Who keeps them: the matches router, which has the web reader, sets this once (it is null under test, and then
 * nothing is fetched). Pages that list posts ask for the ones not looked for yet.
 */
let keeper: ((submissionIds: readonly string[]) => void) | null = null;
export function setPostIconKeeper(next: ((submissionIds: readonly string[]) => void) | null): void {
  keeper = next;
}

/**
 * Asks for the own favicons of the listed posts that want one and have not been looked for yet; returns at once. A
 * post just handed in comes without who made it (`makerKind` undefined): any link of its that no card knows is asked
 * for, and the keeper decides from its maker.
 */
export function askForPostIcons(posts: readonly { id: string; url: string; channel: string | null; siteIcon: string | null; makerKind?: string | null }[]): void {
  if (!keeper) return;
  const ids = posts.filter((post) => post.siteIcon === null && (post.makerKind === undefined
    ? isWebLink(post.url) && knownCommunityOf(post.url) === null && (isCommunityPost(post) || !post.channel || post.channel === 'other')
    : wantsPostIcon(post, post.makerKind))).map((post) => post.id);
  if (ids.length > 0) keeper(ids);
}
