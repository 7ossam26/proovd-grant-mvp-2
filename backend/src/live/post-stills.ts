/**
 * A post's still (2026-11-20): the picture its platform shows for it.
 *
 * The Founder's homepage draws each post Proovd has accepted, and the owner
 * asked for the post's own picture there: "it should show the posts thumbnail
 * from the video not the creators profile pic". Proovd holds a post as its
 * address and nothing else, so its still is read from the platform, with the
 * same reader the affiliate showcase uses for a pasted video (`resolveVideo`):
 * YouTube's is an address on its own picture host, TikTok's and Spotify's are
 * fetched and held as a small data URL, because their addresses are signed and
 * stop working after a while.
 *
 * ── A post that is not one video (2026-11-20) ───────────────────────────────
 * Not every post handed in is a video's address. The owner's own campaign had
 * two that drew as empty frames ("why do these have no content"): a YouTube
 * channel's address, and a page on a blog. So where the address is no single
 * video, or is one that gives no picture:
 *  · a channel's own address shows its newest video's picture, read the way
 *    Admin lists a channel's videos (`lookupChannel`);
 *  · a page on the web shows the picture the page chose to be shown by (its
 *    `og:image`), else one of the first pictures on it, fetched through the
 *    guarded reader every public page goes through (`public-web.ts`) and held
 *    as a data URL.
 * Never the maker's profile picture: a post with nothing to show keeps none.
 *
 * ── A post that is writing (2026-11-20) ─────────────────────────────────────
 * A page on the web is usually a blog post, and the owner asked that it be
 * shown as one: "the blog should show a readable scrollable blog format", as
 * an affiliate's blog posts are shown to a Founder before a match. So such a
 * post's writing is read too, once, with the reader Admin's showcase uses
 * (`readPost`), and kept beside the still as `article`: only words. The list
 * a homepage reads every few seconds carries its title and how long it takes
 * to read; the words themselves are fetched when the Founder opens it.
 *
 * ── Read once, and kept ──────────────────────────────────────────────────────
 * It is read when Admin accepts the post, and for a post accepted before this
 * existed, the next time its campaign's posts are listed. Either way it is
 * read apart from the request that asked: a platform that is slow or down
 * never holds up a decision or a page. One that could not be read is asked for
 * again after a while, not on every listing.
 *
 * ── Never part of the §17 record ────────────────────────────────────────────
 * The still is a picture for a dashboard. Nothing about a post's verification,
 * a link or any money reads it, and the submission's own facts (who, what
 * address, when) stay immutable by their trigger; these two columns are not
 * among them.
 *
 * ── Where the frame looks across it (2026-11-20, 0100) ──────────────────────
 * A dashboard draws a still in a tall frame, cut around the picture's centre,
 * and a wide picture (YouTube's) often loses the person in it that way. So
 * Admin can slide a post's picture left or right (`setPostStillPosition`):
 * one number, 0 the picture's left edge to 100 its right, none meaning the
 * centre. The Founder's list carries it, and Admin's own lists carry the still
 * and the number so Admin sees the frame they are moving.
 */

import { and, eq, isNull, lt, notLike, or, sql } from 'drizzle-orm';
import type { Database } from '../db/client.js';
import type { AuditWriter } from '../auth/audit.js';
import { creatorPostSubmissions } from '../db/schema/launch.js';
import { lookupChannel, readChannelAddress, readSite, readSitePicture, resolveVideo, type PublicFetch } from '../affiliates/showcase.js';
import { PAGE_MAX, readArticle, readPost, textOf, type ReadPost } from '../affiliates/blog.js';
import { webGet, type WebGet } from '../affiliates/public-web.js';
import { readingMinutes, type PostBlock } from '../affiliates/showcase-shape.js';

/**
 * How large a still Proovd holds may be, as a data URL: about 750 KB of picture. It is kept in its own column and
 * served as the picture it is, never sent inside a list, so it has more room than a showcase's (200 KB), which
 * TikTok's own covers are often a little over.
 */
