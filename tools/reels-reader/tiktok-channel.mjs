// API.SH documents the public feed's schema at https://api.sh/docs/tiktok-channel.
const channelFields = [
  'username', 'sort', 'private', 'count', 'more_available', 'next_cursor',
  'videos.id', 'videos.url', 'videos.desc', 'videos.cover', 'videos.author',
  'videos.author_stats', 'videos.stats', 'videos.private_item', 'videos.author_info.private',
].join(',');

function count(value) {
  if (typeof value === 'string' && /^\d{1,15}$/.test(value)) value = Number(value);
  return Number.isSafeInteger(value) && value >= 0 && value < 1e15 ? value : null;
}

function ownedPost(row, handle) {
  if (row?.private_item === true || row?.author_info?.private === true ||
      typeof row?.author?.username !== 'string' || row.author.username.toLowerCase() !== handle ||
      typeof row.author.id !== 'string' || !/^\d{1,25}$/.test(row.author.id) ||
      typeof row.id !== 'string' || !/^\d{8,25}$/.test(row.id) || typeof row.url !== 'string') return null;
  let url;
  try { url = new URL(row.url); } catch { return null; }
  const path = /^\/@([\w.]+)\/(photo|video)\/(\d{8,25})\/?$/.exec(url.pathname);
  if (url.origin !== 'https://www.tiktok.com' || url.username || url.password ||
      !path || path[1].toLowerCase() !== handle || path[3] !== row.id) return null;
  const cover = typeof row.cover === 'string' && row.cover.length <= 2000 &&
    /^https:\/\/(?:[a-z\d-]+\.)*(?:tiktokcdn(?:-[a-z]+)?\.(?:com|net)|ttwstatic\.com|tiktok\.com)\//i.test(row.cover) ? row.cover : null;
  return { id: row.id, url: 'https://www.tiktok.com/@' + handle + '/' + path[2] + '/' + row.id, cover,
    title: typeof row.desc === 'string' ? row.desc.slice(0, 200) : null, views: count(row.stats?.playCount) };
}

async function channelPage(endpoint, key, fetcher) {
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const response = await fetcher(endpoint.toString(), { headers: { 'x-api-key': key }, redirect: 'error', signal: AbortSignal.timeout(120_000) });
      if (response.ok) return await response.json();
      if (attempt === 2 || (response.status !== 429 && response.status !== 503)) return null;
      const retry = response.headers.get('retry-after');
      const delay = retry === null ? 1000 * (attempt + 1) : /^\d+$/.test(retry) ? Number(retry) * 1000 : Date.parse(retry) - Date.now();
      if (!Number.isFinite(delay) || delay > 120_000) return null;
      await new Promise(resolve => setTimeout(resolve, Math.max(0, delay)));
    } catch { return null; }
  }
}

/** The picker retains 30 posts. Counters follow every cursor from this account's latest feed. */
export async function readTikTokChannel(handle, key, fetcher = fetch, publish = () => {}) {
  if (!key || typeof handle !== 'string' || !/^[\w.]{1,32}$/.test(handle)) return null;
  handle = handle.toLowerCase();
  const endpoint = new URL('https://api.api.sh/tiktok/v1/channel');
  endpoint.search = new URLSearchParams({ username: handle, sort: 'latest', raw: '0', fields: channelFields }).toString();
  return collectTikTokChannel(handle, cursor => {
    if (cursor) endpoint.searchParams.set('cursor', cursor);
    return channelPage(endpoint, key, fetcher);
  }, publish);
}

export async function collectTikTokChannel(handle, getPage, publish = () => {}) {
  const seen = new Set();
  const cursors = new Set();
  let newest = [];
  const postViews = {};
  const postInteractions = {};
  const declaredCounts = new Set();
  let accountId, audience;
  let consistentPages = true;
  let reachedEnd = false;
  function snapshot() {
    const result = { platform: 'tiktok', handle, accountId, posts: newest, postViews, exactPostViews: postViews };
    if (audience !== undefined) result.audience = audience;
    if (declaredCounts.size === 1) {
      const [declared] = declaredCounts;
      const complete = reachedEnd && consistentPages && seen.size === declared && Object.keys(postViews).length === declared;
      if (complete || declared > seen.size) result.totalPosts = declared;
      if (complete) {
        const views = count(Object.values(postViews).reduce((sum, n) => sum + n, 0));
        if (views !== null) result.lifetimeViews = views;
      }
    }
    return result;
  }
  let duplicatePages = 0;
  let cursor;
  for (;;) {
    const page = await getPage(cursor);
    if (!page || page.success === false) break;
    if (typeof page.username !== 'string' || page.username.toLowerCase() !== handle || page.sort !== 'latest') return null;
    if (page.private === true) return { platform: 'tiktok', handle, profileRestricted: true, posts: [], postViews: {} };
    if (page.private !== false || !Array.isArray(page.videos)) return null;
    if (count(page.count) !== page.videos.length) consistentPages = false;
    const candidates = new Map(newest.map(post => [post.id, post]));
    const before = seen.size;
    for (const row of page.videos) {
      const post = ownedPost(row, handle);
      if (!post) { consistentPages = false; continue; }
      if (accountId && accountId !== row.author.id) return null;
      accountId = row.author.id;
      const total = count(row.author_stats?.videoCount);
      if (total !== null) declaredCounts.add(total);
      const followers = count(row.author_stats?.followerCount);
      const prior = postInteractions[post.id];
      postInteractions[post.id] = [count(row.stats?.diggCount) ?? prior?.[0] ?? null, count(row.stats?.commentCount) ?? prior?.[1] ?? null];
      if (followers !== null) audience = String(followers);
      if (post.views !== null) postViews[post.id] = post.views;
      seen.add(post.id);
      candidates.set(post.id, { ...post, views: postViews[post.id] ?? null });
    }
    reachedEnd = page.more_available === false && page.next_cursor === null;
    newest = [...candidates.values()].sort((a,b) => b.id.length - a.id.length || b.id.localeCompare(a.id)).slice(0, 30);
    duplicatePages = seen.size === before ? duplicatePages + 1 : 0;
    if (page.more_available !== true || typeof page.next_cursor !== 'string' ||
        !page.next_cursor.trim() || page.next_cursor.length > 256 || cursors.has(page.next_cursor) || duplicatePages >= 2) break;
    publish(snapshot());
    cursors.add(page.next_cursor);
    cursor = page.next_cursor;
  }
  if (!seen.size) return null;
  return { ...snapshot(), postInteractions,
    inventoryComplete: reachedEnd && consistentPages && declaredCounts.size === 1 && declaredCounts.has(seen.size) };
}
