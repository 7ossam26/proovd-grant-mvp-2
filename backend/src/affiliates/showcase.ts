/**
 * What an affiliate has to show a Founder (2026-11-19): up to three of their
 * videos, up to three pictures where there is nothing to link (a university
 * club), and up to four numbers a Founder weighs them by. Admin sets it on the
 * affiliate's record (`affiliate_showcases`, migration 0089); the Founder gets
 * it with each match, as public as the affiliate's handle (§11).
 *
 * ── Reading a channel ──────────────────────────────────────────────────────
 * Admin pastes a channel's address and picks three videos from what Proovd can
 * read there. What each platform lets a server read, with no key and nobody
 * signed in (checked 2026-11-19):
 *
 *  · YouTube   the channel's public feed lists its latest uploads, each with
 *              its title, views, likes and date; its page says its handle,
 *              its name and where its picture is. So its videos are listed,
 *              and the numbers a Founder weighs them by can be worked out.
 *  · TikTok    a channel's own page answers a server with a challenge, and
 *              that is left alone. But the page TikTok serves for EMBEDDING a
 *              creator's profile on other people's sites (`/embed/@name`)
 *              answers plainly, with the creator and their latest ten videos:
 *              each one's words, views and cover, and no likes of its own:
 *              only the creator's likes in all. A video's id starts with the
 *              second it was posted. Its profile picture comes small (100 px).
 *              The large one is only on the creator's real page, which is the
 *              page that answers a server with a challenge; so Admin can paste
 *              that picture's own address from their browser, and it is read
 *              from there (`readPicture`).
 *  · Instagram a channel's page is behind a sign-in. Nothing can be read but
 *              the name in the address.
 *  · Spotify   a podcast's own embed (`/embed/show/…`) holds the show's name
 *              and art and its LATEST episode, and no more: a list of episodes
 *              is only in Spotify's Web API, which needs a developer key. (The
 *              embed also carries a key of its own, made for Spotify's player;
 *              it is not Proovd's to use, and is left alone.) So where Proovd
 *              has a key of its own (`SPOTIFY_CLIENT_ID`, 2026-11-19), a show's
 *              latest 200 episodes are listed from the Web API
 *              (`spotify-api.ts`), and play in Spotify's own player. One
 *              episode's title and art can be read from its own address. It
 *              says nothing of how many listen.
 *  · Apple     Apple's public podcast directory (`itunes.apple.com`, its
 *              search and lookup) lists most shows Spotify has, with their 200
 *              latest episodes, each one's title, date and art, and Apple's own
 *              player for it. So a Spotify show is looked for there by its
 *              name, and taken to be the same show only where its newest
 *              episodes include the one Spotify says is its latest. Its
 *              episodes are then listed from Apple, and play in Apple's player.
 *              That is how a Spotify show is listed with no key, or when
 *              Spotify turns the key down. A show only Spotify has then gets
 *              its latest episode, as before.
 *  · A blog    its feed, and each post as readable text (`blog.ts`). How many
 *              read it is its own to know: only Substack and Medium state it
 *              on the page, and it is read from there where they do.
 *  · X         one post's words and who posted it, from what X hands over
 *              for embedding it (`publish.twitter.com/oembed`), for a
 *              community message. Any other community's message is pasted.
 *  · A website (a club's own page): the pictures on it, for Admin to choose
 *              from. Read through `public-web.ts`, which is where the care
 *              about fetching an address somebody typed lives.
 *
 * So Instagram reels are not listed: Admin pastes the three videos' own
 * addresses instead, and each is read on its own where it can be. TikTok's
 * embed is its own public surface and not a promise: if it stops answering,
 * a TikTok channel falls back to the same.
 *
 * A channel's handle and picture come back with its videos (2026-11-19), for
 * Admin to keep as the affiliate's own or not. Its name for itself is never
 * taken for the affiliate's legal name.
 *
 * ── What the server fetches ────────────────────────────────────────────────
 * Only addresses it builds itself on `www.youtube.com`, `www.tiktok.com`,
 * `open.spotify.com`, `itunes.apple.com` and `publish.twitter.com` (and,
 * with Proovd's own key, `accounts.spotify.com` and `api.spotify.com`),
 * and pictures from the platforms' own picture hosts. A picture's address may
 * be pasted, and is fetched only when it is on one of those hosts, over https:
 * nothing typed here can make the server call anywhere else.
 */

import { eq, inArray } from 'drizzle-orm';
import {
  APPLE_STILL,
  EMPTY_SHOWCASE,
  PICTURE_DATA_URL,
  POST_BLOCK_KINDS,
  SHOWCASE_COMMUNITIES,
  SHOWCASE_LIMITS,
  SPOTIFY_STILL,
  YOUTUBE_STILL,
  channelPlatformOf,
  compactCount,
  readVideoAddress,
  youtubeStill,
  type AffiliateShowcase,
  type PostBlock,
  type ShowcaseChannel,
  type ShowcaseMessage,
  type ShowcasePlatform,
  type ShowcasePost,
  type ShowcaseStat,
  type ShowcaseVideo,
} from './showcase-shape.js';
import { PAGE_MAX, decodeEntities, lookupBlog, textOf as textOfPage, type ListedPost } from './blog.js';
import type { Database } from '../db/client.js';
import { affiliateProspects, affiliateShowcases } from '../db/schema/affiliates.js';
import { auditEvents } from '../db/schema/integrity.js';
import { inspectMedia } from '../storage/media.js';
import type { PanelActor } from '../founders/panel/service.js';
import { refusedTarget, webGet, type WebGet } from './public-web.js';
import type { SpotifyApi } from './spotify-api.js';

type Executor = Pick<Database, 'select' | 'insert' | 'update' | 'delete'>;
export type ShowcaseRefusal = { ok: false; code: string; message: string; next: string };
const refuse = (code: string, message: string, next = 'Nothing has changed.'): ShowcaseRefusal => ({ ok: false, code, message, next });

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const words = (value: unknown, max: number): string | null =>
  typeof value === 'string' && value.trim() ? value.trim().replace(/\s+/g, ' ').slice(0, max) : null;

/* ── What may be stored ───────────────────────────────────────────────────── */

/** A picture the record can hold: a small PNG, JPEG or WebP whose bytes are what it says it is. */
export function isShowcasePicture(value: unknown): value is string {
  if (typeof value !== 'string' || value.length > SHOWCASE_LIMITS.picture) return false;
  const match = PICTURE_DATA_URL.exec(value);
  if (!match) return false;
  const facts = inspectMedia(Buffer.from(match[2]!, 'base64'));
  return facts.detectedType === match[1]!.toLowerCase() && (facts.width ?? 0) > 1 && (facts.height ?? 0) > 1;
}

const isStill = (value: unknown): value is string =>
  typeof value === 'string' && (YOUTUBE_STILL.test(value) || APPLE_STILL.test(value) || SPOTIFY_STILL.test(value) || isShowcasePicture(value));

/** A web address a Founder may open: http(s), and no longer than the record keeps. */
function openable(value: unknown): string | null {
  if (typeof value !== 'string' || value.trim().length > SHOWCASE_LIMITS.url) return null;
  try {
    const url = new URL(value.trim());
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.toString() : null;
  } catch {
    return null;
  }
}

/** A post's readable text as sent, read into pieces Proovd draws as words only; null where it is not that. */
function postBody(value: unknown): { body: PostBlock[]; cut: boolean } | null {
  if (!Array.isArray(value)) return null;
  const body: PostBlock[] = [];
  let total = 0;
  let cut = false;
  for (const entry of value) {
    const sent = entry && typeof entry === 'object' ? (entry as Record<string, unknown>) : {};
    const kind = POST_BLOCK_KINDS.find((known) => known === sent['kind']);
    if (!kind || typeof sent['text'] !== 'string') return null;
    const text = sent['text'].replace(/\r\n?/g, '\n').trim().slice(0, SHOWCASE_LIMITS.blockText);
    if (!text) continue;
    if (body.length >= SHOWCASE_LIMITS.postBlocks || total + text.length > SHOWCASE_LIMITS.postText) {
      cut = true;
      break;
    }
    body.push({ kind, text });
    total += text.length;
  }
  return { body, cut };
}

/**
 * Reads what Admin sent into what the record holds, or says what is wrong with
 * it. A video's platform and plain address are worked out here from the address
 * itself, never taken as sent.
 */
