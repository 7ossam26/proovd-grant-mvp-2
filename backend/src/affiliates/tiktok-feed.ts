import { webGet, type WebGet } from './public-web.js';
import { publicTikTokCover } from './tiktok-grid.js';

function object(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

function count(value: unknown) {
  if (typeof value === 'string' && /^\d{1,15}$/.test(value)) value = Number(value);
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 && value < 1e15 ? value : null;
}

/** One public account lookup and one recent feed page usually fill the picker. */
export function tikTokFeedReader(get: WebGet = webGet) {
  let nextRequestAt = 0;
  async function request(path: string, params: Record<string, string>) {
    const url = new URL(path, 'https://www.tikwm.com/api/user/');
    url.search = new URLSearchParams(params).toString();
    const now = Date.now();
    const start = Math.max(now, nextRequestAt);
    nextRequestAt = start + 1100;
    if (start > now) await new Promise(resolve => setTimeout(resolve, start - now));
    try {
      const reply = await get(url.href, { maxBytes: path === 'info' ? 100_000 : 2_000_000 });
      if (!reply || reply.url !== url.href || reply.type !== 'application/json') return null;
      const payload = object(JSON.parse(reply.bytes.toString('utf8')));
      return payload.code === 0 ? object(payload.data) : null;
    } catch { return null; }
  }

  async function read(handle: string, publish?: (grid: unknown) => void) {
    const profile = await request('info', { unique_id: handle });
    const user = object(profile?.user);
    const accountId = user.id;
    if (typeof accountId !== 'string' || !/^\d{1,25}$/.test(accountId) ||
        typeof user.uniqueId !== 'string' || user.uniqueId.toLowerCase() !== handle) return null;
    const base = { platform: 'tiktok', handle, accountId };
    if (user.privateAccount === true) return { ...base, profileRestricted: true, posts: [] };
    if (user.privateAccount !== false) return null;
    const stats = object(profile?.stats);
    const totalPosts = count(stats.videoCount);
    const followers = count(stats.followerCount);
    const info = { name: typeof user.nickname === 'string' ? user.nickname.slice(0, 120) : null,
      picture: publicTikTokCover(user.avatarMedium) ?? publicTikTokCover(user.avatarThumb), followers, likes: count(stats.heartCount) };
    const seen = new Set<string>();
    let newest: { id: string; url: string; views: number | null; title: string | null; cover: string | null }[] = [];
    const postViews: Record<string, number> = {};
    const postInteractions: Record<string, [number | null, number | null]> = {};
    const unpinned = new Set<string>();
    let exhausted = false;
    let skipped = false;
    let cursor: string | undefined;
    const cursors = new Set<string>();
    function snapshot() {
      const complete = !skipped && (exhausted || totalPosts === 0) && totalPosts === seen.size && Object.keys(postViews).length === totalPosts;
      const lifetime = complete ? count(Object.values(postViews).reduce((sum, views) => sum + views, 0)) : null;
      return { ...base, info, ...(followers !== null && { audience: String(followers) }),
        ...(totalPosts !== null && (totalPosts > seen.size || (totalPosts === seen.size && (exhausted || totalPosts === 0))) && { totalPosts }),
        posts: newest,
        postViews, exactPostViews: postViews, ...(lifetime !== null && { lifetimeViews: lifetime }) };
    }
    for (let page = 0; totalPosts !== 0 && (publish || page < 30); page++) {
      const feed = await request('posts', { unique_id: handle, count: '35', ...(cursor && { cursor }) });
      if (!Array.isArray(feed?.videos)) break;
      const before = seen.size;
      const candidates = new Map(newest.map(post => [post.id, post]));
      for (const item of feed.videos) {
        const row = object(item);
        const author = object(row.author);
        const id = row.video_id;
        if (typeof id !== 'string' || !/^\d{8,25}$/.test(id) || author.id !== accountId ||
            typeof author.unique_id !== 'string' || author.unique_id.toLowerCase() !== handle ||
            row.private_item === true || row.private_item === 1 || row.private_item === '1') {
          skipped = true;
          continue;
        }
        const views = count(row.play_count);
        if (views !== null) postViews[id] = views;
        const prior = postInteractions[id];
        postInteractions[id] = [count(row.digg_count) ?? prior?.[0] ?? null, count(row.comment_count) ?? prior?.[1] ?? null];
        const kind = Array.isArray(row.images) && row.images.length ? 'photo' : 'video';
        seen.add(id);
        candidates.set(id, { id, url: 'https://www.tiktok.com/@' + handle + '/' + kind + '/' + id,
          views: postViews[id] ?? null, title: typeof row.title === 'string' ? row.title.slice(0, 200) : null,
          cover: publicTikTokCover(row.cover) ?? publicTikTokCover(row.origin_cover) });
        if (!publish && (!row.is_top || row.is_top === '0')) unpinned.add(id);
      }
      newest = [...candidates.values()].sort((a, b) => b.id.length - a.id.length || b.id.localeCompare(a.id)).slice(0, 30);
      exhausted = feed.hasMore === false || feed.hasMore === 0 || feed.hasMore === '0';
      const more = feed.hasMore === true || feed.hasMore === 1 || feed.hasMore === '1';
      const next = typeof feed.cursor === 'string' ? feed.cursor : Number.isSafeInteger(feed.cursor) ? String(feed.cursor) : '';
      if (!more || (!publish && unpinned.size >= 30) || !/^\d{1,25}$/.test(next) || cursors.has(next) || (publish && seen.size === before)) break;
      publish?.(snapshot());
      cursors.add(next);
      cursor = next;
    }
    return { ...snapshot(), postInteractions, inventoryComplete: !skipped && (exhausted || totalPosts === 0) && totalPosts === seen.size };
  }

  const cache = new Map<string, { expires: number; result: ReturnType<typeof read> }>();
  return (handle: string, publish?: (grid: unknown) => void) => {
    if (!/^[\w.]{1,32}$/.test(handle)) return Promise.resolve(null);
    handle = handle.toLowerCase();
    const key = publish ? handle + '/views' : handle;
    const cached = cache.get(key);
    if (cached && cached.expires > Date.now()) return cached.result;
    if (cache.size >= 512) {
      for (const [old, entry] of cache) if (entry.expires !== Infinity) { cache.delete(old); break; }
    }
    const entry = { expires: Infinity, result: read(handle, publish).catch(() => null) };
    cache.set(key, entry);
    void entry.result.then(result => {
      const filled = result && ('profileRestricted' in result || result.posts.length >= 30 || result.posts.length === result.totalPosts);
      entry.expires = Date.now() + (filled ? 5 * 60_000 : 30_000);
    });
    return entry.result;
  };
}
