import request from 'supertest';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import * as feeds from '../affiliates/tiktok-feed.js';
import { readShowcase } from '../affiliates/showcase.js';
import { accountInsightImports } from '../affiliates/account-insight-imports.js';
import { socialAccount } from '../affiliates/account-insights.js';
import { seedAdminReauthWindow } from '../settings/service.js';
import { createAdmin, type AdminSession } from './admin-session.js';
import { startHarness, type Harness } from './app-harness.js';

const handle = 'test.creator';
const url = 'https://www.tiktok.com/@' + handle;
let h: Harness, admin: AdminSession;
let resume!: () => void;
const olderPage = new Promise<void>(resolve => { resume = resolve; });
const calls: string[] = [];

beforeAll(async () => {
  const reader = feeds.tikTokFeedReader(async raw => {
    const page = new URL(raw);
    const cursor = page.searchParams.get('cursor');
    calls.push(page.pathname + (cursor ?? ''));
    if (cursor) await olderPage;
    const data = page.pathname.endsWith('/info') ? {
      user: { id: '101', uniqueId: handle, privateAccount: false }, stats: { videoCount: 38 },
    } : {
      hasMore: !cursor, cursor: '30',
      videos: Array.from({ length: cursor ? 8 : 30 }, (_, i) => {
        const n = (cursor ? 8 : 38) - i;
        return { video_id: String(7200000000000000000n + BigInt(n)), play_count: n, digg_count: 2, comment_count: 1,
          author: { id: '101', unique_id: handle } };
      }),
    };
    return { url: raw, type: 'application/json', bytes: Buffer.from(JSON.stringify({ code: 0, data })) };
  });
  vi.spyOn(feeds, 'tikTokFeedReader').mockReturnValue(reader);
  h = await startHarness({}, 'tiktok-import-route');
  admin = await createAdmin(h, 'views');
  await seedAdminReauthWindow(h.db, 3600);
});

afterAll(async () => { resume(); vi.restoreAllMocks(); await h?.stop(); });

it('saves a creator before the scan finishes and attaches the complete count without replacing manual analytics', async () => {
  const initial = await request(h.app).post('/api/admin/affiliate-channel/videos').set('cookie', admin.cookie).send({ url }).expect(200);
  expect(initial.body.counting).toBe(true);
  expect(initial.body.videos).toHaveLength(30);
  expect(initial.body.publicPostViewsTotal).toBeUndefined();
  const made = await request(h.app).post('/api/admin/creators').set('cookie', admin.cookie).send({
    legalName: 'Test Creator', publicHandle: '@' + handle, platform: 'tiktok', email: 'views@example.com', channelReference: url,
  }).expect(201);
  const id = made.body.prospectId as string;
  const save = (body: object) => request(h.app).put('/api/admin/creators/' + id + '/showcase').set('cookie', admin.cookie).send(body).expect(200);
  await save({ reach: { postViews: initial.body.postViews, showViews: false } });
  resume();
  await vi.waitFor(async () => {
    const current = await readShowcase(h.db, id);
    expect(current.reach).toMatchObject({ lifetimeViews: 741, lifetimeViewsFromPosts: true, showViews: false });
    expect(Object.keys(current.reach!.postViews!)).toHaveLength(38);
  }, { timeout: 10_000 });
  const final = await request(h.app).get('/api/admin/affiliate-channel/tiktok-result/' + handle).set('cookie', admin.cookie).expect(200);
  expect(final.body).toMatchObject({ publicPostViewsTotal: 741, counting: false });
  expect(final.body.videos.map((v: {url: string}) => v.url)).toEqual(initial.body.videos.map((v: {url: string}) => v.url));
  expect(calls).toHaveLength(3);
  const metrics = await request(h.app).get('/api/affiliate-channel/insights').query({ url }).set('cookie', admin.cookie).expect(200);
  expect(metrics.body).toMatchObject({ status: 'ready', snapshot: { complete: true, views: 741, likes: 76, interactions: 114, engagementPosts: 38 } });
  await save({ reach: { lifetimeViews: 1000 } });
  expect((await readShowcase(h.db, id)).reach).toEqual({ lifetimeViews: 1000 });
});

