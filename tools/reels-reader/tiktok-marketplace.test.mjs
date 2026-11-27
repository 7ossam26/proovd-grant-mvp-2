import assert from 'node:assert/strict';
import test from 'node:test';
import { mergeTikTokSources, readMarketplacePosts } from './tiktok-marketplace.mjs';

const id = n => String(7200000000000000000n + BigInt(n));
const post = n => ({ video_id: id(n), video_views: n, caption: String(n) });
const page = (posts, has_more, cursor) => Response.json({ code: 0, data: { posts, page_info: { has_more, cursor } } });

test('pages beyond the picker, counts overlapping posts once, and keeps the newest 30', async () => {
  const all = Array.from({ length: 76 }, (_, i) => post(75 - i));
  const pages = [page(all.slice(0, 22), true, 80), page(all.slice(21, 48), true, 40), page(all.slice(47), false, 0)];
  const cursors = [];
  const early = [];
  const result = await readMarketplacePosts('maya.2', '123', 'example', r => early.push(r), async (url, options) => {
    const request = new URL(url);
    assert.equal(request.hostname, 'business-api.tiktok.com');
    assert.equal(request.searchParams.get('handle_name'), 'maya.2');
    assert.equal(request.searchParams.get('tto_tcm_account_id'), '123');
    assert.equal(options.headers['Access-Token'], 'example');
    cursors.push(request.searchParams.get('cursor'));
    return pages.shift();
  });
  assert.deepEqual(cursors, [null, '80', '40']);
  assert.equal(early[0].posts.length, 30);
  assert.deepEqual(result.posts.map(p => p.id), all.slice(0, 30).map(p => p.video_id));
  assert.equal(Object.keys(result.postViews).length, 76);
  assert.equal(Object.values(result.postViews).reduce((sum, views) => sum + views, 0), 2850);
  assert.equal(result.postViews[id(0)], 0);
  assert.equal(result.totalPosts, undefined);
  const grid = { platform: 'tiktok', handle: 'maya.2', totalPosts: 107, posts: [], postViews: { [id(1)]: 10, [id(99)]: 3 } };
  const combined = mergeTikTokSources(grid, result);
  assert.equal(combined.totalPosts, 107);
  assert.equal(combined.postViews[id(1)], 1);
  assert.equal(Object.keys(combined.postViews).length, 77);
});

test('retains the first page if TikTok stops pagination or rejects the next request', async () => {
  for (const last of [page([post(1)], true, 5), Response.json({}, { status: 429 })]) {
    const pages = [page([post(1)], true, 5), last];
    const result = await readMarketplacePosts('second_creator', '123', 'example', () => {}, async () => pages.shift());
    assert.equal(pages.length, 0);
    assert.deepEqual(result.postViews, { [id(1)]: 1 });
    assert.equal(result.totalPosts, undefined);
  }
  const denied = await readMarketplacePosts('outside_marketplace', '123', 'example', () => {}, async () => Response.json({ code: 4 }));
  assert.equal(denied, null);
});
