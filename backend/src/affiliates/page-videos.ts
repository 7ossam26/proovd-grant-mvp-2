/**
 * The videos on a page an affiliate hands in (2026-12-02, the owner: "for communities ... make you choose a pic or video
 * on the page and put captions on them or videos no caption").
 *
 * A community's page shows its videos three ways: a YouTube or Vimeo video it embeds (often only named in the settings
 * its page builder writes into the page, with its slashes escaped), or a video file it plays itself. Each is kept by
 * its plain address: a YouTube video's watch page, a Vimeo video's page, or the file. A YouTube video's still is
 * YouTube's own; a Vimeo video's is asked of Vimeo; a file's is the poster its page names.
 */
import { refusedTarget } from './public-web.js';

export interface PageVideo {
  url: string;
  /** The still it is shown by before it plays; null where none is known. */
  poster: string | null;
  platform: 'youtube' | 'vimeo' | 'file';
}

/** As many of a page's videos as are offered. */
export const MOST_PAGE_VIDEOS = 8;

const VIDEO_FILE = /\.(mp4|webm|mov|m4v)(?:[?#]|$)/i;

/** A public https address, resolved against the page, or null. */
function publicAddress(raw: string | null | undefined, base?: string): string | null {
  if (!raw || raw.length > 2048 || /^(data|blob):/i.test(raw)) return null;
  try {
    const url = base ? new URL(raw, base) : new URL(raw);
    return url.protocol === 'https:' && !url.username && !url.password && !refusedTarget(url.toString()) ? url.toString() : null;
  } catch {
    return null;
  }
}

/** `&amp;` and the like, as a page escapes them inside an attribute. */
const unescape = (value: string) => value.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#0?39;/g, "'");

export const youtubeVideo = (id: string): PageVideo => ({ url: `https://www.youtube.com/watch?v=${id}`, poster: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`, platform: 'youtube' });
export const vimeoVideo = (id: string, poster: string | null = null): PageVideo => ({ url: `https://vimeo.com/${id}`, poster, platform: 'vimeo' });

/** The YouTube or Vimeo video an address is, by its id; null for anything else. */
function hostedVideo(raw: string): PageVideo | null {
  const youtube = /(?:youtube(?:-nocookie)?\.com\/(?:watch\?(?:[^\s"'<>]*?&)?v=|embed\/|shorts\/|live\/|v\/)|youtu\.be\/)([A-Za-z0-9_-]{11})(?![A-Za-z0-9_-])/.exec(raw);
  if (youtube) return youtubeVideo(youtube[1]!);
  const vimeo = /(?:player\.vimeo\.com\/video\/|(?:^|\/\/|\.)vimeo\.com\/(?:video\/)?)(\d{6,12})(?!\d)/.exec(raw);
  return vimeo ? vimeoVideo(vimeo[1]!) : null;
}

/** The videos a page shows, in the order it shows them, each once. */
export function readPageVideos(html: string, base: string): PageVideo[] {
  const found: PageVideo[] = [];
  const add = (video: PageVideo | null) => {
    if (video && found.length < MOST_PAGE_VIDEOS && !found.some((one) => one.url === video.url)) found.push(video);
  };
  const attribute = (tag: string, name: string): string | null => {
    const value = new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i').exec(tag);
    return value ? unescape(value[1] ?? value[2] ?? value[3] ?? '').trim() || null : null;
  };
  // A page builder's settings name a video with its slashes escaped: read as the address it is.
  const plain = html.replace(/\\\//g, '/');

  // What the page says it is shown by: a video of its own, or one it embeds.
  for (const tag of plain.match(/<meta\b[^>]*>/gi) ?? []) {
    const key = (attribute(tag, 'property') ?? attribute(tag, 'name') ?? '').toLowerCase();
    if (key === 'og:video' || key === 'og:video:url' || key === 'og:video:secure_url' || key === 'twitter:player') {
      const content = attribute(tag, 'content');
      const address = content ? publicAddress(content, base) : null;
      if (address) add(hostedVideo(address) ?? (VIDEO_FILE.test(address) ? { url: address, poster: null, platform: 'file' } : null));
    }
  }
  // A video it plays itself: the file, and the poster it shows before.
  for (const video of plain.match(/<video\b[\s\S]*?<\/video>|<video\b[^>]*\/?>/gi) ?? []) {
    const open = /<video\b[^>]*>/i.exec(video)?.[0] ?? video;
    const poster = publicAddress(attribute(open, 'poster') ?? attribute(open, 'data-poster'), base);
    const sources = [attribute(open, 'src') ?? attribute(open, 'data-src'), ...(video.match(/<source\b[^>]*>/gi) ?? []).map((tag) => attribute(tag, 'src') ?? attribute(tag, 'data-src'))];
    const file = sources.map((source) => publicAddress(source, base)).find((address): address is string => address !== null && VIDEO_FILE.test(address));
    if (file) add({ url: file, poster, platform: 'file' });
  }
  // A YouTube or Vimeo video it embeds or names, wherever on the page.
  for (const match of plain.matchAll(/(?:https?:)?\/\/(?:www\.|m\.)?(?:youtube(?:-nocookie)?\.com\/(?:watch\?[^\s"'<>]*|embed\/[A-Za-z0-9_-]{11}|shorts\/[A-Za-z0-9_-]{11}|live\/[A-Za-z0-9_-]{11})|youtu\.be\/[A-Za-z0-9_-]{11}|(?:player\.)?vimeo\.com\/(?:video\/)?\d{6,12})/gi)) {
    add(hostedVideo(unescape(match[0])));
  }
  return found;
}

/** A video an affiliate chose, as they sent it back: only one of the kinds a page is read for, by its plain address. */
export function pageVideoOf(value: unknown): PageVideo | null {
  if (!value || typeof value !== 'object') return null;
  const sent = value as Record<string, unknown>;
  const url = typeof sent['url'] === 'string' ? publicAddress(sent['url']) : null;
  if (!url) return null;
  const hosted = hostedVideo(url);
  const poster = typeof sent['poster'] === 'string' ? publicAddress(sent['poster']) : null;
  if (hosted) return hosted.platform === 'vimeo' ? vimeoVideo(hosted.url.split('/').pop()!, poster) : hosted;
  return VIDEO_FILE.test(url) ? { url, poster, platform: 'file' } : null;
}