export function parseShowcase(input: unknown): { ok: true; showcase: AffiliateShowcase } | ShowcaseRefusal {
  const body = input && typeof input === 'object' && !Array.isArray(input) ? (input as Record<string, unknown>) : {};
  const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);

  const videos: ShowcaseVideo[] = [];
  for (const entry of list(body['videos'])) {
    const sent = entry && typeof entry === 'object' ? (entry as Record<string, unknown>) : {};
    const address = typeof sent['url'] === 'string' ? readVideoAddress(sent['url']) : null;
    if (!address) return refuse('invalid_value', 'One of the videos is not the address of a video.', 'Paste the address of the video itself, not of the channel.');
    if (videos.some((video) => video.url === address.url)) continue;
    const thumbnail = sent['thumbnail'] === null || sent['thumbnail'] === undefined || sent['thumbnail'] === '' ? null : sent['thumbnail'];
    if (thumbnail !== null && !isStill(thumbnail)) return refuse('invalid_value', 'A video’s cover has to be a PNG, JPEG or WebP picture under 200 KB.', 'Choose another picture for it.');
    videos.push({ url: address.url, platform: address.platform, title: words(sent['title'], SHOWCASE_LIMITS.title), thumbnail });
  }
  if (videos.length > SHOWCASE_LIMITS.videos) return refuse('out_of_range', 'Choose up to three videos.');

  const posts: ShowcasePost[] = [];
  for (const entry of list(body['posts'])) {
    const sent = entry && typeof entry === 'object' ? (entry as Record<string, unknown>) : {};
    const url = openable(sent['url']);
    const title = words(sent['title'], SHOWCASE_LIMITS.title);
    const read = postBody(sent['body']);
    if (!url || !title || !read || read.body.length === 0) {
      return refuse('invalid_value', 'One of the posts could not be kept as it was sent.', 'Take it off and choose it again.');
    }
    if (posts.some((post) => post.url === url)) continue;
    const cover = sent['cover'] === null || sent['cover'] === undefined || sent['cover'] === '' ? null : sent['cover'];
    if (cover !== null && !isShowcasePicture(cover)) return refuse('invalid_value', 'A post’s picture has to be a PNG, JPEG or WebP picture under 200 KB.', 'Take it off and choose it again.');
    const published = typeof sent['publishedAt'] === 'string' && Number.isFinite(Date.parse(sent['publishedAt'])) ? new Date(sent['publishedAt']).toISOString() : null;
    posts.push({ url, title, site: words(sent['site'], SHOWCASE_LIMITS.site), publishedAt: published, cover, body: read.body, cut: sent['cut'] === true || read.cut });
  }
  if (posts.length > SHOWCASE_LIMITS.posts) return refuse('out_of_range', 'Choose up to three posts.');

  const pictures: string[] = [];
  // What is written on each picture, by its place among the pictures as they were sent.
  const captions: string[] = [];
  const written = list(body['captions']);
  for (const [at, entry] of list(body['pictures']).entries()) {
    if (!isShowcasePicture(entry)) return refuse('invalid_value', 'Use PNG, JPEG or WebP pictures under 200 KB each.', 'Choose another picture.');
    if (pictures.includes(entry)) continue;
    pictures.push(entry);
    captions.push(words(written[at], SHOWCASE_LIMITS.caption) ?? '');
  }
  if (pictures.length > SHOWCASE_LIMITS.pictures) return refuse('out_of_range', 'Add up to three pictures.');

  const stats: ShowcaseStat[] = [];
  for (const entry of list(body['stats'])) {
    const sent = entry && typeof entry === 'object' ? (entry as Record<string, unknown>) : {};
    const label = words(sent['label'], SHOWCASE_LIMITS.label);
    const value = words(sent['value'], SHOWCASE_LIMITS.value);
    // A row with nothing in it is a row left empty, not a mistake.
    if (!label && !value) continue;
    if (!label || !value) return refuse('invalid_value', 'Each number needs both what it counts and the number.', 'Fill in the other half, or clear the row.');
    if (!stats.some((stat) => stat.label.toLowerCase() === label.toLowerCase())) stats.push({ label, value });
  }
  if (stats.length > SHOWCASE_LIMITS.stats) return refuse('out_of_range', 'Add up to four numbers.');

  const messages: ShowcaseMessage[] = [];
  for (const entry of list(body['messages'])) {
    const sent = entry && typeof entry === 'object' ? (entry as Record<string, unknown>) : {};
    const community = SHOWCASE_COMMUNITIES.find((known) => known === sent['community']);
    // Its words keep the line breaks they were written with; the space around each line goes.
    const text =
      typeof sent['text'] === 'string'
        ? sent['text'].replace(/\r\n?/g, '\n').split('\n').map((line) => line.trim().replace(/[ \t]+/g, ' ')).join('\n').replace(/\n{3,}/g, '\n\n').trim().slice(0, SHOWCASE_LIMITS.message)
        : '';
    if (!community || !text) return refuse('invalid_value', 'A community message needs where it was posted and its words.', 'Choose the community and paste the message, or take it off.');
    const photo = sent['photo'] === null || sent['photo'] === undefined || sent['photo'] === '' ? null : sent['photo'];
    if (photo !== null && !isShowcasePicture(photo)) return refuse('invalid_value', 'A message’s picture has to be a PNG, JPEG or WebP picture under 200 KB.', 'Choose another picture for it.');
    const linked = typeof sent['url'] === 'string' && sent['url'].trim() !== '';
    const url = linked ? openable(sent['url']) : null;
    if (linked && !url) return refuse('invalid_value', 'A message’s link is not a web address.', 'Check the link, or clear it.');
    if (messages.some((message) => message.community === community && message.text === text)) continue;
    messages.push({ community, text, username: words(sent['username'], SHOWCASE_LIMITS.username), photo, url });
  }
  if (messages.length > SHOWCASE_LIMITS.messages) return refuse('out_of_range', 'Add up to three community messages.');

  const channels: ShowcaseChannel[] = [];
  for (const entry of list(body['channels'])) {
    const sent = entry && typeof entry === 'object' ? (entry as Record<string, unknown>) : {};
    const typed = typeof sent['url'] === 'string' ? sent['url'].trim() : '';
    // A row with nothing in it is a row left empty, not a mistake.
    if (!typed && !words(sent['handle'], 1) && !words(sent['audience'], 1)) continue;
    const url = typed ? openable(/^https?:\/\//i.test(typed) ? typed : `https://${typed}`) : null;
    const platform = url ? channelPlatformOf(url) : null;
    if (!url || !platform) return refuse('invalid_value', 'One of their other platforms is not a web address.', 'Paste the address of their profile there, or clear the row.');
    if (channels.some((channel) => channel.url === url)) continue;
    channels.push({ platform, url, handle: words(sent['handle'], SHOWCASE_LIMITS.username), audience: words(sent['audience'], SHOWCASE_LIMITS.audience) });
  }
  if (channels.length > SHOWCASE_LIMITS.channels) return refuse('out_of_range', 'Add up to four other platforms.');

  return { ok: true, showcase: { videos, posts, messages, pictures, captions, stats, channels } };
}

/** What a stored row holds, read back without trusting its shape. */
function stored(row: { videos: unknown; posts?: unknown; messages?: unknown; pictures: unknown; captions?: unknown; stats: unknown; channels?: unknown } | undefined): AffiliateShowcase {
  if (!row) return EMPTY_SHOWCASE;
  // Trimmed to today's limits first: a row saved when more was allowed keeps what still fits.
  const first = (value: unknown, most: number): unknown[] => (Array.isArray(value) ? value.slice(0, most) : []);
  const parsed = parseShowcase({
    videos: first(row.videos, SHOWCASE_LIMITS.videos),
    posts: first(row.posts, SHOWCASE_LIMITS.posts),
    messages: first(row.messages, SHOWCASE_LIMITS.messages),
    pictures: first(row.pictures, SHOWCASE_LIMITS.pictures),
    captions: first(row.captions, SHOWCASE_LIMITS.pictures),
    stats: first(row.stats, SHOWCASE_LIMITS.stats),
    channels: first(row.channels, SHOWCASE_LIMITS.channels),
  });
  return parsed.ok ? parsed.showcase : EMPTY_SHOWCASE;
}

/* ── Reading and writing the record ───────────────────────────────────────── */

/** Each affiliate's showcase; nobody without one is in the map. */
export async function readShowcases(db: Executor, prospectIds: readonly string[]): Promise<Map<string, AffiliateShowcase>> {
  const out = new Map<string, AffiliateShowcase>();
  const ids = [...new Set(prospectIds)].filter((id) => UUID.test(id));
  if (ids.length === 0) return out;
  const rows = await db.select().from(affiliateShowcases).where(inArray(affiliateShowcases.prospectId, ids));
  for (const row of rows) out.set(row.prospectId, stored(row));
  return out;
}

