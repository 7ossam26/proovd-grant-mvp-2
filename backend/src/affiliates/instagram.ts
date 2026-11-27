import { attributeOf, metaOf } from './blog.js';
import { readVideoAddress } from './showcase-shape.js';
import { publicProfileGrid } from './profile-grid.js';

const object = (value: unknown): Record<string, unknown> =>
  value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
const text = (value: unknown): string | null => typeof value === 'string' && value.trim() ? value.trim() : null;
const count = (value: unknown): number | null => typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : null;

export function instagramPicture(value: unknown): string | null {
  if (typeof value !== 'string' || value.length > 2000) return null;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password && !url.port &&
      /(^|\.)(cdninstagram\.com|fbcdn\.net)$/i.test(url.hostname) ? url.href : null;
  } catch { return null; }
}

function embedContext(html: string) {
  const literal = /"contextJSON"\s*:\s*("(?:[^"\\]|\\.)*")/.exec(html)?.[1];
  if (!literal) return {};
  try { return object(object(JSON.parse(JSON.parse(literal))).context); } catch { return {}; }
}

function readMedia(raw: unknown) {
  const item = object(raw);
  const shortcode = text(item.shortcode) ?? text(item.code);
  if (!shortcode || !/^[\w-]{5,40}$/.test(shortcode)) return null;
  const sizes = Array.isArray(item.display_resources) ? item.display_resources.map(object)
    .filter(size => instagramPicture(size.src) && typeof size.config_width === 'number')
    .sort((a, b) => Math.abs(Number(a.config_width) - 480) - Math.abs(Number(b.config_width) - 480)) : [];
  const candidates = object(item.image_versions2).candidates;
  const image = Array.isArray(candidates) ? candidates.map(object)
    .filter(candidate => instagramPicture(candidate.url) && typeof candidate.width === 'number')
    .sort((a, b) => Math.abs(Number(a.width) - 480) - Math.abs(Number(b.width) - 480))[0] : null;
  const captions = object(item.edge_media_to_caption).edges;
  const caption = Array.isArray(captions) ? text(object(object(captions[0]).node).text) : text(object(item.caption).text);
  const kind = item.is_video === true || item.product_type === 'clips' ? 'reel' : 'p';
  const timestamp = count(item.taken_at_timestamp) ?? count(item.taken_at);
  return {
    url: `https://www.instagram.com/${kind}/${shortcode}/`, platform: 'instagram' as const,
    title: caption?.replace(/\s+/g, ' ').slice(0, 200) || null, thumbnail: null,
    coverSource: instagramPicture(sizes[0]?.src) ?? instagramPicture(item.thumbnail_src) ?? instagramPicture(image?.url) ?? instagramPicture(item.display_url),
    views: count(item.video_view_count) ?? count(item.play_count) ?? count(item.view_count), likes: count(object(item.edge_liked_by).count) ?? count(item.like_count),
    publishedAt: timestamp !== null && timestamp < 1e11 ? new Date(timestamp * 1000).toISOString() : null,
  };
}

/** Data included in Instagram's public profile embed. Never execute the surrounding scripts. */
export function instagramProfile(html: string, handle: string) {
  const context = embedContext(html);
  if (text(context.username)?.toLowerCase() !== handle.toLowerCase() || !Array.isArray(context.graphql_media)) return null;
  const videos = context.graphql_media.map(entry => readMedia(object(entry).shortcode_media))
    .filter(item => item !== null);
  return { videos: [...new Map(videos.map(video => [video.url, video])).values()]
    .sort((a, b) => (b.publishedAt ?? '').localeCompare(a.publishedAt ?? '')).slice(0, 30), name: text(context.full_name),
    followers: count(context.followers_count), photo: instagramPicture(context.profile_pic_url) };
}

interface InstagramAccount {
  videos: NonNullable<ReturnType<typeof readMedia>>[];
  followers: number | null;
  audience?: string | null;
  postViews?: Record<string, number>;
  gridOrder?: string[];
  photo: string | null;
  name: string | null;
  profileRestriction?: string;
}

