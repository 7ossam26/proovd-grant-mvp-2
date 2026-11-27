// Merge a short channel feed with the public tiles visible to the local reader.
export function combineTikTokAccount(channel, grid, finished = false) {
  if (!grid) return channel;
  if (grid.profileRestricted) return grid;
  const sameHandle = channel && grid.platform === 'tiktok' && channel.handle === grid.handle;
  if (!sameHandle || (channel.accountId && grid.accountId && channel.accountId !== grid.accountId)) channel = null;
  const exactPostViews = { ...channel?.exactPostViews, ...grid.exactPostViews };
  const postViews = { ...channel?.postViews, ...grid.postViews, ...exactPostViews };
  const newest = new Map((channel?.posts ?? []).map(post => [post.id, post]));
  for (const post of grid.posts ?? []) {
    const existing = newest.get(post.id);
    newest.set(post.id, { ...post, title: post.title || existing?.title || null, cover: post.cover || existing?.cover || null });
  }
  const posts = [...newest.values()].sort((a, b) => b.id.length - a.id.length || b.id.localeCompare(a.id)).slice(0, 30)
    .map(post => ({ ...post, views: postViews[post.id] ?? null }));
  const totalPosts = grid.totalPosts ?? channel?.totalPosts;
  const combined = { ...grid, accountId: grid.accountId ?? channel?.accountId, audience: grid.audience ?? channel?.audience,
    totalPosts, posts, postViews, exactPostViews };
  if (channel?.postInteractions) {
    combined.postInteractions = channel.postInteractions;
    combined.inventoryComplete = channel.inventoryComplete === true && Object.keys(postViews).every(id => Object.hasOwn(channel.postInteractions, id));
  }
  // A complete public inventory must come from one scan. A union of two incomplete lists
  // can coincidentally have the advertised length after a post has been added or deleted.
  const observed = Object.keys(grid.postViews ?? {});
  if (finished && !grid.verificationRequired && grid.accountId && observed.length === grid.totalPosts &&
      Object.keys(postViews).length === observed.length && observed.every(id => Object.hasOwn(exactPostViews, id))) {
    const lifetimeViews = observed.reduce((total, id) => total + exactPostViews[id], 0);
    if (Number.isSafeInteger(lifetimeViews) && lifetimeViews >= 0 && lifetimeViews < 1e15) combined.lifetimeViews = lifetimeViews;
  }
  return combined;
}