export const readShowcase = async (db: Executor, prospectId: string): Promise<AffiliateShowcase> =>
  (await readShowcases(db, [prospectId])).get(prospectId) ?? EMPTY_SHOWCASE;

/**
 * Sets what the affiliate has to show, whole: the three lists replace the ones
 * on file. The trail records how many of each and which numbers, never a
 * picture itself.
 */
export async function setAffiliateShowcase(
  db: Database,
  who: PanelActor,
  input: { prospectId: string; showcase: unknown },
): Promise<{ ok: true; showcase: AffiliateShowcase } | ShowcaseRefusal> {
  if (!UUID.test(input.prospectId)) return refuse('not_found', 'There is no affiliate at that address.');
  const parsed = parseShowcase(input.showcase);
  if (!parsed.ok) return parsed;
  const { showcase } = parsed;

  const [prospect] = await db
    .select({ id: affiliateProspects.id })
    .from(affiliateProspects)
    .where(eq(affiliateProspects.id, input.prospectId))
    .limit(1);
  if (!prospect) return refuse('not_found', 'There is no affiliate at that address.');

  const summary = (value: AffiliateShowcase) => ({
    videos: value.videos.map((video) => video.url),
    posts: value.posts.map((post) => post.url),
    // A message is recorded by where it was posted, never by its words.
    messages: value.messages.map((message) => message.community),
    pictures: value.pictures.length,
    captions: (value.captions ?? []).filter(Boolean),
    stats: value.stats.map((stat) => `${stat.label}: ${stat.value}`),
    channels: value.channels.map((channel) => channel.url),
  });
  await db.transaction(async (tx) => {
    const before = await readShowcase(tx, input.prospectId);
    const now = new Date();
    await tx
      .insert(affiliateShowcases)
      .values({ prospectId: input.prospectId, ...showcase, updatedAt: now, updatedBy: who.actor })
      .onConflictDoUpdate({ target: affiliateShowcases.prospectId, set: { ...showcase, updatedAt: now, updatedBy: who.actor } });
    await tx.insert(auditEvents).values({
      actor: who.actor,
      mfaContext: who.mfaContext,
      reauthContext: who.reauthContext,
      targetType: 'affiliate_prospect',
      targetId: input.prospectId,
      action: 'affiliate.showcase_set',
      internalReason: 'Admin set what the affiliate shows a Founder: their videos, posts, messages, pictures, numbers and platforms.',
      priorValue: summary(before),
      newValue: summary(showcase),
    });
  });
  return { ok: true, showcase };
}

/* ── Reading a channel from its address ───────────────────────────────────── */

/** How the server reaches the platforms. Its own so a test can stand in for the network. */
export type PublicFetch = (url: string, init?: { headers?: Record<string, string> }) => Promise<{ ok: boolean; status: number; text: () => Promise<string>; arrayBuffer: () => Promise<ArrayBuffer>; headers: { get: (name: string) => string | null } }>;

const BROWSER = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36';
const WAIT_MS = 8000;

/** A fetch that gives up, and never throws: null is "it did not answer". */
async function reach(fetcher: PublicFetch, url: string, headers: Record<string, string> = {}) {
  try {
    const response = await Promise.race([
      fetcher(url, { headers: { 'user-agent': BROWSER, 'accept-language': 'en', ...headers } }),
      new Promise<null>((resolve) => setTimeout(() => resolve(null), WAIT_MS)),
    ]);
    return response && response.ok ? response : null;
  } catch {
    return null;
  }
}

const defaultFetch: PublicFetch = (url, init) => fetch(url, { ...init, redirect: 'follow' });

