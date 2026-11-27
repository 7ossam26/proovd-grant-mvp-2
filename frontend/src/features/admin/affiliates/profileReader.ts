import { readVideoAddress } from '@proovd/shared';
import { call } from '../api.js';
import type { ChannelLookup, ListedVideo } from './api.js';

export function profileTarget(raw: string) {
  try {
    const url = new URL(/^https?:\/\//i.test(raw) ? raw : 'https://' + raw);
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.port) return null;
    const host = url.hostname.toLowerCase().replace(/^www\./, '');
    const platform = host === 'instagram.com' ? 'instagram' : host === 'tiktok.com' || host === 'm.tiktok.com' ? 'tiktok' : null;
    const handle = platform === 'instagram' ? /^\/([\w.]{1,30})(?:\/reels)?\/?$/i.exec(url.pathname)?.[1] :
      platform === 'tiktok' ? /^\/@([\w.]{1,32})\/?$/.exec(url.pathname)?.[1] : null;
    if (!platform || !handle || (platform === 'instagram' && /^(accounts|explore|direct|stories|reels|p|reel|about)$/i.test(handle))) return null;
    return { platform, handle, url: platform === 'tiktok' ? 'https://www.tiktok.com/@' + handle + '/' : 'https://www.instagram.com/' + handle + '/reels/' } as const;
  } catch { return null; }
}

export function hasProfileReader(backgroundTikTok = false) {
  if (typeof document === 'undefined') return false;
  let ready = false;
  const mark = (event: Event) => { ready ||= !backgroundTikTok || (event as CustomEvent).detail === 'background-tiktok'; };
  document.addEventListener('proovd:profile-ready', mark);
  document.dispatchEvent(new Event('proovd:profile-ping'));
  document.removeEventListener('proovd:profile-ready', mark);
  return ready;
}

type Profile = NonNullable<ReturnType<typeof profileTarget>>;
export interface Capture {
  accountId?: string;
  profileRestricted?: boolean;
  gridOrder?: string[];
  postViews?: Record<string, number>;
  minimumAge?: number;
  verificationRequired?: boolean;
  totalPosts?: number;
  error?: string;
  platform?: string;
  handle?: string;
  audience?: string | null;
  posts?: { id: string; url: string; title: string | null; views: number | null; cover: string | null }[];
}

function readGrid(url: string, interactive: boolean) {
  return new Promise<Capture>(resolve => {
    const id = crypto.randomUUID();
    function finish(result: Capture) {
      clearTimeout(timer);
      document.removeEventListener('proovd:profile-result', receive);
      resolve(result);
    }
    function receive(event: Event) {
      try {
        const data = JSON.parse((event as CustomEvent<string>).detail);
        if (data.id === id) finish(data);
      } catch { /* Ignore messages from other listeners. */ }
    }
    const timer = setTimeout(() => finish({ error: 'The profile reader timed out. Reopen the profile and try again.' }),
      profileTarget(url)?.platform === 'tiktok' ? 575_000 : 75_000);
    document.addEventListener('proovd:profile-result', receive);
    document.dispatchEvent(new CustomEvent('proovd:profile-read', { detail: JSON.stringify({ id, url, interactive }) }));
  });
}

function uploadedOrder(id: string, platform: string) {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
  return platform === 'tiktok' ? BigInt(id) : [...id].reduce((n, c) => n * 64n + BigInt(alphabet.indexOf(c)), 0n);
}

function publicCover(raw: unknown, platform: string) {
  if (typeof raw !== 'string') return null;
  try {
    const url = new URL(raw);
    const cdn = platform === 'instagram' ? /(?:^|\.)(?:cdninstagram\.com|fbcdn\.net|instagram\.com)$/ :
      /(?:^|\.)(?:tiktokcdn(?:-[a-z]+)?\.com|tiktokcdn(?:-[a-z]+)?\.net|tiktokv(?:-[a-z]+)?\.com|ttwstatic\.com|tiktok\.com)$/;
    return url.protocol === 'https:' && !url.port && !url.username && !url.password && cdn.test(url.hostname) ? url.href : null;
  } catch { return null; }
}