export const POST_STILL_MAX = 1_000_000;
/** How long a post whose still could not be read waits before it is asked for again. */
export const POST_STILL_ASK_AGAIN_MS = 30 * 60_000;
/** As many posts as one listing sets off reading for. */
const MOST_AT_ONCE = 6;
/** The posts being read just now, so two listings a moment apart do not both ask the platform. */
const reading = new Set<string>();

/**
 * How stills are read: the platforms' stand-in where a caller has one (a
 * test), or the server's own fetch; and the same for a page on the web. Null,
 * where a route is given it, means no still is ever read there: the test
 * harness, which must not reach the network.
 */
export type PostStills = { fetch?: PublicFetch | undefined; web?: WebGet | undefined } | null;

/** As many of a page's pictures as are tried: the one it chose to be shown by, then its first few. */
const PAGE_PICTURES_TRIED = 3;

/** The picture a page on the web shows itself by, held as a data URL; null where it has none Proovd can hold. */
async function readPagePicture(postUrl: string, web: WebGet): Promise<string | null> {
  const page = await web(postUrl, { maxBytes: PAGE_MAX });
  if (!page || (page.type !== null && !page.type.includes('html'))) return null;
  const html = textOf(page);
  const addresses = [...new Set([readArticle(html, page.url).cover, ...readSite(html, page.url).pictures].filter((address): address is string => Boolean(address)))];
  for (const address of addresses.slice(0, PAGE_PICTURES_TRIED)) {
    const picture = await readSitePicture(address, web);
    // A still is held as a PNG, JPEG or WebP (`readKeptStill`): a page's animation is passed over.
    if (!picture.ok || picture.type === 'image/gif') continue;
    const held = `data:${picture.type};base64,${picture.bytes.toString('base64')}`;
    if (held.length <= POST_STILL_MAX) return held;
  }
  return null;
}

/**
 * The still for a post's address, or null where there is none to be had (or nothing answered): a video's own
 * picture, a channel's newest video's, or a web page's.
 */
export async function readPostStill(postUrl: string, fetcher?: PublicFetch, web: WebGet = webGet): Promise<string | null> {
  const found = await resolveVideo(postUrl, fetcher, POST_STILL_MAX);
  if (found.ok && found.video.thumbnail) return found.video.thumbnail;
  const channel = readChannelAddress(postUrl);
  if (!channel) return null;
  if (channel.platform === 'other') return readPagePicture(postUrl, web);
  const looked = await lookupChannel(postUrl, fetcher, web);
  return 'videos' in looked ? looked.videos.find((video) => video.thumbnail)?.thumbnail ?? null : null;
}

/* ── A post that is writing ───────────────────────────────────────────────── */

/** A post's writing as Proovd keeps it for a Founder to read: only words. */
export interface KeptArticle {
  title: string;
  /** The name of the blog or site it is on. */
  site: string | null;
  publishedAt: string | null;
  body: PostBlock[];
  /** It ran on past what is kept: the rest is at its own address. */
  cut: boolean;
}

/** What a list of posts says of one that is writing: enough for its card, never the words themselves. */
export interface ArticleSummary {
  title: string;
  site: string | null;
  publishedAt: string | null;
  /** How long it takes to read, in minutes. */
  minutes: number;
}

/** A menu's entry is a few words; a list item in a post is usually a sentence. */
const MENU_ITEM_MAX = 40;
/** As many short list items in a row, at a page's head or foot, as make a menu. */
const MENU_RUN = 3;
/** Fewer words than this is not something to open and read. */
const LEAST_WORDS_TO_READ = 12;

const plainOf = (text: string): string => text.normalize('NFKC').toLowerCase().replace(/\s+/g, ' ').trim();
const isItem = (block: PostBlock): boolean => block.kind === 'bullet' || block.kind === 'number';

/**
 * A read page, made fit to read. Where a page names no place for its writing, the reader takes the page as a whole,
 * and its menus come with it: the same list of links before the writing and again after it, and the title said
 * twice. Those go: the title's own repeats, any list item the page says more than once, and a run of short list
 * items at its head or its foot. What is left is kept if there is something to read in it.
 */