/** `&amp;` → `&`, and the rest of what a feed or a page escapes. */
function unescapeXml(value: string): string {
  return value
    .replace(/&#(\d+);/g, (_, code: string) => String.fromCodePoint(Number(code)))
    .replace(/&#x([0-9a-f]+);/gi, (_, code: string) => String.fromCodePoint(Number.parseInt(code, 16)))
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&');
}

/** The platforms' own picture hosts: the only places a picture is ever fetched from. */
const YOUTUBE_PICTURES = /^yt3\.(googleusercontent|ggpht)\.com$/;
const TIKTOK_PICTURES = /(^|\.)(tiktokcdn(-[a-z]+)?\.com|ttwstatic\.com)$/;
const INSTAGRAM_PICTURES = /(^|\.)(cdninstagram\.com|fbcdn\.net)$/;
const SPOTIFY_PICTURES = /(^|\.)(spotifycdn\.com|scdn\.co)$/;
const APPLE_PICTURES = /(^|\.)mzstatic\.com$/;
/** A website's page is read as text to find its pictures in, and no further than this. */
const SITE_PAGE_MAX = 2_000_000;
/** One of its pictures, passed on to Admin's browser to be shrunk there. */
const SITE_PICTURE_MAX = 6_000_000;
/** As many of a page's pictures as are offered. */
const MOST_SITE_PICTURES = 40;
/** A pasted picture is shrunk in Admin's browser before it is kept, so it may arrive larger than one that is kept as it is. */
const PASTED_PICTURE_MAX = 2_000_000;

/**
 * A platform's picture, held as a small data URL: its own address is signed
 * and stops working after a while, and the site only draws pictures it holds.
 * Null for an address anywhere but the platform's own picture hosts, for
 * anything that is not a PNG, JPEG or WebP, and for one too large to hold.
 */
async function pictureFrom(address: unknown, hosts: RegExp, fetcher: PublicFetch, most: number = SHOWCASE_LIMITS.picture): Promise<string | null> {
  if (typeof address !== 'string') return null;
  let url: URL;
  try {
    url = new URL(address);
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' || !hosts.test(url.hostname.toLowerCase())) return null;
  const response = await reach(fetcher, url.toString());
  if (!response) return null;
  const bytes = Buffer.from(await response.arrayBuffer().catch(() => new ArrayBuffer(0)));
  const type = inspectMedia(bytes).detectedType;
  if (type !== 'image/jpeg' && type !== 'image/png' && type !== 'image/webp') return null;
  const picture = `data:${type};base64,${bytes.toString('base64')}`;
  // One kept as it is has to be one the record can hold; a pasted one is shrunk in the browser before it is kept.
  if (most === SHOWCASE_LIMITS.picture) return isShowcasePicture(picture) ? picture : null;
  return picture.length <= most ? picture : null;
}

/**
 * A profile picture read from its own address, which Admin copied in their
 * browser (2026-11-19): the large one a platform shows on a creator's page and
 * gives no server. Only from YouTube's, TikTok's and Instagram's picture hosts.
 * It comes back whole, to be cropped and shrunk in the browser as an uploaded
 * picture is.
 */
export async function readPicture(raw: unknown, fetcher: PublicFetch = defaultFetch): Promise<{ ok: true; picture: string } | ShowcaseRefusal> {
  const typed = typeof raw === 'string' && raw.trim().length <= 2000 ? raw.trim() : '';
  let host = '';
  try {
    const url = new URL(typed);
    host = url.protocol === 'https:' ? url.hostname.toLowerCase() : '';
  } catch {
    host = '';
  }
  const hosts = [YOUTUBE_PICTURES, TIKTOK_PICTURES, INSTAGRAM_PICTURES, APPLE_PICTURES].find((pattern) => pattern.test(host));
  if (!hosts) {
    return refuse('invalid_value', 'That is not the address of a picture on YouTube, TikTok or Instagram.', 'Right-click their profile picture there and copy the image’s address, or upload the picture instead.');
  }
  const picture = await pictureFrom(typed, hosts, fetcher, PASTED_PICTURE_MAX);
  if (!picture) return refuse('unreadable', 'That picture could not be read: its address may have run out.', 'Copy the address again from their page, or upload the picture instead.');
  return { ok: true, picture };
}

/** A channel's address, read: which platform, who it is there, and for YouTube the path its page is at. */
export interface ChannelAddress {
  platform: ShowcasePlatform;
  /** The name in the address, where the platform puts one there: `@veritasium`, `@khaby.lame`. */
  handle: string | null;
  youtubePath: string | null;
  youtubeId: string | null;
  /** A podcast's id on Spotify. */
  spotifyShow?: string;
  /** A podcast's id in Apple's directory. */
  appleShow?: string;
  /** Any other website: the page itself, to read its pictures from. */
  site?: string;
}

/** Instagram's own pages, which are nobody's channel. */
const INSTAGRAM_PAGES = new Set(['p', 'reel', 'reels', 'tv', 'explore', 'stories', 'accounts', 'direct', 'about', 'developer', 'legal']);

export function readChannelAddress(raw: string): ChannelAddress | null {
  let parsed: URL;
  try {
    parsed = new URL(/^https?:\/\//i.test(raw.trim()) ? raw.trim() : `https://${raw.trim()}`);
  } catch {
    return null;
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
  const host = parsed.hostname.toLowerCase().replace(/^(?:www|m)\./, '');
  let parts: string[];
  try {
    parts = parsed.pathname.split('/').filter(Boolean).map((part) => decodeURIComponent(part));
  } catch {
    return null;
  }
  const first = parts[0] ?? '';
  if (host === 'youtu.be') return null;
  if (host === 'youtube.com') {
    if (first === 'channel' && /^UC[\w-]{22}$/.test(parts[1] ?? '')) return { platform: 'youtube', handle: null, youtubePath: `/channel/${parts[1]}`, youtubeId: parts[1]! };
    if (/^@[\w.-]{1,64}$/.test(first)) return { platform: 'youtube', handle: first, youtubePath: `/${first}`, youtubeId: null };
    if ((first === 'c' || first === 'user') && /^[\w.-]{1,64}$/.test(parts[1] ?? '')) return { platform: 'youtube', handle: null, youtubePath: `/${first}/${parts[1]}`, youtubeId: null };
    return null;
  }
  if (host === 'tiktok.com' || host.endsWith('.tiktok.com')) {
    return { platform: 'tiktok', handle: /^@[\w.]{1,32}$/.test(first) ? first : null, youtubePath: null, youtubeId: null };
  }
  if (host === 'instagram.com') {
    return { platform: 'instagram', handle: /^[\w.]{1,30}$/.test(first) && !INSTAGRAM_PAGES.has(first.toLowerCase()) ? `@${first}` : null, youtubePath: null, youtubeId: null };
  }
  if (host === 'open.spotify.com') {
    const at = parts.indexOf('show');
    const id = at >= 0 ? parts[at + 1] : undefined;
    return id && /^[A-Za-z0-9]{22}$/.test(id) ? { platform: 'spotify', handle: null, youtubePath: null, youtubeId: null, spotifyShow: id } : null;
  }
  if (host === 'podcasts.apple.com' || host === 'itunes.apple.com') {
    const at = parts.indexOf('podcast');
    const id = at >= 0 ? parts.slice(at + 1).map((part) => /^id(\d{3,15})$/.exec(part)?.[1]).find((found) => found !== undefined) : undefined;
    return id ? { platform: 'apple', handle: null, youtubePath: null, youtubeId: null, appleShow: id } : null;
  }
  return { platform: 'other', handle: null, youtubePath: null, youtubeId: null, site: parsed.toString() };
}

/** One video on a channel, with what its platform says of it. */
export interface ListedVideo extends ShowcaseVideo {
  views: number | null;
  likes: number | null;
  publishedAt: string | null;
}

/** Who the channel says it is: for Admin to keep as the affiliate's handle and profile picture, or not. */
export interface ChannelProfile {
  /** `@veritasium`: from the channel itself, else from its address. */
  handle: string | null;
  /** The channel's own name for itself. Never taken for the affiliate's legal name. */
  name: string | null;
  /** Its picture, as a small data URL. TikTok only gives a small one. */
  photo: string | null;
}

export interface ChannelLookup {
  platform: ShowcasePlatform;
  /** Whether the channel's videos could be read from its address. */
  listed: boolean;
  /** Its latest videos, newest first; empty when they could not be read. */
  videos: ListedVideo[];
  /** Numbers worked out from those videos, for Admin to keep or change. */
  suggested: ShowcaseStat[];
  /** Its audience as the channel states it (`527M subscribers`), when it does. */
  audience: string | null;
  profile: ChannelProfile;
  /** A website's own pictures, by their addresses, for Admin to choose from; empty for a channel. */
  sitePictures: string[];
  /** A blog's latest posts, for Admin to choose from; empty for anything else. */
  posts: ListedPost[];
  /** The blog's feed, read again to take a chosen post's whole text from. */
  feed: string | null;
  /** Why nothing is listed, or what is missing from what is, and what to do about it. */
  note: string | null;
}

const PASTE = 'Paste the addresses of three of their videos instead.';
const NOT_LISTED: Record<ShowcasePlatform, string> = {
  youtube: `Proovd could not read a YouTube channel at that address. Check it, or paste the addresses of three of their videos instead.`,
  tiktok: `Proovd could not read a TikTok channel at that address. Check it, or paste the addresses of three of their videos instead.`,
  instagram: `Instagram does not let Proovd read a channel’s reels. ${PASTE}`,
  spotify: `Proovd could not read a Spotify show at that address. Check it, or paste the addresses of their episodes instead.`,
  apple: `Proovd could not read an Apple Podcasts show at that address. Check it, or paste the addresses of their episodes instead.`,
  other: `Proovd could not read that page. Upload their pictures instead, or paste the addresses of up to three videos.`,
};

/** The videos in a YouTube channel's feed, newest first. */
export function readYoutubeFeed(xml: string): ListedVideo[] {
  const out: ListedVideo[] = [];
  for (const entry of xml.split('<entry>').slice(1)) {
    const id = /<yt:videoId>([\w-]{11})<\/yt:videoId>/.exec(entry)?.[1];
    if (!id) continue;
    const link = /<link rel="alternate" href="([^"]+)"/.exec(entry)?.[1] ?? '';
    const address = readVideoAddress(unescapeXml(link)) ?? readVideoAddress(`https://www.youtube.com/watch?v=${id}`);
    if (!address) continue;
    const number = (pattern: RegExp) => {
      const found = pattern.exec(entry)?.[1];
      return found === undefined ? null : Number(found);
    };
    const title = /<title>([^<]*)<\/title>/.exec(entry)?.[1];
    out.push({
      url: address.url,
      platform: 'youtube',
      title: title ? unescapeXml(title).slice(0, SHOWCASE_LIMITS.title) : null,
      thumbnail: youtubeStill(id),
      views: number(/<media:statistics views="(\d+)"/),
      likes: number(/<media:starRating count="(\d+)"/),
      publishedAt: /<published>([^<]+)<\/published>/.exec(entry)?.[1] ?? null,
    });
  }
  return out;
}

/** The numbers a Founder weighs a channel by, worked out from its latest videos. Only what the videos support. */
export function suggestStats(videos: readonly ListedVideo[], cadence = 'Posts a week'): ShowcaseStat[] {
  const out: ShowcaseStat[] = [];
  const counted = videos.filter((video) => video.views !== null && video.views > 0);
  if (counted.length > 0) {
    const views = counted.reduce((sum, video) => sum + video.views!, 0);
    out.push({ label: 'Average views', value: compactCount(views / counted.length) });
    const liked = counted.filter((video) => video.likes !== null);
    if (liked.length > 0) {
      const likes = liked.reduce((sum, video) => sum + video.likes!, 0);
      const likedViews = liked.reduce((sum, video) => sum + video.views!, 0);
      out.push({ label: 'Average likes', value: compactCount(likes / liked.length) });
      out.push({ label: 'Engagement rate', value: `${Math.round((likes / likedViews) * 1000) / 10}%` });
    }
  }
  const dates = videos.map((video) => (video.publishedAt ? Date.parse(video.publishedAt) : NaN)).filter((time) => Number.isFinite(time));
  if (dates.length >= 3) {
    const weeks = (Math.max(...dates) - Math.min(...dates)) / (7 * 86_400_000);
    if (weeks > 0) {
      const each = (dates.length - 1) / weeks;
      out.push({ label: cadence, value: each >= 10 ? String(Math.round(each)) : String(Math.round(each * 10) / 10) });
    }
  }
  return out;
}

/** The channel id on a YouTube channel's own page: the page's own, never one it links to. */
export function readYoutubeChannelId(html: string): string | null {
  return (
    /<link rel="canonical" href="https:\/\/www\.youtube\.com\/channel\/(UC[\w-]{22})"/.exec(html)?.[1] ??
    /<meta itemprop="(?:identifier|channelId)" content="(UC[\w-]{22})"/.exec(html)?.[1] ??
    /"externalId":"(UC[\w-]{22})"/.exec(html)?.[1] ??
    null
  );
}

/** `527M subscribers`, as the channel's page states it, when it does. */
export function readYoutubeAudience(html: string): string | null {
  const found =
    /"content":"([\d.,]+\s?[KMB]? subscribers?)"/.exec(html)?.[1] ??
    /"subscriberCountText":\{.{0,300}?"simpleText":"([\d.,]+\s?[KMB]? subscribers?)"/.exec(html)?.[1] ??
    /"simpleText":"([\d.,]+\s?[KMB]? subscribers?)"/.exec(html)?.[1];
  return found ? found.slice(0, 60) : null;
}

/** Who a YouTube channel's own page says it is: its handle, its name, and where its picture is. */
export function readYoutubeProfile(html: string): { handle: string | null; name: string | null; picture: string | null } {
  const handle = /"canonicalBaseUrl":"\/(@[\w.-]{1,64})"/.exec(html)?.[1] ?? /"vanityChannelUrl":"https?:\/\/www\.youtube\.com\/(@[\w.-]{1,64})"/.exec(html)?.[1] ?? null;
  const name = /<meta property="og:title" content="([^"]*)"/.exec(html)?.[1];
  const picture = /<meta property="og:image" content="([^"]+)"/.exec(html)?.[1];
  return {
    handle,
    name: name ? unescapeXml(name).trim().slice(0, 120) || null : null,
    // The same picture, at a size a profile needs: YouTube sizes it by the end of its address.
    picture: picture ? unescapeXml(picture).replace(/=s\d+[^/]*$/, '=s512-c-k-c0x00ffffff-no-rj') : null,
  };
}

