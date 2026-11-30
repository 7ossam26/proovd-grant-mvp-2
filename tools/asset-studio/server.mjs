/**
 * Proovd Asset Studio — a local page that lists every hardcoded asset, shows where
 * the app draws it, and replaces it in place when you drop a new file on it.
 *
 * Run from the repo root:   node tools/asset-studio/server.mjs
 * Then open:                http://localhost:5190
 *
 * Loopback only. It reads the checkout, and writes only to the asset file you
 * replace (after copying the old one into data/backups) and to its own data/ folder.
 */
import http from 'node:http';
import path from 'node:path';
import crypto from 'node:crypto';
import { existsSync, createReadStream } from 'node:fs';
import { mkdir, readFile, writeFile, copyFile, rm, stat, rename } from 'node:fs/promises';
import { chromium } from 'playwright-core';
import { scan, AREA_LABELS, areaOf } from './lib/scan.mjs';
import { describe, estimate, thumbnail, shrink, prepareReplacement, kb, sharp, RASTER } from './lib/media.mjs';
import { execFile } from 'node:child_process';
import { crawl, pageKey, chromePath } from './lib/crawl.mjs';
import { planPointing, applyPlan, revertEdits } from './lib/edit.mjs';
import { planScreens, applyChanges, revertChanges } from './lib/screens.mjs';
import { findFamilies } from './lib/families.mjs';

const PORT = +process.env.ASSET_STUDIO_PORT || 5190;
const HERE = import.meta.dirname;
const REPO = process.env.ASSET_STUDIO_REPO ? path.resolve(process.env.ASSET_STUDIO_REPO) : path.resolve(HERE, '../..');
const DATA = process.env.ASSET_STUDIO_DATA ? path.resolve(process.env.ASSET_STUDIO_DATA) : path.join(HERE, 'data');
const PUBLIC = path.join(HERE, 'public');
await mkdir(path.join(DATA, 'staged'), { recursive: true });
await mkdir(path.join(DATA, 'backups'), { recursive: true });

const MIME = {
  png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', avif: 'image/avif', gif: 'image/gif',
  svg: 'image/svg+xml', ico: 'image/x-icon', bmp: 'image/bmp', mp4: 'video/mp4', m4v: 'video/mp4', webm: 'video/webm',
  mov: 'video/quicktime', mp3: 'audio/mpeg', wav: 'audio/wav', ogg: 'audio/ogg', m4a: 'audio/mp4', woff: 'font/woff',
  woff2: 'font/woff2', ttf: 'font/ttf', otf: 'font/otf', pdf: 'application/pdf', zip: 'application/zip', json: 'application/json',
  css: 'text/css; charset=utf-8', js: 'text/javascript; charset=utf-8', html: 'text/html; charset=utf-8', md: 'text/plain; charset=utf-8',
  txt: 'text/plain; charset=utf-8',
};

const readJson = async (f, fallback) => { try { return JSON.parse(await readFile(f, 'utf8')); } catch { return fallback; } };
const saveJson = (f, v) => writeFile(f, JSON.stringify(v, null, 1));

/* ── State ──────────────────────────────────────────────────────────────── */
let inventory = null;
let version = 1;
const estimates = await readJson(path.join(DATA, 'estimates.json'), {});
const crawlIndex = await readJson(path.join(DATA, 'crawl.json'), { pages: {} });
const history = await readJson(path.join(DATA, 'history.json'), []);
const staged = new Map();
for (const f of (await import('node:fs')).readdirSync(path.join(DATA, 'staged')).filter(f => f.endsWith('.meta.json'))) {
  const meta = await readJson(path.join(DATA, 'staged', f), null);
  if (meta && Date.now() - meta.at < 3600e3 && existsSync(meta.file)) staged.set(meta.id, meta);
}
const crawlState = { running: false, done: 0, total: 0, current: '', log: [], queue: [], startedAt: null, stop: false };
let signInOpen = null;

const estKey = a => `${a.path}|${a.bytes}|${Math.round(a.mtime)}`;
const assetOf = p => inventory?.assets.find(a => a.path === p) || null;

async function pool(items, n, fn) {
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => { while (i < items.length) await fn(items[i++]); }));
}

async function loadConfig() {
  const cfg = await readJson(path.join(HERE, 'pages.json'), null);
  if (process.env.ASSET_STUDIO_BASE) cfg.base = process.env.ASSET_STUDIO_BASE;
  const mine = await readJson(path.join(DATA, 'pages.local.json'), { pages: [] });
  if (mine.pages.length) {
    for (const s of ['none', 'campaign', 'profile']) {
      const pages = mine.pages.filter(p => (p.session || 'none') === s);
      if (pages.length) cfg.groups.push({ id: 'mine-' + s, label: 'Pages you added' + (s === 'campaign' ? ' (as a test Founder)' : s === 'profile' ? ' (with your sign-in)' : ''), session: s === 'none' ? undefined : s, pages, mine: true });
    }
  }
  return cfg;
}