/** Check the requested account's own profile. An unavailable embed alone tells us nothing about privacy. */
export function instagramProfilePage(html: string, handle: string): InstagramAccount | null {
  const meta = metaOf(html);
  const canonical = meta.get('og:url')?.match(/^https:\/\/(?:www\.)?instagram\.com\/([\w.]+)\/?(?:[?#].*)?$/i)?.[1];
  if (canonical?.toLowerCase() !== handle.toLowerCase() || meta.get('og:type') !== 'profile') return null;
  const title = /^(.*?)\s*\(@([\w.]+)\)/.exec(meta.get('og:title') ?? '');
  const name = title?.[2]?.toLowerCase() === handle.toLowerCase() ? text(title[1]) : null;
  const followers = /^([\d,]+(?:\.\d+)?[KMB]?)\s+followers?\b/i.exec(meta.get('og:description') ?? '')?.[1];
  const profile: InstagramAccount = { name, photo: instagramPicture(meta.get('og:image')), videos: [],
    followers: followers && /^[\d,]+$/.test(followers) ? count(Number(followers.replaceAll(',', ''))) : null,
    audience: followers ? followers + ' followers' : null };

  // Instagram renders this notice from the profile route's gating property after the page loads.
  for (const [, script] of html.matchAll(/<script\b[^>]*\btype=["']application\/json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    if (!script?.includes('"gating"')) continue;
    let root: unknown;
    try { root = JSON.parse(script); } catch { continue; }
    const pending = [root];
    while (pending.length) {
      const item = pending.pop();
      if (!item || typeof item !== 'object') continue;
      const gate = object(object(item).gating);
      if (text(gate.title)?.toLowerCase() === 'restricted profile') {
        const age = /^You must be (\d{1,2}) years old or (?:over|older) to see this profile\.?$/i.exec(text(gate.description) ?? '')?.[1];
        profile.profileRestriction = age
          ? 'Instagram limits posts from @' + handle + ' to viewers aged ' + age + ' and over.'
          : 'Instagram restricts who can see posts from @' + handle + '.';
        return profile;
      }
      for (const child of Object.values(item)) if (child && typeof child === 'object') pending.push(child);
    }
  }

  // Accept only author-qualified post links inside the rendered profile, never another account's recommendations.
  const main = /<main\b[^>]*>([\s\S]*?)<\/main>/i.exec(html)?.[1] ?? '';
  const seen = new Set<string>();
  for (const [, attrs, body] of main.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi)) {
    const href = attributeOf(attrs ?? '', 'href') ?? '';
    const path = /^(?:https:\/\/(?:www\.)?instagram\.com)?\/([\w.]+)\/(p|reels?|tv)\/([\w-]{5,40})\/?(?:[?#].*)?$/i.exec(href);
    if (!path || path[1]!.toLowerCase() !== handle.toLowerCase() || seen.has(path[3]!)) continue;
    const image = /<img\b[^>]*>/i.exec(body ?? '')?.[0] ?? '';
    const media = readMedia({ shortcode: path[3], is_video: path[2] !== 'p', display_url: attributeOf(image, 'src') });
    if (!media) continue;
    profile.videos.push({ ...media, title: attributeOf(image, 'alt')?.slice(0, 200) ?? null });
    seen.add(path[3]!);
    if (profile.videos.length >= 30) break;
  }
  return profile;
}

export const publicInstagramGrid = (handle: string) => publicProfileGrid('instagram', handle);

export async function readInstagramAccount(handle: string, get: (url: string) => Promise<string>,
  render?: (handle: string) => Promise<unknown>, reelsOnly = false): Promise<InstagramAccount | null> {
  const url = 'https://www.instagram.com/' + handle + '/';
  const [embedHtml, pageHtml] = await Promise.all([get(url + 'embed/'), get(url)]);
  const embed = instagramProfile(embedHtml, handle);
  const page = instagramProfilePage(pageHtml, handle);
  if (page?.profileRestriction) return page;
  const base = page ?? embed;
  const captured: InstagramAccount['videos'] = [];
  let gridAudience: string | null = null;
  let gridOrder: string[] = [];
  const extraViews: Record<string, number> = {};
  const existing = [...(page?.videos ?? []), ...(embed?.videos ?? [])];
  const candidates = reelsOnly ? existing.filter(post => post.url.includes('/reel/')) : existing;
  if (render && (reelsOnly || new Set(candidates.map(post => readVideoAddress(post.url)?.id)).size < 30)) {
    const grid = object(await render(handle));
    if (grid.platform === 'instagram' && text(grid.handle)?.toLowerCase() === handle.toLowerCase()) {
      const minimumAge = count(grid.minimumAge);
      if (minimumAge && minimumAge <= 99) return { name: base?.name ?? null, photo: base?.photo ?? null,
        followers: base?.followers ?? null, videos: [], profileRestriction: 'Instagram limits posts from @' + handle + ' to viewers aged ' + minimumAge + ' and over.' };
      for (const [id, value] of Object.entries(object(grid.postViews))) {
        const views = count(value);
        if (/^[\w-]{5,40}$/.test(id) && views !== null) extraViews[id] = views;
      }
      const audience = text(grid.audience);
      if (audience && /^[\d,.]+\s*[KMB]?$/i.test(audience)) gridAudience = audience + ' followers';
      for (const entry of Array.isArray(grid.posts) ? grid.posts.slice(0, 60) : []) {
        const post = object(entry);
        const address = typeof post.url === 'string' ? readVideoAddress(post.url) : null;
        if (!address || address.platform !== 'instagram' || address.id !== post.id) continue;
        const media = readMedia({ shortcode: post.id, is_video: true, display_url: post.cover,
          view_count: post.views, caption: { text: post.title } });
        if (media) captured.push(media);
      }
      if (Array.isArray(grid.gridOrder)) {
        const visible = new Set(captured.map(post => readVideoAddress(post.url)?.id));
        gridOrder = [...new Set(grid.gridOrder.filter((id): id is string => typeof id === 'string' && visible.has(id)))].slice(0, 30);
      }
    }
  }
  if (!base && !captured.length) return null;
  if (!reelsOnly && !page && !captured.length) return embed;
  const byId = new Map<string, InstagramAccount['videos'][number]>();
  for (const video of [...captured, ...candidates]) {
    const id = readVideoAddress(video.url)?.id;
    if (!id) continue;
    const previous = byId.get(id);
    byId.set(id, { ...video, coverSource: video.coverSource ?? previous?.coverSource ?? null,
      title: video.title ?? previous?.title ?? null, views: video.views ?? previous?.views ?? null });
  }
  // Instagram shortcodes encode the media ID. Newest first also works for tiles without dates.
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
  const newest = [...byId].sort(([a], [b]) => {
    if (a.length !== b.length) return b.length - a.length;
    for (let at = 0; at < a.length; at++) {
      if (a[at] !== b[at]) return alphabet.indexOf(b[at]!) - alphabet.indexOf(a[at]!);
    }
    return 0;
  });
  const videos = gridOrder.length ? gridOrder.map(id => byId.get(id)!) : newest.slice(0, 30).map(([, video]) => video);
  return { videos, ...(gridOrder.length ? { gridOrder } : {}), name: page?.name ?? embed?.name ?? null,
    photo: page?.photo ?? embed?.photo ?? null, followers: embed?.followers ?? page?.followers ?? null,
    audience: page?.audience ?? gridAudience,
    postViews: { ...extraViews, ...Object.fromEntries(newest.flatMap(([id, post]) => post.views === null ? [] : [[id, post.views]])) } };
}

/** Only a restriction reported for the media page itself applies to this post. */
export function instagramPostMinimumAge(html: string): number | undefined {
  if (!html.includes('"restricted_age"')) return;
  for (const [, script] of html.matchAll(/<script\b[^>]*\btype=["']application\/json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    if (!script?.includes('"restricted_age"')) continue;
    let root: unknown;
    try { root = JSON.parse(script); } catch { continue; }
    const pending = [root];
    while (pending.length) {
      const node = pending.pop();
      if (!node || typeof node !== 'object') continue;
      const view = object(object(node).rootView);
      const props = object(view.props);
      const age = count(props.restricted_age);
      if (object(view.resource).__dr === 'PolarisErrorRoot.react' && props.page_type === 'MEDIA' &&
          props.failure_reason === 'MA' && age !== null && age > 0 && age <= 99) return age;
      for (const child of Object.values(node)) if (child && typeof child === 'object') pending.push(child);
    }
  }
}

/** Read only the requested post's public artwork. Profile and unavailable pages can have their own share images. */
export function instagramPost(html: string, shortcode: string, embed: boolean) {
  const meta = metaOf(html);
  const canonical = meta.get('og:url');
  const address = canonical ? readVideoAddress(canonical) : null;
  if (canonical && (address?.platform !== 'instagram' || address.id !== shortcode)) return null;

  const context = embedContext(html);
  const media = readMedia(context.shortcode_media ?? context.media);
  if (media && readVideoAddress(media.url)?.id !== shortcode) return null;
  const title = media?.title ?? text(meta.get('og:title'))?.slice(0, 200) ?? null;
  if (media?.coverSource) return { cover: media.coverSource, title };
  if (embed) {
    for (const tag of html.match(/<img\b[^>]*>/gi) ?? []) {
      if (!/\bEmbeddedMediaImage\b/.test(attributeOf(tag, 'class') ?? '')) continue;
      const cover = instagramPicture(attributeOf(tag, 'src'));
      if (cover) return { cover, title: title ?? text(attributeOf(tag, 'alt'))?.slice(0, 200) ?? null };
    }
  }
  if (!address) return null;
  const cover = instagramPicture(meta.get('og:image')) ?? instagramPicture(meta.get('og:image:secure_url')) ?? instagramPicture(meta.get('twitter:image'));
  return cover ? { cover, title } : null;
}