it('starts one billable X run for concurrent account imports and reads its saved counters afterward', async () => {
  const actor = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
    const endpoint = String(url);
    if (init?.method === 'POST') {
      expect(endpoint).toContain('/acts/hyperbach~x-tweet-scraper/runs');
      expect(JSON.parse(String(init.body))).toEqual({ twitterHandles: ['scan_test'], maxItems: 0 });
      return Response.json({ data: { id: 'Run101' } });
    }
    if (endpoint.includes('/actor-runs/')) return Response.json({ data: { status: 'SUCCEEDED', defaultDatasetId: 'Dataset101' } });
    const author = { id: '123', userName: 'scan_test', statusesCount: 1 };
    return Response.json([{ record_type: 'tweet', id: '321', status: 'ok', author, isRetweet: false, viewCount: 40, likeCount: 3, replyCount: 1 },
      { record_type: 'target', verdict: 'COMPLETE', author }]);
  });
  const scans = accountInsightImports(h.db, 'fixture', actor);
  const account = socialAccount('https://twitter.com/SCAN_TEST')!;
  await Promise.all([scans.start(account), scans.start(account)]);
  await vi.waitFor(async () => { expect((await scans.read(account)).status).toBe('ready'); });
  expect((await scans.start(account)).status).toBe('ready');
  const result = await request(h.app).get('/api/affiliate-channel/insights').query({ url: 'https://x.com/scan_test' }).set('cookie', admin.cookie).expect(200);
  expect(result.body.snapshot).toMatchObject({ posts: 1, views: 40, likes: 3, interactions: 4, complete: true });
  expect(actor.mock.calls.filter(([, options]) => options?.method === 'POST')).toHaveLength(1);
});

it('shows Instagram totals before completion and resumes at the next unread row of the same run', async () => {
  let finish!: () => void;
  const more = new Promise<void>(resolve => { finish = resolve; });
  const owner = { type: 'post', ownerUsername: 'live_ig', ownerId: '31' };
  const offsets: number[] = [];
  let submissions = 0;
  const actor = async (url: string | URL | Request, init?: RequestInit) => {
    const endpoint = new URL(String(url));
    if (init?.method === 'POST') { submissions++; return Response.json({ data: { id: 'IGRun' } }); }
    if (endpoint.pathname.includes('/actor-runs/')) {
      const waiting = endpoint.searchParams.has('waitForFinish');
      if (waiting) await more;
      return Response.json({ data: { status: waiting ? 'SUCCEEDED' : 'RUNNING', defaultDatasetId: 'IGData' } });
    }
    const offset = Number(endpoint.searchParams.get('offset'));
    offsets.push(offset);
    return Response.json(offset === 0 ? [
      { ...owner, id: 'reel01', playCount: 200, likeCount: 10, commentCount: 2 },
      { ...owner, id: 'photo02', playCount: null, likeCount: 8, commentCount: 1 },
    ] : [
      { ...owner, id: 'reel01', playCount: 200, likeCount: 10, commentCount: 2 },
      { ...owner, id: 'collab03', profileUsername: 'live_ig', ownerUsername: 'partner', ownerId: '72',
        isCollab: true, coauthors: ['LIVE_IG'], playCount: 100, likeCount: 3, commentCount: 0 },
      { type: 'coverage', username: 'live_ig', postsDelivered: 3, complete: true, reachedEndOfGrid: true, unreadable: 0 },
    ]);
  };
  const scans = accountInsightImports(h.db, 'fixture', actor);
  const account = socialAccount('instagram.com/live_ig')!;
  try {
    expect((await scans.start(account)).status).toBe('running');
    await vi.waitFor(async () => expect(await scans.read(account)).toMatchObject({
      status: 'running', snapshot: null, progress: { posts: 2, likes: 18, views: 200, interactions: 12, complete: false },
    }));
    expect((await scans.start(account)).status).toBe('running');
  } finally { finish(); }
  await vi.waitFor(async () => expect(await scans.read(account)).toMatchObject({
    status: 'ready', progress: null, snapshot: { posts: 3, likes: 21, views: 300, engagementPosts: 2, interactions: 15, complete: true },
  }));
  expect(submissions).toBe(1);
  expect(offsets).toEqual([0, 2]);
});
