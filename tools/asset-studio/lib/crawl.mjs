/**
 * Visits the app's pages in a headless Chromium, finds every repo asset each page
 * shows, and keeps a screenshot of the page with where each asset sits.
 *
 * Pages behind a Founder sign-in use local test Founders made through the
 * development-only `/draft/reference` route (the same one the team walks the
 * flow with). They are created once and reused from data/sessions.json.
 * Admin pages use the studio's own browser profile, signed in by the owner.
 */
import { chromium } from 'playwright-core';
import { existsSync, readdirSync } from 'node:fs';
import { mkdir, readFile, writeFile, rm } from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';

export function chromePath() {
  if (process.env.CHROME_PATH && existsSync(process.env.CHROME_PATH)) return process.env.CHROME_PATH;
  const root = path.join(process.env.LOCALAPPDATA || '', 'ms-playwright');
  const found = existsSync(root) ? readdirSync(root).filter(d => /^chromium-\d+$/.test(d)).sort((a, b) => +b.split('-')[1] - +a.split('-')[1]) : [];
  for (const d of found) {
    for (const sub of ['chrome-win64/chrome.exe', 'chrome-win/chrome.exe', 'chrome-linux/chrome', 'chrome-mac/Chromium.app/Contents/MacOS/Chromium']) {
      const p = path.join(root, d, sub);
      if (existsSync(p)) return p;
    }
  }
  const sys = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'];
  return sys.find(existsSync) || null;
}

const pageKey = (group, p) => crypto.createHash('sha1').update(group + '|' + (p.url || p.path) + '|' + JSON.stringify(p.sessionStorage || {}) + JSON.stringify(p.steps || [])).digest('hex').slice(0, 12);

