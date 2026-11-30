/**
 * "Same picture, several versions": files that are one drawing or photo saved again
 * at another size, crop or background, so the studio can show them together.
 *
 * Two signals, kept strict so unrelated pictures never chain together:
 *  - the avatar characters: each of the 12 presets (avatars/avatar-NN + avatars/cutout-NN)
 *    seeds a family, and every other character file joins the one whose drawing it
 *    matches best (the green ink, compared from the top of the head down);
 *  - everything else: an exact copy, or the same picture at another size
 *    (a strict difference hash and the same shape);
 *  - and, for any picture, one that is another zoomed in: cut tighter, mirrored, masked
 *    round or with rounded corners (crops.mjs). Their two groups become one.
 */
import path from 'node:path';
import crypto from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { sharp } from './media.mjs';
import { findCrops } from './crops.mjs';

const N = 24;
const PICTURE = new Set(['png', 'jpg', 'jpeg', 'webp', 'avif', 'gif', 'svg']);
const CHARACTER_DIRS = /\/(avatars|creator-matches|affiliates-parade|founder-home|creator-invite)\//;
const presetOf = p => /\/avatars\/(?:avatar|cutout)-(\d\d)\.webp$/.exec(p)?.[1] || null;

async function signatures(file, ext) {
  const open = () => sharp(file, ext === 'svg' ? { density: 96 } : { animated: false, limitInputPixels: false });
  // Ink: saturated or dark pixels (the characters' green drawing), as a mask from the top of the drawing.
  const { data, info } = await open().resize(160, 160, { fit: 'inside' }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const W = info.width, H = info.height, mask = new Uint8Array(W * H);
  let minX = W, minY = H, maxX = -1, n = 0;
  for (let i = 0; i < W * H; i++) {
    const r = data[i * 4], g = data[i * 4 + 1], b = data[i * 4 + 2];
    if (data[i * 4 + 3] < 128) continue;
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
    const sat = mx ? (mx - mn) / mx : 0, lum = (r * 299 + g * 587 + b * 114) / 1000;
    if (!((sat > 0.45 && lum < 200) || lum < 90)) continue;
    mask[i] = 1; n++;
    const x = i % W, y = (i / W) | 0;
    if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y;
  }
  let ink = null;
  if (n >= W * H * 0.03) {
    const side = maxX - minX + 1;
    ink = new Uint8Array(N * N);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      let on = 0, tot = 0;
      for (let yy = 0; yy < 3; yy++) for (let xx = 0; xx < 3; xx++) {
        const sx = Math.floor(minX + (x + xx / 3) * side / N), sy = Math.floor(minY + (y + yy / 3) * side / N);
        if (sx < W && sy < H) { tot++; on += mask[sy * W + sx]; }
      }
      ink[y * N + x] = tot && on * 2 >= tot ? 1 : 0;
    }
    const fill = ink.reduce((t, v) => t + v, 0) / ink.length;
    if (fill < 0.12 || fill > 0.8) ink = null; // nearly blank or nearly solid: says nothing
  }
  // Look: a 16x16 difference hash over white.
  const raw = await open().flatten({ background: '#ffffff' }).resize(17, 16, { fit: 'fill' }).greyscale().raw().toBuffer();
  let dh = '';
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) dh += raw[y * 17 + x] > raw[y * 17 + x + 1] ? '1' : '0';
  const ones = [...dh].filter(c => c === '1').length;
  return { ink: ink ? Array.from(ink) : null, dh: ones >= 64 && ones <= 192 ? dh : null, dhRaw: dh };
}

const iou = (x, y) => { let i = 0, u = 0; for (let k = 0; k < x.length; k++) { i += x[k] & y[k]; u += x[k] | y[k]; } return u ? i / u : 0; };
const ham = (x, y) => { let n = 0; for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) n++; return n; };

