/**
 * A community post's icon, kept with the post (2026-12-03, migration 0125; the owner: "if it is no recognized community
 * this should have the favicon from the community link or the affiliate also it should be black, make sure the
 * algorithm can recognize if its reddit or facebook or twitch or kick and use their logos and their colors").
 *
 * The dashboard draws a community's post with that community's own logo and colour where it knows it (`knownCommunityOf`,
 * the same five the dashboard's cards know). Any other is drawn on black with the community's own icon: the favicon of
 * the post's link, or failing that the icon kept with its affiliate for a community of theirs (`site-icons-kept.ts`).
 * It is fetched once, in the background, and kept on the post; pages draw what is kept and never ask a site.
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
/** The channels a post goes out on that make its card a community's message. */
const COMMUNITY_CHANNELS = new Set(['community', 'community_owner']);
/** Kept where none was found, so the site is not asked again. */
const NONE = '';

const hostOf = (url: string): string | null => {
  try {
    return new URL(/^https?:\/\//i.test(url) ? url : `https://${url}`).hostname.toLowerCase().replace(/^www\./, '');
  } catch {
    return null;
  }
};

/** Which community a link is, of the five a card draws with their own logo; null for any other. */
export function knownCommunityOf(url: string): string | null {
  const host = hostOf(url);
  return host ? KNOWN.find(([, site]) => site.test(host))?.[0] ?? null : null;
}

/** Whether a post's card is a community's message on a community no card knows, and so is drawn with an icon kept for it. */
export function wantsPostIcon(post: { url: string; channel: string | null }): boolean {
  return post.channel !== null && COMMUNITY_CHANNELS.has(post.channel) && knownCommunityOf(post.url) === null;
}

/** A kept icon, as a page may draw it: a picture, or nothing (none found, or not looked for yet). */
export const postIconOf = (value: string | null | undefined): string | null => (value && value.startsWith('data:image/') ? value : null);

/** The icon kept with the post's affiliate for the same site, else for a link of theirs no platform's own mark stands for. */
async function affiliateIcon(db: Database, associationId: string, postUrl: string): Promise<string | null> {
  const [row] = await db.select({ siteIcons: affiliateProspects.siteIcons })
    .from(campaignAffiliateAssociations)
    .innerJoin(affiliateProspects, eq(affiliateProspects.id, campaignAffiliateAssociations.prospectId))
    .where(eq(campaignAffiliateAssociations.id, associationId))
    .limit(1);
  const kept = Object.entries(siteIconsOf(row?.siteIcons)).filter((entry): entry is [string, string] => typeof entry[1] === 'string');
  const host = hostOf(postUrl);
  // A site of their own reads as 'website'; a platform with its own mark (Discord, say) is not their community's icon.
  return (kept.find(([url]) => hostOf(url) === host) ?? kept.find(([url]) => channelPlatformOf(url) === 'website'))?.[1] ?? null;
}

/** Fetches and keeps one post's icon, unless it has been looked for already. Returns what is kept. */
export async function keepPostIcon(db: Database, submissionId: string, readIcon: (url: string) => Promise<string | null>): Promise<string | null> {
  const [row] = await db.select({ url: creatorPostSubmissions.postUrl, siteIcon: creatorPostSubmissions.siteIcon, associationId: creatorPostSubmissions.associationId })
    .from(creatorPostSubmissions).where(eq(creatorPostSubmissions.id, submissionId)).limit(1);
  if (!row) return null;
  if (row.siteIcon !== null) return postIconOf(row.siteIcon);
  // The link's own site, where the post is a page somewhere (a file handed in has no site of its own).
  const own = /^https?:\/\//i.test(row.url) ? await smallIcon(await readIcon(row.url).catch(() => null)) : null;
  const icon = own ?? await affiliateIcon(db, row.associationId, row.url);
  await db.update(creatorPostSubmissions).set({ siteIcon: icon ?? NONE })
    .where(and(eq(creatorPostSubmissions.id, submissionId), isNull(creatorPostSubmissions.siteIcon)));
  return icon;
}

/**
 * Who keeps them: the matches router, which has the web reader, sets this once (it is null under test, and then
 * nothing is fetched). Pages that list posts ask for the ones not looked for yet.
 */
let keeper: ((submissionIds: readonly string[]) => void) | null = null;
export function setPostIconKeeper(next: ((submissionIds: readonly string[]) => void) | null): void {
  keeper = next;
}

/** Asks for the icons of the listed posts that want one and have not been looked for yet; returns at once. */
export function askForPostIcons(posts: readonly { id: string; url: string; channel: string | null; siteIcon: string | null }[]): void {
  if (!keeper) return;
  const ids = posts.filter((post) => post.siteIcon === null && wantsPostIcon(post)).map((post) => post.id);
  if (ids.length > 0) keeper(ids);
}