const compactViews = String.raw`(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?\s*[KMB]?`;
function gridCount(raw: string, allowNumber = false) {
  const units = '(?:views?|plays?|video views?|play count|view count)';
  const text = raw.trim();
  const count = new RegExp('(?:^|\\s)(' + compactViews + ')\\s*' + units + '\\b', 'i').exec(text)?.[1]
    ?? new RegExp('\\b' + units + '\\s*:?\\s*(' + compactViews + ')(?![\\w.,])', 'i').exec(text)?.[1]
    ?? (allowNumber && new RegExp('^' + compactViews + '$', 'i').test(text) ? text : null);
  if (!count) return null;
  const scale: Record<string, number> = { K: 1e3, M: 1e6, B: 1e9 };
  const n = Math.round(parseFloat(count.replaceAll(',', '')) * (scale[count.trim().slice(-1).toUpperCase()] ?? 1));
  return Number.isSafeInteger(n) ? n : null;
}

function tileViews(anchor: Element, reel: boolean) {
  const tile = anchor.closest('[data-e2e="user-post-item"]') ?? anchor;
  const known = tile.querySelector('[data-e2e="video-views"]');
  if (known) return gridCount(known.textContent ?? '', true);
  let playCounter = false;
  for (const node of [tile, ...tile.querySelectorAll('[aria-label], [title]')]) {
    const label = node.getAttribute('aria-label') || node.getAttribute('title') || '';
    const count = gridCount(label);
    if (count !== null) return count;
    if (/^(?:plays?|views?|play count|view count)(?: icon)?$/i.test(label)) {
      playCounter = true;
      const nearby = gridCount(node.parentElement?.nextElementSibling?.textContent ?? '', true)
        ?? gridCount(node.parentElement?.textContent ?? '', true);
      if (nearby !== null) return nearby;
    }
  }
  const socialCounts = tile.querySelector('[aria-label*="like" i], [aria-label*="comment" i]');
  return gridCount(tile.textContent ?? '', (reel || playCounter) && !socialCounts);
}