/** What TikTok's own embed of a creator's profile holds: who they are and their latest videos. */
export interface TiktokEmbed {
  handle: string | null;
  name: string | null;
  followers: number | null;
  /** Their likes in all, across every video. TikTok's own page sometimes writes a nonsense figure here, which is left out. */
  likes: number | null;
  picture: string | null;
  videos: { id: string; text: string | null; views: number | null; cover: string | null }[];
}

/**
 * Reads the page TikTok serves for embedding a creator's profile on somebody
 * else's site (`/embed/@name`): the creator and their latest ten videos, as
 * TikTok wrote them into the page. Null when the page is not that.
 */
export function readTiktokEmbed(html: string): TiktokEmbed | null {
  const state = /<script id="__FRONTITY_CONNECT_STATE__"[^>]*>([\s\S]*?)<\/script>/.exec(html)?.[1];
  if (!state) return null;
  let node: Record<string, unknown> | undefined;
  try {
    const data = (JSON.parse(state) as { source?: { data?: Record<string, unknown> } }).source?.data ?? {};
    node = Object.values(data).find((value): value is Record<string, unknown> => !!value && typeof value === 'object' && ('videoList' in value || 'userInfo' in value));
  } catch {
    return null;
  }
  if (!node) return null;
  const user = node['userInfo'] && typeof node['userInfo'] === 'object' ? (node['userInfo'] as Record<string, unknown>) : {};
  const string = (value: unknown): string | null => (typeof value === 'string' && value.trim() ? value.trim() : null);
  const count = (value: unknown): number | null => (typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : null);
  const name = string(user['uniqueId']);
  const videos: TiktokEmbed['videos'] = [];
  for (const entry of Array.isArray(node['videoList']) ? node['videoList'] : []) {
    const video = entry && typeof entry === 'object' ? (entry as Record<string, unknown>) : {};
    const id = string(video['id']);
    if (!id || !/^\d{8,25}$/.test(id) || video['privateItem'] === true) continue;
    // The plain cover first: the one beside it is the same picture, twice the size.
    videos.push({ id, text: string(video['desc']), views: count(video['playCount']), cover: string(video['originCoverUrl']) ?? string(video['coverUrl']) });
  }
  return {
    handle: name && /^[\w.]{1,32}$/.test(name) ? `@${name}` : null,
    name: string(user['nickname']),
    followers: count(user['followerCount']),
    likes: count(user['heartCount']),
    picture: string(user['avatarThumbUrl']),
    videos,
  };
}

/** When a TikTok video was posted: its id starts with the second it was made. Null for an id that says no sensible date. */
export function tiktokPostedAt(id: string, now = Date.now()): string | null {
  let seconds: number;
  try {
    seconds = Number(BigInt(id) >> 32n);
  } catch {
    return null;
  }
  const time = seconds * 1000;
  return time > Date.UTC(2016, 0, 1) && time < now + 86_400_000 ? new Date(time).toISOString() : null;
}

/** What Spotify's own embed of a podcast holds: the show, and its latest episode. */
export interface SpotifyEmbed {
  show: string | null;
  episode: { id: string; title: string | null; releasedAt: string | null } | null;
  /** The show's art and the episode's, smallest first, by their addresses. */
  showArt: string[];
  episodeArt: string[];
}

/**
 * Reads the page Spotify serves for embedding a podcast on somebody else's
 * site (`/embed/show/…`): the show's name and art, and its latest episode.
 * Null when the page is not that.
 */
export function readSpotifyEmbed(html: string): SpotifyEmbed | null {
  const raw = /<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/.exec(html)?.[1];
  if (!raw) return null;
  let entity: Record<string, unknown> | undefined;
  try {
    const found = (JSON.parse(raw) as { props?: { pageProps?: { state?: { data?: { entity?: unknown } } } } }).props?.pageProps?.state?.data?.entity;
    entity = found && typeof found === 'object' ? (found as Record<string, unknown>) : undefined;
  } catch {
    return null;
  }
  if (!entity) return null;
  const string = (value: unknown): string | null => (typeof value === 'string' && value.trim() ? value.trim() : null);
  const art = (value: unknown): string[] => {
    const all = (Array.isArray(value) ? value : [])
      .map((entry) => (entry && typeof entry === 'object' ? (entry as Record<string, unknown>) : {}))
      .sort((a, b) => Number(a['maxWidth'] ?? 0) - Number(b['maxWidth'] ?? 0));
    // The thumbnail-sized one is passed over where a larger is named: it is too small to draw.
    const drawable = all.filter((entry) => Number(entry['maxWidth'] ?? 0) >= 200);
    return (drawable.length > 0 ? drawable : all).map((entry) => string(entry['url'])).filter((url): url is string => url !== null);
  };
  const id = string(entity['id']);
  const released = entity['releaseDate'] && typeof entity['releaseDate'] === 'object' ? string((entity['releaseDate'] as Record<string, unknown>)['isoString']) : null;
  const visual = entity['visualIdentity'] && typeof entity['visualIdentity'] === 'object' ? (entity['visualIdentity'] as Record<string, unknown>)['image'] : null;
  const isEpisode = entity['type'] === 'episode' && id !== null && /^[A-Za-z0-9]{22}$/.test(id);
  return {
    // An episode's embed names its show under it; a show's own names itself.
    show: isEpisode ? string(entity['subtitle']) : string(entity['name']) ?? string(entity['title']),
    episode: isEpisode ? { id: id!, title: string(entity['name']) ?? string(entity['title']), releasedAt: released && Number.isFinite(Date.parse(released)) ? new Date(released).toISOString() : null } : null,
    showArt: art(entity['relatedEntityCoverArt']),
    episodeArt: art(visual),
  };
}

/** What a website's page holds for Admin: its name, and the addresses of the pictures on it. */
export function readSite(html: string, base: string): { name: string | null; pictures: string[] } {
  const attribute = (tag: string, name: string): string | null => {
    const found = new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i').exec(tag);
    const value = found ? found[1] ?? found[2] ?? found[3] ?? '' : '';
    return value.trim() ? unescapeXml(value.trim()) : null;
  };
  const pictures: string[] = [];
  const add = (raw: string | null) => {
    if (!raw || pictures.length >= MOST_SITE_PICTURES || /^data:/i.test(raw)) return;
    let url: URL;
    try {
      url = new URL(raw, base);
    } catch {
      return;
    }
    // Not a drawing that can carry script, nor a site's little icon; and nowhere the server would refuse to go.
    if (/\.(svg|ico)$/i.test(url.pathname) || refusedTarget(url.toString()) || url.toString().length > 2000) return;
    if (!pictures.includes(url.toString())) pictures.push(url.toString());
  };
  /** The largest picture a `srcset` names. */
  const largest = (set: string): string | null => {
    const entries = set.split(/,\s+/).map((entry) => entry.trim().split(/\s+/)).filter((entry) => entry[0]);
    entries.sort((a, b) => Number.parseFloat(b[1] ?? '0') - Number.parseFloat(a[1] ?? '0'));
    return entries[0]?.[0] ?? null;
  };

  let name: string | null = null;
  let title: string | null = null;
  for (const tag of html.match(/<meta\b[^>]*>/gi) ?? []) {
    const key = (attribute(tag, 'property') ?? attribute(tag, 'name') ?? '').toLowerCase();
    // The picture a site chose to be shown by comes first.
    if (key === 'og:image' || key === 'og:image:url' || key === 'og:image:secure_url' || key === 'twitter:image' || key === 'twitter:image:src') add(attribute(tag, 'content'));
    if (key === 'og:site_name') name = attribute(tag, 'content');
    if (key === 'og:title') title = attribute(tag, 'content');
  }
  for (const tag of html.match(/<(?:img|source)\b[^>]*>/gi) ?? []) {
    // A picture that says it is tiny is an icon or a tracker.
    const width = Number(attribute(tag, 'width'));
    const height = Number(attribute(tag, 'height'));
    if ((width > 0 && width < 120) || (height > 0 && height < 120)) continue;
    const set = attribute(tag, 'srcset') ?? attribute(tag, 'data-srcset');
    if (set) add(largest(set));
    // A page that loads its pictures late keeps the real address beside a placeholder: each is tried.
    for (const name of ['data-src', 'data-lazy-src', 'src']) add(attribute(tag, name));
  }
  const heading = /<title[^>]*>([^<]*)<\/title>/i.exec(html)?.[1];
  const said = name ?? title ?? (heading ? unescapeXml(heading) : null);
  return { name: said ? said.replace(/\s+/g, ' ').trim().slice(0, 120) || null : null, pictures };
}