export function tidyArticle(post: Pick<ReadPost, 'title' | 'site' | 'publishedAt' | 'body' | 'cut'>): KeptArticle | null {
  const title = plainOf(post.title);
  const said = new Map<string, number>();
  for (const block of post.body) if (isItem(block)) said.set(plainOf(block.text), (said.get(plainOf(block.text)) ?? 0) + 1);
  let body = post.body.filter((block) => plainOf(block.text) !== title);
  // The runs at the head and the foot go first, whole: a footer's menu often shares only some of the header's entries,
  // and taking the shared ones out before measuring would leave the rest standing, too few to be seen as a menu.
  const menu = (block: PostBlock | undefined): boolean => Boolean(block) && isItem(block!) && block!.text.length <= MENU_ITEM_MAX;
  const head = body.findIndex((block) => !menu(block));
  if (head === -1) return null;
  if (head >= MENU_RUN) body = body.slice(head);
  let foot = body.length;
  while (foot > 0 && menu(body[foot - 1])) foot -= 1;
  if (body.length - foot >= MENU_RUN) body = body.slice(0, foot);
  body = body.filter((block) => !(isItem(block) && (said.get(plainOf(block.text)) ?? 0) > 1));
  const words = body.reduce((sum, block) => sum + (block.kind === 'heading' ? 0 : block.text.match(/\S+/g)?.length ?? 0), 0);
  if (words < LEAST_WORDS_TO_READ) return null;
  return { title: post.title, site: post.site, publishedAt: post.publishedAt, body, cut: post.cut };
}

/** The writing at a post's address, or null: only a page on the web has any (never a video, an episode or a channel). */
export async function readPostArticle(postUrl: string, web: WebGet = webGet): Promise<KeptArticle | null> {
  const channel = readChannelAddress(postUrl);
  if (!channel || channel.platform !== 'other') return null;
  const found = await readPost(postUrl, null, web);
  return found.ok ? tidyArticle(found.post) : null;
}

/** An article as it was kept, or null where what is held is not one. */
function keptArticle(held: unknown): KeptArticle | null {
  const value = held as Partial<KeptArticle> | null;
  if (!value || typeof value !== 'object' || typeof value.title !== 'string' || !Array.isArray(value.body)) return null;
  return {
    title: value.title,
    site: typeof value.site === 'string' ? value.site : null,
    publishedAt: typeof value.publishedAt === 'string' ? value.publishedAt : null,
    body: value.body.filter((block): block is PostBlock => Boolean(block) && typeof (block as PostBlock).text === 'string' && typeof (block as PostBlock).kind === 'string'),
    cut: value.cut === true,
  };
}

/** What a list says of a kept article; null where none is kept. */
export function articleSummary(held: unknown): ArticleSummary | null {
  const article = keptArticle(held);
  return article ? { title: article.title, site: article.site, publishedAt: article.publishedAt, minutes: readingMinutes(article.body) } : null;
}

/**
 * Reads what one post is still missing and keeps it: its still, and its writing where it has any. Says what still
 * it now has: the one already held, the one just read, or null.
 */
export async function keepPostStill(db: Database, submissionId: string, fetcher?: PublicFetch, web?: WebGet): Promise<string | null> {
  if (reading.has(submissionId)) return null;
  reading.add(submissionId);
  try {
    const [row] = await db
      .select({ postUrl: creatorPostSubmissions.postUrl, still: creatorPostSubmissions.still, articleCheckedAt: creatorPostSubmissions.articleCheckedAt })
      .from(creatorPostSubmissions)
      .where(eq(creatorPostSubmissions.id, submissionId))
      .limit(1);
    if (!row || row.postUrl.startsWith('/api/post-media/')) return null;
    const now = new Date();
    const still = row.still ?? (await readPostStill(row.postUrl, fetcher, web));
    const set: Partial<typeof creatorPostSubmissions.$inferInsert> = {};
    if (!row.still) Object.assign(set, { ...(still ? { still } : {}), stillCheckedAt: now });
    // Its writing is looked for once, whatever was found.
    if (!row.articleCheckedAt) Object.assign(set, { article: await readPostArticle(row.postUrl, web), articleCheckedAt: now });
    if (Object.keys(set).length > 0) await db.update(creatorPostSubmissions).set(set).where(eq(creatorPostSubmissions.id, submissionId));
    return still;
  } finally {
    reading.delete(submissionId);
  }
}

