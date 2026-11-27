/**
 * The affiliate showcase's shape and how a video's address is read, restated
 * for the backend (2026-11-19).
 *
 * The backend never imports `@proovd/shared` at runtime (see
 * `affiliates/registry.ts`), so this is `shared/src/affiliates/showcase.ts`
 * again, word for word below this comment, plus the count formatter from
 * `shared/src/affiliates/audience.ts`. `src/tests/affiliate-showcase.test.ts`
 * fails the suite if the two drift: the server must accept exactly what both
 * screens can play.
 */

export const SHOWCASE_LIMITS = {
  /** Videos, articles and community posts share the allowance for their platform. */
  perPlatform: 3,
  pictures: 3,
  /** As many as a Founder's screen draws beside the audience and the share. */
  stats: 4,
  title: 200,
  label: 40,
  value: 40,
  url: 500,
  /** A picture or a still is a data URL no longer than this, the profile picture's own ceiling. */
  picture: 200_000,
  /** A blog's name. */
  site: 120,
  /** A message's words, and the name it was posted under. */
  message: 600,
  username: 60,
  /** A channel's audience as it is written: `1.2M followers`. */
  audience: 40,
  /** What is written on a picture: `The club's 1st meeting`. */
  caption: 600,
  /** A post's readable text: at most this many pieces, this much text in each, and this much in all. The rest is at its own address. */
  postBlocks: 600,
  blockText: 6_000,
  postText: 60_000,
} as const;

export type ShowcasePlatform = 'youtube' | 'tiktok' | 'instagram' | 'spotify' | 'apple' | 'other';

export interface ThumbnailCrop {
  fit: 'cover' | 'contain';
  /** Position and zoom in percentages of the frame. */
  x: number;
  y: number;
  zoom: number;
}

export const DEFAULT_THUMBNAIL_CROP: ThumbnailCrop = { fit: 'cover', x: 50, y: 50, zoom: 100 };
export const MAX_THUMBNAIL_ZOOM = 300;

export interface ShowcaseVideo {
  /** Where the video is: a web address. */
  url: string;
  platform: ShowcasePlatform;
  title: string | null;
  /** A still of it: an address on YouTube's picture host, or a small data URL. Null where there is none. */
  thumbnail: string | null;
  crop?: ThumbnailCrop;
}