/* Pictures saved more than once (another size, crop or background), shown together. */
const famCache = await readJson(path.join(DATA, 'families-cache.json'), {});
let familyResult = { byPath: {}, list: [] };
let familying = false;
async function runFamilies() {
  if (familying || !inventory) return;
  familying = true;
  try {
    familyResult = await findFamilies(REPO, inventory.assets, famCache);
    const live = new Set(inventory.assets.map(a => `${a.path}|${a.bytes}|${Math.round(a.mtime || 0)}`));
    // Pair answers (crops.mjs) clean up after themselves.
    for (const k of Object.keys(famCache)) if (!live.has(k) && !/^pair\d*\|/.test(k)) delete famCache[k];
    await saveJson(path.join(DATA, 'families-cache.json'), famCache);
    version++;
  } catch (e) { console.error('families', e); }
  finally { familying = false; }
}

let estimating = false;
async function runEstimates() {
  if (estimating) return;
  estimating = true;
  try {
    const todo = inventory.assets.filter(a => !estimates[estKey(a)]);
    await pool(todo, 2, async a => {
      estimates[estKey(a)] = await estimate(REPO, a);
      a.estimate = estimates[estKey(a)];
      version++;
    });
    await saveJson(path.join(DATA, 'estimates.json'), estimates);
  } finally { estimating = false; }
}

async function buildInventory() {
  const inv = await scan(REPO);
  await pool(inv.assets, 8, async a => { Object.assign(a, await describe(REPO, a)); a.estimate = estimates[estKey(a)] || null; });
  inventory = inv;
  version++;
  runEstimates().catch(e => console.error('estimates', e));
  runFamilies().catch(e => console.error('families', e));
  return inv;
}

async function refreshAsset(a) {
  Object.assign(a, await describe(REPO, a));
  a.estimate = estimates[estKey(a)] || (estimates[estKey(a)] = await estimate(REPO, a));
  saveJson(path.join(DATA, 'estimates.json'), estimates).catch(() => {});
  version++;
}

/* ── Crawling ───────────────────────────────────────────────────────────── */
function crawlLog(line) {
  crawlState.log.push({ at: new Date().toISOString(), line });
  if (crawlState.log.length > 200) crawlState.log.shift();
}

async function startCrawl({ only = null, viewports = null, fresh = false, reason = '' } = {}) {
  if (crawlState.running) { crawlState.queue.push({ only, viewports, fresh, reason }); return; }
  const cfg = await loadConfig();
  const served = new Map(inventory.assets.filter(a => a.url).map(a => [a.url, a.path]));
  const vps = Object.keys(cfg.viewports).filter(v => !viewports || viewports.includes(v));
  const keys = cfg.groups.flatMap(g => g.pages.map(p => pageKey(g.id, p))).filter(k => !only || only.has(k));
  if (signInOpen && cfg.groups.some(g => g.session === 'profile' && g.pages.some(p => keys.includes(pageKey(g.id, p))))) {
    crawlLog('Close the sign-in window first: Admin pages are skipped while it is open.');
    for (const g of cfg.groups) if (g.session === 'profile') g.pages = [];
  }
  Object.assign(crawlState, { running: true, done: 0, total: keys.length * vps.length, current: '', startedAt: new Date().toISOString(), stop: false });
  crawlLog(`Shooting ${keys.length} page${keys.length === 1 ? '' : 's'} at ${vps.join(' and ')}${reason ? ' — ' + reason : ''}.`);
  version++;
  try {
    await crawl({
      cfg, only: only || null, viewports, served, root: REPO, known: new Set(inventory.assets.map(a => a.path)), dataDir: DATA, freshSessions: fresh,
      shouldStop: () => crawlState.stop,
      log: crawlLog,
      onPage: rec => {
        crawlState.done++;
        crawlState.current = `${rec.groupLabel} · ${rec.label} · ${rec.viewport}`;
        crawlIndex.pages[rec.key + '|' + rec.viewport] = rec;
        if (rec.error) crawlLog(`${rec.label} (${rec.viewport}): ${rec.error}`);
        version++;
        saveJson(path.join(DATA, 'crawl.json'), crawlIndex).catch(() => {});
      },
    });
    crawlLog('Done.');
  } catch (e) {
    crawlLog(e.message === 'stopped' ? 'Stopped.' : 'Shooting failed: ' + String(e.message || e).split('\n')[0]);
  } finally {
    crawlState.running = false;
    crawlState.current = '';
    version++;
    await saveJson(path.join(DATA, 'crawl.json'), crawlIndex);
    const next = crawlState.queue.shift();
    if (next) startCrawl(next);
  }
}

