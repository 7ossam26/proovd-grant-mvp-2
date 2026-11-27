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
