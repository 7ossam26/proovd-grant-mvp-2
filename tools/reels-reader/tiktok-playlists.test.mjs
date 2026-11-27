import assert from 'node:assert/strict';
import test from 'node:test';
import { readLinkedPlaylists } from './tiktok-playlists.mjs';

test('counts public playlists separately from the picker and deduplicates overlapping posts', async () => {
  const root = 'https://www.tiktok.com/@maya/playlist/';
  let url;
  const visited = [];
  const page = {
    locator: () => ({ evaluateAll: async () => [root + 'one', root + 'one?lang=en', root + 'two', 'https://www.tiktok.com/@other/playlist/three', 'https://example.org/@maya/playlist/one'] }),
    goto: async link => { url = link; visited.push(link); return { ok: () => true }; },
    url: () => url,
    evaluate: async () => ({ handle: 'maya', posts: [{ id: url.endsWith('one') ? '70000002' : '70000003' }], postViews: url.endsWith('one') ? { '70000001': 100, '70000002': 8 } : { '70000002': 8, '70000003': 0 } }),
  };
  const profile = { platform: 'tiktok', handle: 'maya', totalPosts: 3, posts: [], postViews: { '70000001': 101 }, exactPostViews: { '70000001': 101 } };
  const result = await readLinkedPlaylists(page, profile, 'maya', '', () => {});
  assert.deepEqual(visited, [root + 'one', root + 'two']);
  assert.deepEqual(result.postViews, { '70000001': 101, '70000002': 8, '70000003': 0 });
  assert.deepEqual(result.posts.map(p => p.id), ['70000003', '70000002']);
});

test('stops at a verification or private profile without opening another page', async () => {
  for (const reason of ['verificationRequired', 'profileRestricted']) {
    const grid = { platform: 'tiktok', handle: 'maya', [reason]: true };
    assert.equal(await readLinkedPlaylists(null, grid, 'maya', '', () => {}), grid);
  }
});

test('keeps the 30 newest video links when the profile and a public playlist expose 45 posts', async () => {
  const root = 'https://www.tiktok.com/@another_creator/playlist/public-posts';
  const ids = Array.from({ length: 45 }, (_, i) => String(7200000000000000000n + BigInt(i)));
  const grid = list => ({ platform: 'tiktok', handle: 'another_creator', posts: list.map(id => ({ id })),
    postViews: Object.fromEntries(list.map(id => [id, 2])) });
  const page = { locator: () => ({ evaluateAll: async () => [root] }), goto: async () => ({ ok: () => true }), url: () => root,
    evaluate: async () => grid(ids.slice(15)) };
  const result = await readLinkedPlaylists(page, { ...grid(ids.slice(0, 22)), totalPosts: 45 }, 'another_creator', '', () => {});
  assert.deepEqual(result.posts.map(post => post.id), ids.slice(-30).reverse());
  assert.equal(Object.values(result.postViews).reduce((sum, views) => sum + views, 0), 90);
});
