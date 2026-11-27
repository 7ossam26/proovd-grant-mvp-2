// TikTok One Public Media Insights. The access token belongs to Proovd's Marketplace account.
export async function readMarketplacePosts(handle, accountId, token, publish, fetchPage = fetch) {
  const endpoint = new URL('https://business-api.tiktok.com/open_api/v1.3/tto/tcm/creator/public/video/list/');
  endpoint.searchParams.set('tto_tcm_account_id', accountId);
  endpoint.searchParams.set('handle_name', handle);
  const cursors = new Set();
  const postViews = {};
  const newest = new Map();
  let nextUpdate = 0;
  const deadline = Date.now() + 240_000;
  const snapshot = () => ({ platform: 'tiktok', handle, posts: [...newest.values()], postViews: { ...postViews } });
  while (Date.now() < deadline) {
    try {
      const response = await fetchPage(endpoint.toString(), { headers: { 'Access-Token': token }, redirect: 'error', signal: AbortSignal.timeout(10_000) });
      if (!response.ok) break;
      const message = await response.json();
      if (message?.code !== 0 || !Array.isArray(message.data?.posts)) break;
      for (const row of message.data.posts) {
        const id = row?.video_id;
        if (typeof id !== 'string' || !/^\d{8,25}$/.test(id)) continue;
        const views = row.video_views;
        if (Number.isSafeInteger(views) && views >= 0) postViews[id] = views;
        newest.set(id, { id, url: 'https://www.tiktok.com/@' + handle + '/video/' + id,
          title: typeof row.caption === 'string' ? row.caption.slice(0, 200) : null,
          cover: typeof row.thumbnail_url === 'string' ? row.thumbnail_url : null, views: postViews[id] ?? null });
      }
      const ordered = [...newest.values()].sort((a, b) => b.id.length - a.id.length || b.id.localeCompare(a.id)).slice(0, 30);
      newest.clear();
      for (const item of ordered) newest.set(item.id, item);
      if (newest.size === 30 && Date.now() >= nextUpdate) {
        publish(snapshot());
        nextUpdate = Date.now() + 3000;
      }
      const page = message.data.page_info;
      if (page?.has_more !== true) break;
      const cursor = String(page.cursor ?? '');
      if (!/^\d+$/.test(cursor) || cursors.has(cursor)) break;
      cursors.add(cursor);
      endpoint.searchParams.set('cursor', cursor);
    } catch { break; }
  }
  // The last Marketplace page establishes what this API exposes. It supplies no lifetime account total.
  return newest.size ? snapshot() : null;
}

export function mergeTikTokSources(grid, marketplace) {
  if (!marketplace) return grid;
  if (!grid || grid.handle !== marketplace.handle || grid.platform !== 'tiktok') return { ...marketplace, exactPostViews: marketplace.postViews };
  const counts = { ...grid.postViews, ...marketplace.postViews };
  const posts = new Map((grid.posts ?? []).map(post => [post.id, post]));
  for (const post of marketplace.posts) {
    const existing = posts.get(post.id);
    posts.set(post.id, { ...post, url: existing?.url ?? post.url, title: post.title || existing?.title || null,
      cover: post.cover || existing?.cover || null, views: counts[post.id] ?? null });
  }
  return { ...grid, posts: [...posts.values()].sort((a, b) => b.id.length - a.id.length || b.id.localeCompare(a.id)).slice(0, 30),
    postViews: counts, exactPostViews: marketplace.postViews };
}