/**
 * One of a website's pictures, for Admin's browser to draw and shrink: its
 * bytes, when they are a picture's, and what kind. Never a page, a drawing
 * that can carry script, or anything else, whatever it was sent as.
 */
export async function readSitePicture(raw: unknown, web: WebGet = webGet): Promise<{ ok: true; type: string; bytes: Buffer } | ShowcaseRefusal> {
  const typed = typeof raw === 'string' && raw.trim().length <= 2000 ? raw.trim() : '';
  if (!typed || refusedTarget(typed)) return refuse('invalid_value', 'That is not the address of a picture on a public website.');
  const got = await web(typed, { maxBytes: SITE_PICTURE_MAX });
  const type = got ? inspectMedia(got.bytes).detectedType : null;
  if (!got || (type !== 'image/jpeg' && type !== 'image/png' && type !== 'image/webp' && type !== 'image/gif')) {
    return refuse('unreadable', 'That picture could not be read.', 'Choose another, or upload the picture instead.');
  }
  return { ok: true, type, bytes: got.bytes };
}

/** As many of a channel's videos as are read and offered. */
const MOST_LISTED = 15;

/* ── Apple's public podcast directory ─────────────────────────────────────── */

const APPLE_DIRECTORY = 'https://itunes.apple.com';
/** As many of a show's episodes as Apple's lookup gives: its latest. */
const MOST_EPISODES = 200;

/** A show's name, or an episode's title, as it is compared: case, accents of punctuation and spacing aside. */
const plainName = (text: string | null | undefined): string => (text ?? '').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

/** A show in Apple's directory, with its latest episodes, newest first. */
export interface AppleShow {
  id: string;
  name: string | null;
  /** The address of its art, on Apple's picture host. */
  art: string | null;
  /** How many episodes Apple says it has in all. */
  count: number | null;
  episodes: ListedVideo[];
}

/** What Apple's lookup of a show and its episodes answers, read. Null when it is not that. */
export function readAppleLookup(json: unknown): AppleShow | null {
  const results = json && typeof json === 'object' && Array.isArray((json as Record<string, unknown>)['results']) ? ((json as Record<string, unknown>)['results'] as unknown[]) : [];
  const entries = results.map((entry) => (entry && typeof entry === 'object' ? (entry as Record<string, unknown>) : {}));
  const show = entries.find((entry) => entry['wrapperType'] === 'track' && entry['kind'] === 'podcast');
  if (!show || typeof show['collectionId'] !== 'number') return null;
  const art = (entry: Record<string, unknown>): string | null =>
    [entry['artworkUrl600'], entry['artworkUrl160'], entry['artworkUrl100']].find((value): value is string => typeof value === 'string' && APPLE_STILL.test(value)) ?? null;
  const episodes: ListedVideo[] = [];
  for (const entry of entries) {
    if (entry['wrapperType'] !== 'podcastEpisode' || typeof entry['trackViewUrl'] !== 'string') continue;
    const address = readVideoAddress(entry['trackViewUrl']);
    if (!address || address.platform !== 'apple') continue;
    const released = typeof entry['releaseDate'] === 'string' && Number.isFinite(Date.parse(entry['releaseDate'])) ? new Date(entry['releaseDate']).toISOString() : null;
    episodes.push({ url: address.url, platform: 'apple', title: words(entry['trackName'], SHOWCASE_LIMITS.title), thumbnail: art(entry) ?? art(show), views: null, likes: null, publishedAt: released });
  }
  episodes.sort((a, b) => (b.publishedAt ?? '').localeCompare(a.publishedAt ?? ''));
  return {
    id: String(show['collectionId']),
    name: words(show['collectionName'], SHOWCASE_LIMITS.site),
    art: art(show),
    count: typeof show['trackCount'] === 'number' ? show['trackCount'] : null,
    episodes: episodes.slice(0, MOST_EPISODES),
  };
}

/** A show in Apple's directory by its id, with its latest episodes. */
async function appleShow(id: string, fetcher: PublicFetch): Promise<AppleShow | null> {
  if (!/^\d{3,15}$/.test(id)) return null;
  const response = await reach(fetcher, `${APPLE_DIRECTORY}/lookup?id=${id}&media=podcast&entity=podcastEpisode&limit=${MOST_EPISODES}`);
  try {
    return response ? readAppleLookup(JSON.parse(await response.text())) : null;
  } catch {
    return null;
  }
}

/**
 * The same show in Apple's directory as a show Spotify names: one with exactly
 * its name, and whose newest episodes include the one Spotify says is its
 * latest. Null where none is surely it: a name alone is not enough when two
 * shows share it.
 */
export async function findAppleShow(name: string, latest: string | null, fetcher: PublicFetch): Promise<AppleShow | null> {
  const response = await reach(fetcher, `${APPLE_DIRECTORY}/search?media=podcast&entity=podcast&limit=10&term=${encodeURIComponent(name.slice(0, 120))}`);
  let results: unknown[] = [];
  try {
    const json: unknown = response ? JSON.parse(await response.text()) : null;
    results = json && typeof json === 'object' && Array.isArray((json as Record<string, unknown>)['results']) ? ((json as Record<string, unknown>)['results'] as unknown[]) : [];
  } catch {
    return null;
  }
  const wanted = plainName(name);
  const candidates = results
    .map((entry) => (entry && typeof entry === 'object' ? (entry as Record<string, unknown>) : {}))
    .filter((entry) => typeof entry['collectionId'] === 'number' && plainName(typeof entry['collectionName'] === 'string' ? entry['collectionName'] : '') === wanted)
    .slice(0, 3);
  for (const candidate of candidates) {
    const show = await appleShow(String(candidate['collectionId']), fetcher);
    if (!show) continue;
    const same = latest ? show.episodes.slice(0, 30).some((episode) => plainName(episode.title) === plainName(latest)) : candidates.length === 1;
    if (same) return show;
  }
  return null;
}

/** A podcast's episodes, as they are offered: with how many there are and how often they come. */
function podcastListing(episodes: ListedVideo[], count: number | null): { videos: ListedVideo[]; suggested: ShowcaseStat[] } {
  const suggested: ShowcaseStat[] = [];
  if (count) suggested.push({ label: 'Episodes', value: count.toLocaleString('en-US') });
  suggested.push(...suggestStats(episodes.slice(0, 20), 'Episodes a week'));
  return { videos: episodes, suggested };
}

/**
 * What Proovd can read of a channel from its address. Never throws: a channel
 * that cannot be read says so. `spotify` is Spotify's Web API with Proovd's own
 * key, where it has one; null lists a Spotify show the keyless way.
 */