/** The pages a given asset was seen on, so a replace re-shoots only those. */
function pagesShowing(assetPath) {
  const keys = new Set();
  for (const rec of Object.values(crawlIndex.pages)) if (rec.hits?.some(h => h.asset === assetPath)) keys.add(rec.key);
  return keys;
}

/* ── Replace, shrink, undo ──────────────────────────────────────────────── */
async function stage(asset, makeFile) {
  const id = crypto.randomBytes(8).toString('hex');
  const file = path.join(DATA, 'staged', id + '.' + asset.ext);
  const info = await makeFile(file);
  const meta = { id, path: asset.path, file, at: Date.now(), ...info };
  staged.set(id, meta);
  await saveJson(file + '.meta.json', meta);
  return { id, ...info, before: { bytes: asset.bytes, width: asset.width, height: asset.height } };
}

async function commit(id) {
  const s = staged.get(id);
  if (!s) throw new Error('That preview has expired. Drop the file again.');
  const asset = assetOf(s.path);
  if (!asset) throw new Error('That asset is no longer in the inventory.');
  const target = path.join(REPO, asset.path);
  const entry = { id, path: asset.path, at: new Date().toISOString(), action: s.action, note: s.how || s.converted || '', before: asset.bytes, after: s.bytes || (await stat(s.file)).size };
  const dir = path.join(DATA, 'backups', id);
  await mkdir(dir, { recursive: true });
  await copyFile(target, path.join(dir, path.basename(asset.path)));
  entry.backup = path.join('backups', id, path.basename(asset.path));
  await copyFile(s.file, target);
  await rm(s.file, { force: true }); await rm(s.file + ".meta.json", { force: true });
  staged.delete(id);
  history.unshift(entry);
  await saveJson(path.join(DATA, 'history.json'), history);
  await refreshAsset(asset);
  const pages = pagesShowing(asset.path);
  if (pages.size) startCrawl({ only: pages, reason: 'after replacing ' + path.basename(asset.path) });
  return { entry, asset, reshooting: pages.size };
}

async function undo(entryId) {
  const entry = history.find(h => h.id === entryId);
  if (!entry || entry.undone) throw new Error('Nothing to undo there.');
  if (entry.action === 'split') return undoSplit(entry);
  const later = history.find(h => h.path === entry.path && h.action !== 'split' && !h.undone && h.at > entry.at);
  if (later) throw new Error('A later change to this file is in the way. Undo that one first.');
  const asset = assetOf(entry.path);
  const target = path.join(REPO, entry.path);
  await copyFile(path.join(DATA, entry.backup), target);
  entry.undone = new Date().toISOString();
  await saveJson(path.join(DATA, 'history.json'), history);
  if (asset) await refreshAsset(asset);
  const pages = pagesShowing(entry.path);
  if (pages.size) startCrawl({ only: pages, reason: 'after undoing ' + path.basename(entry.path) });
  return { entry, asset };
}

/**
 * Keep the old file where it is, and give the picked lines of code a new file.
 * The new file sits next to the old one; only the picked lines change.
 */
function newFileName(asset, name) {
  let newBase = String(name || '').trim().replace(/\s+/g, '-');
  if (!newBase.toLowerCase().endsWith('.' + asset.ext)) newBase = newBase.replace(/\.[a-z0-9]+$/i, '') + '.' + asset.ext;
  if (!/^[A-Za-z0-9][A-Za-z0-9._-]{0,120}$/.test(newBase)) throw new Error('Use letters, numbers, dashes and dots for the new name.');
  const newPath = path.posix.join(path.posix.dirname(asset.path), newBase);
  if (existsSync(path.join(REPO, newPath))) throw new Error(`${newBase} already exists there. Pick another name.`);
  return { newBase, newPath };
}

/** Preview of "only on the screens I pick": what would change, or why it cannot. Writes nothing. */
async function planForScreens(asset, screens, name) {
  const { newBase, newPath } = newFileName(asset, name || `${path.posix.basename(asset.path, '.' + asset.ext)}-alt.${asset.ext}`);
  const plan = await planScreens({ root: REPO, asset, records: Object.values(crawlIndex.pages), picked: screens || [], newBase });
  return { ...plan, newBase, newPath };
}

