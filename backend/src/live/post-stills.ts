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

import { and, eq, inArray, isNull, lt, ne, notLike, or, sql } from 'drizzle-orm';
import sharp from 'sharp';
import type { Database } from '../db/client.js';
import type { AuditWriter } from '../auth/audit.js';
import { creatorPostSubmissions } from '../db/schema/launch.js';
import { lookupChannel, readChannelAddress, readKeptEpisode, readKeptXPost, readSite, readSitePicture, resolveVideo, type PublicFetch } from '../affiliates/showcase.js';
import { isEpisodeAddress } from '../affiliates/podcast-episode.js';
import { readPageVideos, type PageVideo } from '../affiliates/page-videos.js';
import { xPostAddress, xPostStill } from '../affiliates/x-post.js';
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

/**
 * The addresses of the pictures on a page on the web, the one it chose to be shown by first; empty where the page
 * could not be read or has none. What an affiliate chooses their newsletter's picture from (2026-12-01).
 */
export async function readPagePictures(postUrl: string, web: WebGet = webGet): Promise<string[]> {
  const page = await web(postUrl, { maxBytes: PAGE_MAX });
  if (!page || (page.type !== null && !page.type.includes('html'))) return [];
  const html = textOf(page);
  const addresses = [readArticle(html, page.url).cover, ...readSite(html, page.url).pictures].filter((address): address is string => Boolean(address));
  // One of each picture, the first address it came by (2026-12-02: a newsletter's page offered the same picture in
  // three sizes, and the affiliate saw it three times).
  const seen = new Set<string>();
  return addresses.filter((address) => {
    const key = pictureKey(address);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/**
 * A page's pictures and its videos, read at once (2026-12-02): a community's page offers both for its post to be
 * shown by. A Vimeo video's still is asked of Vimeo, a few at most; a YouTube video's is YouTube's own.
 */
export async function readPageMedia(postUrl: string, web: WebGet = webGet): Promise<{ pictures: string[]; videos: PageVideo[] }> {
  const page = await web(postUrl, { maxBytes: PAGE_MAX });
  if (!page || (page.type !== null && !page.type.includes('html'))) return { pictures: [], videos: [] };
  const html = textOf(page);
  const addresses = [readArticle(html, page.url).cover, ...readSite(html, page.url).pictures].filter((address): address is string => Boolean(address));
  const seen = new Set<string>();
  const pictures = addresses.filter((address) => {
    const key = pictureKey(address);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  const videos = readPageVideos(html, page.url);
  let asked = 0;
  for (const video of videos) {
    if (video.platform !== 'vimeo' || video.poster || asked >= 3) continue;
    asked += 1;
    const said = await web(`https://vimeo.com/api/oembed.json?url=${encodeURIComponent(video.url)}`, { maxBytes: 50_000 });
    try {
      const thumbnail = said ? (JSON.parse(textOf(said)) as Record<string, unknown>)['thumbnail_url'] : null;
      if (typeof thumbnail === 'string' && /^https:\/\/i\.vimeocdn\.com\//.test(thumbnail)) video.poster = thumbnail;
    } catch { /* shown without its still */ }
  }
  return { pictures, videos };
}

/**
 * One picture however many sizes a page offers it in: its file and the folder it is in, without what asks a picture
 * host for a size (`/cdn-cgi/image/width=600/…`, `photo-300x200.jpg`, Next's `/_next/image?url=…`) or a query.
 */
export function pictureKey(address: string): string {
  try {
    const url = new URL(address);
    const inner = url.pathname.endsWith('/_next/image') ? url.searchParams.get('url') : null;
    if (inner) return pictureKey(new URL(inner, url.origin).toString());
    const path = url.pathname.replace(/\/cdn-cgi\/image\/[^/]+\//, '/').replace(/-\d{2,4}x\d{2,4}(?=\.\w+$)/, '').toLowerCase();
    return path.split('/').filter(Boolean).slice(-2).join('/') || url.toString();
  } catch {
    return address;
  }
}

/** One picture from the web, held as a data URL; null where it is not a PNG, JPEG or WebP Proovd can hold. */
export async function holdPagePicture(address: string, web: WebGet = webGet): Promise<string | null> {
  const picture = await readSitePicture(address, web);
  // A still is held as a PNG, JPEG or WebP (`readKeptStill`): a page's animation is passed over.
  if (!picture.ok || picture.type === 'image/gif') return null;
  const held = `data:${picture.type};base64,${picture.bytes.toString('base64')}`;
  return held.length <= POST_STILL_MAX ? held : null;
}

/**
 * A picture Admin put on a post (2026-12-03), held as a still is: turned the right way up, no wider than any dashboard
 * draws it, as a WebP. A smaller one where that is still too big to hold; null where it cannot be read as a picture.
 */
export async function heldStillOf(bytes: Buffer): Promise<string | null> {
  for (const [width, quality] of [[1600, 84], [1100, 76], [800, 70]] as const) {
    try {
      const webp = await sharp(bytes, { animated: false }).rotate().resize({ width, withoutEnlargement: true }).webp({ quality }).toBuffer();
      const held = `data:image/webp;base64,${webp.toString('base64')}`;
      if (held.length <= POST_STILL_MAX) return held;
    } catch {
      return null;
    }
  }
  return null;
}

/** The picture a page on the web shows itself by, held as a data URL; null where it has none Proovd can hold. */
async function readPagePicture(postUrl: string, web: WebGet): Promise<string | null> {
  for (const address of (await readPagePictures(postUrl, web)).slice(0, PAGE_PICTURES_TRIED)) {
    const held = await holdPagePicture(address, web);
    if (held) return held;
  }
  return null;
}

/* ── How a post's picture is framed (2026-12-01, 0119) ───────────────────── */

/**
 * How a post's picture is framed wherever a dashboard draws it, as the showcase's pictures are (the frontend's
 * `ThumbnailCrop`, restated here: the backend never imports `@proovd/shared`). `cover` fills the frame, from `x` and
 * `y` across and down the picture (0 to 100), at `zoom` percent (100 to 300); `contain` shows it whole.
 */
export interface PictureCrop {
  fit: 'cover' | 'contain';
  x: number;
  y: number;
  zoom: number;
  /**
   * Shown whole, what fills the frame around the picture (2026-12-04, the owner: "for show it whole I wanna decide the
   * background color or make me be able to choose a gradient soft smooth blurred version of the pic"): a colour
   * (`#rrggbb`), or `blur` for a soft blurred copy of the picture (`blur`). None: the frame's own colour.
   */
  backdrop?: string;
  /** The soft blurred copy, made by Proovd from the picture when `backdrop` is `blur` (`softBlurOf`): small, drawn to fill the frame. */
  blur?: string;
}

const BACKDROP_COLOUR = /^#[0-9a-f]{6}$/;
const BLUR_PICTURE = /^data:image\/webp;base64,[A-Za-z0-9+/]+={0,2}$/;
/** The most a blurred copy can be, as a data URL: it is kept with the framing, and every list of posts carries it. */
export const MOST_BLUR_PICTURE = 16_000;
export const MOST_PICTURE_ZOOM = 300;

const wholeIn = (value: unknown, low: number, high: number): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= low && value <= high;

/** A framing as it is sent or kept, or null where it is not one: never part of one taken on trust. */
export function pictureCropOf(value: unknown): PictureCrop | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const crop = value as Record<string, unknown>;
  if ((crop['fit'] !== 'cover' && crop['fit'] !== 'contain') || !wholeIn(crop['x'], 0, 100) || !wholeIn(crop['y'], 0, 100) || !wholeIn(crop['zoom'], 100, MOST_PICTURE_ZOOM)) return null;
  // What is around a picture shown whole (2026-12-04): a colour, or its blurred copy. One that is not either is refused.
  const said = crop['backdrop'];
  const backdrop = typeof said === 'string' ? said.toLowerCase() : said;
  if (backdrop !== undefined && backdrop !== null && backdrop !== 'blur' && !(typeof backdrop === 'string' && BACKDROP_COLOUR.test(backdrop))) return null;
  const around = crop['fit'] === 'contain' && typeof backdrop === 'string' ? backdrop : null;
  const blur = around === 'blur' && typeof crop['blur'] === 'string' && crop['blur'].length <= MOST_BLUR_PICTURE && BLUR_PICTURE.test(crop['blur']) ? crop['blur'] : null;
  return { fit: crop['fit'], x: crop['x'], y: crop['y'], zoom: crop['zoom'], ...(around ? { backdrop: around } : {}), ...(blur ? { blur } : {}) };
}

/**
 * A soft blurred copy of a picture (2026-12-04), for a frame to show around the picture shown whole: made small and
 * blurred here, so a card drawing it big draws it smooth, and small enough to keep with the framing. Null where the
 * picture cannot be read.
 */
export async function softBlurOf(bytes: Buffer): Promise<string | null> {
  // Big enough that a card draws it at little more than its own size, so it looks like the picture itself blurred
  // (2026-12-04, the owner: "the blur is like very low quality": a small copy stretched over a card showed its
  // squares). A smaller one where a busy picture's copy is too big to keep.
  for (const [size, sigma, quality] of [[360, 12, 80], [240, 8, 76]] as const) {
    try {
      const copy = await sharp(bytes, { animated: false })
        .rotate()
        .resize(size, size, { fit: 'inside' })
        .blur(sigma)
        .modulate({ saturation: 1.15 })
        .webp({ quality })
        .toBuffer();
      const blur = `data:image/webp;base64,${copy.toString('base64')}`;
      if (blur.length <= MOST_BLUR_PICTURE) return blur;
    } catch {
      return null;
    }
  }
  return null;
}

/** The two places a dashboard draws a post's picture (2026-12-02): Live Posts' card, and Active posts' smaller frame. */
export type PictureLayout = 'live' | 'tile';

export type CropStillOutcome =
  | { status: 'cropped'; crop: PictureCrop | null }
  | { status: 'unchanged'; crop: PictureCrop | null }
  | { status: 'not_found' }
  | { status: 'no_picture' };

const sameCrop = (a: PictureCrop | null, b: PictureCrop | null): boolean =>
  a === b || (!!a && !!b && a.fit === b.fit && a.x === b.x && a.y === b.y && a.zoom === b.zoom && a.backdrop === b.backdrop && a.blur === b.blur);

/**
 * Admin frames a post's picture (2026-12-01, the owner: "add the pic cropping editor to the affiliate and admin side
 * of all pics uploaded"): a post's still, or the picture it was handed in as, whether or not it is accepted yet. Null
 * puts it back to the middle, filling its frame. Where the frame looks across it (`still_x`, which Admin's slider set
 * before this) follows the framing, so a page that only reads that still draws it near enough the same.
 *
 * Written to `audit_events` (`creator_post.still_cropped`) with what it was and what it is, in the same transaction.
 * The same framing again changes nothing and records nothing. No part of the §17 record.
 */
export async function setPostStillCrop(
  db: Database,
  deps: { audit: AuditWriter },
  input: { submissionId: string; crop: PictureCrop | null; actor: string; layout?: PictureLayout },
): Promise<CropStillOutcome> {
  const layout = input.layout ?? 'live';
  if (!ID.test(input.submissionId)) return { status: 'not_found' };
  return db.transaction(async (tx): Promise<CropStillOutcome> => {
    const [row] = await tx
      .select({
        id: creatorPostSubmissions.id,
        associationId: creatorPostSubmissions.associationId,
        postUrl: creatorPostSubmissions.postUrl,
        still: creatorPostSubmissions.still,
        stillCrop: creatorPostSubmissions.stillCrop,
        stillCropTile: creatorPostSubmissions.stillCropTile,
      })
      .from(creatorPostSubmissions)
      .where(eq(creatorPostSubmissions.id, input.submissionId))
      .for('update')
      .limit(1);
    if (!row) return { status: 'not_found' };
    if (!row.still && !row.postUrl.startsWith('/api/post-media/')) return { status: 'no_picture' };
    const was = pictureCropOf(layout === 'tile' ? row.stillCropTile : row.stillCrop);
    if (sameCrop(was, input.crop)) return { status: 'unchanged', crop: input.crop };
    await tx
      .update(creatorPostSubmissions)
      // Live Posts' framing carries where the frame looks across it (`still_x`) for a page that only reads that.
      .set(layout === 'tile'
        ? { stillCropTile: input.crop, updatedAt: new Date() }
        : { stillCrop: input.crop, stillX: input.crop && input.crop.fit === 'cover' ? input.crop.x : null, updatedAt: new Date() })
      .where(eq(creatorPostSubmissions.id, row.id));
    await deps.audit(
      {
        action: 'creator_post.still_cropped',
        targetType: 'campaign_affiliate_association',
        targetId: row.associationId,
        internalReason:
          'Admin framed this post’s picture as the dashboards draw it. Only how the picture is drawn changes: ' +
          'nothing about the post’s check, the affiliate, a link or any money reads it.',
        priorValue: layout === 'tile' ? { stillCropTile: was } : { stillCrop: was },
        newValue: layout === 'tile' ? { submissionId: row.id, stillCropTile: input.crop } : { submissionId: row.id, stillCrop: input.crop },
        actorId: input.actor.replace(/^admin:|^user:/, '') || null,
      },
      tx,
    );
    return { status: 'cropped', crop: input.crop };
  });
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
  // A post on X is a post, not a page of writing: its page's title is only "Name (@handle) on X" (2026-12-02).
  if (xPostAddress(postUrl)) return null;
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
      .select({
        postUrl: creatorPostSubmissions.postUrl,
        still: creatorPostSubmissions.still,
        stillChosen: creatorPostSubmissions.stillChosen,
        articleCheckedAt: creatorPostSubmissions.articleCheckedAt,
        hasArticle: sql<boolean>`${creatorPostSubmissions.article} is not null`,
        // Kept with its counts (2026-12-02): one kept before they were is read again for them.
        hasXPost: sql<boolean>`coalesce(jsonb_typeof(${creatorPostSubmissions.xPost} -> 'stats') = 'object', false)`,
        xPostCheckedAt: creatorPostSubmissions.xPostCheckedAt,
        hasEpisode: sql<boolean>`${creatorPostSubmissions.episode} is not null`,
        episodeCheckedAt: creatorPostSubmissions.episodeCheckedAt,
      })
      .from(creatorPostSubmissions)
      .where(eq(creatorPostSubmissions.id, submissionId))
      .limit(1);
    if (!row || row.postUrl.startsWith('/api/post-media/')) return null;
    const now = new Date();
    if (xPostAddress(row.postUrl)) return await keepXPost(db, submissionId, row, now, fetcher);
    // A picture its affiliate chose, or chose to go without (2026-12-01, 0119), is never read over from the page.
    const still = row.still ?? (row.stillChosen ? null : await readPostStill(row.postUrl, fetcher, web));
    const set: Partial<typeof creatorPostSubmissions.$inferInsert> = {};
    if (!row.still && !row.stillChosen) Object.assign(set, { ...(still ? { still } : {}), stillCheckedAt: now });
    // Its writing is looked for once, whatever was found.
    if (!row.articleCheckedAt) Object.assign(set, { article: await readPostArticle(row.postUrl, web), articleCheckedAt: now });
    // A podcast episode's title, show, length and sound (2026-12-02), asked for again after a while where none came.
    if (isEpisodeAddress(row.postUrl) && !row.hasEpisode && (!row.episodeCheckedAt || now.getTime() - row.episodeCheckedAt.getTime() >= POST_STILL_ASK_AGAIN_MS)) {
      const episode = await readKeptEpisode(row.postUrl, fetcher);
      Object.assign(set, { episodeCheckedAt: now, ...(episode ? { episode } : {}) });
    }
    if (Object.keys(set).length > 0) await db.update(creatorPostSubmissions).set(set).where(eq(creatorPostSubmissions.id, submissionId));
    return still;
  } finally {
    reading.delete(submissionId);
  }
}

/**
 * A post that went out on X (2026-12-02, the owner: "this is not the X posts format ... a link with a quote tweet should
 * also get the quote tweet in it"): the post itself as X hands it over, with the post it quotes, which its card is drawn
 * from. Its picture is its own attachment, or its quote's, never its page's preview, which is only its author's
 * profile picture. A post on X has no writing to read: one whose page was read as an article before is let go of it.
 * One X will not hand over is asked for again after a while, as a still is.
 */
async function keepXPost(
  db: Database,
  submissionId: string,
  row: { postUrl: string; still: string | null; stillChosen: boolean; articleCheckedAt: Date | null; hasArticle: boolean; hasXPost: boolean; xPostCheckedAt: Date | null },
  now: Date,
  fetcher?: PublicFetch,
): Promise<string | null> {
  const set: Partial<typeof creatorPostSubmissions.$inferInsert> = {};
  if (row.hasArticle) set.article = null;
  if (!row.articleCheckedAt) set.articleCheckedAt = now;
  let still = row.still;
  const due = !row.hasXPost && (!row.xPostCheckedAt || now.getTime() - row.xPostCheckedAt.getTime() >= POST_STILL_ASK_AGAIN_MS);
  if (due) {
    const post = await readKeptXPost(row.postUrl, fetcher);
    Object.assign(set, { xPostCheckedAt: now, ...(post ? { xPost: post } : {}) });
    if (post && !row.stillChosen) still = xPostStill(post);
  }
  // Its still is asked for with the post: a post with no attachment has none, and is not asked again for one.
  if (!row.stillChosen && (due || !row.still)) Object.assign(set, { still, stillCheckedAt: now });
  if (Object.keys(set).length > 0) await db.update(creatorPostSubmissions).set(set).where(eq(creatorPostSubmissions.id, submissionId));
  return still;
}

/** A post's address that is one podcast episode's, on Spotify or Apple, as the database matches it. */
const EPISODE_ADDRESS = '^https://(open\\.spotify\\.com/(intl-[a-z-]+/)?episode/|podcasts\\.apple\\.com/.*[?&]i=[0-9])';

/** A post's address that is a post on X, as the database matches it. */
const X_POST_ADDRESS = '^https?://((www|m|mobile)\\.)?(x|twitter)\\.com/';

/**
 * Reads what a campaign's accepted posts are still missing: a still never
 * asked for, or one that could not be read long enough ago, and writing that
 * has not been looked for. Says how many posts it left with a still.
 *
 * Admin's list asks the same of the posts waiting to be checked too (`statuses`, 2026-12-01, the owner: a
 * newsletter "didn't fetch the heading or title" before it was accepted), so its look at how a post will show on
 * the dashboard has its title and picture before it is accepted.
 */
export async function keepMissingStills(db: Database, campaignId: string, fetcher?: PublicFetch, now: Date = new Date(), web?: WebGet, statuses: readonly string[] = ['passed']): Promise<number> {
  const due = await db
    .select({ id: creatorPostSubmissions.id })
    .from(creatorPostSubmissions)
    .where(
      and(
        eq(creatorPostSubmissions.campaignId, campaignId),
        inArray(creatorPostSubmissions.status, [...statuses] as (typeof creatorPostSubmissions.$inferSelect.status)[]),
        notLike(creatorPostSubmissions.postUrl, '/api/post-media/%'),
        or(
          and(
            isNull(creatorPostSubmissions.still),
            // One whose affiliate chose to go without a picture is never asked for one.
            eq(creatorPostSubmissions.stillChosen, false),
            or(isNull(creatorPostSubmissions.stillCheckedAt), lt(creatorPostSubmissions.stillCheckedAt, new Date(now.getTime() - POST_STILL_ASK_AGAIN_MS))),
          ),
          isNull(creatorPostSubmissions.articleCheckedAt),
          // A podcast episode not yet read (2026-12-02), or one that could not be read a while ago.
          and(
            sql`${creatorPostSubmissions.postUrl} ~* ${EPISODE_ADDRESS}`,
            isNull(creatorPostSubmissions.episode),
            or(isNull(creatorPostSubmissions.episodeCheckedAt), lt(creatorPostSubmissions.episodeCheckedAt, new Date(now.getTime() - POST_STILL_ASK_AGAIN_MS))),
          ),
          // A post on X not yet read as one (2026-12-02), or kept before its counts were, or one X would not hand
          // over a while ago.
          and(
            sql`${creatorPostSubmissions.postUrl} ~* ${X_POST_ADDRESS}`,
            sql`coalesce(jsonb_typeof(${creatorPostSubmissions.xPost} -> 'stats') = 'object', false) = false`,
            or(isNull(creatorPostSubmissions.xPostCheckedAt), lt(creatorPostSubmissions.xPostCheckedAt, new Date(now.getTime() - POST_STILL_ASK_AGAIN_MS))),
          ),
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
  return `/api/founder/campaigns/${encodeURIComponent(campaignId)}/home/posts/${encodeURIComponent(submissionId)}/still${stillVersion(still)}`;
}

/**
 * Which held picture a list's mark stands for (`stillForList`), as its address's query: a browser keeps a still for a
 * day, so one Admin replaced (2026-12-03) is asked for again at an address of its own. Nothing for a picture itself.
 */
const stillVersion = (still: string): string => {
  const mark = /^data:([0-9a-f]{12})$/.exec(still);
  return mark ? `?v=${mark[1]}` : '';
};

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
export const stillForList = sql<string | null>`case when ${creatorPostSubmissions.still} like 'data:%' then 'data:' || left(md5(${creatorPostSubmissions.still}), 12) else ${creatorPostSubmissions.still} end`;

/** Where Admin's panel loads a post's still from: its platform's own address, or Admin's own route for one Proovd holds. */
export function adminPostStillAddress(submissionId: string, still: string | null | undefined): string | null {
  if (!still) return null;
  if (!still.startsWith('data:')) return still;
  return `/api/admin/post-submissions/${encodeURIComponent(submissionId)}/still${stillVersion(still)}`;
}

/**
 * A still Proovd holds, for Admin's panel: a post's, whichever campaign it is on, accepted or waiting to be checked
 * (2026-12-01: a post's still is read as it is handed in, and Admin sees it while checking the post); never a removed
 * one's, which is drawn nowhere; or null.
 */
export async function readKeptStillForAdmin(db: Database, submissionId: string): Promise<{ type: string; bytes: Buffer } | null> {
  if (!ID.test(submissionId)) return null;
  const [row] = await db
    .select({ still: creatorPostSubmissions.still })
    .from(creatorPostSubmissions)
    .where(and(eq(creatorPostSubmissions.id, submissionId), ne(creatorPostSubmissions.status, 'removed')))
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
