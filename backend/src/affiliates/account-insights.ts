import { readChannelAddress } from './showcase.js';
import type { AccountInsights } from './showcase-shape.js';

export type SocialPlatform = 'youtube' | 'instagram' | 'tiktok' | 'x';
export interface SocialAccount { platform: SocialPlatform; url: string; handle: string }

export function socialAccount(raw: unknown): SocialAccount | null {
  if (typeof raw !== 'string' || raw.length > 500 || !raw.trim()) return null;
  let url: URL;
  try { url = new URL(/^https?:\/\//i.test(raw) ? raw : 'https://' + raw); } catch { return null; }
  if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password || url.port) return null;
  const host = url.hostname.toLowerCase().replace(/^(?:www|m)\./, '');
  const path = url.pathname.replace(/\/+$/, '');
  const handle = (path.split('/')[1] ?? '').replace(/^@/, '').toLowerCase();
  if (['x.com', 'twitter.com'].includes(host) && /^\/[\w]{1,15}$/.test(path) &&
      !['home','explore','search','settings','notifications','messages','compose','intent','i','share','login'].includes(handle))
    return { platform: 'x', handle, url: 'https://x.com/' + handle };
  const channel = readChannelAddress(url.href);
  if (host === 'youtube.com' && channel?.youtubePath && /^\/(?:@[\w.-]+|(?:channel|c|user)\/[\w.-]+)(?:\/(?:videos|shorts|streams|featured|about))?$/i.test(path)) {
    const canonical = channel.handle ? channel.youtubePath.toLowerCase() : channel.youtubePath;
    return { platform: 'youtube', handle: channel.handle?.slice(1).toLowerCase() ?? '', url: 'https://www.youtube.com' + canonical };
  }
  if (host === 'instagram.com' && channel?.handle && /^\/[\w.]+(?:\/reels)?$/i.test(path))
    return { platform: 'instagram', handle, url: 'https://www.instagram.com/' + handle + '/' };
  if (host === 'tiktok.com' && channel?.handle && /^\/@[\w.]+$/.test(path))
    return { platform: 'tiktok', handle, url: 'https://www.tiktok.com/@' + handle };
  return null;
}

type Row = Record<string, unknown>;
const object = (raw: unknown): Row => raw && typeof raw === 'object' && !Array.isArray(raw) ? raw as Row : {};
const count = (v: unknown): number | null => typeof v === 'number' && Number.isSafeInteger(v) && v >= 0 ? v : null;
const lower = (v: unknown) => typeof v === 'string' ? v.toLowerCase() : '';

export function publicPostCounters(accountId: string) {
  const totals: AccountInsights = { accountId, posts: 0, complete: false, likes: 0, likesPosts: 0,
    views: 0, viewsPosts: 0, interactions: 0, engagementViews: 0, engagementPosts: 0 };
  const ids = new Set<string>();
  function add(id: unknown, viewValue: unknown, likeValue: unknown, commentValue: unknown) {
    if (typeof id !== 'string' || !id || ids.has(id)) return false;
    ids.add(id);
    totals.posts++;
    const views = count(viewValue), likes = count(likeValue), comments = count(commentValue);
    if (likes !== null) { totals.likes += likes; totals.likesPosts++; }
    if (views !== null) { totals.views += views; totals.viewsPosts++; }
    if (views !== null && views > 0 && likes !== null && comments !== null) {
      totals.interactions += likes + comments;
      totals.engagementViews += views;
      totals.engagementPosts++;
    }
    return true;
  }
  return { totals, add };
}

/** Provider result rows are read a page at a time. Owner, sample coverage and missing counters are independent. */
export function accountDataset(account: SocialAccount) {
  const { totals, add } = publicPostCounters('');
  const timeline = new Set<string>();
  const channelIds = new Set<string>();
  const instagramPostViews = new Map<string, number | null>();
  let declared: number | null = null;
  let verifiedEnd = false;
  let clean = true;
  function owner(id: unknown) {
    if (typeof id !== 'string' || !id) { clean = false; return false; }
    channelIds.add(id);
    return true;
  }
  function row(raw: unknown) {
    const r = object(raw);
    if (account.platform === 'instagram') {
      if (r.type === 'coverage' && lower(r.username) === account.handle) {
        verifiedEnd = r.reachedEndOfGrid === true && r.complete === true && !r.unreadable;
        declared = count(r.postsDelivered);
      }
      if (r.type === 'profile' && lower(r.username) === account.handle && r.isPrivate === false) owner(r.userId);
      if (r.type !== 'post') return;
      if (lower(r.ownerUsername) === account.handle) {
        if (!owner(r.ownerId)) return;
      } else if (!(r.isCollab === true && lower(r.profileUsername) === account.handle &&
          Array.isArray(r.coauthors) && r.coauthors.some(name => lower(name) === account.handle))) {
        clean = false;
        return;
      }
      const views = count(r.playCount) ?? count(r.viewCount);
      if (add(r.id, views, r.likeCountHidden === true ? null : r.likeCount, r.commentCount)) {
        const code = typeof r.url === 'string' && /^https:\/\/(?:www\.)?instagram\.com\/(?:p|reels?|tv)\/([\w-]{5,40})\/?(?:\?.*)?$/.exec(r.url)?.[1];
        if (code && !Object.hasOwn(Object.prototype, code)) instagramPostViews.set(code, views);
      }
    } else if (account.platform === 'x') {
      const author = object(r.author);
      if (lower(author.userName) !== account.handle || !owner(author.id)) { clean = false; return; }
      if (r.record_type === 'target') {
        verifiedEnd = r.verdict === 'COMPLETE';
        declared = count(author.statusesCount);
        return;
      }
      if (typeof r.id !== 'string' || !/^\d+$/.test(r.id) || r.status !== 'ok') { clean = false; return; }
      timeline.add(r.id);
      if (typeof r.isRetweet !== 'boolean') clean = false;
      if (r.isRetweet !== false) return;
      add(r.id, r.viewCount, r.likeCount, r.replyCount);
    } else if (account.platform === 'youtube') {
      if (socialAccount(r.sourceUrl)?.url !== account.url) { clean = false; return; }
      if (r.dataType === 'channel') {
        if ((account.handle && lower(r.handle) !== '@' + account.handle) ||
            (account.url.includes('/channel/') && !account.url.endsWith('/' + r.id))) { clean = false; return; }
        if (!owner(r.id)) return;
        declared = count(r.videoCount);
        const views = count(r.viewCount);
        if (views !== null) totals.accountViews = views;
        verifiedEnd = true;
        return;
      }
      if (r.dataType !== 'video') return;
      if ((account.handle && lower(r.channelHandle) !== '@' + account.handle) ||
          (account.url.includes('/channel/') && !account.url.endsWith('/' + r.channelId)) || !owner(r.channelId)) { clean = false; return; }
      add(r.id, r.viewCount, r.likeCount, r.commentCount);
    }
  }
  function finish(includePostViews = true): AccountInsights | null {
    const delivered = account.platform === 'x' ? timeline.size : totals.posts;
    if (channelIds.size !== 1 || (!delivered && totals.accountViews === undefined && !(verifiedEnd && declared === 0))) return null;
    totals.accountId = [...channelIds][0]!;
    totals.complete = clean && verifiedEnd && declared === delivered;
    return includePostViews && instagramPostViews.size > 0 && instagramPostViews.size === totals.posts
      ? { ...totals, instagramPostViews: Object.fromEntries(instagramPostViews) } : totals;
  }
  return { row, finish };
}

export function tikTokInsights(handle: string, raw: unknown): AccountInsights | null {
  const grid = object(raw);
  if (grid.platform !== 'tiktok' || grid.handle !== handle || grid.profileRestricted || typeof grid.accountId !== 'string') return null;
  const { totals, add } = publicPostCounters(grid.accountId);
  const views = object(grid.exactPostViews);
  for (const [id, counters] of Object.entries(object(grid.postInteractions))) {
    if (/^\d{8,25}$/.test(id) && Array.isArray(counters)) add(id, views[id], counters[0], counters[1]);
  }
  if (!totals.posts) return null;
  totals.complete = grid.inventoryComplete === true;
  return totals;
}