/**
 * Reads what a campaign's accepted posts are still missing: a still never
 * asked for, or one that could not be read long enough ago, and writing that
 * has not been looked for. Says how many posts it left with a still.
 */
export async function keepMissingStills(db: Database, campaignId: string, fetcher?: PublicFetch, now: Date = new Date(), web?: WebGet): Promise<number> {
  const due = await db
    .select({ id: creatorPostSubmissions.id })
    .from(creatorPostSubmissions)
    .where(
      and(
        eq(creatorPostSubmissions.campaignId, campaignId),
        eq(creatorPostSubmissions.status, 'passed'),
        notLike(creatorPostSubmissions.postUrl, '/api/post-media/%'),
        or(
          and(
            isNull(creatorPostSubmissions.still),
            or(isNull(creatorPostSubmissions.stillCheckedAt), lt(creatorPostSubmissions.stillCheckedAt, new Date(now.getTime() - POST_STILL_ASK_AGAIN_MS))),
          ),
          isNull(creatorPostSubmissions.articleCheckedAt),
        ),
      ),
    )
    .limit(MOST_AT_ONCE);
  let kept = 0;
  for (const row of due) {
    if (await keepPostStill(db, row.id, fetcher, web)) kept += 1;
  }
  return kept;
}

/** A post's writing, with where the post is, for one of this campaign's posts; null where none is kept. */
export async function readKeptArticle(db: Database, input: { campaignId: string; submissionId: string }): Promise<(KeptArticle & { url: string }) | null> {
  if (!ID.test(input.submissionId)) return null;
  const [row] = await db
    .select({ article: creatorPostSubmissions.article, postUrl: creatorPostSubmissions.postUrl })
    .from(creatorPostSubmissions)
    .where(and(eq(creatorPostSubmissions.id, input.submissionId), eq(creatorPostSubmissions.campaignId, input.campaignId), eq(creatorPostSubmissions.status, 'passed')))
    .limit(1);
  const article = keptArticle(row?.article);
  return article && row ? { ...article, url: row.postUrl } : null;
}

/** Where a Founder's page loads a post's still from: its platform's own address, or this campaign's route for one Proovd holds. */
export function postStillAddress(campaignId: string, submissionId: string, still: string | null | undefined): string | null {
  if (!still) return null;
  if (!still.startsWith('data:')) return still;
  return `/api/founder/campaigns/${encodeURIComponent(campaignId)}/home/posts/${encodeURIComponent(submissionId)}/still`;
}

const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const HELD = /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=]+)$/;

/** A still Proovd holds, as the picture it is: one of this campaign's posts', or null. */
export async function readKeptStill(db: Database, input: { campaignId: string; submissionId: string }): Promise<{ type: string; bytes: Buffer } | null> {
  if (!ID.test(input.submissionId)) return null;
  const [row] = await db
    .select({ still: creatorPostSubmissions.still })
    .from(creatorPostSubmissions)
    // Only an accepted post's: one Admin has since removed (0098) is no longer the Founder's to be shown.
    .where(and(eq(creatorPostSubmissions.id, input.submissionId), eq(creatorPostSubmissions.campaignId, input.campaignId), eq(creatorPostSubmissions.status, 'passed')))
    .limit(1);
  const held = HELD.exec(row?.still ?? '');
  return held ? { type: held[1]!, bytes: Buffer.from(held[2]!, 'base64') } : null;
}

/* ── Admin sees the still, and moves where the frame looks (2026-11-20) ───── */

/**
 * A post's still as a list needs it: its address on its platform, or only the mark that Proovd holds the picture.
 * Never the picture itself, which a list has no use for and which can be most of a megabyte.
 */
export const stillForList = sql<string | null>`case when ${creatorPostSubmissions.still} like 'data:%' then 'data:' else ${creatorPostSubmissions.still} end`;

