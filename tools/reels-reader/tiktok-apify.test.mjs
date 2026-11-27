import assert from 'node:assert/strict';
import test from 'node:test';
import { readApifyTikTok } from './tiktok-apify.mjs';

function video(number, total = 600) {
  const id = String(7200000000000000000n + BigInt(number));
  return { id, url: 'https://www.tiktok.com/@maya.2/video/' + id, text: 'Video ' + number,
    coverUrl: 'https://p16.tiktokcdn-us.com/cover', author: { id: '123', username: 'maya.2', videos: total, followers: 42 },
    stats: { plays: number, likes: number * 2, comments: 0 } };
}

test('one paid request returns a 30-post picker and all 600 distinct owned counters', async () => {
  const rows = Array.from({ length: 600 }, (_, i) => video(i));
  let calls = 0;
  const grid = await readApifyTikTok('MAYA.2', 'example', async (url, options) => {
    calls++;
    assert.equal(url, 'https://api.apify.com/v2/acts/serpdata~tiktok-profile-scraper/run-sync-get-dataset-items');
    assert.equal(options.method, 'POST');
    assert.equal(options.headers.Authorization, 'Bearer example');
    assert.equal(options.redirect, 'error');
    const input = JSON.parse(options.body);
    assert.deepEqual(input.profiles, ['@maya.2']);
    assert.equal(input.maxVideosPerProfile, 10_000);
    return Response.json([{ videos: rows.slice(0, 200) }, { videos: [rows[0], ...rows.slice(200)] }]);
  });
  assert.equal(calls, 1);
  assert.equal(grid.lifetimeViews, 599 * 600 / 2);
  assert.equal(grid.totalPosts, 600);
  assert.equal(Object.keys(grid.exactPostViews).length, 600);
  assert.equal(Object.keys(grid.postInteractions).length, 600);
  assert.deepEqual(grid.postInteractions[rows[1].id], [2, 0]);
  assert.equal(grid.inventoryComplete, true);
  assert.equal(grid.audience, '42');
  assert.deepEqual(grid.posts.map(row => row.id), rows.slice(-30).reverse().map(row => row.id));
});

test('withholds lifetime views when the account, response, or counts are incomplete', async () => {
  const first = video(1, 2);
  const second = video(2, 2);
  const partials = [
    [{ videos: [first] }], [{ videos: [first, { ...second, stats: {} }] }],
    [{ videos: [first, second] }, { error: 'skipped page' }],
    [{ videos: [first, { ...second, author: { ...second.author, username: 'other' } }] }],
    [{ videos: [first, { ...second, url: second.url.replace('/@maya.2/', '/@other/') }] }],
    [{ videos: [video(1, 10_001), video(2, 10_001)] }],
  ];
  for (const chunks of partials) {
    const grid = await readApifyTikTok('maya.2', 'example', async () => Response.json(chunks));
    assert.ok(grid.posts.length);
    assert.equal(grid.lifetimeViews, undefined);
  }
});

test('recovers the same slow job after a timeout and never submits another paid run', async () => {
  const calls = [];
  let requestId;
  const grid = await readApifyTikTok('maya.2', 'example', async (url, options) => {
    const { pathname, searchParams } = new URL(url);
    calls.push(options.method ?? 'GET');
    if (options.method === 'POST') {
      requestId = JSON.parse(options.body).proovdRequestId;
      return new Response(null, { status: 408 });
    }
    if (pathname.endsWith('/runs')) return Response.json({ data: { total: 2, items: ['Other', 'Ours'].map(id =>
      ({ id, defaultKeyValueStoreId: id, startedAt: new Date().toISOString(), status: 'RUNNING' })) } });
    if (pathname.includes('/Other/')) return Response.json({ proovdRequestId: 'different-import' });
    if (pathname.endsWith('/records/INPUT')) return Response.json({ proovdRequestId: requestId });
    if (pathname.endsWith('/actor-runs/Ours')) {
      assert.equal(searchParams.get('waitForFinish'), '60');
      return Response.json({ data: { status: 'SUCCEEDED', defaultDatasetId: 'Saved' } });
    }
    assert.ok(pathname.endsWith('/datasets/Saved/items'));
    return Response.json([{ videos: [video(4, 1)] }]);
  });
  assert.equal(grid.lifetimeViews, 4);
  assert.deepEqual(calls, ['POST', 'GET', 'GET', 'GET', 'GET', 'GET']);
});