async function splitScreens(id, screens, name) {
  const s = staged.get(id);
  if (!s) throw new Error('That preview has expired. Drop the file again.');
  const asset = assetOf(s.path);
  if (!asset) throw new Error('That asset is no longer in the inventory.');
  const plan = await planForScreens(asset, screens, name);
  if (!plan.ok) throw new Error(plan.problems.join(' '));
  const entry = { id, action: 'split', mode: 'screens', path: asset.path, newPath: plan.newPath, at: new Date().toISOString(), before: asset.bytes, after: s.bytes || (await stat(s.file)).size,
    screens: plan.screens.filter(x => screens.includes(x.key)).map(x => x.label), patterns: plan.chosenPatterns,
    note: `New file ${plan.newBase} on ${screens.length} screen${screens.length > 1 ? 's' : ''}; ${path.posix.basename(asset.path)} stays everywhere else` };
  const dir = path.join(DATA, 'backups', id, 'code');
  for (const f of new Set(plan.changes.map(c => c.file))) {
    if (!existsSync(path.join(REPO, f))) continue;
    const to = path.join(dir, f.replace(/[\\/]/g, '__'));
    await mkdir(path.dirname(to), { recursive: true });
    await copyFile(path.join(REPO, f), to);
  }
  await copyFile(s.file, path.join(REPO, plan.newPath));
  try {
    entry.changes = await applyChanges(REPO, plan.changes);
  } catch (e) {
    await rm(path.join(REPO, plan.newPath), { force: true });
    throw e;
  }
  entry.edits = entry.changes.map(c => ({ file: c.file, line: c.line }));
  await rm(s.file, { force: true }); await rm(s.file + '.meta.json', { force: true });
  staged.delete(id);
  history.unshift(entry);
  await saveJson(path.join(DATA, 'history.json'), history);
  const pages = pagesShowing(asset.path);
  await buildInventory();
  if (pages.size) startCrawl({ only: pages, reason: 'after giving some screens ' + plan.newBase });
  return { entry, newPath: plan.newPath, reshooting: pages.size };
}

async function split(id, picks, name) {
  const s = staged.get(id);
  if (!s) throw new Error('That preview has expired. Drop the file again.');
  const asset = assetOf(s.path);
  if (!asset) throw new Error('That asset is no longer in the inventory.');
  const { newBase, newPath } = newFileName(asset, name);
  const chosen = (picks || []).map(k => asset.refs.find(r => `${r.file}:${r.line}` === k)).filter(Boolean);
  if (!chosen.length) throw new Error('Pick at least one place.');
  if (chosen.some(r => !r.splittable)) throw new Error('One of those places cannot be changed on its own.');
  const oldBase = path.posix.basename(asset.path);
  const plan = await planPointing(REPO, chosen, oldBase, newBase);

  const entry = { id, action: 'split', path: asset.path, newPath, at: new Date().toISOString(), before: asset.bytes, after: s.bytes || (await stat(s.file)).size,
    note: `New file ${newBase} for ${chosen.length} place${chosen.length > 1 ? 's' : ''}; ${oldBase} stays everywhere else` };
  const dir = path.join(DATA, 'backups', id, 'code');
  for (const p of plan) {
    const to = path.join(dir, p.file.replace(/[\/]/g, '__'));
    await mkdir(path.dirname(to), { recursive: true });
    await copyFile(path.join(REPO, p.file), to);
  }
  await copyFile(s.file, path.join(REPO, newPath));
  try {
    entry.edits = await applyPlan(REPO, plan);
  } catch (e) {
    await rm(path.join(REPO, newPath), { force: true });
    throw e;
  }
  await rm(s.file, { force: true }); await rm(s.file + ".meta.json", { force: true });
  staged.delete(id);
  history.unshift(entry);
  await saveJson(path.join(DATA, 'history.json'), history);
  const pages = pagesShowing(asset.path);
  await buildInventory();
  if (pages.size) startCrawl({ only: pages, reason: 'after giving some places ' + newBase });
  return { entry, newPath, reshooting: pages.size };
}

async function undoSplit(entry) {
  const later = history.find(h => h.path === entry.newPath && !h.undone && h.at > entry.at);
  if (later) throw new Error(`${path.basename(entry.newPath)} was replaced again later. Undo that first.`);
  const files = new Set((entry.edits || []).map(e => e.file));
  const overlapping = history.find(h => h.action === 'split' && !h.undone && h.at > entry.at && (h.edits || []).some(e => files.has(e.file)));
  if (overlapping) throw new Error(`A later change (${path.basename(overlapping.newPath)}) edited the same code. Undo that one first.`);
  if (entry.changes) await revertChanges(REPO, entry.changes);
  else await revertEdits(REPO, entry.edits || []);
  const keep = path.join(DATA, 'backups', entry.id, 'new');
  await mkdir(keep, { recursive: true });
  const made = path.join(REPO, entry.newPath);
  if (existsSync(made)) { await copyFile(made, path.join(keep, path.basename(made))); await rm(made, { force: true }); }
  entry.undone = new Date().toISOString();
  await saveJson(path.join(DATA, 'history.json'), history);
  const pages = pagesShowing(entry.newPath);
  for (const k of pagesShowing(entry.path)) pages.add(k);
  await buildInventory();
  if (pages.size) startCrawl({ only: pages, reason: 'after undoing ' + path.basename(entry.newPath) });
  return { entry };
}