export async function lookupChannel(
  raw: unknown,
  fetcher: PublicFetch = defaultFetch,
  web: WebGet = webGet,
  spotify: SpotifyApi | null = null,
  now: () => number = Date.now,
): Promise<ChannelLookup | ShowcaseRefusal> {
  const typed = typeof raw === 'string' && raw.trim().length <= SHOWCASE_LIMITS.url ? raw.trim() : null;
  // One video's address on a platform Proovd knows is told apart from a channel's, so Admin knows where it goes.
  const video = typed ? readVideoAddress(typed) : null;
  if (video && video.platform !== 'other') {
    return refuse('invalid_value', video.platform === 'spotify' || video.platform === 'apple' ? 'That is the address of one episode.' : 'That is the address of one video.', 'Paste the address of their channel, or add that one below.');
  }
  const channel = typed ? readChannelAddress(typed) : null;
  if (!channel) {
    return refuse('invalid_value', 'That is not the address of a channel.', 'Paste the address of their channel, like https://youtube.com/@handle.');
  }
  const named: ChannelProfile = { handle: channel.handle, name: null, photo: null };
  const nothing = (note = NOT_LISTED[channel.platform], profile = named, audience: string | null = null): ChannelLookup => ({
    platform: channel.platform, listed: false, videos: [], suggested: [], audience, profile, sitePictures: [], posts: [], feed: null, note,
  });

  if (channel.platform === 'tiktok') {
    if (!channel.handle) return nothing();
    // TikTok's own embed of the profile: the page it serves to be drawn on other people's sites.
    const page = await reach(fetcher, `https://www.tiktok.com/embed/${channel.handle}`);
    const embed = page ? readTiktokEmbed(await page.text().catch(() => '')) : null;
    if (!embed) return nothing();
    const who = embed.handle ?? channel.handle;
    const [photo, ...stills] = await Promise.all([
      pictureFrom(embed.picture, TIKTOK_PICTURES, fetcher),
      ...embed.videos.slice(0, MOST_LISTED).map((entry) => pictureFrom(entry.cover, TIKTOK_PICTURES, fetcher)),
    ]);
    const videos = embed.videos.slice(0, MOST_LISTED).map((entry, at): ListedVideo => ({
      url: `https://www.tiktok.com/${who}/video/${entry.id}`,
      platform: 'tiktok',
      title: words(entry.text, SHOWCASE_LIMITS.title),
      thumbnail: stills[at] ?? null,
      views: entry.views,
      likes: null,
      publishedAt: tiktokPostedAt(entry.id),
    }));
    const profile: ChannelProfile = { handle: who, name: embed.name ? embed.name.slice(0, 120) : null, photo: photo ?? null };
    const audience = embed.followers === null ? null : `${compactCount(embed.followers)} followers`;
    if (videos.length === 0) return nothing(`That TikTok channel shows no public videos. ${PASTE}`, profile, audience);
    // TikTok gives no likes for one video, only the creator's likes in all: that is the number offered.
    const suggested = suggestStats(videos);
    if (embed.likes) suggested.splice(suggested[0]?.label === 'Average views' ? 1 : 0, 0, { label: 'Total likes', value: compactCount(embed.likes) });
    return { platform: 'tiktok', listed: true, videos, suggested, audience, profile, sitePictures: [], posts: [], feed: null, note: null };
  }

  if (channel.platform === 'spotify') {
    if (!channel.spotifyShow) return nothing();
    // With Proovd's own key, Spotify's Web API lists the show's latest episodes itself.
    const asked = spotify ? await spotify.show(channel.spotifyShow) : null;
    if (asked?.ok) {
      const { show } = asked;
      let photo: string | null = null;
      for (const address of show.art) {
        photo = await pictureFrom(address, SPOTIFY_PICTURES, fetcher);
        if (photo) break;
      }
      const episodes = show.episodes.map((episode): ListedVideo => ({
        url: `https://open.spotify.com/episode/${episode.id}`,
        platform: 'spotify',
        title: words(episode.title, SHOWCASE_LIMITS.title),
        thumbnail: episode.art ?? show.still,
        views: null,
        likes: null,
        publishedAt: episode.releasedAt,
      }));
      const profile: ChannelProfile = { handle: null, name: show.name ? show.name.slice(0, 120) : null, photo };
      return { platform: 'spotify', listed: true, ...podcastListing(episodes, show.count), audience: null, profile, sitePictures: [], posts: [], feed: null, note: null };
    }
    // Why Spotify's own list was not used, for Admin: Spotify's answer to the key. With no key, nothing to say.
    const why = asked && !asked.ok ? asked.why : null;
    // Spotify's own embed of the show: the page it serves to be drawn on other people's sites.
    const page = await reach(fetcher, `https://open.spotify.com/embed/show/${channel.spotifyShow}`);
    const embed = page ? readSpotifyEmbed(await page.text().catch(() => '')) : null;
    if (!embed) return nothing();
    // The show's art is their picture; the episode's own art is its still, the show's where it has none.
    const largestFirst = [...embed.showArt].reverse();
    let photo: string | null = null;
    for (const address of largestFirst) {
      photo = await pictureFrom(address, SPOTIFY_PICTURES, fetcher);
      if (photo) break;
    }
    const still = (await pictureFrom(embed.episodeArt[0] ?? embed.showArt[0], SPOTIFY_PICTURES, fetcher)) ?? photo;
    const profile: ChannelProfile = { handle: null, name: embed.show ? embed.show.slice(0, 120) : null, photo };
    // Spotify shows a server only the latest episode: the rest are looked for in Apple's directory, where most shows are too.
    const apple = embed.show ? await findAppleShow(embed.show, embed.episode?.title ?? null, fetcher) : null;
    if (apple && apple.episodes.length > 0) {
      return {
        platform: 'spotify', listed: true, ...podcastListing(apple.episodes, apple.count), audience: null, profile, sitePictures: [], posts: [], feed: null,
        note: why
          ? `These are from Apple Podcasts, where the same show is listed, because ${why}. A Founder hears them in Apple’s player.`
          : `Spotify only shows Proovd a show’s latest episode, so these are from Apple Podcasts, where the same show is listed. A Founder hears them in Apple’s player.`,
      };
    }
    if (!embed.episode) return nothing(`That show has no episode Proovd can read yet. Paste the addresses of their episodes instead.`, profile);
    const videos: ListedVideo[] = [{
      url: `https://open.spotify.com/episode/${embed.episode.id}`,
      platform: 'spotify',
      title: words(embed.episode.title, SHOWCASE_LIMITS.title),
      thumbnail: still,
      views: null,
      likes: null,
      publishedAt: embed.episode.releasedAt,
    }];
    return {
      platform: 'spotify', listed: true, videos, suggested: [], audience: null, profile, sitePictures: [], posts: [], feed: null,
      note: why
        ? `Only the show’s latest episode could be read, because ${why}, and Proovd could not find the same show on Apple Podcasts. For more, paste each episode’s own address below.`
        : 'Spotify only gives a show’s latest episode this way, and Proovd could not find the same show on Apple Podcasts. For more, paste each episode’s own address below.',
    };
  }

  if (channel.platform === 'apple') {
    const show = channel.appleShow ? await appleShow(channel.appleShow, fetcher) : null;
    if (!show) return nothing();
    const photo = await pictureFrom(show.art?.replace(/\/\d+x\d+bb\.(jpg|png|webp)$/, '/600x600bb.$1') ?? null, APPLE_PICTURES, fetcher);
    const profile: ChannelProfile = { handle: null, name: show.name, photo };
    if (show.episodes.length === 0) return nothing('That show has no episodes Proovd can read yet. Paste the addresses of their episodes instead.', profile);
    return { platform: 'apple', listed: true, ...podcastListing(show.episodes, show.count), audience: null, profile, sitePictures: [], posts: [], feed: null, note: null };
  }

  if (channel.platform === 'other') {
    // A website of their own: a blog's posts, from its feed, and the pictures on the page, for Admin to choose from.
    const page = channel.site ? await web(channel.site, { maxBytes: PAGE_MAX }) : null;
    if (!page) return nothing();
    const blog = await lookupBlog(page, web);
    const isPage = page.type === null || page.type.includes('html');
    const site = isPage ? readSite(textOfPage(page), page.url) : { name: null, pictures: [] };
    // A blog's own name for itself in its feed is plainer than the page's title around it.
    const profile: ChannelProfile = { handle: null, name: (blog.posts.length > 0 ? blog.name : null) ?? site.name ?? blog.name, photo: null };
    // How many read it, only where its own page says so.
    const audience = isPage ? readStatedAudience(textOfPage(page), page.url) : null;
    if (blog.posts.length === 0 && site.pictures.length === 0) {
      return nothing('That page shows no posts or pictures Proovd can read. Paste the address of one of their posts, or upload their pictures instead.', profile, audience);
    }
    const dates = blog.posts.map((post) => post.publishedAt);
    const suggested = suggestStats(dates.map((publishedAt) => ({ url: '', platform: 'other' as const, title: null, thumbnail: null, views: null, likes: null, publishedAt })));
    // How many of its posts came out in the seven days before now, where its feed dates them.
    const times = dates.map((date) => (date ? Date.parse(date) : NaN)).filter((time) => Number.isFinite(time));
    if (times.length > 0) {
      const from = now() - 7 * 86_400_000;
      suggested.unshift({ label: 'Posts last week', value: String(times.filter((time) => time >= from && time <= now()).length) });
    }
    return { platform: 'other', listed: false, videos: [], suggested, audience, profile, sitePictures: site.pictures, posts: blog.posts, feed: blog.feed, note: null };
  }

  if (channel.platform !== 'youtube' || !channel.youtubePath) return nothing();

  // The page gives the channel's id (a handle is not one), how many follow it, and who it says it is.
  const page = await reach(fetcher, `https://www.youtube.com${channel.youtubePath}`, { cookie: 'SOCS=CAI; CONSENT=YES+1' });
  const html = page ? await page.text().catch(() => '') : '';
  const id = channel.youtubeId ?? readYoutubeChannelId(html);
  if (!id) return nothing();

  const said = readYoutubeProfile(html);
  const [feed, photo] = await Promise.all([
    reach(fetcher, `https://www.youtube.com/feeds/videos.xml?channel_id=${id}`),
    pictureFrom(said.picture, YOUTUBE_PICTURES, fetcher),
  ]);
  const profile: ChannelProfile = { handle: said.handle ?? channel.handle, name: said.name, photo };
  const audience = readYoutubeAudience(html);
  const videos = feed ? readYoutubeFeed(await feed.text().catch(() => '')).slice(0, MOST_LISTED) : [];
  if (videos.length === 0) return nothing(feed ? `That channel has no public videos yet. ${PASTE}` : undefined, profile, audience);
  return { platform: 'youtube', listed: true, videos, suggested: suggestStats(videos), audience, profile, sitePictures: [], posts: [], feed: null, note: null };
}

