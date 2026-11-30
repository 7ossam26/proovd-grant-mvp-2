// Render the requested public profile in a signed-out, disposable browser context.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright-core';
import { readLinkedPlaylists } from './tiktok-playlists.mjs';
import { readTikTokChannel } from './tiktok-channel.mjs';
import { readApifyTikTok } from './tiktok-apify.mjs';
import { combineTikTokAccount } from './tiktok-account.mjs';

const collector = await readFile(new URL('./grid.js', import.meta.url), 'utf8');
const jobs = new Map();
const cache = new Map();
let browser;
let active = 0;
const waiting = [];

async function runWithBrowserSlot(read) {
  if (active >= 2) await new Promise(resolve => waiting.push(resolve));
  else active++;
  try { return await read(); }
  finally {
    const next = waiting.shift();
    if (next) next();
    else active--;
  }
}

async function capture(platform, handle, publish) {
  browser ??= chromium.launch({ executablePath: process.env.CHROMIUM_PATH }).then(instance => {
    instance.once('disconnected', () => { browser = undefined; });
    return instance;
  }).catch(error => {
    browser = undefined;
    throw error;
  });
  const instance = await browser;
  const context = await instance.newContext({ locale: 'en-US', serviceWorkers: 'block' });
  let poll;
  const timer = setTimeout(() => { void context.close().catch(() => {}); }, 450_000);
  try {
    await context.route('**/*', route => {
      const url = new URL(route.request().url());
      const hosts = platform === 'instagram' ? /(?:^|\.)(?:instagram\.com|cdninstagram\.com|fbcdn\.net)$/ :
        /(?:^|\.)(?:tiktok\.com|tiktokcdn(?:-[a-z]+)?\.(?:com|net)|ttwstatic\.com|tiktokv(?:-[a-z]+)?\.com)$/;
      const allowed = url.protocol === 'https:' && !url.port && hosts.test(url.hostname);
      return allowed ? route.continue() : route.abort();
    });
    const page = await context.newPage();
    const url = platform === 'instagram' ? 'https://www.instagram.com/' + handle + '/reels/' : 'https://www.tiktok.com/@' + handle;
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 18_000 });
    // The extension and the server read exactly the same visible tiles and counters.
    // Publish snapshots as the public grid scrolls, so the picker can open before the view count finishes.
    let reading = false;
    poll = setInterval(async () => {
      if (reading) return;
      reading = true;
      try {
        const grid = await page.evaluate(() => {
          const snapshot = globalThis.__proovdPublicReels;
          delete globalThis.__proovdPublicReels;
          return snapshot;
        });
        if (grid?.handle === handle && grid.platform === platform) publish(grid);
      } catch { /* The final result below handles navigation or closure. */ }
      finally { reading = false; }
    }, 1000);
    const script = '(' + collector.trim() + ')(' + JSON.stringify(url) +
      ', snapshot => { globalThis.__proovdPublicReels = snapshot; })';
    let final;
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        final = await page.evaluate(script);
        break;
      } catch (error) {
        // TikTok may navigate from its initial HTML to the actual profile in the same tab.
        // Resume on that document only; leave redirects, login and verification to the user.
        if (platform !== 'tiktok' || attempt === 2 || !/execution context was destroyed/i.test(error.message)) throw error;
        await page.waitForLoadState('domcontentloaded', { timeout: 12_000 });
        const current = new URL(page.url());
        if (current.origin !== new URL(url).origin || current.pathname.replace(/\/$/, '').toLowerCase() !== '/@' + handle) break;
      }
    }
    if (platform === 'tiktok') {
      clearInterval(poll);
      return await readLinkedPlaylists(page, final, handle, collector, publish);
    }
    return final;
  } finally {
    clearInterval(poll);
    clearTimeout(timer);
    await context.close().catch(() => {});
  }
}