/**
 * Permanent delete: the file is removed from the repo on disk, with no copy kept.
 * Files still used by the app need `force`, which the page sends only after showing
 * where they are used.
 */
const usedBy = a => a.refs.filter(r => r.live || (r.area === 'config' && !r.comment));
async function deleteAssets(paths, force) {
  const list = (paths || []).map(assetOf);
  if (!list.length) throw new Error('Nothing picked.');
  if (list.some(a => !a)) throw new Error('One of those files is no longer in the inventory. Press Rescan.');
  const inUse = list.filter(a => a.used || usedBy(a).length);
  if (inUse.length && !force) return { needsForce: true, inUse: inUse.map(a => a.path) };
  const deleted = [];
  for (const a of list) {
    await rm(path.join(REPO, a.path), { force: true });
    for (const [id, s] of staged) if (s.path === a.path) { await rm(s.file, { force: true }); await rm(s.file + '.meta.json', { force: true }); staged.delete(id); }
    const entry = { id: crypto.randomBytes(8).toString('hex'), action: 'delete', path: a.path, at: new Date().toISOString(), before: a.bytes, after: 0, tracked: a.tracked,
      note: a.tracked ? 'Deleted. Git can still restore it until the deletion is committed.' : 'Deleted. It was not in git, so it is gone for good.' };
    history.unshift(entry);
    deleted.push(entry);
  }
  await saveJson(path.join(DATA, 'history.json'), history);
  await buildInventory();
  return { deleted };
}

/** Any picture (and a video's first second) as a PNG, for copying or saving. */
async function asPng(a) {
  const file = path.join(REPO, a.path);
  if (RASTER.has(a.ext)) return sharp(file, { animated: false, limitInputPixels: false }).png().toBuffer();
  if (a.ext === 'svg') {
    const m = await sharp(file).metadata();
    const longest = Math.max(m.width || 0, m.height || 0) || 512;
    const target = Math.min(4096, Math.max(1024, longest * 2));
    return sharp(file, { density: Math.max(1, Math.min(20000, 72 * target / longest)) }).png().toBuffer();
  }
  if (a.kind === 'video') {
    const at = a.duration > 2 ? '1' : '0';
    return new Promise((resolve, reject) => execFile('ffmpeg', ['-v', 'error', '-ss', at, '-i', file, '-frames:v', '1', '-f', 'image2pipe', '-vcodec', 'png', '-'],
      { encoding: 'buffer', maxBuffer: 256 << 20 }, (err, out) => (err ? reject(err) : resolve(out))));
  }
  throw new Error('Only pictures, SVGs and videos can be turned into a PNG.');
}

/* ── HTTP ───────────────────────────────────────────────────────────────── */
const HOSTS = new Set([`localhost:${PORT}`, `127.0.0.1:${PORT}`]);

function send(res, status, body, type = 'application/json; charset=utf-8', extra = {}) {
  const buf = Buffer.isBuffer(body) ? body : Buffer.from(typeof body === 'string' ? body : JSON.stringify(body));
  res.writeHead(status, { 'Content-Type': type, 'Content-Length': buf.length, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...extra });
  res.end(buf);
}
const fail = (res, status, message) => send(res, status, { error: message });