/** Runs in each frame: every element that draws a file, and where. */
function collectInFrame() {
  const out = [];
  const seen = new Set();
  const urlOf = v => { try { return new URL(v, document.baseURI).href; } catch { return null; } };
  const vis = el => {
    try { return el.checkVisibility ? el.checkVisibility({ opacityProperty: true, visibilityProperty: true }) : true; } catch { return true; }
  };
  // React's dev build keeps, on each element, where it was created (_debugStack) and by
  // which component (_debugOwner), all the way up. That chain is what lets one screen get
  // its own copy of a picture that other screens share.
  const fiberOf = el => { for (const k of Object.keys(el)) if (k.startsWith('__reactFiber$')) return el[k]; return null; };
  const FRAME = /at (?:(.+?) \()?(https?:\/\/[^\s)]+):(\d+):(\d+)\)?$/;
  const siteOf = f => {
    const s = f && f._debugStack && f._debugStack.stack;
    if (!s) return null;
    for (const line of String(s).split('\n').slice(1)) {
      if (/node_modules|react_stack|jsx-dev-runtime|react-dom/.test(line)) continue;
      const m = FRAME.exec(line.trim());
      if (m) return { fn: m[1] || '', url: m[2], line: +m[3], col: +m[4] };
    }
    return null;
  };
  const typeName = t => (typeof t === 'string' ? t : t ? (t.displayName || t.name || (t.render && (t.render.displayName || t.render.name)) || (t.type && (t.type.displayName || t.type.name)) || '') : '');
  const chainOf = (el, url) => {
    const chain = [];
    let f = fiberOf(el);
    for (let depth = 0; f && depth < 40; depth++, f = f._debugOwner) {
      if (typeof f !== 'object' || !('memoizedProps' in f)) break;
      const site = siteOf(f);
      if (!site) continue;
      const props = {};
      const mp = f.memoizedProps || {};
      for (const k of Object.keys(mp)) { const v = mp[k]; if (typeof v === 'string' && v && urlOf(v) === url) props[k] = v; }
      chain.push({ ...site, type: typeName(f.type), props });
    }
    return chain;
  };
  const push = (el, raw, via) => {
    if (!raw) return;
    const url = urlOf(raw);
    if (!url || url.startsWith('data:') || url.startsWith('blob:')) return;
    const r = el.getBoundingClientRect();
    const key = url + '|' + Math.round(r.left) + '|' + Math.round(r.top) + '|' + via;
    if (seen.has(key)) return;
    seen.add(key);
    const id = out.length;
    let chain = [];
    try { chain = chainOf(el, url); } catch { /* not a React element */ }
    out.push({ url, via, x: r.left + scrollX, y: r.top + scrollY, w: r.width, h: r.height, visible: r.width >= 2 && r.height >= 2 && vis(el), tag: el.tagName.toLowerCase(), id, chain });
    el.setAttribute('data-asset-studio', ((el.getAttribute('data-asset-studio') || '') + ' ' + id).trim());
  };
  for (const el of document.querySelectorAll('[data-asset-studio]')) el.removeAttribute('data-asset-studio');
  for (const el of document.querySelectorAll('img')) push(el, el.currentSrc || el.getAttribute('src'), 'img');
  for (const el of document.querySelectorAll('video')) { push(el, el.currentSrc || el.getAttribute('src'), 'video'); if (el.poster) push(el, el.poster, 'poster'); }
  for (const el of document.querySelectorAll('source[src]')) { const p = el.closest('video,audio'); if (p) push(p, el.getAttribute('src'), p.tagName.toLowerCase()); }
  for (const el of document.querySelectorAll('audio')) push(el, el.currentSrc || el.getAttribute('src'), 'audio');
  for (const el of document.querySelectorAll('image')) push(el, el.getAttribute('href') || el.getAttribute('xlink:href'), 'svg image');
  for (const el of document.querySelectorAll('use')) { const h = el.getAttribute('href') || el.getAttribute('xlink:href'); if (h && !h.startsWith('#')) push(el, h.split('#')[0], 'svg use'); }
  for (const el of document.querySelectorAll('object[data],embed[src]')) push(el, el.getAttribute('data') || el.getAttribute('src'), 'embed');
  const URLS = /url\(\s*(['"]?)(.*?)\1\s*\)/g;
  const props = ['backgroundImage', 'maskImage', 'webkitMaskImage', 'borderImageSource', 'listStyleImage'];
  for (const el of [document.documentElement, document.body, ...document.querySelectorAll('body *')].filter(Boolean)) {
    for (const pseudo of [null, '::before', '::after']) {
      const cs = getComputedStyle(el, pseudo);
      if (pseudo && (cs.content === 'none' || cs.content === 'normal') && cs.backgroundImage === 'none' && cs.maskImage === 'none') continue;
      for (const prop of props) {
        const v = cs[prop];
        if (!v || v === 'none' || !v.includes('url(')) continue;
        for (const m of v.matchAll(URLS)) push(el, m[2], pseudo ? `css ${prop} ${pseudo}` : `css ${prop}`);
      }
      if (pseudo && cs.content.includes('url(')) for (const m of cs.content.matchAll(URLS)) push(el, m[2], `css content ${pseudo}`);
    }
  }
  return { items: out, width: document.documentElement.scrollWidth, height: document.documentElement.scrollHeight };
}

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
function decodeMappings(str) {
  const lines = [];
  let srcLine = 0, srcCol = 0;
  for (const lineStr of str.split(';')) {
    const segs = [];
    let genCol = 0;
    if (lineStr) {
      for (const seg of lineStr.split(',')) {
        const vals = [];
        let value = 0, shift = 0;
        for (const ch of seg) {
          let d = B64.indexOf(ch);
          const more = d & 32;
          d &= 31;
          value += d * 2 ** shift;
          if (more) shift += 5;
          else { vals.push(value & 1 ? -Math.floor(value / 2) : Math.floor(value / 2)); value = 0; shift = 0; }
        }
        genCol += vals[0];
        if (vals.length >= 4) { srcLine += vals[2]; srcCol += vals[3]; segs.push([genCol, srcLine, srcCol]); }
      }
    }
    lines.push(segs);
  }
  return lines;
}

/** Turns a dev-stack position (Vite's served module) into a file and line in the repo. */
export function siteMapper(root) {
  const maps = new Map();
  const mapOf = url => {
    if (!maps.has(url)) {
      maps.set(url, (async () => {
        const text = await (await fetch(url)).text();
        const m = /\/\/# sourceMappingURL=data:application\/json;(?:charset=[\w-]+;)?base64,([A-Za-z0-9+/=]+)\s*$/.exec(text);
        if (!m) return null;
        return decodeMappings(JSON.parse(Buffer.from(m[1], 'base64').toString('utf8')).mappings);
      })().catch(() => null));
    }
    return maps.get(url);
  };
  const fileOf = url => {
    let p;
    try { p = decodeURIComponent(new URL(url).pathname); } catch { return null; }
    if (p.startsWith('/@fs/')) {
      const rel = path.relative(root, p.slice(5)).split(path.sep).join('/');
      return rel.startsWith('..') ? null : rel;
    }
    if (p.startsWith('/src/')) return 'frontend' + p;
    return null;
  };
  return async site => {
    const file = fileOf(site.url);
    if (!file || file.includes('node_modules')) return null;
    const lines = await mapOf(site.url);
    const segs = lines?.[site.line - 1];
    let best = null;
    for (const s of segs || []) { if (s[0] <= site.col - 1) best = s; else break; }
    best = best || segs?.[0];
    return { file, line: best ? best[1] + 1 : null, col: best ? best[2] + 1 : null, fn: site.fn, type: site.type, props: site.props };
  };
}

async function frameOffset(frame) {
  let x = 0, y = 0, clip = null;
  let f = frame;
  while (f.parentFrame()) {
    const el = await f.frameElement();
    const box = await el.evaluate(e => { const r = e.getBoundingClientRect(); return { x: r.left + scrollX, y: r.top + scrollY, w: r.width, h: r.height }; });
    x += box.x; y += box.y;
    clip = clip || box;
    f = f.parentFrame();
  }
  return { x, y, clip };
}

async function settle(page, ms) {
  try { await page.waitForLoadState('networkidle', { timeout: 8000 }); } catch { /* long-polling pages never idle */ }
  await page.waitForTimeout(ms);
}

async function runSteps(page, steps = []) {
  for (const s of steps) {
    try {
      if (s.click) await page.click(s.click, { timeout: 5000 });
      if (s.fill) await page.fill(s.fill[0], s.fill[1], { timeout: 5000 });
      if (s.press) await page.keyboard.press(s.press);
      if (s.eval) await page.evaluate(s.eval);
      if (s.wait) await page.waitForTimeout(s.wait);
      if (s.waitFor) await page.waitForSelector(s.waitFor, { timeout: 8000 });
    } catch { /* a missing step leaves the page as it is */ }
  }
}

const ANSWERS = {
  selectedType: 'pre_build',
  problem: 'Independent physiotherapists lose hours every week to last-minute cancellations they cannot refill.',
  solution: 'A waitlist that texts the next patient the moment a slot opens, so the clinic stays full.',
  competition: 'Clinics use phone lists and generic booking tools that do not refill a cancelled slot by themselves.',
};
const answer = (page, token) => page.evaluate(async ({ token, body }) => (await fetch(`/api/draft/${encodeURIComponent(token)}/vetting`, {
  method: 'PATCH', headers: { 'content-type': 'application/json' }, credentials: 'include', body: JSON.stringify(body) })).status, { token, body: ANSWERS });

/** Makes (or reuses) the two local test Founders: one left at the draft stage, one with a campaign. */
async function ensureSessions(browser, cfg, dataDir, log, fresh) {
  const file = path.join(dataDir, 'sessions.json');
  let saved = {};
  if (!fresh && existsSync(file)) { try { saved = JSON.parse(await readFile(file, 'utf8')); } catch { saved = {}; } }
  const base = cfg.base;
  const make = async (submit) => {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const page = await ctx.newPage();
    await page.goto(base + '/draft/reference', { waitUntil: 'load', timeout: 45000 });
    await page.waitForURL(u => /\/draft\/(?!reference)[^/?#]+/.test(u.pathname), { timeout: 30000 });
    const token = /\/draft\/([^/?#]+)/.exec(new URL(page.url()).pathname)[1];
    let campaignId = null;
    // Saved answers open the draft pages that need them (Reach). Nothing is submitted.
    if (!submit) await answer(page, token).catch(() => {});
    if (submit) {
      const res = await page.evaluate(async ({ token }) => {
        const call = async (method, p, body) => {
          const r = await fetch(`/api/draft/${encodeURIComponent(token)}${p}`, { method, headers: { 'content-type': 'application/json' }, credentials: 'include', body: JSON.stringify(body || {}) });
          let j = null; try { j = await r.json(); } catch { /* empty */ }
          return { status: r.status, body: j };
        };
        const v = await call('PATCH', '/vetting', {
          selectedType: 'pre_build',
          problem: 'Independent physiotherapists lose hours every week to last-minute cancellations they cannot refill.',
          solution: 'A waitlist that texts the next patient the moment a slot opens, so the clinic stays full.',
          competition: 'Clinics use phone lists and generic booking tools that do not refill a cancelled slot by themselves.',
        });
        const pw = await call('POST', '/password', { password: 'studio-' + crypto.randomUUID() });
        const s = await call('POST', '/vetting/submit', {});
        return { v: v.status, pw: pw.status, s: s.status, body: s.body };
      }, { token });
      campaignId = res.body?.campaignId || res.body?.campaign?.id || null;
      if (!campaignId) log(`Could not finish the test Founder's draft (vetting ${res.v}, password ${res.pw}, submit ${res.s}). Setup pages will be skipped.`);
    }
    const state = await ctx.storageState();
    await ctx.close();
    return { token, campaignId, state, at: new Date().toISOString() };
  };
  if (!saved.draft) { log('Making a local test Founder for the draft pages (dev-only /draft/reference)…'); saved.draft = await make(false); }
  if (!saved.campaign) { log('Making a second test Founder with a campaign for the setup and dashboard pages…'); saved.campaign = await make(true); }
  await writeFile(file, JSON.stringify(saved, null, 1));
  return saved;
}

/**
 * crawl({ cfg, groups, viewports, served, dataDir, onPage, log })
 * served: Map of URL pathname → repo path for every file in frontend/public.
 */
export async function crawl({ cfg, only = null, viewports = null, served, root = null, known = null, dataDir, onPage, log = () => {}, freshSessions = false, shouldStop = () => false }) {
  const exe = chromePath();
  if (!exe) throw new Error('No Chromium found. Install one with "npx playwright install chromium" or set CHROME_PATH.');
  const browser = await chromium.launch({ executablePath: exe, headless: true });
  const vps = Object.entries(cfg.viewports).filter(([k]) => !viewports || viewports.includes(k));
  const shotsDir = path.join(dataDir, 'shots');
  await mkdir(shotsDir, { recursive: true });
  const origins = new Set([new URL(cfg.base).origin, cfg.adminBase && new URL(cfg.adminBase).origin].filter(Boolean));
  const toAsset = (href) => {
    try {
      const u = new URL(href);
      if (!origins.has(u.origin)) return null;
      const p = decodeURIComponent(u.pathname);
      // Vite serves files imported from outside frontend/ (docs/ SVGs) at /@fs/<absolute path>.
      if (p.startsWith('/@fs/') && root && known) {
        const rel = path.relative(root, p.slice(5)).split(path.sep).join('/');
        return known.has(rel) ? rel : null;
      }
      return served.get(p) || null;
    } catch { return null; }
  };

  const mapSite = root ? siteMapper(root) : null;
  let sessions = null;
  let profileCtx = null;
  const needs = new Set(cfg.groups.filter(g => !only || g.pages.some(p => only.has(pageKey(g.id, p)))).map(g => g.session).filter(Boolean));
  try {
    if (needs.has('draft') || needs.has('campaign')) sessions = await ensureSessions(browser, cfg, dataDir, log, freshSessions);
  } catch (e) {
    log('Test Founder could not be made: ' + (e.message || e).toString().slice(0, 200) + '. Founder pages will be skipped.');
  }

  const contexts = new Map();
  const contextFor = async (session, vpName, vp) => {
    const key = session + '|' + vpName;
    if (contexts.has(key)) return contexts.get(key);
    let ctx;
    const opts = { viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: vp.scale || 1, isMobile: !!vp.mobile, hasTouch: !!vp.mobile, reducedMotion: 'no-preference' };
    if (session === 'profile') {
      // The owner's own sign-ins live in data/profile; it can only be open once.
      if (!profileCtx) profileCtx = await chromium.launchPersistentContext(path.join(dataDir, 'profile'), { executablePath: exe, headless: true, ...opts });
      ctx = profileCtx;
    } else {
      const state = session && sessions?.[session]?.state;
      ctx = await browser.newContext({ ...opts, ...(state ? { storageState: state } : {}) });
    }
    contexts.set(key, ctx);
    return ctx;
  };

  const done = [];
  try {
    for (const group of cfg.groups) {
      for (const p of group.pages) {
        const key = pageKey(group.id, p);
        if (only && !only.has(key)) continue;
        for (const [vpName, vp] of vps) {
          if (shouldStop()) throw new Error('stopped');
          const record = { key, group: group.id, groupLabel: group.label, label: p.label || p.path || p.url, viewport: vpName, at: new Date().toISOString(), hits: [] };
          const sess = group.session ? sessions?.[group.session] : null;
          if ((group.session === 'draft' || group.session === 'campaign') && !sess) { record.error = 'Skipped: no test Founder session.'; onPage(record); continue; }
          let target = p.url || (group.session === 'profile' && cfg.adminBase ? cfg.adminBase : cfg.base) + p.path;
          if (sess) target = target.replace('{token}', encodeURIComponent(sess.token || '')).replace('{campaignId}', encodeURIComponent(sess.campaignId || ''));
          if (/\{(token|campaignId)\}/.test(target) || (target.includes('/campaigns//') )) { record.error = 'Skipped: the test Founder has no campaign.'; onPage(record); continue; }
          record.url = target;
          const ctx = await contextFor(group.session || 'none', vpName, vp);
          const page = await ctx.newPage();
          const loaded = new Map();
          page.on('response', r => {
            const a = toAsset(r.url());
            if (a && r.status() < 400) loaded.set(a, { status: r.status(), type: r.request().resourceType() });
          });
          try {
            if (p.sessionStorage || p.localStorage) {
              await page.addInitScript(({ ss, ls }) => {
                for (const [k, v] of Object.entries(ss || {})) sessionStorage.setItem(k, v);
                for (const [k, v] of Object.entries(ls || {})) localStorage.setItem(k, v);
              }, { ss: p.sessionStorage, ls: p.localStorage });
            }
            await page.goto(target, { waitUntil: 'load', timeout: 45000 });
            await settle(page, p.wait ?? cfg.settle ?? 3500);
            await runSteps(page, p.steps);
            record.finalUrl = page.url();
            record.title = await page.title();
            const asked = new URL(target).pathname.replace(/\/$/, '');
            const landed = new URL(record.finalUrl).pathname.replace(/\/$/, '');
            if (asked !== landed) record.redirected = landed;
            if (group.session === 'profile' && /\/signin/.test(new URL(record.finalUrl).pathname)) {
              record.error = 'Needs a sign-in: use "Sign in for Admin pages" in the studio, then shoot again.';
            }
            await page.evaluate(() => window.scrollTo(0, 0));
            await page.waitForTimeout(200);

            // Where every file is drawn, in every frame.
            const found = [];
            for (const frame of page.frames()) {
              let res;
              try { res = await frame.evaluate(collectInFrame); } catch { continue; }
              const off = frame.parentFrame() ? await frameOffset(frame).catch(() => null) : { x: 0, y: 0 };
              if (!off) continue;
              for (const it of res.items) {
                const asset = toAsset(it.url);
                if (!asset) continue;
                found.push({ ...it, asset, frame, x: it.x + off.x, y: it.y + off.y, clip: off.clip || null });
              }
            }

            const dir = path.join(shotsDir, key, vpName);
            await rm(dir, { recursive: true, force: true });
            await mkdir(dir, { recursive: true });
            const docH = await page.evaluate(() => Math.max(document.documentElement.scrollHeight, document.body?.scrollHeight || 0));
            const h = Math.min(docH, 7000);
            await page.screenshot({ path: path.join(dir, 'page.jpg'), type: 'jpeg', quality: 72, fullPage: h > vp.height, clip: h > vp.height ? { x: 0, y: 0, width: vp.width, height: h } : undefined });
            record.overview = { file: `${key}/${vpName}/page.jpg`, w: vp.width, h: Math.max(h, vp.height) };

            // A close-up for each asset: the element brought into view, then the screen as it shows.
            const byAsset = new Map();
            for (const f of found) {
              if (!byAsset.has(f.asset)) byAsset.set(f.asset, []);
              byAsset.get(f.asset).push(f);
            }
            let topShot = null;
            let n = 0;
            for (const [asset, items] of byAsset) {
              const visible = items.filter(i => i.visible);
              const best = (visible.length ? visible : items).slice().sort((a, b) => b.w * b.h - a.w * a.h)[0];
              const hit = { asset, via: best.via, tag: best.tag, visible: visible.length > 0, count: items.length,
                rects: items.map(i => ({ x: Math.round(i.x), y: Math.round(i.y), w: Math.round(i.w), h: Math.round(i.h), visible: i.visible })) };
              if (mapSite) {
                const seenChains = new Set();
                hit.elements = [];
                for (const i of items.slice(0, 24)) {
                  const chain = (await Promise.all((i.chain || []).map(mapSite))).filter(Boolean);
                  const sig = chain.map(c => `${c.file}:${c.line}`).join('>') + '|' + i.via;
                  if (seenChains.has(sig)) continue;
                  seenChains.add(sig);
                  hit.elements.push({ via: i.via, visible: i.visible, chain });
                }
              }
              if (visible.length && n < 80) {
                try {
                  let rect;
                  const inTop = !best.frame.parentFrame() && best.y + best.h <= vp.height && best.y >= 0;
                  if (inTop) {
                    await page.evaluate(() => window.scrollTo(0, 0));
                    if (!topShot) { topShot = `${key}/${vpName}/top.jpg`; await page.waitForTimeout(150); await page.screenshot({ path: path.join(shotsDir, topShot), type: 'jpeg', quality: 78 }); }
                    rect = { x: best.x, y: best.y, w: best.w, h: best.h };
                    hit.closeup = { file: topShot, w: vp.width, h: vp.height, rect };
                  } else {
                    rect = await best.frame.evaluate(id => {
                      const el = document.querySelector(`[data-asset-studio~="${id}"]`);
                      if (!el) return null;
                      el.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' });
                      return true;
                    }, best.id);
                    if (rect) {
                      if (best.frame.parentFrame()) {
                        const fe = await best.frame.frameElement();
                        await fe.evaluate(e => e.scrollIntoView({ block: 'nearest', behavior: 'instant' }));
                      }
                      await page.waitForTimeout(450);
                      const inner = await best.frame.evaluate(id => {
                        const el = document.querySelector(`[data-asset-studio~="${id}"]`);
                        const r = el.getBoundingClientRect();
                        return { x: r.left, y: r.top, w: r.width, h: r.height };
                      }, best.id);
                      let ox = 0, oy = 0;
                      for (let f = best.frame; f.parentFrame(); f = f.parentFrame()) {
                        const fe = await f.frameElement();
                        const b = await fe.evaluate(e => { const r = e.getBoundingClientRect(); return { x: r.left, y: r.top }; });
                        ox += b.x; oy += b.y;
                      }
                      const file = `${key}/${vpName}/a${n}.jpg`;
                      await page.screenshot({ path: path.join(shotsDir, file), type: 'jpeg', quality: 78 });
                      hit.closeup = { file, w: vp.width, h: vp.height, rect: { x: inner.x + ox, y: inner.y + oy, w: inner.w, h: inner.h } };
                      n++;
                    }
                  }
                } catch { /* the element went away while scrolling */ }
              }
              record.hits.push(hit);
            }
            // Files the page loaded but never drew where the crawler could see (fonts, later screens).
            for (const [asset, info] of loaded) {
              if (byAsset.has(asset)) continue;
              record.hits.push({ asset, via: info.type === 'font' ? 'font' : 'loaded', visible: false, loadedOnly: true, count: 0, rects: [] });
            }
          } catch (e) {
            if (String(e.message) === 'stopped') throw e;
            record.error = String(e.message || e).split('\n')[0].slice(0, 300);
          } finally {
            await page.close().catch(() => {});
          }
          done.push(record);
          onPage(record);
        }
      }
    }
  } finally {
    for (const ctx of new Set(contexts.values())) await ctx.close().catch(() => {});
    await browser.close().catch(() => {});
  }
  return done;
}

export { pageKey };
