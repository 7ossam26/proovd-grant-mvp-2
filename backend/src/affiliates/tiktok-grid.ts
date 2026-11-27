import { confirmedPublicViews, gridCounts } from './profile-grid.js';
import { readVideoAddress } from './showcase-shape.js';
import type { ListedVideo } from './showcase.js';

export function publicTikTokCover(raw: unknown) {
  if (typeof raw !== 'string' || raw.length > 2000) return null;
  try {
    const url = new URL(raw);
    return url.protocol === 'https:' && !url.port && !url.username && !url.password &&
      /(?:^|\.)(?:tiktokcdn(?:-[a-z]+)?\.(?:com|net)|ttwstatic\.com|tiktok\.com)$/.test(url.hostname) ? url.href : null;
  } catch { return null; }
}

/** The picker and the account-wide public play counters have different limits. */
export function readTiktokGrid(raw: unknown, handle: string) {
  const videos = new Map<string, ListedVideo>();
  const grid = raw as { platform?: string; handle?: string; posts?: unknown[]; postViews?: unknown;
    accountId?: string; exactPostViews?: unknown; lifetimeViews?: unknown; verificationRequired?: boolean; profileRestricted?: boolean; counting?: boolean; totalPosts?: number; audience?: string } | null;
  const matched = grid?.platform === 'tiktok' && typeof grid.handle === 'string' && grid.handle.toLowerCase() === handle.toLowerCase();
  const counts = gridCounts(matched ? grid.postViews : null, 'tiktok');
  const exactCounts = gridCounts(matched ? grid.exactPostViews : null, 'tiktok');
  if (matched && Array.isArray(grid.posts)) for (const row of grid.posts) {
    if (!row || typeof row !== 'object') continue;
    const post = row as Record<string, unknown>;
    const address = typeof post.url === 'string' ? readVideoAddress(post.url) : null;
    if (!address?.id || address.platform !== 'tiktok' || address.id !== post.id ||
      new URL(address.url).pathname.split('/')[1]?.toLowerCase() !== '@' + handle.toLowerCase()) continue;
    const views = exactCounts[address.id] ?? counts[address.id] ?? (typeof post.views === 'number' && Number.isSafeInteger(post.views) && post.views >= 0 && post.views < 1e15 ? post.views : null);
    if (views !== null) counts[address.id] = views;
    videos.set(address.id, { url: address.url, platform: 'tiktok', title: typeof post.title === 'string' ? post.title.slice(0, 200) : null,
      thumbnail: null, coverSource: publicTikTokCover(post.cover), views, likes: null, publishedAt: null });
  }
  const totalPosts = matched && typeof grid.totalPosts === 'number' && Number.isSafeInteger(grid.totalPosts) && grid.totalPosts >= 0 ? grid.totalPosts : null;
  const audience = matched && typeof grid.audience === 'string' && /^[\d,.]+\s*[KMB]?$/i.test(grid.audience) ? grid.audience + ' followers' : null;
  const accountId = matched && typeof grid.accountId === 'string' && /^\d{1,25}$/.test(grid.accountId) ? grid.accountId : null;
  const lifetimeViews = matched && !grid.profileRestricted ? confirmedPublicViews(grid.lifetimeViews, totalPosts, exactCounts) : undefined;
  return { videos, counts: lifetimeViews === undefined ? counts : { ...exactCounts }, exactCounts, totalPosts, lifetimeViews, audience, accountId, profileRestricted: matched && grid.profileRestricted === true,
    counting: matched && grid.counting === true, verificationRequired: matched && grid.verificationRequired === true };
}