async function sendFile(res, file, ext, req) {
  const s = await stat(file);
  const type = MIME[ext] || 'application/octet-stream';
  const range = req.headers.range && /bytes=(\d*)-(\d*)/.exec(req.headers.range);
  // Pictures and videos only are drawn inline; code and documents download as text, never run here.
  const safe = /^(image|video|audio|font)\//.test(type) && ext !== 'svg' ? type : ext === 'svg' ? 'image/svg+xml' : 'text/plain; charset=utf-8';
  const headers = { 'Content-Type': safe, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Accept-Ranges': 'bytes', 'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; img-src data:; font-src data:" };
  if (range) {
    const start = range[1] ? +range[1] : 0;
    const end = range[2] ? Math.min(+range[2], s.size - 1) : s.size - 1;
    res.writeHead(206, { ...headers, 'Content-Range': `bytes ${start}-${end}/${s.size}`, 'Content-Length': end - start + 1 });
    createReadStream(file, { start, end }).pipe(res);
  } else {
    res.writeHead(200, { ...headers, 'Content-Length': s.size });
    createReadStream(file).pipe(res);
  }
}

async function body(req, limit = 200 * 1024 * 1024) {
  const chunks = [];
  let n = 0;
  for await (const c of req) { n += c.length; if (n > limit) throw new Error('That file is over 200 MB.'); chunks.push(c); }
  return Buffer.concat(chunks);
}

function summary() {
  const shots = {};
  for (const rec of Object.values(crawlIndex.pages)) {
    for (const h of rec.hits || []) {
      (shots[h.asset] ||= []).push({ page: rec.key, viewport: rec.viewport, label: rec.label, group: rec.groupLabel, groupId: rec.group, url: rec.url, finalUrl: rec.finalUrl,
        overview: rec.overview, closeup: h.closeup || null, redirected: rec.redirected || null, rects: h.rects, visible: h.visible, loadedOnly: !!h.loadedOnly, via: h.via, count: h.count, at: rec.at });
    }
  }
  return shots;
}

const server = http.createServer(async (req, res) => {
  try {
    if (!HOSTS.has(req.headers.host)) return fail(res, 403, 'Open the studio at http://localhost:' + PORT);
    const url = new URL(req.url, `http://${req.headers.host}`);
    const p = url.pathname;
    if (req.method === 'POST') {
      const origin = req.headers.origin;
      if (req.headers['x-asset-studio'] !== '1' || (origin && origin !== `http://${req.headers.host}`)) return fail(res, 403, 'Refused.');
    }

    if (req.method === 'GET' && (p === '/' || p === '/index.html')) return sendStatic(res, 'index.html');
    if (req.method === 'GET' && /^\/(app\.js|app\.css)$/.test(p)) return sendStatic(res, p.slice(1));
    if (req.method === 'GET' && p === '/font/satoshi.woff2') return sendFile(res, path.resolve(HERE, '../../frontend/public/fonts/Satoshi-Variable.woff2'), 'woff2', req);

    if (req.method === 'GET' && p === '/api/inventory') {
      if (!inventory || url.searchParams.get('refresh')) await buildInventory();
      const cfg = await loadConfig();
      return send(res, 200, {
        version, repo: path.basename(REPO), scannedAt: inventory.scannedAt, areas: AREA_LABELS,
        assets: inventory.assets, external: inventory.external, inline: inventory.inline.map(({ src, ...i }) => ({ ...i, preview: i.mime?.startsWith('image/') || i.type === 'inline-svg' })),
        removed: inventory.removed, shots: summary(), history,
        families: familyResult.list, familyOf: familyResult.byPath,
        pages: cfg.groups.map(g => ({ id: g.id, label: g.label, session: g.session || null, mine: !!g.mine, pages: g.pages.map(pg => ({ key: pageKey(g.id, pg), label: pg.label || pg.path || pg.url, path: pg.path || pg.url })) })),
        viewports: cfg.viewports,
        crawled: Object.values(crawlIndex.pages).map(r => ({ key: r.key, viewport: r.viewport, error: r.error || null, redirected: r.redirected || null, at: r.at, finalUrl: r.finalUrl, hits: r.hits?.length || 0 })),
        chrome: !!chromePath(),
      });
    }
    if (req.method === 'GET' && p === '/api/status') {
      return send(res, 200, { version, estimating, crawl: { running: crawlState.running, done: crawlState.done, total: crawlState.total, current: crawlState.current, queued: crawlState.queue.length, log: crawlState.log.slice(-12) }, signInOpen: !!signInOpen });
    }
    if (req.method === 'GET' && p === '/api/file') {
      const a = assetOf(url.searchParams.get('path'));
      if (!a) return fail(res, 404, 'Not an asset.');
      return sendFile(res, path.join(REPO, a.path), a.ext, req);
    }
    if (req.method === 'GET' && p === '/api/inline') {
      const i = inventory.inline[+url.searchParams.get('i')];
      if (!i) return fail(res, 404, 'No such inline asset.');
      if (i.type === 'inline-svg') return send(res, 200, i.src, 'image/svg+xml', { 'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'" });
      const m = /^data:([^;,]+)[^,]*,(.*)$/s.exec(i.src);
      if (!m || !/^image\//.test(m[1])) return fail(res, 415, 'Not a picture.');
      return send(res, 200, Buffer.from(m[2], 'base64'), m[1] === 'image/svg+xml' ? 'image/svg+xml' : m[1], { 'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'" });
    }
    if (req.method === 'GET' && p === '/api/png') {
      const a = assetOf(url.searchParams.get('path'));
      if (!a) return fail(res, 404, 'Not an asset.');
      let png;
      try { png = await asPng(a); } catch (e) { return fail(res, 415, String(e.message || e).split('\n')[0]); }
      const name = path.posix.basename(a.path).replace(/\.[^.]+$/, '') + '.png';
      return send(res, 200, png, 'image/png', url.searchParams.get('download') ? { 'Content-Disposition': `attachment; filename="${name.replace(/"/g, '')}"` } : {});
    }
    if (req.method === 'GET' && p === '/api/thumb') {
      const a = assetOf(url.searchParams.get('path'));
      if (!a) return fail(res, 404, 'Not an asset.');
      const t = await thumbnail(REPO, a, DATA).catch(() => null);
      if (!t) return fail(res, 404, 'No thumbnail for this kind of file.');
      return sendFile(res, t, 'webp', req);
    }
    if (req.method === 'GET' && p.startsWith('/shots/')) {
      const rel = decodeURIComponent(p.slice(7));
      if (!/^[0-9a-f]{12}\/[a-z]+\/[a-z0-9]+\.jpg$/.test(rel)) return fail(res, 404, 'No such shot.');
      const f = path.join(DATA, 'shots', rel);
      if (!existsSync(f)) return fail(res, 404, 'No such shot.');
      return sendFile(res, f, 'jpg', req);
    }
    if (req.method === 'GET' && p.startsWith('/api/staged/')) {
      const s = staged.get(p.slice(12));
      if (!s) return fail(res, 404, 'Expired.');
      return sendFile(res, s.file, path.extname(s.file).slice(1), req);
    }
    if (req.method === 'GET' && p === '/api/backup') {
      const e = history.find(h => h.id === url.searchParams.get('id'));
      if (!e) return fail(res, 404, 'No such backup.');
      return sendFile(res, path.join(DATA, e.backup), path.extname(e.backup).slice(1), req);
    }

    if (req.method === 'POST' && p === '/api/stage') {
      const a = assetOf(url.searchParams.get('path'));
      if (!a) return fail(res, 404, 'Not an asset.');
      const buf = await body(req);
      if (!buf.length) return fail(res, 400, 'The file was empty.');
      const out = await stage(a, async file => ({ action: 'replace', name: decodeURIComponent(req.headers['x-filename'] || 'upload'), ...(await prepareReplacement(a, buf, file).then(r => ({ ...r, bytes: r.facts.bytes }))) }));
      return send(res, 200, out);
    }
    if (req.method === 'POST' && p === '/api/shrink') {
      const a = assetOf(url.searchParams.get('path'));
      if (!a) return fail(res, 404, 'Not an asset.');
      const out = await stage(a, async file => {
        const width = +url.searchParams.get('width') || null;
        const r = await shrink(REPO, a, file, { width: width && width < a.width ? width : null });
        const facts = await describe(path.dirname(file), { path: path.basename(file), ext: a.ext, kind: a.kind });
        return { action: 'shrink', how: r.how, bytes: r.bytes, facts, warnings: r.bytes >= a.bytes ? ['This is not smaller than the file you have. Keep the one you have.'] : [] };
      });
      return send(res, 200, out);
    }
    if (req.method === 'POST' && p === '/api/commit') {
      const { id } = JSON.parse((await body(req, 1e5)).toString() || '{}');
      return send(res, 200, await commit(id));
    }
    if (req.method === 'POST' && p === '/api/delete') {
      const { paths, force } = JSON.parse((await body(req, 1e6)).toString() || '{}');
      return send(res, 200, await deleteAssets(paths, !!force));
    }
    if (req.method === 'POST' && p === '/api/plan-screens') {
      const { path: ap, screens, name } = JSON.parse((await body(req, 1e6)).toString() || '{}');
      const a = assetOf(ap);
      if (!a) return fail(res, 404, 'Not an asset.');
      try {
        const plan = await planForScreens(a, screens, name);
        return send(res, 200, { ok: plan.ok, problems: plan.problems, warnings: plan.warnings, summary: plan.summary || [], screens: plan.screens || [], newBase: plan.newBase });
      } catch (e) { return send(res, 200, { ok: false, problems: [String(e.message || e)], warnings: [], summary: [], screens: [] }); }
    }
    if (req.method === 'POST' && p === '/api/split-screens') {
      const { id, screens, name } = JSON.parse((await body(req, 1e6)).toString() || '{}');
      return send(res, 200, await splitScreens(id, screens || [], name));
    }
    if (req.method === 'POST' && p === '/api/split') {
      const { id, picks, name } = JSON.parse((await body(req, 1e6)).toString() || '{}');
      return send(res, 200, await split(id, picks, name));
    }
    if (req.method === 'POST' && p === '/api/discard') {
      const { id } = JSON.parse((await body(req, 1e5)).toString() || '{}');
      const s = staged.get(id);
      if (s) { await rm(s.file, { force: true }); await rm(s.file + '.meta.json', { force: true }); staged.delete(id); }
      return send(res, 200, { ok: true });
    }
    if (req.method === 'POST' && p === '/api/undo') {
      const { id } = JSON.parse((await body(req, 1e5)).toString() || '{}');
      return send(res, 200, await undo(id));
    }
    if (req.method === 'POST' && p === '/api/crawl') {
      const opts = JSON.parse((await body(req, 1e5)).toString() || '{}');
      if (!inventory) await buildInventory();
      let only = opts.only ? new Set(opts.only) : null;
      if (opts.missing) {
        const cfg = await loadConfig();
        only = new Set(cfg.groups.flatMap(g => g.pages.map(pg => pageKey(g.id, pg)))
          .filter(k => Object.keys(cfg.viewports).some(v => !crawlIndex.pages[k + '|' + v])));
        if (!only.size) return send(res, 200, { ok: true, nothing: true });
      }
      startCrawl({ only, viewports: opts.viewports || null, fresh: !!opts.fresh, reason: opts.reason || (opts.missing ? 'pages not shot yet' : '') });
      return send(res, 200, { ok: true });
    }
    if (req.method === 'POST' && p === '/api/crawl/stop') {
      crawlState.stop = true; crawlState.queue.length = 0;
      return send(res, 200, { ok: true });
    }
    if (req.method === 'POST' && p === '/api/pages') {
      const { address, session, label } = JSON.parse((await body(req, 1e5)).toString() || '{}');
      const cfg = await readJson(path.join(HERE, 'pages.json'), {});
      let u;
      try { u = new URL(address, cfg.base); } catch { return fail(res, 400, 'That is not an address.'); }
      const allowed = [cfg.base, cfg.adminBase].filter(Boolean).map(b => new URL(b).origin);
      if (!allowed.includes(u.origin)) return fail(res, 400, `Only pages of the local app (${allowed.join(' or ')}) can be shot.`);
      const mine = await readJson(path.join(DATA, 'pages.local.json'), { pages: [] });
      const page = { url: u.href, label: label || u.pathname + u.search, session: ['campaign', 'profile'].includes(session) ? session : undefined };
      mine.pages.push(page);
      await saveJson(path.join(DATA, 'pages.local.json'), mine);
      const group = 'mine-' + (page.session || 'none');
      startCrawl({ only: new Set([pageKey(group, page)]), reason: 'new page ' + page.label });
      return send(res, 200, { ok: true });
    }
    if (req.method === 'POST' && p === '/api/signin-window') {
      if (signInOpen) return send(res, 200, { ok: true, already: true });
      if (crawlState.running) return fail(res, 409, 'Wait for the shooting to finish, then open the sign-in window.');
      const cfg = await loadConfig();
      const exe = chromePath();
      signInOpen = await chromium.launchPersistentContext(path.join(DATA, 'profile'), { executablePath: exe, headless: false, viewport: null });
      const page = signInOpen.pages()[0] || await signInOpen.newPage();
      await page.goto((cfg.adminBase || cfg.base) + '/admin/signin').catch(() => {});
      signInOpen.on('close', () => { signInOpen = null; version++; });
      version++;
      return send(res, 200, { ok: true });
    }
    return fail(res, 404, 'Not found.');
  } catch (e) {
    console.error(e);
    if (!res.headersSent) fail(res, 500, String(e.message || e).split('\n')[0]);
  }
});

async function sendStatic(res, name) {
  const ext = path.extname(name).slice(1);
  const buf = await readFile(path.join(PUBLIC, name));
  send(res, 200, buf, MIME[ext], { 'Content-Security-Policy': "default-src 'self'; img-src 'self' blob: data:; media-src 'self' blob:; font-src 'self'; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self'" });
}

// Old previews are thrown away after an hour.
setInterval(async () => {
  for (const [id, s] of staged) if (Date.now() - s.at > 3600e3) { await rm(s.file, { force: true }); await rm(s.file + ".meta.json", { force: true }); staged.delete(id); }
}, 600e3).unref();

// A second start finds the port taken: say whether that is the studio itself, instead of crashing.
server.on('error', async err => {
  if (err.code !== 'EADDRINUSE') throw err;
  let studio = false;
  try {
    const res = await fetch(`http://127.0.0.1:${PORT}/api/status`, { headers: { host: `localhost:${PORT}` }, signal: AbortSignal.timeout(3000) });
    studio = res.ok && 'crawl' in (await res.json());
  } catch { /* not answering, or not the studio */ }
  if (studio) {
    console.log(`Asset Studio is already running: open http://localhost:${PORT}`);
    console.log('(It was started in another terminal. To restart it, press Ctrl-C there first.)');
    process.exit(0);
  }
  console.error(`Port ${PORT} is taken by another program. Start the studio on another port:`);
  console.error(`  $env:ASSET_STUDIO_PORT = '5192'; node tools/asset-studio/server.mjs`);
  process.exit(1);
});

server.listen(PORT, '127.0.0.1', async () => {
  console.log(`Proovd Asset Studio: http://localhost:${PORT}`);
  console.log(`Reading the repo at ${REPO} …`);
  await buildInventory();
  const total = inventory.assets.reduce((s, a) => s + a.bytes, 0);
  console.log(`${inventory.assets.length} assets, ${kb(total)}. Estimating sizes in the background.`);
  if (!chromePath()) console.log('No Chromium found: screenshots are off. Run "npx playwright install chromium".');
});

export { areaOf };
