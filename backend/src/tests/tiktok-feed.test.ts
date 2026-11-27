import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { lookupChannel } from '../affiliates/showcase.js';
import { tikTokFeedReader } from '../affiliates/tiktok-feed.js';
import { tikTokImports } from '../affiliates/tiktok-imports.js';
import type { WebGet } from '../affiliates/public-web.js';

const id = (n: number) => String(7100000000000000000n + BigInt(n));
const owner = (handle: string) => handle.startsWith('creator_') ? String(1000 + Number(handle.slice(8))) : handle === 'one' ? '111' : '222';
const post = (handle: string, n: number) => ({ video_id: id(n), title: 'Post ' + n, play_count: n,
  author: { unique_id: handle, id: owner(handle) }, cover: 'https://p16.tiktokcdn-us.com/cover', is_top: 0 });
const info = (handle: string, total: number, restricted = false) => ({
  user: { uniqueId: handle, id: owner(handle), nickname: handle, privateAccount: restricted },
  stats: { followerCount: 10_000, heartCount: 7_000_000, videoCount: total },
});
function source(answer: (path: string, handle: string, cursor: string | null) => unknown) {
  const calls: URL[] = [];
  const get: WebGet = async raw => {
    const url = new URL(raw);
    calls.push(url);
    const data = answer(url.pathname.split('/').pop()!, url.searchParams.get('unique_id')!, url.searchParams.get('cursor'));
    return { url: raw, type: 'application/json', bytes: Buffer.from(JSON.stringify({ code: 0, data })) };
  };
  return { calls, read: tikTokFeedReader(get) };
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

it('imports thirty per creator, sharing one profile and one feed request per large account across admins', async () => {
  const { calls, read } = source((path, handle) => path === 'info' ? info(handle, handle === 'one' ? 15_842 : 2_800) :
    { videos: Array.from({ length: 34 }, (_, n) => post(handle, n)), hasMore: true, cursor: '20' });
  const otherFetch = vi.fn();
  const browser = vi.fn();
  const lookup = (handle: string) => lookupChannel('https://www.tiktok.com/@' + handle, otherFetch, undefined, null, Date.now, undefined, browser, read);
  const pending = Promise.all([lookup('one'), lookup('two'), lookup('ONE')]);
  await vi.runAllTimersAsync();
  const results = await pending;
  for (const found of results) {
    expect(found).toMatchObject({ listed: true, counting: false, audienceCount: 10_000, videos: expect.any(Array) });
    if ('ok' in found) throw new Error('Account import failed');
    expect(found.videos).toHaveLength(30);
    expect(found.videos.map(row => row.url.split('/').pop())).toEqual(Array.from({ length: 30 }, (_, n) => id(33 - n)));
    expect(found.lifetimeViews).toBeUndefined();
  }
  await lookup('one');
  expect(calls.map(url => url.pathname).sort()).toEqual(['/api/user/info','/api/user/info','/api/user/posts','/api/user/posts']);
  expect(calls.every(url => !url.searchParams.has('cursor'))).toBe(true);
  expect(browser).not.toHaveBeenCalled();
  expect(otherFetch).not.toHaveBeenCalled();
});

it('stops when the picker fills and excludes duplicates, private posts and posts owned by other accounts', async () => {
  const rows = Array.from({ length: 33 }, (_, n) => post('one', n));
  const { calls, read } = source((path, handle, cursor) => path === 'info' ? info(handle, 4000) : {
    videos: cursor ? [rows[9], ...rows.slice(10), post('two', 41), { ...post('one', 42), private_item: true }] : rows.slice(0, 10),
    hasMore: true, cursor: cursor ? '21' : '20' });
  const pending = read('one');
  await vi.runAllTimersAsync();
  const result = await pending;
  expect(calls).toHaveLength(3);
  expect(calls[2].searchParams.get('cursor')).toBe('20');
  expect(result?.posts.map(row => row.id)).toEqual(rows.slice(-30).reverse().map(row => row.video_id));
  expect(result).not.toHaveProperty('lifetimeViews');
});

it('fills thirty from nine-post pages for a large creator without reading their remaining history', async () => {
  const { calls, read } = source((path, handle, cursor) => {
    if (path === 'info') return info(handle, 16_000);
    const offset = Number(cursor);
    return { videos: Array.from({ length: 9 }, (_, i) => post(handle, 16000 - offset - i)), hasMore: 1, cursor: offset + 9 };
  });
  const pending = read('one');
  await vi.runAllTimersAsync();
  const result = await pending;
  expect(result?.posts.map(row => row.id)).toEqual(Array.from({ length: 30 }, (_, i) => id(16000 - i)));
  expect(calls.map(url => url.searchParams.get('cursor'))).toEqual([null, null, '9', '18', '27']);
  expect(result).not.toHaveProperty('lifetimeViews');
});

it('stops a cursor cycle and preserves account statistics when a feed is partial', async () => {
  const { calls, read } = source((path, handle, cursor) => path === 'info' ? info(handle, 5000) : {
    videos: [post(handle, 8)], hasMore: '1', cursor: cursor === '8' ? '9' : '8' });
  const pending = read('one');
  await vi.runAllTimersAsync();
  expect(await pending).toMatchObject({ totalPosts: 5000, posts: [expect.objectContaining({ id: id(8) })] });
  expect(calls).toHaveLength(4);
});

it('publishes the first 30 through the admin job and only completes after the remaining pages are counted', async () => {
  const { calls, read } = source((path, handle, cursor) => {
    if (path === 'info') return info(handle, 82);
    const offset = Number(cursor);
    const posts = Array.from({ length: Math.min(30, 82 - offset) }, (_, i) => post(handle, 82 - offset - i));
    return { videos: posts, hasMore: offset + posts.length < 82, cursor: String(offset + posts.length) };
  });
  const browser = vi.fn();
  const jobs = tikTokImports(async (handle, publish) => {
    const result = await lookupChannel('https://www.tiktok.com/@' + handle, vi.fn(), undefined, null, Date.now,
      undefined, browser, read, publish);
    if ('ok' in result) throw new Error('Expected an account');
    return result;
  });
  const initial = jobs.read('one');
  await vi.advanceTimersByTimeAsync(1500);
  const picker = await initial;
  expect(picker.counting).toBe(true);
  expect(picker.videos).toHaveLength(30);
  expect(Object.keys(picker.postViews!)).toHaveLength(30);
  expect(picker.publicPostViewsTotal).toBeUndefined();
  const finished = jobs.completion('one');
  await vi.runAllTimersAsync();
  const result = await finished;
  expect(result?.videos.map(v => v.url)).toEqual(picker.videos.map(v => v.url));
  expect(Object.keys(result!.postViews!)).toHaveLength(82);
  expect(result).toMatchObject({ counting: false, publicPostViewsTotal: 82 * 83 / 2 });
  expect(calls).toHaveLength(4);
  expect(browser).not.toHaveBeenCalled();
});

it('queues 100 distinct creators, shares duplicate requests, and keeps polling independent of provider calls', async () => {
  let active = 0;
  let peak = 0;
  const scanned: string[] = [];
  const { read } = source((path, handle) => path === 'info' ? info(handle, 5000) : {
    videos: Array.from({ length: 35 }, (_, i) => post(handle, i)), hasMore: true, cursor: '35' });
  const jobs = tikTokImports(async handle => {
    scanned.push(handle);
    peak = Math.max(peak, ++active);
    try {
      const result = await lookupChannel('https://www.tiktok.com/@' + handle, vi.fn(), undefined, null, Date.now, undefined, vi.fn(), read);
      if ('ok' in result) throw new Error('Expected an account');
      return result;
    } finally { active--; }
  });
  const handles = Array.from({ length: 100 }, (_, i) => 'creator_' + i);
  const pending = Promise.all([...handles, 'CREATOR_0'].map(handle => jobs.read(handle)));
  expect(jobs.latest('creator_99')?.note).toMatch(/queued/i);
  expect(jobs.latest('absent')).toBeNull();
  await vi.runAllTimersAsync();
  await pending;
  expect(peak).toBe(2);
  expect(scanned).toEqual(handles);
  for (const handle of handles) {
    const result = jobs.latest(handle);
    expect(result?.counting).toBe(false);
    expect(result?.videos).toHaveLength(30);
    expect(result?.videos.every(post => post.url.includes('/@' + handle + '/'))).toBe(true);
  }
  await jobs.read('creator_99');
  expect(scanned).toHaveLength(100);
});

it('confirms a complete small public account and skips the feed for a private account', async () => {
  const { calls, read } = source((path, handle) => path === 'info' ? info(handle, 2, handle === 'two') : {
    videos: [{ ...post(handle, 0), images: ['cover.jpg'] }, post(handle, 15)], hasMore: false });
  const pending = Promise.all([read('one'), read('two')]);
  await vi.runAllTimersAsync();
  const [small, restricted] = await pending;
  expect(small).toMatchObject({ lifetimeViews: 15, totalPosts: 2 });
  expect(small?.posts[1].url).toContain('/photo/');
  expect(restricted).toMatchObject({ profileRestricted: true, posts: [] });
  expect(calls).toHaveLength(3);
});