/* ── A post on X, read from its address ───────────────────────────────────── */

/**
 * A post on X, read from its address (2026-11-19), for a community message:
 * its words and who posted it, from what X hands over for embedding a post on
 * other people's sites (`publish.twitter.com/oembed`), which answers a server
 * plainly, with no key and nobody signed in. It gives no picture of them. Only
 * an address built here is called: the post's own plain one, handed to X.
 */
export async function readXPost(raw: unknown, fetcher: PublicFetch = defaultFetch): Promise<{ ok: true; message: ShowcaseMessage } | ShowcaseRefusal> {
  const typed = typeof raw === 'string' && raw.trim().length <= SHOWCASE_LIMITS.url ? raw.trim() : '';
  let parsed: URL | null = null;
  try {
    parsed = typed ? new URL(/^https?:\/\//i.test(typed) ? typed : `https://${typed}`) : null;
  } catch {
    parsed = null;
  }
  const host = parsed?.hostname.toLowerCase().replace(/^(?:www|mobile|m)\./, '') ?? '';
  const found = parsed && (host === 'x.com' || host === 'twitter.com') ? /^\/([A-Za-z0-9_]{1,15})\/status(?:es)?\/(\d{1,25})(?:\/|$)/.exec(parsed.pathname) : null;
  if (!found) return refuse('invalid_value', 'That is not the address of a post on X.', 'Paste the post’s own link, like https://x.com/name/status/123, or paste its words instead.');
  const url = `https://x.com/${found[1]}/status/${found[2]}`;
  const response = await reach(fetcher, `https://publish.twitter.com/oembed?omit_script=1&dnt=true&url=${encodeURIComponent(url)}`);
  let said: Record<string, unknown> = {};
  try {
    const json: unknown = response ? JSON.parse(await response.text()) : null;
    said = json && typeof json === 'object' ? (json as Record<string, unknown>) : {};
  } catch {
    said = {};
  }
  // Its words are the first paragraph of what X hands over; none of its markup is kept.
  const paragraph = typeof said['html'] === 'string' ? /<p\b[^>]*>([\s\S]*?)<\/p>/i.exec(said['html'])?.[1] : undefined;
  const text =
    paragraph === undefined
      ? ''
      : decodeEntities(paragraph.replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]*>/g, '')).split('\n').map((line) => line.trim()).join('\n').trim().slice(0, SHOWCASE_LIMITS.message);
  if (!text) return refuse('unreadable', 'X did not hand that post over: it may be private, or gone.', 'Paste its words and the name it was posted under instead.');
  const author = typeof said['author_url'] === 'string' ? /\/([A-Za-z0-9_]{1,15})\/?$/.exec(said['author_url'])?.[1] : undefined;
  return { ok: true, message: { community: 'x', text, username: `@${author ?? found[1]}`, photo: null, url } };
}

/**
 * How many read a blog, where its own page says so (2026-11-19). Substack
 * states a publication's subscribers ("Over 466,000 subscribers") unless its
 * writer hid them, and Medium a writer's followers. Nobody else's page says,
 * and nothing is worked out for them: a blog's readers are its own to know.
 */
export function readStatedAudience(html: string, address: string): string | null {
  let host = '';
  try {
    host = new URL(address).hostname.toLowerCase();
  } catch {
    return null;
  }
  if (host === 'medium.com' || host.endsWith('.medium.com')) {
    const followers = />\s*(\d[\d.,]*\s?[KkMm]?)\s+followers\s*</.exec(html)?.[1];
    return followers ? `${followers.replace(/\s/g, '').toUpperCase()} followers` : null;
  }
  if (/substackcdn\.com/.test(html)) {
    const count = Number((/(?:>|-->)\s*Over (\d[\d,]{2,14}) subscribers\s*</.exec(html)?.[1] ?? '').replace(/,/g, ''));
    return Number.isFinite(count) && count > 0 ? `${compactCount(count)} subscribers` : null;
  }
  return null;
}

/* ── Reading one video from its address ───────────────────────────────────── */

/**
 * One video Admin pasted the address of: its plain address, and its title and still where its platform gives them.
 *
 * `most` is how large a still that is held as a data URL may be, in characters. A showcase holds its pictures in
 * its own record, so by default it is what that record takes. A reader that keeps the still somewhere roomier (an
 * accepted post's, `live/post-stills.ts`) says so: TikTok's own covers are often a little over a showcase's limit.
 */
export async function resolveVideo(raw: unknown, fetcher: PublicFetch = defaultFetch, most: number = SHOWCASE_LIMITS.picture): Promise<{ ok: true; video: ShowcaseVideo; playable: boolean } | ShowcaseRefusal> {
  const address = typeof raw === 'string' && raw.trim().length <= SHOWCASE_LIMITS.url ? readVideoAddress(raw) : null;
  if (!address) return refuse('invalid_value', 'That is not the address of a video.', 'Paste the address of the video itself, not of the channel.');
  const video: ShowcaseVideo = { url: address.url, platform: address.platform, title: null, thumbnail: null };
  const facts = async (url: string): Promise<Record<string, unknown>> => {
    const response = await reach(fetcher, url);
    try {
      const parsed: unknown = response ? JSON.parse(await response.text()) : null;
      return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : {};
    } catch {
      return {};
    }
  };

  if (address.platform === 'youtube' && address.id) {
    video.thumbnail = youtubeStill(address.id);
    video.title = words((await facts(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(address.url)}`))['title'], SHOWCASE_LIMITS.title);
  } else if (address.platform === 'tiktok' && address.id) {
    const said = await facts(`https://www.tiktok.com/oembed?url=${encodeURIComponent(address.url)}`);
    video.title = words(said['title'], SHOWCASE_LIMITS.title);
    video.thumbnail = await pictureFrom(said['thumbnail_url'], TIKTOK_PICTURES, fetcher, most);
    // That answer no longer names a still, or a title, for many videos (seen 2026-11-20: only the player to
    // embed). The creator's own embedded profile still lists their latest videos with a cover each, so a video
    // that is among those takes its still and its words from there.
    const who = /^https:\/\/www\.tiktok\.com\/(@[\w.]{1,32})\/video\//.exec(address.url)?.[1];
    if (!video.thumbnail && who) {
      const page = await reach(fetcher, `https://www.tiktok.com/embed/${who}`);
      const listed = page ? readTiktokEmbed(await page.text().catch(() => ''))?.videos.find((entry) => entry.id === address.id) : undefined;
      if (listed) {
        video.thumbnail = await pictureFrom(listed.cover, TIKTOK_PICTURES, fetcher, most);
        video.title ??= words(listed.text, SHOWCASE_LIMITS.title);
      }
    }
  } else if (address.platform === 'apple' && address.id) {
    // Its show's episodes in Apple's directory: the one with this id is this episode.
    const show = /\/id(\d{3,15})\?/.exec(address.url)?.[1];
    const found = show ? (await appleShow(show, fetcher))?.episodes.find((episode) => episode.url === address.url) : undefined;
    video.title = found?.title ?? null;
    video.thumbnail = found?.thumbnail ?? null;
  } else if (address.platform === 'spotify' && address.id) {
    const said = await facts(`https://open.spotify.com/oembed?url=${encodeURIComponent(address.url)}`);
    video.title = words(said['title'], SHOWCASE_LIMITS.title);
    video.thumbnail = await pictureFrom(said['thumbnail_url'], SPOTIFY_PICTURES, fetcher, most);
  }
  return { ok: true, video, playable: address.embed !== null };
}
