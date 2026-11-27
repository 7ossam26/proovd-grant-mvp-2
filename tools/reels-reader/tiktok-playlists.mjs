// A creator may publish playlists on the profile. Read only links visible there and count the creator's own tiles.
export async function readLinkedPlaylists(page, grid, handle, collector, publish) {
  if (!grid || grid.handle !== handle || grid.platform !== 'tiktok' || grid.verificationRequired || grid.profileRestricted ||
      grid.posts?.length >= Math.min(30, grid.totalPosts ?? 30)) return grid;
  let links;
  try {
    links = await page.locator('a[href*="/playlist/"]:visible').evaluateAll(anchors => anchors.map(a => a.href));
  } catch { return grid; }
  const playlists = new Set();
  for (const link of links) {
    let url;
    try { url = new URL(link); } catch { continue; }
    const path = /^\/@([\w.]+)\/playlist\/[^/]+\/?$/.exec(url.pathname);
    if (url.origin === 'https://www.tiktok.com' && !url.username && !url.password && path?.[1].toLowerCase() === handle) {
      playlists.add(url.origin + url.pathname.replace(/\/$/, ''));
    }
  }
  if (!playlists.size) return grid;
  let result = grid;
  publish(result);
  for (const link of [...playlists].slice(0, 2)) {
    try {
      const response = await page.goto(link, { waitUntil: 'domcontentloaded', timeout: 12_000 });
      const destination = new URL(page.url());
      if (!response?.ok() || destination.origin + destination.pathname.replace(/\/$/, '') !== link) break;
      const playlist = await page.evaluate('(' + collector.trim() + ')(' + JSON.stringify(link) + ')');
      if (playlist?.handle !== handle || playlist.verificationRequired || playlist.profileRestricted) break;
      if (!playlist.posts?.length) continue;
      const exactPostViews = { ...result.exactPostViews, ...playlist.exactPostViews };
      const postViews = { ...result.postViews, ...playlist.postViews, ...exactPostViews };
      const posts = new Map(result.posts.map(post => [post.id, post]));
      for (const post of playlist.posts) if (!posts.has(post.id)) posts.set(post.id, post);
      result = { ...result, exactPostViews, postViews, posts: [...posts.values()]
        .sort((a, b) => b.id.length - a.id.length || b.id.localeCompare(a.id)).slice(0, 30)
        .map(post => ({ ...post, views: postViews[post.id] ?? post.views })) };
      publish(result);
      if (result.posts.length >= Math.min(30, result.totalPosts ?? 30)) break;
    } catch { break; }
  }
  return result;
}