/** Both callers use the video's canonical address from readVideoAddress. */
export function canCropThumbnail(video: Pick<ShowcaseVideo, 'platform' | 'url'>): boolean {
  return video.platform !== 'tiktok' && !(video.platform === 'instagram' && /\/reels?\//.test(video.url));
}

/** One number a Founder weighs an affiliate by, and what it counts: `Average views`, `320K`. */
export interface ShowcaseStat {
  label: string;
  value: string;
}

/**
 * One piece of a post's readable text. Plain words only: no markup is ever
 * kept, so nothing in a post can be drawn as anything but text.
 */
export type PostBlockKind = 'heading' | 'paragraph' | 'quote' | 'bullet' | 'number' | 'code';
export const POST_BLOCK_KINDS: readonly PostBlockKind[] = ['heading', 'paragraph', 'quote', 'bullet', 'number', 'code'];

export interface PostBlock {
  kind: PostBlockKind;
  /** Its words. A paragraph keeps the line breaks it was written with; code keeps its spacing too. */
  text: string;
}

/** One of their blog's posts, as a Founder reads it without leaving Proovd. */
export interface ShowcasePost {
  /** Where it is: its own web address, to open. */
  url: string;
  title: string;
  /** The blog's name. */
  site: string | null;
  publishedAt: string | null;
  /** Its picture, as a small data URL. */
  cover: string | null;
  body: PostBlock[];
  /** It ran on past what is kept: the rest is at its own address. */
  cut: boolean;
}

/** The communities a message can be from: the ones a Founder names their own community among, by their marks' names. */
export const SHOWCASE_COMMUNITIES = ['discord', 'reddit', 'twitch', 'youtube', 'tiktok', 'kick', 'instagram', 'facebook'] as const;
export type ShowcaseCommunity = (typeof SHOWCASE_COMMUNITIES)[number] | 'x';
export const COMMUNITY_NAMES: Record<ShowcaseCommunity, string> = {
  discord: 'Discord', reddit: 'Reddit', twitch: 'Twitch', youtube: 'YouTube', tiktok: 'TikTok', kick: 'Kick', instagram: 'Instagram', facebook: 'Facebook', x: 'X',
};

/** Native media attached to an X post, in its original order. */
export interface ShowcaseXMedia {
  type: 'photo' | 'video' | 'gif';
  url: string;
  poster?: string;
  alt?: string;
}

export interface ShowcaseMessage {
  community: ShowcaseCommunity;
  /** Its words, with the line breaks it was written with. */
  text: string;
  /** The name it was posted under, as it is written there: `@maya`. */
  username: string | null;
  /** Their uploaded picture or the profile image supplied with an X post. */
  photo: string | null;
  /** Where it is, when it has an address of its own: a post on X. */
  url: string | null;
  /** Absent on older posts whose attachments have not been read yet. */
  media?: ShowcaseXMedia[];
}

/** The platforms a channel can be on, by the names their marks go by; any other site is a website. */
export const CHANNEL_PLATFORMS = ['youtube', 'tiktok', 'instagram', 'x', 'twitch', 'kick', 'reddit', 'discord', 'facebook', 'podcast', 'website'] as const;
export type ChannelPlatform = (typeof CHANNEL_PLATFORMS)[number];

/** Public post counters from a single account scan. Only matched posts contribute to the rate. */
export interface AccountInsights {
  accountId: string;
  posts: number;
  complete: boolean;
  likes: number;
  likesPosts: number;
  views: number;
  viewsPosts: number;
  interactions: number;
  engagementViews: number;
  engagementPosts: number;
  accountViews?: number;
  /** Public Instagram post codes match the reels picker. Null means the post did not report views. */
  instagramPostViews?: Record<string, number | null>;
}

/** Another platform they are on, beside their own channel. */
export interface ShowcaseChannel {
  lifetimeViews?: number;
  lifetimeViewsFromPosts?: boolean;
  postViews?: Record<string, number>;
  kind?: 'course' | 'community';
  /** Which platform: read from the address, never taken as sent. */
  platform: ChannelPlatform;
  /** Their profile there, to open. */
  url: string;
  handle: string | null;
  /** Their audience there, as it is written: `1.2M followers`. */
  audience: string | null;
}

const CHANNEL_HOSTS: readonly (readonly [ChannelPlatform, readonly string[]])[] = [
  ['facebook', ['facebook.com', 'fb.com']],
  ['youtube', ['youtube.com', 'youtu.be']],
  ['tiktok', ['tiktok.com']],
  ['instagram', ['instagram.com']],
  ['x', ['x.com', 'twitter.com']],
  ['twitch', ['twitch.tv']],
  ['kick', ['kick.com']],
  ['reddit', ['reddit.com', 'redd.it']],
  ['discord', ['discord.gg', 'discord.com']],
  ['podcast', ['open.spotify.com', 'podcasts.apple.com']],
];

/** Which platform a profile's address is on. Null for anything that is not a web address. */
export function channelPlatformOf(raw: string): ChannelPlatform | null {
  let host: string;
  try {
    const parsed = new URL(/^https?:\/\//i.test(raw.trim()) ? raw.trim() : `https://${raw.trim()}`);
    if ((parsed.protocol !== 'https:' && parsed.protocol !== 'http:') || !parsed.hostname.includes('.')) return null;
    host = parsed.hostname.toLowerCase();
  } catch {
    return null;
  }
  return CHANNEL_HOSTS.find(([, hosts]) => hosts.some((known) => host === known || host.endsWith(`.${known}`)))?.[0] ?? 'website';
}

export type CardStatKey = 'showFollowers' | 'showViews' | 'audience' | 'share' | `channel:${ChannelPlatform}` | `stat:${string}`;
export const TOTAL_STAT_OPTIONS = [
  { key: 'showFollowers', label: 'Total followers' },
  { key: 'showViews', label: 'Total all-time views' },
] as const;

export function isCardStatKey(key: unknown): key is CardStatKey {
  if (key === 'showFollowers' || key === 'showViews' || key === 'audience' || key === 'share') return true;
  if (typeof key !== 'string') return false;
  if (key.startsWith('channel:')) return CHANNEL_PLATFORMS.some(platform => key === 'channel:' + platform);
  const label = key.slice(5);
  return key.startsWith('stat:') && label.length > 0 && label.length <= SHOWCASE_LIMITS.label * 2
    && label === label.trim().toLowerCase().replace(/\s+/g, ' ');
}

export function isCardStatOrder(order: unknown): order is CardStatKey[] {
  return Array.isArray(order) && order.length <= CHANNEL_PLATFORMS.length + SHOWCASE_LIMITS.stats + 6
    && order.every(isCardStatKey) && new Set(order).size === order.length;
}

export function withCardStatOrder(current: AffiliateShowcase['reach'], order: CardStatKey[]): AffiliateShowcase['reach'] {
  const reach = { ...current };
  if (order.length) reach.statOrder = order;
  else delete reach.statOrder;
  return Object.keys(reach).length ? reach : undefined;
}

export function cardStatVisible(reach: AffiliateShowcase['reach'], key: CardStatKey): boolean {
  if (key === 'showFollowers' || key === 'showViews') return reach?.[key] !== false;
  return !reach?.hiddenStats?.includes(key);
}

export function withCardStatVisibility(current: AffiliateShowcase['reach'], key: CardStatKey, visible: boolean): AffiliateShowcase['reach'] {
  const reach = { ...current };
  if (key === 'showFollowers' || key === 'showViews') {
    if (visible) delete reach[key];
    else reach[key] = false;
  } else {
    const hidden = new Set(reach.hiddenStats);
    if (visible) hidden.delete(key);
    else hidden.add(key);
    if (hidden.size) reach.hiddenStats = [...hidden];
    else delete reach.hiddenStats;
  }
  return Object.keys(reach).length ? reach : undefined;
}

export interface AffiliateShowcase {
  /** Account-wide figures for the main channel. Additional accounts keep theirs with their links. */
  reach?: { lifetimeViews?: number; lifetimeViewsFromPosts?: boolean; postViews?: Record<string, number>; audience?: string; showFollowers?: boolean; showViews?: boolean; hiddenStats?: string[]; statOrder?: CardStatKey[] };
  displayOrder?: ('video' | 'post' | 'message' | 'course' | 'picture')[];
  /** A course featured separately from the affiliate's profile and gallery. */
  course?: { cover: string; title: string | null; url: string | null; description?: string };
  videos: ShowcaseVideo[];
  posts: ShowcasePost[];
  messages: ShowcaseMessage[];
  /** Small PNG, JPEG or WebP data URLs. */
  pictures: string[];
  /** What is written on each picture, by its place among them; empty for none. Absent where nothing is written on any. */
  captions?: string[];
  pictureCrops?: (ThumbnailCrop | null)[];
  stats: ShowcaseStat[];
  channels: ShowcaseChannel[];
}

export const EMPTY_SHOWCASE: AffiliateShowcase = { videos: [], posts: [], messages: [], pictures: [], captions: [], stats: [], channels: [] };

/** Use the publisher's hostname for independent sites, and one key for a platform's different URL forms. */
export function showcasePlatform(item: { url: string; platform?: ShowcasePlatform } | { community: ShowcaseCommunity }): string {
  if ('community' in item) return item.community;
  if (item.url.startsWith('/api/affiliate-showcase/videos/') || item.url.startsWith('data:video/')) return 'uploaded videos';
  if (item.platform && item.platform !== 'other') return item.platform;
  const platform = channelPlatformOf(item.url);
  if (platform && platform !== 'website' && platform !== 'podcast') return platform;
  try {
    const url = new URL(/^https?:\/\//i.test(item.url) ? item.url : `https://${item.url}`);
    if (platform === 'podcast') return url.hostname.endsWith('spotify.com') ? 'spotify' : 'apple';
    return url.hostname.toLowerCase().replace(/^www\./, '');
  } catch {
    return '';
  }
}

export function showcasePlatformCounts(showcase: Pick<AffiliateShowcase, 'videos' | 'posts' | 'messages'>): Map<string, number> {
  const counts = new Map<string, number>();
  for (const item of [...showcase.videos, ...(showcase.posts ?? []), ...(showcase.messages ?? [])]) {
    const key = showcasePlatform(item);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return counts;
}

export const hasShowcase = (showcase: AffiliateShowcase | null | undefined): boolean =>
  !!showcase && (!!showcase.course ||
  Boolean(showcase.reach) || showcase.videos.length + (showcase.posts?.length ?? 0) + (showcase.messages?.length ?? 0) + showcase.pictures.length + showcase.stats.length + (showcase.channels?.length ?? 0) > 0);

/** How many minutes a post takes to read, at 230 words a minute; never less than one. */
export function readingMinutes(body: readonly PostBlock[]): number {
  const count = body.reduce((sum, block) => sum + (block.text.match(/\S+/g)?.length ?? 0), 0);
  return Math.max(1, Math.round(count / 230));
}

/** The numbers Admin is asked for on a social channel, in the order a Founder reads them. Followers are the audience size, kept where it always was. */
export const SOCIAL_STAT_LABELS = ['Average views', 'Average likes', 'Engagement rate', 'Posts a week'] as const;

/** A video's address, read. */
export interface VideoAddress {
  native?: boolean;
  /** The address in its plain form, without tracking. */
  url: string;
  platform: ShowcasePlatform;
  /** The video's id on its platform; null for a link that can only be opened. */
  id: string | null;
  /** Taller than wide: a Short, a TikTok, a Reel. A podcast episode is neither: it is heard. */
  tall: boolean;
  /** The platform's own player for it, to draw in place; null where there is none. */
  embed: string | null;
}

const YOUTUBE_ID = /^[\w-]{11}$/;

/**
 * Reads the address of one video. Null for anything that is not one: not a web
 * address, or a YouTube, TikTok or Instagram address that is a channel rather
 * than a video. Any other site's address is a video that can only be opened.
 */
export function readVideoAddress(raw: string): VideoAddress | null {
  if (raw.startsWith('data:')) return null;
  if (/^\/api\/affiliate-showcase\/videos\/[a-f0-9-]{36}\/[a-f0-9]{64}$/.test(raw)) {
    return { url: raw, platform: 'other', id: null, tall: false, embed: null, native: true };
  }
  let parsed: URL;
  try {
    parsed = new URL(raw.trim());
  } catch {
    return null;
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
  const host = parsed.hostname.toLowerCase().replace(/^(?:www|m)\./, '');
  const parts = parsed.pathname.split('/').filter(Boolean);

  if (host === 'loom.com' && ['share', 'embed'].includes(parts[0] ?? '') && /^[a-f0-9]{32}$/i.test(parts[1] ?? '')) {
    const id = parts[1]!;
    return { url: 'https://www.loom.com/share/' + id, platform: 'other', id, tall: false, embed: 'https://www.loom.com/embed/' + id };
  }

  if (host === 'youtu.be' || host === 'youtube.com' || host === 'music.youtube.com' || host === 'youtube-nocookie.com') {
    const short = parts[0] === 'shorts';
    const id =
      host === 'youtu.be'
        ? parts[0]
        : parts[0] === 'watch'
          ? parsed.searchParams.get('v')
          : parts[0] === 'shorts' || parts[0] === 'embed' || parts[0] === 'live' || parts[0] === 'v'
            ? parts[1]
            : null;
    if (!id || !YOUTUBE_ID.test(id)) return null;
    return {
      url: short ? `https://www.youtube.com/shorts/${id}` : `https://www.youtube.com/watch?v=${id}`,
      platform: 'youtube',
      id,
      tall: short,
      embed: `https://www.youtube-nocookie.com/embed/${id}`,
    };
  }

  if (host === 'tiktok.com' || host.endsWith('.tiktok.com')) {
    const at = parts.findIndex(part => part === 'video' || part === 'photo');
    const id = at >= 0 && /^\d{8,25}$/.test(parts[at + 1] ?? '') ? parts[at + 1]! : null;
    if (id) {
      const who = parts[0]?.startsWith('@') ? parts[0] : '@';
      if (parts[at] === 'photo') return { url: 'https://www.tiktok.com/' + who + '/photo/' + id, platform: 'tiktok', id, tall: true, embed: null };
      return { url: `https://www.tiktok.com/${who}/video/${id}`, platform: 'tiktok', id, tall: true, embed: `https://www.tiktok.com/player/v1/${id}` };
    }
    // A share link names no id: it opens, and cannot be played in place.
    if ((host === 'vm.tiktok.com' || host === 'vt.tiktok.com' || parts[0] === 't') && parts.length > 0) {
      return { url: `https://${parsed.hostname}${parsed.pathname}`, platform: 'tiktok', id: null, tall: true, embed: null };
    }
    return null;
  }

  if (host === 'instagram.com') {
    const at = parts.findIndex((part) => part === 'reel' || part === 'reels' || part === 'p' || part === 'tv');
    const code = at >= 0 ? parts[at + 1] : undefined;
    if (!code || !/^[\w-]{5,40}$/.test(code)) return null;
    const kind = parts[at] === 'reels' ? 'reel' : parts[at]!;
    return { url: `https://www.instagram.com/${kind}/${code}/`, platform: 'instagram', id: code, tall: true, embed: `https://www.instagram.com/${kind}/${code}/embed` };
  }

  // A podcast episode on Apple Podcasts (2026-11-19): heard in Apple's own player. A show with no episode named is a channel.
  if (host === 'podcasts.apple.com' || host === 'itunes.apple.com') {
    const at = parts.indexOf('podcast');
    const country = at > 0 && /^[a-z]{2}$/i.test(parts[0] ?? '') ? parts[0]!.toLowerCase() : 'us';
    const show = at >= 0 ? parts.slice(at + 1).map((part) => /^id(\d{3,15})$/.exec(part)?.[1]).find((found) => found !== undefined) : undefined;
    const id = parsed.searchParams.get('i');
    if (!show || !id || !/^\d{3,20}$/.test(id)) return null;
    return {
      url: `https://podcasts.apple.com/${country}/podcast/id${show}?i=${id}`,
      platform: 'apple',
      id,
      tall: false,
      embed: `https://embed.podcasts.apple.com/${country}/podcast/id${show}?i=${id}`,
    };
  }

  // A podcast episode on Spotify (2026-11-19): heard in Spotify's own player. A show is a channel, not an episode.
  if (host === 'open.spotify.com') {
    const at = parts.indexOf('episode');
    const id = at >= 0 ? parts[at + 1] : undefined;
    if (!id || !/^[A-Za-z0-9]{22}$/.test(id)) return null;
    return { url: `https://open.spotify.com/episode/${id}`, platform: 'spotify', id, tall: false, embed: `https://open.spotify.com/embed/episode/${id}` };
  }

  const url = parsed.toString();
  return url.length <= SHOWCASE_LIMITS.url ? { url, platform: 'other', id: null, tall: false, embed: null, ...(parsed.protocol === 'https:' && /\.(mp4|webm|m4v)$/i.test(parsed.pathname) && { native: true }) } : null;
}

/** A still Proovd will draw: YouTube's own picture of a video, Apple's or Spotify's of a podcast, or a small picture held as a data URL. */
export const YOUTUBE_STILL = /^https:\/\/i\.ytimg\.com\/vi\/[\w-]{11}\/[\w-]+\.jpg$/;
export const APPLE_STILL = /^https:\/\/is\d{1,2}-ssl\.mzstatic\.com\/image\/thumb\/[\w./-]{10,400}\.(?:jpg|jpeg|png|webp)$/;
/** Spotify's own picture of a show or an episode, as its Web API names it. */
export const SPOTIFY_STILL = /^https:\/\/i\.scdn\.co\/image\/[a-f0-9]{40}$/;
export const PICTURE_DATA_URL = /^data:(image\/(?:webp|jpeg|png));base64,([a-z0-9+/]+=*)$/i;

/** YouTube's still for a video. */
export const youtubeStill = (id: string): string => `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;

/** A whole count in at most four characters before any suffix: 850, 12.5K, 250K, 1.2M. Shared `compactCount`, restated. */
export function compactCount(count: number): string {
  if (!Number.isFinite(count) || count < 0) return '';
  const whole = Math.floor(count);
  if (whole < 1000) return String(whole);
  const unit = [{ size: 1e9, suffix: 'B' }, { size: 1e6, suffix: 'M' }, { size: 1e3, suffix: 'K' }].find(({ size }) => whole >= size)!;
  const scaled = whole / unit.size;
  const shown = scaled >= 100 ? Math.floor(scaled) : Math.floor(scaled * 10) / 10;
  return `${String(shown)}${unit.suffix}`;
}
