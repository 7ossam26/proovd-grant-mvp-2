import assert from 'node:assert/strict';
import test from 'node:test';
import { readTikTokChannel } from './tiktok-channel.mjs';

const handle = 'maya.2';
function video(n, total = 2600) {
  const id = (7200000000000000000n + BigInt(n)).toString();
  return { id, url: 'https://www.tiktok.com/@maya.2/video/' + id, desc: 'Post ' + n,
    cover: 'https://p16-common-sign.tiktokcdn-us.com/cover', stats: { playCount: String(n) },
    author: { id: '1234', username: handle }, author_info: { private: false },
    author_stats: { followerCount: '4200', videoCount: String(total) }, private_item: false };
}
const page = (videos, overrides = {}) => ({ username: handle, private: false, sort: 'latest',
  count: videos.length, more_available: true, next_cursor: '123', videos, ...overrides });
const last = { next_cursor: null, more_available: false };
const read = data => readTikTokChannel(handle, 'example', async () => Response.json(data));

test('chooses the 30 newest from a single available page and retains every counter', async () => {
  const all = Array.from({ length: 35 }, (_, i) => video(i));
  const calls = [];
  const result = await readTikTokChannel('MAYA.2', 'example', async (url, options) => {
    calls.push({ url: new URL(url), options });
    return Response.json(page([all[0], ...all.slice(1).reverse()], last));
  });
  assert.equal(calls.length, 1);
  const { url, options } = calls[0];
  assert.equal(url.origin + url.pathname, 'https://api.api.sh/tiktok/v1/channel');
  assert.equal(url.searchParams.get('username'), handle);
  assert.equal(url.searchParams.get('sort'), 'latest');
  assert.equal(url.searchParams.has('cursor'), false);
  assert.equal(url.href.includes('example'), false);
  assert.equal(options.headers['x-api-key'], 'example');
  assert.equal(options.redirect, 'error');
  assert.equal(result.handle, handle);
  assert.equal(result.accountId, '1234');
  assert.equal(result.audience, '4200');
  assert.equal(result.totalPosts, 2600);
  assert.equal(result.lifetimeViews, undefined);
  assert.deepEqual(result.posts.map(p => p.id), all.slice(-30).reverse().map(p => p.id));
  assert.equal(result.posts[0].cover, all[34].cover);
  assert.deepEqual(result.exactPostViews, Object.fromEntries(all.map((p,i) => [p.id, i])));
});

test('fills a nine-post first page up to 30 unique owned posts with one more account request', async () => {
  const videos = Array.from({ length: 32 }, (_, i) => video(32 - i));
  const wrongOwner = { ...videos[9], author: { id: '888', username: 'other' } };
  const cursors = [];
  const result = await readTikTokChannel(handle, 'example', async url => {
    const cursor = new URL(url).searchParams.get('cursor');
    cursors.push(cursor);
    return Response.json(cursor === null ? page(videos.slice(0, 9)) : page([videos[8], wrongOwner, ...videos.slice(9)], last));
  });
  assert.deepEqual(cursors, [null, '123']);
  assert.deepEqual(result.posts.map(p => p.id), videos.slice(0, 30).map(p => p.id));
  assert.equal(result.lifetimeViews, undefined);
});

test('keeps a verified first page on a network error and rejects a changed account or private second page', async () => {
  const first = page([video(0)]);
  const responses = [
    [new Response(null, { status: 503, headers: { 'retry-after': '0' } }), 'partial'],
    [Response.json(page([video(1)], { private: true })), 'private'],
    [Response.json(page([{ ...video(1), author: { username: handle, id: '999' } }])), 'reject'],
  ];
  for (const [second, expected] of responses) {
    const result = await readTikTokChannel(handle, 'example', async url =>
      new URL(url).searchParams.has('cursor') ? second : Response.json(first));
    if (expected === 'partial') {
      assert.deepEqual(result.posts.map(post => post.id), [video(0).id]);
      assert.equal(result.lifetimeViews, undefined);
    } else if (expected === 'private') {
      assert.equal(result.profileRestricted, true);
      assert.deepEqual(result.posts, []);
    } else assert.equal(result, null);
  }
});