/** Where Admin's panel loads a post's still from: its platform's own address, or Admin's own route for one Proovd holds. */
export function adminPostStillAddress(submissionId: string, still: string | null | undefined): string | null {
  if (!still) return null;
  if (!still.startsWith('data:')) return still;
  return `/api/admin/post-submissions/${encodeURIComponent(submissionId)}/still`;
}

/** A still Proovd holds, for Admin's panel: an accepted post's, whichever campaign it is on; or null. */
export async function readKeptStillForAdmin(db: Database, submissionId: string): Promise<{ type: string; bytes: Buffer } | null> {
  if (!ID.test(submissionId)) return null;
  const [row] = await db
    .select({ still: creatorPostSubmissions.still })
    .from(creatorPostSubmissions)
    .where(and(eq(creatorPostSubmissions.id, submissionId), eq(creatorPostSubmissions.status, 'passed')))
    .limit(1);
  const held = HELD.exec(row?.still ?? '');
  return held ? { type: held[1]!, bytes: Buffer.from(held[2]!, 'base64') } : null;
}

/**
 * A place a still's frame can look: a whole number from 0 (the picture's left edge) to 100 (its right), and a
 * number, never text that looks like one. No setting at all (null) is the centre.
 */
export function isStillPosition(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 100;
}

export type MoveStillOutcome =
  | { status: 'moved'; position: number | null; previous: number | null }
  /** Already there: nothing was written and nothing recorded. */
  | { status: 'unchanged'; position: number | null }
  | { status: 'not_found' }
  /** Only an accepted post is drawn on a dashboard, so only its picture is moved. */
  | { status: 'not_accepted'; current: string }
  | { status: 'no_picture' };

/**
 * Admin slides an accepted post's picture left or right (the owner: "sometimes it doesn't get the face so I wanna
 * move it left or right"): `position` is how far across the picture the dashboard's frame looks, or null to put it
 * back on the centre.
 *
 * The move is written to `audit_events` (`creator_post.still_moved`) with where it was and where it went, in the
 * same transaction. Asking for where it already is changes nothing and records nothing. Like the still, the position
 * is a dashboard's and no part of the §17 record: nothing about the post's check, a link or any money reads it.
 */
export async function setPostStillPosition(
  db: Database,
  deps: { audit: AuditWriter },
  input: { submissionId: string; position: number | null; actor: string },
): Promise<MoveStillOutcome> {
  if (!ID.test(input.submissionId)) return { status: 'not_found' };
  return db.transaction(async (tx): Promise<MoveStillOutcome> => {
    const [row] = await tx
      .select({
        id: creatorPostSubmissions.id,
        associationId: creatorPostSubmissions.associationId,
        status: creatorPostSubmissions.status,
        still: creatorPostSubmissions.still,
        stillX: creatorPostSubmissions.stillX,
      })
      .from(creatorPostSubmissions)
      .where(eq(creatorPostSubmissions.id, input.submissionId))
      .for('update')
      .limit(1);
    if (!row) return { status: 'not_found' };
    if (row.status !== 'passed') return { status: 'not_accepted', current: row.status };
    if (!row.still) return { status: 'no_picture' };
    if (row.stillX === input.position) return { status: 'unchanged', position: input.position };

    await tx
      .update(creatorPostSubmissions)
      .set({ stillX: input.position, updatedAt: new Date() })
      .where(eq(creatorPostSubmissions.id, row.id));
    await deps.audit(
      {
        action: 'creator_post.still_moved',
        targetType: 'campaign_affiliate_association',
        targetId: row.associationId,
        internalReason:
          'Admin moved where the dashboard’s frame looks across this post’s picture (0 its left edge, 100 its right, none its centre). ' +
          'Only how the picture is drawn changes: nothing about the post’s check, the affiliate, a link or any money reads it.',
        priorValue: { stillX: row.stillX },
        newValue: { submissionId: row.id, stillX: input.position },
        actorId: input.actor.replace(/^admin:|^user:/, '') || null,
      },
      tx,
    );
    return { status: 'moved', position: input.position, previous: row.stillX };
  });
}
