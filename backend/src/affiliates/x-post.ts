import { SHOWCASE_LIMITS, type ShowcaseMessage, type ShowcaseXMedia } from './showcase-shape.js';

export function xPostAddress(raw: unknown) {
  if (typeof raw !== 'string' || raw.length > SHOWCASE_LIMITS.url) return null;
  try {
    const url = new URL(/^https?:\/\//i.test(raw.trim()) ? raw.trim() : 'https://' + raw.trim());
    if (!/^(?:(?:www|m|mobile)\.)?(?:twitter|x)\.com$/i.test(url.hostname) || url.username || url.password || url.port) return null;
    const post = /^\/(i\/web|\w{1,15})\/status(?:es)?\/(\d{1,25})(?:\/|$)/i.exec(url.pathname);
    return post ? { handle: post[1]!, id: post[2]!, url: 'https://x.com/' + post[1] + '/status/' + post[2] } : null;
  } catch { return null; }
}

function cdn(raw: unknown, host: string) {
  if (typeof raw !== 'string' || raw.length > 2048) return null;
  try {
    const url = new URL(raw);
    return url.origin === 'https://' + host && !url.username && !url.password ? url.href : null;
  } catch { return null; }
}
export const xPhoto = (raw: unknown) => cdn(raw, 'pbs.twimg.com');
const object = (v: unknown): Record<string, unknown> => v && typeof v === 'object' ? v as Record<string, unknown> : {};

/** Use the same CDN and type checks for imported attachments and edited showcase data. */
export function xAttachment(value: unknown): ShowcaseXMedia | null {
  const item = object(value);
  const type = item.type;
  if (type !== 'photo' && type !== 'video' && type !== 'gif') return null;
  const url = type === 'photo' ? xPhoto(item.url) : cdn(item.url, 'video.twimg.com');
  if (!url) return null;
  const poster = type !== 'photo' && xPhoto(item.poster);
  const alt = typeof item.alt === 'string' ? item.alt.trim().slice(0, 1000) : '';
  return { type, url, ...(poster && { poster }), ...(alt && { alt }) };
}

export function readFxPost(payload: unknown, id: string): ShowcaseMessage | null {
  const post = object(object(payload).status);
  const author = object(post.author);
  if (post.id !== id || typeof author.screen_name !== 'string' || !/^\w{1,15}$/.test(author.screen_name)) return null;
  const attachments = object(post.media);
  const media: ShowcaseXMedia[] = [];
  const rows = Array.isArray(attachments.all) ? attachments.all : [
    ...(Array.isArray(attachments.photos) ? attachments.photos : []),
    ...(Array.isArray(attachments.videos) ? attachments.videos : []),
  ];
  for (const row of rows) {
    const item = object(row);
    let type = item.type === 'animated_gif' ? 'gif' : item.type;
    let url = item.url;
    if (type === 'gif' && xPhoto(url)) type = 'photo';
    if ((type === 'video' || type === 'gif') && !(typeof url === 'string' && /\.mp4(?:\?|$)/i.test(url)) && Array.isArray(item.formats)) {
      const mp4 = item.formats.map(object).find(format => format.container === 'mp4' && cdn(format.url, 'video.twimg.com'));
      if (mp4) url = mp4.url;
    }
    const attachment = xAttachment({ type, url, poster: item.thumbnail_url, alt: item.altText ?? item.alt_text });
    if (attachment) media.push(attachment);
  }
  const text = typeof post.text === 'string' ? post.text.trim().slice(0, SHOWCASE_LIMITS.message) : '';
  if (!text && !media.length) return null;
  return { community: 'x', text, username: '@' + author.screen_name, photo: xPhoto(author.avatar_url),
    url: 'https://x.com/' + author.screen_name + '/status/' + id, media };
}

/* ── A post on X as a Founder's dashboard draws it (2026-12-02) ─────────── */

/** Who posted on X, as the post itself shows them: their name, their handle, their picture and X's check mark. */
export interface XPostAuthor {
  name: string | null;
  /** Without the @: `rileybrown`. */
  handle: string;
  photo: string | null;
  verified: boolean;
}

/** A post on X: who, its words and attachments, when, and where it is. */
export interface XPostQuote {
  author: XPostAuthor;
  text: string;
  media: ShowcaseXMedia[];
  postedAt: string | null;
  url: string;
}

/**
 * An affiliate's post on X as it is kept on their submission (2026-12-02, the owner: "this is not the X posts format
 * ... a link with a quote tweet should also get the quote tweet in it"): the post, and the one it quotes, if any.
 */
export interface KeptXPost extends XPostQuote {
  quote: XPostQuote | null;
  /**
   * Its counts as X showed them when it was read (2026-12-02, the owner: "make them have like the X ui"): drawn under
   * it as X draws its own. Null where X gave none.
   */
  stats: XPostStats | null;
}

/** A post's replies, reposts, likes, bookmarks and views as X counts them; each null where X gave none. */
export interface XPostStats {
  replies: number | null;
  reposts: number | null;
  likes: number | null;
  bookmarks: number | null;
  views: number | null;
}

const countOf = (value: unknown): number | null => (typeof value === 'number' && Number.isFinite(value) && value >= 0 ? Math.round(value) : null);
const statsOf = (value: unknown): XPostStats => {
  const post = object(value);
  return { replies: countOf(post.replies), reposts: countOf(post.reposts), likes: countOf(post.likes), bookmarks: countOf(post.bookmarks), views: countOf(post.views) };
};

/** As many characters of a post's words as are kept: a long post (X's "note") runs on at its own address. */
const X_TEXT_MOST = 1500;

function authorOf(value: unknown): XPostAuthor | null {
  const author = object(value);
  if (typeof author.screen_name !== 'string' || !/^\w{1,15}$/.test(author.screen_name)) return null;
  const name = typeof author.name === 'string' ? author.name.trim().slice(0, 100) : '';
  return { name: name || null, handle: author.screen_name, photo: xPhoto(author.avatar_url), verified: object(author.verification).verified === true };
}

function mediaOf(post: Record<string, unknown>): ShowcaseXMedia[] {
  const attachments = object(post.media);
  const rows = Array.isArray(attachments.all) ? attachments.all : [
    ...(Array.isArray(attachments.photos) ? attachments.photos : []),
    ...(Array.isArray(attachments.videos) ? attachments.videos : []),
  ];
  const media: ShowcaseXMedia[] = [];
  for (const row of rows.slice(0, 4)) {
    const item = object(row);
    let type = item.type === 'animated_gif' ? 'gif' : item.type;
    let url = item.url;
    if (type === 'gif' && xPhoto(url)) type = 'photo';
    if ((type === 'video' || type === 'gif') && !(typeof url === 'string' && /\.mp4(?:\?|$)/i.test(url)) && Array.isArray(item.formats)) {
      const mp4 = item.formats.map(object).find(format => format.container === 'mp4' && cdn(format.url, 'video.twimg.com'));
      if (mp4) url = mp4.url;
    }
    const attachment = xAttachment({ type, url, poster: item.thumbnail_url, alt: item.altText ?? item.alt_text });
    if (attachment) media.push(attachment);
  }
  return media;
}

function postedAtOf(post: Record<string, unknown>): string | null {
  const seconds = typeof post.created_timestamp === 'number' ? post.created_timestamp : NaN;
  const at = Number.isFinite(seconds) ? new Date(seconds * 1000) : new Date(typeof post.created_at === 'string' ? post.created_at : NaN);
  return Number.isNaN(at.getTime()) ? null : at.toISOString();
}

function quoteOf(value: unknown): XPostQuote | null {
  const post = object(value);
  const author = authorOf(post.author);
  if (!author || typeof post.id !== 'string' || !/^\d{1,25}$/.test(post.id)) return null;
  const text = typeof post.text === 'string' ? post.text.trim().slice(0, X_TEXT_MOST) : '';
  const media = mediaOf(post);
  if (!text && !media.length) return null;
  return { author, text, media, postedAt: postedAtOf(post), url: 'https://x.com/' + author.handle + '/status/' + post.id };
}

/** What fxtwitter hands over for one post, as it is kept: null where it is not that post, or has nothing to show. */
export function readFxStatus(payload: unknown, id: string): KeptXPost | null {
  const post = object(object(payload).status);
  if (post.id !== id) return null;
  const read = quoteOf(post);
  return read ? { ...read, quote: quoteOf(post.quote), stats: statsOf(post) } : null;
}

/** A kept post as it was kept, or null where what is held is not one. */
export function keptXPost(held: unknown): KeptXPost | null {
  const value = object(held);
  const quote = (raw: unknown): XPostQuote | null => {
    const item = object(raw);
    const author = object(item.author);
    if (typeof author.handle !== 'string' || typeof item.text !== 'string' || typeof item.url !== 'string') return null;
    return {
      author: { name: typeof author.name === 'string' ? author.name : null, handle: author.handle, photo: xPhoto(author.photo), verified: author.verified === true },
      text: item.text,
      media: (Array.isArray(item.media) ? item.media : []).map(xAttachment).filter((one): one is ShowcaseXMedia => one !== null),
      postedAt: typeof item.postedAt === 'string' ? item.postedAt : null,
      url: item.url,
    };
  };
  const post = quote(held);
  return post ? { ...post, quote: value.quote ? quote(value.quote) : null, stats: value.stats && typeof value.stats === 'object' ? statsOf(value.stats) : null } : null;
}

/** The picture a post on X is shown by where a picture is wanted: its first photo or video's still, or its quote's. */
export function xPostStill(post: KeptXPost | null): string | null {
  const first = (media: ShowcaseXMedia[]) => {
    const item = media[0];
    return item ? (item.type === 'photo' ? item.url : item.poster ?? null) : null;
  };
  return post ? first(post.media) ?? (post.quote ? first(post.quote.media) : null) : null;
}