test('sums a genuinely complete public account including videos beyond the picker', async () => {
  const all = Array.from({ length: 33 }, (_, i) => video(i, 33));
  const result = await read(page([...all, all[1]], last));
  assert.equal(result.lifetimeViews, 528);
  assert.equal(result.posts.length, 30);
  assert.equal(result.totalPosts, 33);
  assert.equal(Object.keys(result.exactPostViews).length, 33);
});

test('publishes a selectable picker early and counts an entire multi-page account once per post', async () => {
  const all = Array.from({ length: 426 }, (_, i) => video(426 - i, 426));
  const progress = [];
  const cursors = [];
  const result = await readTikTokChannel(handle, 'example', async url => {
    const cursor = new URL(url).searchParams.get('cursor');
    cursors.push(cursor);
    const start = Number(cursor);
    const end = Math.min(start + 30, all.length);
    const rows = all.slice(Math.max(0, start - 1), end);
    return Response.json(page(rows, end === all.length ? last : { next_cursor: String(end) }));
  }, grid => progress.push({ picker: grid.posts.map(p => p.id), count: Object.keys(grid.postViews).length, total: grid.lifetimeViews }));
  const picker = all.slice(0, 30).map(p => p.id);
  assert.equal(cursors.length, 15);
  assert.equal(progress[0].count, 30);
  assert.equal(progress.at(-1).count, 420);
  assert.ok(progress.every(update => update.total === undefined));
  assert.deepEqual(progress[0].picker, picker);
  assert.deepEqual(result.posts.map(p => p.id), picker);
  assert.equal(Object.keys(result.postViews).length, 426);
  assert.equal(result.lifetimeViews, 426 * 427 / 2);
});

test('treats clipped feeds, uncertain counters, mismatched owners and expired cursors conservatively', async () => {
  const valid = [video(0, 2), video(1, 2)];
  for (const overrides of [{}, { next_cursor: null }, { more_available: false },
    { ...last, count: 30 }, { ...last, videos: [valid[0], { ...valid[1], stats: { playCount: '1.4K' } }] },
    { ...last, videos: [valid[0], video(1, 5)] },
    { ...last, videos: valid.map(p => ({ ...p, author_stats: {} })) },
    { ...last, videos: [...valid, { ...valid[1], url: valid[1].url.replace(handle, 'other') }], count: 3 }]) {
    const result = await read(page(valid, overrides));
    assert.equal(result.lifetimeViews, undefined);
    assert.equal(result.totalPosts, undefined);
  }
  const accountConflict = { ...valid[1], author: { ...valid[1].author, id: '5678' } };
  assert.equal(await read(page([valid[0], accountConflict])), null);
  for (const post of [{ ...valid[0], private_item: true }, { ...valid[0], author_info: { private: true } },
    { ...valid[0], url: valid[0].url + '1' }, { ...valid[0], author: { id: '1234', username: 'third' } }]) {
    assert.equal(await read(page([post])), null);
  }
});

test('refuses private or wrong-account responses, fails closed on quota errors, avoids calls without valid inputs', async () => {
  assert.equal((await read(page([video(0)], { private: true }))).profileRestricted, true);
  for (const overrides of [{ username: 'other' }, { sort: 'popular' }, { success: false }]) {
    assert.equal(await read(page([video(0)], overrides)), null);
  }
  let calls = 0;
  const quota = async () => { calls++; return new Response('', { status: 402 }); };
  assert.equal(await readTikTokChannel('../x', 'example', quota), null);
  assert.equal(await readTikTokChannel(handle, '', quota), null);
  assert.equal(await readTikTokChannel(handle, 'example', quota), null);
  assert.equal(calls, 1);
});
