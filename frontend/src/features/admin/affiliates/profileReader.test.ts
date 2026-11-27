import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { copiedGrid, keepProfilePosts, mergeProfileGrid, profileTarget, watchTikTokResult, withBrowserPosts, type Capture } from './profileReader.js';
import type { ChannelLookup } from './api.js';

const collector = readFileSync(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../../../tools/profile-reader/grid.js'), 'utf8');
const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const mediaId = (platform: string, n: number) => platform === 'tiktok' ? String(7100000000000000000n + BigInt(n)) : 'DzList' + alphabet[n];
const blank = (platform: 'tiktok' | 'instagram'): ChannelLookup => ({ platform, listed: false, videos: [], suggested: [], audience: null,
  profile: { handle: '@maya', name: null, photo: null }, sitePictures: [], note: null });

describe('profile grid import', () => {
  afterEach(() => localStorage.removeItem('proovd.admin.tiktokImports.v1'));
  it('expands a ten-video preview to thirty on the same import and excludes stale posts from the completed count', async () => {
    vi.useFakeTimers();
    const profile = 'https://www.tiktok.com/@maya';
    const video = (i: number) => ({ platform: 'tiktok' as const, url: profile + '/video/' + mediaId('tiktok', i),
      title: null, thumbnail: null, coverSource: null, publishedAt: null, likes: null, views: 10 });
    const preview = { ...blank('tiktok'), tiktokAccountId: '11111111', videos: Array.from({ length: 10 }, (_, i) => video(i)), totalPosts: 41,
      postViews: { [mediaId('tiktok', 0)]: 99 }, listed: true, counting: true };
    const fresh = { ...preview, videos: Array.from({ length: 30 }, (_, i) => video(41 - i)),
      postViews: Object.fromEntries(Array.from({ length: 41 }, (_, i) => [mediaId('tiktok', i + 1), 10])), publicPostViewsTotal: 410, counting: false };
    const fetchLatest = vi.fn().mockResolvedValueOnce({ ok: true, json: async () => preview }).mockResolvedValueOnce({ ok: true, json: async () => fresh });
    vi.stubGlobal('fetch', fetchLatest);
    const update = vi.fn();
    const stop = watchTikTokResult(profile, preview, update);
    try {
      await vi.advanceTimersByTimeAsync(1000);
      expect(update.mock.lastCall?.[0].videos).toHaveLength(10);
      await vi.advanceTimersByTimeAsync(3500);
      expect(update.mock.lastCall?.[0]).toMatchObject({ videos: fresh.videos, postViews: fresh.postViews, publicPostViewsTotal: 410 });
      expect(update.mock.lastCall?.[0].postViews).not.toHaveProperty(mediaId('tiktok', 0));
      await vi.advanceTimersByTimeAsync(10_000);
      expect(fetchLatest).toHaveBeenCalledTimes(2);
    } finally { stop?.(); vi.useRealTimers(); vi.unstubAllGlobals(); }
  });
  it('ignores a result for a reassigned handle', async () => {
    vi.useFakeTimers();
    const initial = { ...blank('tiktok'), tiktokAccountId: '11111111', counting: true };
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => ({ ...initial, tiktokAccountId: '22222222' }) }));
    const update = vi.fn();
    const stop = watchTikTokResult('https://www.tiktok.com/@maya', initial, update);
    try { await vi.advanceTimersByTimeAsync(1000); expect(update).not.toHaveBeenCalled(); }
    finally { stop?.(); vi.useRealTimers(); vi.unstubAllGlobals(); }
  });
  it('keeps the current thirty when a previously imported video disappears', async () => {
    const url = 'https://www.tiktok.com/@maya/';
    const page = (newest: number) => ({ ...blank('tiktok'), tiktokAccountId: '111', counting: false, totalPosts: 428,
      videos: Array.from({ length: 30 }, (_, n) => ({ platform: 'tiktok' as const, url: url + 'video/' + mediaId('tiktok', newest - n),
        views: 50, title: null, thumbnail: null, publishedAt: null, likes: null })) });
    const previous = await withBrowserPosts(url, async () => page(50));
    const current = await withBrowserPosts(url, async () => page(49));
    expect(current.videos).toEqual(page(49).videos);
    expect(keepProfilePosts(current, previous).videos).toEqual(current.videos);
    expect(current.postViews).not.toHaveProperty(mediaId('tiktok', 50));
  });
  it('accumulates disjoint public previews only while the handle still has the same TikTok account ID', async () => {
    const link = 'https://www.tiktok.com/@maya/';
    const preview = (accountId: string, index: number) => ({ ...blank('tiktok'), tiktokAccountId: accountId, totalPosts: 250,
      videos: [{ url: link + 'video/' + mediaId('tiktok', index), platform: 'tiktok' as const, views: 10, title: null, thumbnail: null, likes: null, publishedAt: null }] });
    await withBrowserPosts(link, async () => preview('11111111', 1));
    const same = await withBrowserPosts(link, async () => preview('11111111', 2));
    expect(Object.values(same.postViews!)).toEqual([10, 10]);
    const changed = await withBrowserPosts(link, async () => preview('22222222', 2));
    expect(Object.keys(changed.postViews!)).toEqual([mediaId('tiktok', 2)]);
  });

  it('reads exact public play counts from HTML and excludes likes and other creators', async () => {
    const target = profileTarget('tiktok.com/@maya')!;
    const doc = document.implementation.createHTMLDocument();
    const post = (creator: string, n: number, action: string, views: number) => ({ '@type': 'VideoObject',
      url: 'https://www.tiktok.com/@' + creator + '/video/' + mediaId('tiktok', n),
      interactionStatistic: { interactionType: { '@type': action }, userInteractionCount: views } });
    doc.head.innerHTML = '<script type="application/ld+json">' + JSON.stringify({ '@graph': [
      post('maya', 1, 'WatchAction', 12345), post('other', 2, 'WatchAction', 999), post('maya', 3, 'LikeAction', 999),
    ] }) + '</script>';
    doc.body.innerHTML = '<main><a href="' + target.url + 'video/' + mediaId('tiktok', 1) + '"><b data-e2e="video-views">12.3K</b></a></main>';
    let clock = 0;
    const grid = await runInNewContext(collector + '\nreadProfileGrid(target)', { document: doc, target: target.url,
      location: new URL(target.url), URL, Date: { now: () => clock }, getComputedStyle: () => ({ overflowY: '' }),
      setTimeout: (fn: () => void) => { clock += 1000; fn(); } });
    expect(grid.postViews).toEqual({ [mediaId('tiktok', 1)]: 12345 });
    expect(grid.exactPostViews).toEqual(grid.postViews);
  });
  it.each([
    { handle: 'about', total: 4, listed: 4, counting: false, readBrowser: false },
    { handle: 'two.names_9', total: 15_842, listed: 30, counting: false, readBrowser: false },
    { handle: 'Another_Studio', total: 81, listed: 30, counting: true, readBrowser: false },
    { handle: 'thirty_posts', total: 400, listed: 30, counting: false, verification: true, readBrowser: false },
  ])('handles the public picker and account-wide counts for @$handle', async ({ handle, total, listed, counting, verification = false, readBrowser }) => {
    const link = 'https://m.tiktok.com/@' + handle + '?is_from_webapp=1';
    const target = profileTarget(link)!;
    expect(target.url).toBe('https://www.tiktok.com/@' + handle + '/');
    const ids = Array.from({ length: total }, (_, n) => mediaId('tiktok', total - n));
    const videos = ids.slice(0, listed).map(id => ({ platform: 'tiktok' as const, url: target.url + 'video/' + id,
      title: null, thumbnail: null, views: 12, likes: null, publishedAt: null }));
    const server = { ...blank('tiktok'), profile: { handle: '@' + handle, name: null, photo: null }, videos, totalPosts: total, counting, verificationRequired: verification };
    const ready = () => document.dispatchEvent(new CustomEvent('proovd:profile-ready', { detail: 'background-tiktok' }));
    const opened: string[] = [];
    const read = (event: Event) => {
      const { id, url, interactive } = JSON.parse((event as CustomEvent<string>).detail);
      expect(interactive).toBe(false);
      opened.push(url);
      document.dispatchEvent(new CustomEvent('proovd:profile-result', { detail: JSON.stringify({
        id, platform: 'tiktok', handle, totalPosts: total, postViews: Object.fromEntries(ids.map(key => [key, 12])),
      }) }));
    };
    document.addEventListener('proovd:profile-ping', ready);
    document.addEventListener('proovd:profile-read', read);
    try {
      const found = await withBrowserPosts(link, async () => server);
      expect(opened).toEqual(readBrowser ? [target.url] : []);
      expect(found.videos).toEqual(videos);
      expect(Object.keys(found.postViews!)).toHaveLength(readBrowser ? total : listed);
      expect(found.note).toBeNull();
    } finally {
      document.removeEventListener('proovd:profile-ping', ready);
      document.removeEventListener('proovd:profile-read', read);
    }
  });
  it.each([true, false])('uses previously imported videos after a short preview without reopening TikTok (background reader %s)', async background => {
    const url = 'https://www.tiktok.com/@small_studio/';
    const videos = Array.from({ length: 30 }, (_, n) => ({ platform: 'tiktok' as const, url: url + 'video/' + mediaId('tiktok', 100 - n),
      title: 'Clip', thumbnail: null, views: 101, likes: null, publishedAt: null }));
    const base = { ...blank('tiktok'), totalPosts: 30, listed: true, videos };
    await withBrowserPosts(url, async () => base);
    const ready = () => document.dispatchEvent(new CustomEvent('proovd:profile-ready', { detail: background ? 'background-tiktok' : null }));
    let opened = false;
    const read = (e: Event) => {
      opened = true;
      const { id } = JSON.parse((e as CustomEvent<string>).detail);
      document.dispatchEvent(new CustomEvent('proovd:profile-result', { detail: JSON.stringify({ id }) }));
    };
    document.addEventListener('proovd:profile-ping', ready);
    document.addEventListener('proovd:profile-read', read);
    try {
      const result = await withBrowserPosts(url, async () => ({ ...base, verificationRequired: true, videos: videos.slice(0, 10).map(v => ({ ...v, views: 125 })) }));
      expect(opened).toBe(false);
      expect(result.videos).toHaveLength(30);
      expect(result.previousImportAt).toBeTypeOf('number');
      expect(Object.values(result.postViews!).reduce((sum, n) => sum + n, 0)).toBe(10 * 125 + 20 * 101);
      expect((await withBrowserPosts(url, async () => ({ ...base, profileRestricted: true, videos: [] }))).videos).toHaveLength(0);
      const full = await withBrowserPosts(url, async () => ({ ...base, totalPosts: 4, videos: videos.slice(0, 4) }));
      expect(full.videos).toHaveLength(4);
      expect(full.previousImportAt).toBeUndefined();
    } finally {
      document.removeEventListener('proovd:profile-ping', ready);
      document.removeEventListener('proovd:profile-read', read);
    }
  });
  it('finishes a background TikTok scan immediately when a verification appears', async () => {
    const url = 'https://www.tiktok.com/@sample';
    const doc = document.implementation.createHTMLDocument();
    doc.body.innerHTML = '<iframe src="https://www.tiktok.com/captcha/verify"></iframe>';
    const grid = await runInNewContext(collector + '\nreadProfileGrid(url, null, false)', {
      url, URL, document: doc, location: new URL(url), setTimeout: () => { throw new Error('Waited for manual verification'); },
    });
    expect(grid.verificationRequired).toBe(true);
    expect(grid.posts).toHaveLength(0);
  });
  it('continues the visible TikTok import when verification reloads the same profile tab', async () => {
    const worker = readFileSync(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../../../tools/profile-reader/worker.js'), 'utf8');
    const url = 'https://www.tiktok.com/@maya/';
    const result = { platform: 'tiktok', handle: 'maya', posts: [{ id: mediaId('tiktok', 1) }] };
    const events = { addListener() {} };
    let runs = 0;
    const chrome = { runtime: { onMessage: events }, tabs: { onUpdated: events, onRemoved: events, get: async () => ({ url }) },
      scripting: { executeScript: async () => { if (++runs === 1) throw new Error('Frame was removed.'); return [{ result }]; } } };
    const captured = await runInNewContext(worker + '\ncollectFromTab(1, { url })', {
      url, URL, chrome, readProfileGrid() {}, importScripts() {}, setTimeout: (fn: () => void) => fn(),
    });
    expect(captured).toEqual(result);
    expect(runs).toBe(2);
  });
  it('keeps an installed reader from opening Instagram when the public lookup reports an age restriction', async () => {
    let opened = false;
    const ready = () => document.dispatchEvent(new Event('proovd:profile-ready'));
    const read = (event: Event) => {
      opened = true;
      const { id } = JSON.parse((event as CustomEvent<string>).detail);
      document.dispatchEvent(new CustomEvent('proovd:profile-result', { detail: JSON.stringify({ id, posts: [] }) }));
    };
    document.addEventListener('proovd:profile-ping', ready);
    document.addEventListener('proovd:profile-read', read);
    try {
      const publicProfile = { ...blank('instagram'), profileRestricted: true as const, audience: '450K followers' };
      expect(await withBrowserPosts('https://www.instagram.com/therossharkness/', async () => publicProfile)).toEqual(publicProfile);
      expect(opened).toBe(false);
    } finally {
      document.removeEventListener('proovd:profile-ping', ready);
      document.removeEventListener('proovd:profile-read', read);
    }
  });

  for (const platform of ['tiktok', 'instagram'] as const) {
    it('imports 30 distinct ' + platform + ' posts across scrolling pages and keeps their covers', async () => {
      const target = profileTarget(platform === 'instagram' ? 'instagram.com/maya/' : 'tiktok.com/@maya')!;
      const doc = document.implementation.createHTMLDocument('profile');
      doc.head.innerHTML = '<base href="' + target.url + '"><meta property="og:description" content="1,444 followers">';
      const main = doc.createElement('main');
      main.dataset.e2e = 'user-post-item-list';
      doc.body.append(main);
      const stats = doc.createElement('strong');
      stats.dataset.e2e = 'followers-count';
      stats.textContent = '1,444';
      doc.body.prepend(stats);
      const origin = new URL(target.url).origin;
      const add = (n: number) => {
        const id = mediaId(platform, n);
        const a = doc.createElement('a');
        a.href = origin + (platform === 'instagram' ? '/maya/reel/' : '/@maya/' + (n === 36 ? 'photo/' : 'video/')) + id + '/';
        const img = doc.createElement('img');
        img.src = platform === 'instagram' ? 'https://media.cdninstagram.com/' + id : 'https://p16.tiktokcdn-us.com/' + id;
        img.alt = 'Post ' + n;
        if (platform === 'instagram') {
          const cover = doc.createElement('div');
          cover.style.backgroundImage = 'url("' + img.src + '")';
          a.setAttribute('aria-label', img.alt);
          a.innerHTML = '<div><div><svg aria-label="View Count Icon"></svg></div><span>12.7K</span></div><div aria-label="Likes">900</div>';
          a.append(cover);
        } else a.append(img);
        main.append(a);
      };
      let next = 36;
      const nextPage = () => {
        main.replaceChildren();
        add(1); // An old pinned post appears on successive pages.
        for (let i = 0; i < 7 && next >= 2; i++) add(next--);
      };
      nextPage();
      Object.defineProperties(main, {
        clientHeight: { value: 720 }, scrollHeight: { value: 50_000 },
        scrollTop: { get: () => 0, set: nextPage }
      });
      let clock = 0;
      const payload = await runInNewContext(collector + '\nreadProfileGrid(target)', {
        document: doc, location: new URL(target.url), target: target.url, URL,
        Date: { now: () => clock }, getComputedStyle: () => ({ overflowY: 'auto' }), setTimeout: (fn: () => void) => { clock += 550; fn(); },
      });
      const expected = platform === 'instagram' ? [1, ...Array.from({ length: 29 }, (_, i) => 36 - i)] : Array.from({ length: 30 }, (_, i) => 36 - i);
      expect(payload.posts.map((post: { id: string }) => post.id)).toEqual(expected.map(n => mediaId(platform, n)));
      if (platform === 'instagram') {
        expect(target.url).toBe('https://www.instagram.com/maya/reels/');
        expect(payload.posts[0].views).toBe(12700);
      }
      const result = mergeProfileGrid(target, blank(platform), payload);
      expect(result).toMatchObject({ listed: true, videos: expect.any(Array), audienceCount: 1444, note: null });
      expect(result.videos).toHaveLength(30);
      expect(result.videos[0]).toMatchObject({ title: 'Post ' + expected[0], coverSource: expect.stringContaining(mediaId(platform, expected[0]!)) });
      expect(keepProfilePosts(result, blank(platform)).videos).toEqual(result.videos);
      expect(result.lifetimeViews).toBeUndefined();
      const blocked = mergeProfileGrid(target, result, { error: 'Login required' });
      expect(blocked.videos).toEqual(result.videos);
    });
  }
  it('publishes the picker while continuing to count older virtualized reels', async () => {
    const target = 'https://www.instagram.com/maya/reels/';
    const doc = document.implementation.createHTMLDocument();
    doc.body.innerHTML = '<main></main>';
    const main = doc.querySelector('main')!;
    let page = 0;
    const draw = () => {
      main.innerHTML = Array.from({ length: 12 }, (_, n) => {
        const id = 'Clip' + String(200 - page * 12 - n).padStart(4, '0');
        return '<a href="https://www.instagram.com/maya/reel/' + id + '/"><img src="https://media.cdninstagram.com/' + id +
          '"><span><i><svg aria-label="View Count Icon"></svg></i><span>1.5K</span></span></a>';
      }).join('');
    };
    draw();
    Object.defineProperties(main, { clientHeight: { value: 500 }, scrollHeight: { value: 1000 },
      scrollTop: { get: () => 500, set: () => { if (page < 9) { page++; draw(); } } } });
    const snapshots: number[] = [];
    let clock = 0;
    const grid = await runInNewContext(collector + '\nreadProfileGrid(target, report)', {
      target, URL, document: doc, location: new URL(target), Date: { now: () => clock },
      report: (grid: Capture) => snapshots.push(grid.posts?.length ?? 0), getComputedStyle: () => ({ overflowY: 'auto' }),
      setTimeout: (fn: () => void) => { clock += 550; fn(); },
    });
    expect(snapshots[0]).toBe(30);
    expect(grid.posts).toHaveLength(30);
    expect(Object.keys(grid.postViews)).toHaveLength(120);
    expect(grid.postViews.Clip0081).toBe(1500);
  });

  it('stops scrolling a large TikTok account once the newest 30 are visible, including when it reuses tiles', async () => {
    const target = profileTarget('tiktok.com/@maya?is_from_webapp=1')!;
    const doc = document.implementation.createHTMLDocument();
    doc.head.innerHTML = '<script id="__UNIVERSAL_DATA_FOR_REHYDRATION__">' + JSON.stringify({
      __DEFAULT_SCOPE__: { 'webapp.user-detail': { userInfo: { user: { uniqueId: 'maya' }, stats: { videoCount: 426 } } } },
    }) + '</script>';
    doc.body.innerHTML = '<div data-e2e="user-post-item-list"></div>';
    const grid = doc.body.firstElementChild!;
    let next = 425;
    const draw = () => {
      const tile = (i: number) => '<div data-e2e="user-post-item"><a href="https://www.tiktok.com/@maya/video/' +
        mediaId('tiktok', i) + '"></a><strong data-e2e="video-views">' + (i + 1) + '</strong></div>';
      const rows = [tile(0)];
      for (let n = 0; n < 20 && next > 0; n++) rows.push(tile(next--));
      grid.innerHTML = rows.join('');
    };
    draw();
    Object.defineProperties(grid, { clientHeight: { value: 500 }, scrollHeight: { value: 2000 }, scrollTop: { get: () => 0, set: draw } });
    let clock = 0;
    const capture = await runInNewContext(collector + '\nreadProfileGrid(target, report)', {
      target: target.url, URL, document: doc, location: new URL(target.url), Date: { now: () => clock },
      report: () => {}, getComputedStyle: () => ({ overflowY: 'auto' }), setTimeout: (fn: () => void) => { clock += 550; fn(); },
    }) as Capture;
    const result = mergeProfileGrid(target, blank('tiktok'), capture);
    expect(result.totalPosts).toBe(426);
    expect(result.videos.map(post => post.url.split('/').pop())).toEqual(Array.from({ length: 30 }, (_, n) => mediaId('tiktok', 425 - n)));
    expect(Object.keys(result.postViews!)).toHaveLength(41);
    expect(next).toBe(385);
    expect(result.lifetimeViews).toBeUndefined();
  });

  it('returns the visible Instagram minimum age without waiting for or importing posts', async () => {
    const target = profileTarget('instagram.com/therossharkness')!;
    const doc = document.implementation.createHTMLDocument('Instagram');
    doc.body.innerHTML = '<main>Restricted profile You must be 24 years old or over to see this profile. Log in to continue.</main>';
    const capture = await runInNewContext(collector + '\nreadProfileGrid(target)', {
      document: doc, location: new URL(target.url), target: target.url, URL,
    });
    expect(capture).toMatchObject({ minimumAge: 24, posts: [], handle: target.handle });
    const merged = mergeProfileGrid(target, blank('instagram'), capture);
    expect(merged).toMatchObject({ profileRestricted: true, listed: false, note: expect.stringContaining('aged 24 and over') });
  });

  it('reads a play count beside a play icon on a post tile and skips like counts', () => {
    const target = profileTarget('instagram.com/maya/')!;
    const html = '<a href="/p/Photo01/"><i><svg aria-label="View count icon"></svg></i><span>12.4K</span></a>' +
      '<a href="/p/Photo02/"><svg aria-label="Likes"></svg><span>500</span></a>';
    expect(copiedGrid(target, html, '').posts?.map(post => post.views)).toEqual([12400, null]);
  });

  it('counts the entire pasted grid across overlapping imports and lists the newest 30', () => {
    const target = profileTarget('instagram.com/maya/')!;
    const grid = Array.from({ length: 43 }, (_, n) => '<a href="/maya/reel/' + mediaId('instagram', n) + '/"><span>' +
      (n === 0 ? '1.2M plays' : n === 1 ? '2,350 views' : n === 42 ? '82 likes' : '1K') + '</span></a>').join('');
    const pasted = copiedGrid(target, grid + '<a href="/another/reel/Other1/">999M views</a>', '');
    const first = mergeProfileGrid(target, blank('instagram'), pasted);
    expect(first.videos).toHaveLength(30);
    expect(Object.keys(first.postViews!)).toHaveLength(42);
    expect(Object.values(first.postViews!).reduce((a, b) => a + b, 0)).toBe(1_242_350);
    const more = copiedGrid(target, '', 'https://www.instagram.com/reel/' + mediaId('instagram', 0) + '/ 1,300,000 views\nhttps://www.instagram.com/reel/NewPost01/\n400 views');
    const merged = keepProfilePosts(mergeProfileGrid(target, blank('instagram'), more), first);
    expect(Object.keys(merged.postViews!)).toHaveLength(43);
    expect(Object.values(merged.postViews!).reduce((a, b) => a + b, 0)).toBe(1_342_750);
    expect(merged.lifetimeViews).toBeUndefined();
  });

  it('does not apply a reading from a different profile or present a partial grid as 30', () => {
    const target = profileTarget('instagram.com/maya')!;
    const result = mergeProfileGrid(target, blank('instagram'), { platform: 'instagram', handle: 'another', audience: '55',
      posts: [{ id: 'DzListA', url: 'https://www.instagram.com/p/DzListA/', title: 'wrong profile', cover: null, views: 900 }] });
    expect(result).toMatchObject({ listed: false, videos: [], audience: null });
    expect(profileTarget('instagram.com/p/DzListA')).toBeNull();
    expect(profileTarget('https://example.com/maya')).toBeNull();
  });
});