function start(platform, handle, key, token) {
  let ready;
  const first = new Promise(resolve => { ready = resolve; });
  const job = { first, latest: null };
  const publish = grid => {
    job.latest = grid;
    if (!grid?.counting || grid.posts?.length >= Math.min(30, grid.totalPosts ?? 30)) ready(grid);
  };
  jobs.set(key, job);
  const progress = grid => publish({ ...grid, counting: true });
  // The token Admin saved in the panel comes with the request (2026-11-30); else this service's own.
  const apifyToken = platform === 'tiktok' && (token || process.env.APIFY_TIKTOK_FREE_TOKEN);
  const channelKey = platform === 'tiktok' && process.env.APISH_TIKTOK_FREE_KEY;
  let previewTimer;
  if (platform === 'tiktok') {
    progress({ platform, handle, posts: [], postViews: {} });
    previewTimer = setTimeout(() => ready(job.latest), 5000);
  }
  async function read() {
    if (platform !== 'tiktok') return capture(platform, handle, progress);
    const channel = apifyToken ? await readApifyTikTok(handle, apifyToken) :
      channelKey ? await readTikTokChannel(handle, channelKey, fetch, progress) : null;
    if (!channel && (apifyToken || channelKey)) progress({ platform, handle, posts: [], postViews: {} });
    if (channel && (channel.profileRestricted || channel.posts.length >= Math.min(30, channel.totalPosts ?? 30))) return channel;
    if (channel) progress(channel);
    const grid = await capture(platform, handle, snapshot => progress(combineTikTokAccount(channel, snapshot)));
    return combineTikTokAccount(channel, grid, true);
  }
  job.finished = runWithBrowserSlot(read).then(grid => {
    if (grid?.profileRestricted || grid?.posts?.length || !job.latest?.posts?.length) publish(grid);
  }).catch(error => {
    console.warn('Public Reels reader:', error.name, String(error.message).split('\n')[0].slice(0, 200));
  }).finally(() => {
    clearTimeout(previewTimer);
    jobs.delete(key);
    if (cache.size >= 100) cache.delete(cache.keys().next().value);
    const grid = { ...job.latest, counting: false };
    const ttl = (apifyToken || channelKey) && grid.posts?.length ? 30 * 60_000 :
      grid.posts?.length >= 30 || grid.verificationRequired ? 300_000 : 15_000;
    cache.set(key, { grid, until: Date.now() + ttl });
    ready(grid);
  });
  return job;
}

createServer(async (req, res) => {
  const match = /^\/(instagram|tiktok)\/([a-zA-Z0-9_.]{1,32})(\/counts|\/final|\/latest)?$/.exec(req.url || '');
  const platform = match?.[1];
  const handle = match?.[2].toLowerCase();
  res.setHeader('Content-Type', 'application/json');
  if (req.method !== 'GET' || !handle || (platform === 'instagram' && handle.length > 30)) return void res.writeHead(404).end('{}');
  const key = platform + '/' + handle;
  const hit = cache.get(key);
  const cached = hit?.until > Date.now() ? hit.grid : null;
  let job = jobs.get(key);
  if (match[3] === '/latest') {
    return void res.end(JSON.stringify(job ? { ...job.latest, platform, handle, counting: true } : cached ?? null));
  }
  if (match[3] === '/final') {
    if (job) await job.finished;
    return void res.end(JSON.stringify(job ? cache.get(key)?.grid ?? {} : cached ?? {}));
  }
  if (match[3] === '/counts') {
    const snapshot = job?.latest ?? cached;
    res.end(JSON.stringify({ counting: Boolean(job), postViews: snapshot?.postViews ?? {}, exactPostViews: snapshot?.exactPostViews, totalPosts: snapshot?.totalPosts,
      lifetimeViews: snapshot?.lifetimeViews, accountId: snapshot?.accountId, verificationRequired: snapshot?.verificationRequired }));
    return;
  }
  if (cached) return void res.end(JSON.stringify(cached));
  if (!job && (jobs.size >= 128 || (platform === 'instagram' && active >= 2))) return void res.writeHead(503).end('{}');
  const sent = req.headers['x-apify-token'];
  const token = typeof sent === 'string' && /^[A-Za-z0-9_-]{16,200}$/.test(sent) ? sent : undefined;
  job ??= start(platform, handle, key, token);
  await job.first;
  res.end(JSON.stringify(job.latest ?? cache.get(key)?.grid ?? {}));
}).listen(3100);