/** Keep every count in the pasted selection, even when only the latest 30 posts are offered for display. */
export function copiedGrid(target: Profile, html: string, plain: string): Capture {
  const posts = new Map<string, NonNullable<Capture['posts']>[number]>();
  const read = (link: string, views: number | null, title: string | null, cover: string | null) => {
    let url: URL;
    try { url = new URL(link, target.url); } catch { return; }
    if (url.hostname.replace(/^www\./, '') !== new URL(target.url).hostname.replace(/^www\./, '')) return;
    const parts = url.pathname.split('/').filter(Boolean);
    if (target.platform === 'tiktok' && parts[0]?.toLowerCase() !== '@' + target.handle.toLowerCase()) return;
    if (target.platform === 'instagram' && parts.length > 2 && parts[0]?.toLowerCase() !== target.handle.toLowerCase()) return;
    const address = readVideoAddress(url.href);
    if (!address?.id || address.platform !== target.platform) return;
    const old = posts.get(address.id);
    posts.set(address.id, { id: address.id, url: address.url, title: old?.title ?? title?.trim().slice(0, 200) ?? null,
      views: views ?? old?.views ?? null, cover: old?.cover ?? publicCover(cover, target.platform) });
  };
  const template = document.createElement('template');
  template.innerHTML = html;
  for (const anchor of template.content.querySelectorAll('a[href]')) {
    if (anchor.closest('header,nav,aside,footer')) continue;
    const href = anchor.getAttribute('href')!;
    const img = anchor.querySelector('img');
    read(href, tileViews(anchor, /\/(?:reels?|video)\//.test(href)), img?.alt || null, img?.getAttribute('src')
      ?? /^url\(["']?(.*?)["']?\)$/.exec(anchor.querySelector<HTMLElement>('[style*="background-image"]')?.style.backgroundImage ?? '')?.[1] ?? null);
  }
  // A plain-text paste can pair a permalink with its count on the same or the next line.
  const links = [...plain.matchAll(/https?:\/\/[^\s<>"')\]]+/gi)];
  for (const [at, match] of links.entries()) {
    const after = plain.slice(match.index! + match[0].length, links[at + 1]?.index).trim();
    const firstLine = after.split(/\r?\n/, 1)[0] ?? '';
    read(match[0], gridCount(firstLine, true), null, null);
  }
  return { platform: target.platform, handle: target.handle, posts: [...posts.values()] };
}

function visiblePosts(posts: Map<string, ListedVideo>, platform: string, gridOrder?: string[]) {
  if (platform === 'instagram' && gridOrder?.length) {
    return [...new Set(gridOrder)].flatMap(id => posts.has(id) ? [posts.get(id)!] : []).slice(0, 30);
  }
  return [...posts].sort(([a], [b]) => uploadedOrder(a, platform) > uploadedOrder(b, platform) ? -1 : 1).slice(0, 30).map(([, item]) => item);
}

/** Older servers used lifetimeViews for a complete public TikTok catalog. */
function publicTikTokMetrics(result: ChannelLookup): ChannelLookup {
  if (result.platform !== 'tiktok' || result.lifetimeViews === undefined) return result;
  const { lifetimeViews, ...rest } = result;
  return { ...rest, publicPostViewsTotal: rest.publicPostViewsTotal ?? lifetimeViews };
}

export function keepProfilePosts(fresh: ChannelLookup, earlier: ChannelLookup): ChannelLookup {
  const platform = fresh.platform;
  if (fresh.profileRestricted && !fresh.videos.length) return fresh;
  if ((platform !== 'instagram' && platform !== 'tiktok') || platform !== earlier.platform) return fresh;
  if (fresh.tiktokAccountId && earlier.tiktokAccountId && fresh.tiktokAccountId !== earlier.tiktokAccountId) return fresh;
  const completed = platform === 'tiktok' && fresh.publicPostViewsTotal !== undefined;
  const latestPicker = platform === 'tiktok' && fresh.counting === false && fresh.videos.length >= Math.min(30, fresh.totalPosts ?? 30)
    ? new Set(fresh.videos.map(video => readVideoAddress(video.url)?.id)) : null;
  const posts = new Map<string, ListedVideo>();
  for (const item of [...earlier.videos, ...fresh.videos]) {
    const id = readVideoAddress(item.url)?.id;
    if (!id || (latestPicker && !latestPicker.has(id)) || (completed && !Object.hasOwn(fresh.postViews ?? {}, id))) continue;
    const old = posts.get(id);
    posts.set(id, old ? { ...item, thumbnail: item.thumbnail ?? old.thumbnail, coverSource: item.coverSource ?? old.coverSource,
      title: item.title || old.title, views: item.views ?? old.views, likes: item.likes ?? old.likes, publishedAt: item.publishedAt ?? old.publishedAt } : item);
  }
  const gridOrder = fresh.gridOrder ?? earlier.gridOrder;
  const videos = visiblePosts(posts, platform, gridOrder);
  return { ...fresh, ...(gridOrder ? { gridOrder } : {}), ...(!latestPicker && !completed && (earlier.postViews || fresh.postViews) ? { postViews: { ...earlier.postViews, ...fresh.postViews } } : {}), videos, listed: videos.length > 0, note: videos.length === 30 && !fresh.previousImportAt ? null : fresh.note };
}

/** Follow the job started by the explicit import while the admin keeps working. */
export function watchTikTokResult(link: string, initial: ChannelLookup, update: (result: ChannelLookup) => void) {
  const target = profileTarget(link);
  if (target?.platform !== 'tiktok' || initial.platform !== 'tiktok' || !initial.counting || initial.profileRestricted) return;
  const controller = new AbortController();
  let previous = initial;
  let failures = 0;
  let timer: ReturnType<typeof setTimeout>;
  async function poll() {
    try {
      const reply = await call<ChannelLookup | null>('/api/admin/affiliate-channel/tiktok-result/' + encodeURIComponent(target!.handle), { signal: controller.signal });
      if (controller.signal.aborted) return;
      if (!reply) { update({ ...previous, counting: false, note: 'The account scan expired. Read this creator again to refresh it.' }); return; }
      const fresh = publicTikTokMetrics(reply);
      if (fresh.platform !== 'tiktok' || fresh.profile.handle?.toLowerCase() !== '@' + target!.handle.toLowerCase()) return;
      if (fresh.tiktokAccountId && previous.tiktokAccountId && fresh.tiktokAccountId !== previous.tiktokAccountId) return;
      if (fresh.profileRestricted) { update(fresh); return; }
      failures = 0;
      previous = keepProfilePosts({ ...fresh, profile: { ...fresh.profile, photo: fresh.profile.photo ?? previous.profile.photo,
        name: fresh.profile.name ?? previous.profile.name }, audience: fresh.audience ?? previous.audience,
        audienceCount: fresh.audienceCount ?? previous.audienceCount, tiktokAccountId: fresh.tiktokAccountId ?? previous.tiktokAccountId }, previous);
      if (!fresh.counting) {
        const complete = await withBrowserPosts(link, async () => previous);
        if (!controller.signal.aborted) update(complete);
        return;
      }
      update(previous);
    } catch {
      if (controller.signal.aborted) return;
      if (++failures >= 3) { update({ ...previous, counting: false, note: 'The account scan is unavailable. Try reading this creator again.' }); return; }
    }
    timer = setTimeout(poll, 3500);
  }
  timer = setTimeout(poll, 1000);
  return () => { controller.abort(); clearTimeout(timer); };
}

function publicViewCounts(profile: ChannelLookup) {
  const counts = { ...profile.postViews };
  for (const video of profile.videos) {
    const address = readVideoAddress(video.url);
    if (address?.id && address.platform === profile.platform && video.views != null && Number.isSafeInteger(video.views) && video.views >= 0) {
      counts[address.id] ??= video.views;
    }
  }
  return Object.keys(counts).length ? { ...profile, postViews: counts } : profile;
}

export function mergeProfileGrid(target: Profile, base: ChannelLookup, grid: Capture): ChannelLookup {
  const matched = grid.platform === target.platform && grid.handle?.toLowerCase() === target.handle.toLowerCase();
  if (matched && target.platform === 'tiktok' && grid.profileRestricted) {
    return { ...base, lifetimeViews: undefined, publicPostViewsTotal: undefined, profileRestricted: true, listed: false, videos: [], postViews: {}, note: 'This TikTok account is private.' };
  }
  if (target.platform === 'tiktok' && base.tiktokAccountId && grid.accountId && grid.accountId !== base.tiktokAccountId) return base;
  if (target.platform === 'tiktok' && base.publicPostViewsTotal !== undefined) return base;
  const videos = new Map<string, ListedVideo>();
  for (const item of base.videos) {
    const address = readVideoAddress(item.url);
    if (address?.id && address.platform === target.platform) videos.set(address.id, item);
  }
  for (const post of matched && Array.isArray(grid.posts) ? grid.posts : []) {
    if (typeof post?.url !== 'string') continue;
    const address = readVideoAddress(post.url);
    if (!address?.id || address.id !== post.id || address.platform !== target.platform) continue;
    if (target.platform === 'tiktok' && new URL(address.url).pathname.split('/')[1]?.toLowerCase() !== '@' + target.handle.toLowerCase()) continue;
    const known = videos.get(address.id);
    videos.set(address.id, {
      url: address.url, platform: target.platform, title: known?.title || post.title?.slice(0, 200) || null,
      thumbnail: known?.thumbnail ?? null, coverSource: known?.coverSource || publicCover(post.cover, target.platform),
      views: (target.platform === 'tiktok' ? known?.views : null) ?? (Number.isSafeInteger(post.views) && post.views! >= 0 ? post.views : known?.views ?? null),
      likes: known?.likes ?? null, publishedAt: known?.publishedAt ?? null,
    });
  }
  const extraCounts = matched ? Object.entries(grid.postViews ?? {}).filter(([id, n]) =>
    (target.platform === 'instagram' ? /^[\w-]{5,40}$/ : /^\d{8,25}$/).test(id) && Number.isSafeInteger(n) && n >= 0) : [];
  const postViews = Object.fromEntries([...extraCounts, ...[...videos].flatMap(([id, post]) => post.views === null ? [] : [[id, post.views]])]);
  if (target.platform === 'tiktok') Object.assign(postViews, base.postViews);
  const gridOrder = matched && Array.isArray(grid.gridOrder) ? grid.gridOrder : base.gridOrder;
  const sorted = visiblePosts(videos, target.platform, gridOrder);
  const totalPosts = matched && Number.isSafeInteger(grid.totalPosts) && grid.totalPosts! >= 0 ? grid.totalPosts : base.totalPosts;
  const pickerSize = target.platform === 'tiktok' ? Math.min(30, totalPosts ?? 30) : 30;
  const count = matched && typeof grid.audience === 'string' ? grid.audience.trim() : '';
  const exact = /^[\d,]+$/.test(count) ? Number(count.replaceAll(',', '')) : undefined;
  const gate = matched && target.platform === 'instagram' && Number.isInteger(grid.minimumAge) &&
    grid.minimumAge! > 0 && grid.minimumAge! <= 99
    ? 'Instagram limits posts from @' + target.handle + ' to viewers aged ' + grid.minimumAge + ' and over.' : null;
  const restriction = !sorted.length && (gate || (base.profileRestricted ? base.note : null));
  let note: string | null = null;
  if (restriction) note = restriction;
  else if (pickerSize === 0) note = (grid.verificationRequired ?? base.verificationRequired) ?
    'TikTok requested verification before showing any public posts.' : 'TikTok reports that this account has no public posts.';
  else if (sorted.length < pickerSize) {
    note = [base.note, grid.verificationRequired ? 'TikTok requested verification.' : grid.error,
      sorted.length ? 'Read ' + sorted.length + ' of the requested ' + pickerSize + ' posts from this profile.' : null].filter(Boolean).join(' ') || null;
  }
  return { ...base, ...(totalPosts === undefined ? {} : { totalPosts }),
    ...(matched && target.platform === 'tiktok' && grid.verificationRequired !== undefined ? { verificationRequired: grid.verificationRequired } : {}),
    ...(gridOrder ? { gridOrder } : {}), ...(Object.keys(postViews).length ? { postViews: { ...base.postViews, ...postViews } } : {}), ...(restriction ? { profileRestricted: true } : {}), listed: sorted.length > 0, videos: sorted,
    ...(base.audienceCount === undefined && exact !== undefined && Number.isSafeInteger(exact) ? { audienceCount: exact } : {}),
    audience: base.audience ?? (count ? count + ' followers' : null),
    note };
}

type SavedGrid = { at: number; handle: string; accountId?: string; grid: Capture };
const historyKey = 'proovd.admin.tiktokImports.v1';
const historyAge = 7 * 24 * 60 * 60 * 1000;

function rememberTikTok(target: Profile, fresh: ChannelLookup) {
  if (target.platform !== 'tiktok' || fresh.platform !== 'tiktok' || !fresh.videos.length || fresh.profileRestricted) return fresh;
  const handle = target.handle.toLowerCase();
  const posts: NonNullable<Capture['posts']> = [];
  for (const video of fresh.videos) {
    const address = readVideoAddress(video.url);
    if (address?.platform !== 'tiktok' || !address.id || new URL(address.url).pathname.split('/')[1]?.toLowerCase() !== '@' + handle) return fresh;
    posts.push({ id: address.id, url: address.url, title: video.title, views: video.views, cover: publicCover(video.coverSource, 'tiktok') });
  }
  const now = Date.now();
  const grid: Capture = { platform: 'tiktok', handle, posts, postViews: fresh.postViews };
  let result = fresh;
  try {
    const saved: SavedGrid[] = JSON.parse(localStorage.getItem(historyKey) ?? '[]');
    const recent = saved.filter(entry => entry.at <= now && now - entry.at <= historyAge);
    const old = recent.find(entry => entry.handle === handle);
    const counts = fresh.postViews ?? {};
    const pickerFull = posts.length >= Math.min(30, fresh.totalPosts ?? 30);
    const useFresh = pickerFull && (fresh.counting === false || fresh.totalPosts === Object.keys(counts).length);
    let at = Math.min(now, fresh.previousImportAt ?? now);
    // Successive public previews can have no posts in common. Compare the creator ID even if the handle was reassigned.
    const sameAccount = old?.accountId && fresh.tiktokAccountId ? old.accountId === fresh.tiktokAccountId :
      old?.grid.posts?.some(item => posts.some(post => post.id === item.id));
    if (!useFresh && sameAccount && old?.grid.posts) {
      const freshIds = new Set(posts.map(post => post.id));
      const older = old.grid.posts.some(post => !freshIds.has(post.id)) || Object.keys(old.grid.postViews ?? {}).some(id => !(id in counts));
      if (older) {
        const merged = mergeProfileGrid(target, fresh, old.grid);
        if (fresh.totalPosts === undefined || Object.keys(merged.postViews ?? {}).length <= fresh.totalPosts) {
          at = Math.min(at, old.at);
          result = { ...merged, previousImportAt: at, note: 'Includes posts or view counts from the import on ' + new Date(at).toLocaleDateString() + '.' };
          grid.postViews = merged.postViews;
          const byId = new Map([...old.grid.posts, ...posts].map(post => [post.id, post]));
          grid.posts = merged.videos.flatMap(video => { const post = byId.get(readVideoAddress(video.url)?.id ?? ''); return post ? [post] : []; });
        }
      }
    }
    // Keep links and counters only, with no inline image data or browser credentials.
    localStorage.setItem(historyKey, JSON.stringify([{ at, handle, accountId: fresh.tiktokAccountId ?? (sameAccount ? old?.accountId : undefined), grid },
      ...recent.filter(item => item.handle !== handle)].slice(0, 24)));
  } catch { /* Imports still work when browser storage is full or disabled. */ }
  return result;
}

export async function withBrowserPosts(url: string, fetchProfile: () => Promise<ChannelLookup>, pasted?: Capture, interactive = false): Promise<ChannelLookup> {
  const target = profileTarget(url);
  if (!target) return fetchProfile();
  if (!pasted && !hasProfileReader(target.platform === 'tiktok' && !interactive)) {
    const profile = publicTikTokMetrics(await fetchProfile());
    if (!profile.videos.length) return profile;
    const result = publicViewCounts(profile);
    if (result.videos.length >= Math.min(30, result.totalPosts ?? 30)) return rememberTikTok(target, result);
    return rememberTikTok(target, { ...result, note: profile.note || 'The public preview supplied ' + result.videos.length + ' posts.' });
  }
  // Instagram can identify gated accounts without opening a browser tab. An explicitly pasted grid is local input.
  const server = await fetchProfile().then(publicTikTokMetrics).catch(() => null);
  if (!pasted && server?.profileRestricted) return server;
  if (!pasted && !interactive && server) {
    const result = publicViewCounts(server);
    if (target.platform === 'tiktok' && (result.verificationRequired || result.counting)) return rememberTikTok(target, result);
    const pickerFull = result.videos.length >= Math.min(30, result.totalPosts ?? 30);
    if (pickerFull) return rememberTikTok(target, result);
  }
  const grid = await (pasted ?? readGrid(target.url, interactive));
  const base = server ?? { platform: target.platform, videos: [], listed: false, sitePictures: [], suggested: [],
    profile: { handle: '@' + target.handle, name: null, photo: null }, audience: null, note: 'The public preview was unavailable.' };
  const merged = rememberTikTok(target, mergeProfileGrid(target, base, grid));
  if (!pasted && target.platform === 'tiktok' && grid.accountId && grid.accountId === server?.tiktokAccountId && grid.posts?.length) {
    const saved = await call<{ saved: boolean }>('/api/admin/affiliate-channel/tiktok-history/' + encodeURIComponent(target.handle.toLowerCase()),
      { method: 'POST', body: JSON.stringify(grid) }).catch(() => null);
    if (!saved?.saved) return { ...merged, note: [merged.note, 'This browser import is available in this session.'].filter(Boolean).join(' ') };
  }
  return merged;
}