/** families(root, assets, cache) → { byPath: {path: id}, list: [{ id, label, members: [path] }] } */
export async function findFamilies(root, assets, cache = {}) {
  const pics = assets.filter(a => PICTURE.has(a.ext));
  for (const a of pics) {
    const key = `${a.path}|${a.bytes}|${Math.round(a.mtime || 0)}`;
    if (!cache[key]) {
      try {
        const file = path.join(root, a.path);
        const buf = await readFile(file);
        cache[key] = { sha: crypto.createHash('sha1').update(buf).digest('hex'), ...(await signatures(file, a.ext)) };
      } catch { cache[key] = { sha: null, ink: null, dh: null }; }
    }
    a._sig = cache[key];
  }
  const ratio = a => (a.width && a.height ? a.width / a.height : 1);
  const fam = new Map(); // path -> family key
  const families = new Map(); // key -> members

  // 1. The avatar characters.
  for (const a of pics) {
    const p = presetOf(a.path);
    if (!p) continue;
    const key = 'avatar-' + p;
    fam.set(a.path, key);
    if (!families.has(key)) families.set(key, []);
    families.get(key).push(a);
  }
  const seeds = [...families.entries()];
  const loose = [];
  for (const a of pics) {
    if (fam.has(a.path)) continue;
    if (!CHARACTER_DIRS.test(a.path) || !a._sig.ink) { loose.push(a); continue; }
    let best = null, bestScore = 0;
    for (const [key, members] of seeds) {
      for (const m of members) {
        if (!m._sig.ink) continue;
        const s = iou(a._sig.ink, m._sig.ink);
        if (s > bestScore) { bestScore = s; best = key; }
      }
    }
    if (best && bestScore >= 0.75) { fam.set(a.path, best); families.get(best).push(a); }
    else loose.push(a);
  }

  // 2. Other character files that are each other's drawing (no preset of their own).
  const parent = new Map(loose.map(a => [a.path, a.path]));
  const find = p => (parent.get(p) === p ? p : (parent.set(p, find(parent.get(p))), parent.get(p)));
  const join = (x, y) => parent.set(find(x.path), find(y.path));
  for (let i = 0; i < loose.length; i++) for (let j = i + 1; j < loose.length; j++) {
    const A = loose[i], B = loose[j];
    const sameShape = Math.abs(ratio(A) / ratio(B) - 1) < 0.03;
    const exact = A._sig.sha && A._sig.sha === B._sig.sha;
    const drawn = CHARACTER_DIRS.test(A.path) && CHARACTER_DIRS.test(B.path) && A._sig.ink && B._sig.ink && iou(A._sig.ink, B._sig.ink) >= 0.85;
    // 3. The same picture at another size.
    const looks = sameShape && A._sig.dh && B._sig.dh && ham(A._sig.dh, B._sig.dh) <= 16;
    // Exactly the same picture scaled (both sides by one factor), even when it is mostly blank.
    const scaled = A.width && B.width && Math.abs((A.width / B.width) / (A.height / B.height) - 1) < 0.005 && A.width !== B.width
      && A._sig.dhRaw && B._sig.dhRaw && ham(A._sig.dhRaw, B._sig.dhRaw) <= 24;
    if (exact || drawn || looks || scaled) join(A, B);
  }
  for (const a of loose) {
    const key = 'pic-' + find(a.path);
    if (!families.has(key)) families.set(key, []);
    families.get(key).push(a);
    fam.set(a.path, key);
  }

  // 4. A picture that is another one zoomed in: the two groups become one (an avatar's keeps its name).
  for (const c of await findCrops(root, assets, cache)) {
    const ka = fam.get(c.wide), kb = fam.get(c.tight);
    if (!ka || !kb || ka === kb) continue;
    const [keep, drop] = kb.startsWith('avatar-') && !ka.startsWith('avatar-') ? [kb, ka] : [ka, kb];
    for (const m of families.get(drop)) { fam.set(m.path, keep); families.get(keep).push(m); }
    families.delete(drop);
  }

  const list = [];
  const byPath = {};
  for (const [key, members] of families) {
    if (members.length < 2) continue;
    const id = crypto.createHash('sha1').update(key).digest('hex').slice(0, 10);
    const preset = key.startsWith('avatar-') ? key.slice(7) : null;
    const lead = members.slice().sort((x, y) => (y.used - x.used) || (y.width * y.height - x.width * x.height))[0];
    list.push({ id, label: preset ? `Avatar ${preset}` : path.posix.basename(lead.path), lead: lead.path, members: members.map(m => m.path) });
    for (const m of members) byPath[m.path] = id;
  }
  for (const a of pics) delete a._sig;
  return { byPath, list };
}
