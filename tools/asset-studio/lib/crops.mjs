/**
 * "One is a crop of the other": a picture that is another picture zoomed in (cut tighter,
 * maybe mirrored, maybe saved at another size or with a round or rounded mask).
 * The families' difference hash only sees the same framing, so these slipped through.
 *
 * Each picture gets a small colour thumbnail. For a pair, every box in the bigger-view
 * picture with the other one's shape is tried (sizes from a seventh of it up to all of it,
 * every place, both ways round), sampling a grid of the tighter picture; boxes may hang
 * off the edge by up to 40%, so two crops of one lost original are found too.
 * A colour-palette check skips pairs that cannot be the same photo before any of that.
 * The best box must also rise and fall with the picture (a correlation of 0.9 or more), so
 * a mostly blank drawing does not "fit" any pale patch of an unrelated picture.
 *
 * Thumbnails stay in memory (a few seconds to remake); each pair's answer is kept in the
 * cache, so after the first run only pairs with a changed file are compared again.
 */
import path from 'node:path';
import { sharp } from './media.mjs';

const L = 72;      // thumbnail's long side
const BINS = 6;    // palette bins per channel
const PICTURE = new Set(['png', 'jpg', 'jpeg', 'webp', 'avif']);
const thumbs = new Map();

async function thumb(file) {
  const meta = await sharp(file, { limitInputPixels: false }).metadata();
  const { data, info } = await sharp(file, { limitInputPixels: false }).resize(L, L, { fit: 'inside' }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const W = info.width, H = info.height;
  const pal = new Float64Array(BINS ** 3);
  let n = 0, mean = [0, 0, 0];
  for (let i = 0; i < W * H; i++) {
    if (data[i * 4 + 3] < 250) continue;
    const r = data[i * 4], g = data[i * 4 + 1], b = data[i * 4 + 2];
    pal[Math.min(BINS - 1, (r * BINS) >> 8) * BINS * BINS + Math.min(BINS - 1, (g * BINS) >> 8) * BINS + Math.min(BINS - 1, (b * BINS) >> 8)]++;
    mean[0] += r; mean[1] += g; mean[2] += b; n++;
  }
  if (n) { for (let k = 0; k < pal.length; k++) pal[k] /= n; mean = mean.map(v => v / n); }
  let spread = 0;
  for (let i = 0; i < W * H; i++) if (data[i * 4 + 3] >= 250) spread += Math.abs(data[i * 4] - mean[0]) + Math.abs(data[i * 4 + 1] - mean[1]) + Math.abs(data[i * 4 + 2] - mean[2]);
  return { W, H, w: meta.width, h: meta.height, data: Array.from(data), pal: Array.from(pal), spread: n ? spread / n / 3 : 0, opaque: n / (W * H) };
}

/** Share of `t`'s colours that `s` has (a neighbouring bin counts, for re-encoding). */
function paletteInside(t, s) {
  let inside = 0;
  for (let r = 0; r < BINS; r++) for (let g = 0; g < BINS; g++) for (let b = 0; b < BINS; b++) {
    const m = t.pal[r * BINS * BINS + g * BINS + b];
    if (!m) continue;
    let have = 0;
    for (let dr = -1; dr <= 1 && !have; dr++) for (let dg = -1; dg <= 1 && !have; dg++) for (let db = -1; db <= 1 && !have; db++) {
      const R = r + dr, G2 = g + dg, B = b + db;
      if (R < 0 || G2 < 0 || B < 0 || R >= BINS || G2 >= BINS || B >= BINS) continue;
      if (s.pal[R * BINS * BINS + G2 * BINS + B] > 0.001) have = 1;
    }
    inside += have * m;
  }
  return inside;
}

function samplesOf(t, mirrored, g) {
  const out = [];
  for (let j = 0; j < g; j++) for (let i = 0; i < g; i++) {
    const u = (i + 0.5) / g, v = (j + 0.5) / g;
    const x = Math.min(t.W - 1, Math.floor(u * t.W)), y = Math.min(t.H - 1, Math.floor(v * t.H));
    const k = (y * t.W + x) * 4;
    if (t.data[k + 3] < 250) continue;
    out.push({ u: mirrored ? 1 - u : u, v, r: t.data[k], g: t.data[k + 1], b: t.data[k + 2] });
  }
  return out;
}

/** Mean colour difference of the samples laid on box (x0, y0, cw wide, ch high) of s, or null when too little lands in s. */
function boxDiff(s, smp, x0, y0, cw, ch, cap) {
  let err = 0, n = 0;
  for (let q = 0; q < smp.length; q++) {
    const p = smp[q];
    const x = Math.floor(x0 + p.u * cw), y = Math.floor(y0 + p.v * ch);
    if (x < 0 || y < 0 || x >= s.W || y >= s.H) continue;
    const k = (y * s.W + x) * 4;
    if (s.data[k + 3] < 250) continue;
    err += (Math.abs(s.data[k] - p.r) + Math.abs(s.data[k + 1] - p.g) + Math.abs(s.data[k + 2] - p.b)) / 3; n++;
    if (err > cap) return null;
  }
  return n >= smp.length * 0.6 ? { diff: err / n, inside: n / smp.length } : null;
}

/**
 * Where `t` sits in `s`, if anywhere: { box: [x, y, w, h] as parts of s, mirrored, diff (0–255),
 * inside (share of t that falls inside s) } or null. A coarse pass (6×6 samples, every other
 * place) picks the best few boxes; a fine pass (12×12, every place) settles them.
 */
export function locate(s, t, tShape) {
  if (t.spread < 12 || s.spread < 12) return null; // flat pictures match anything
  const k = tShape.h / tShape.w; // box height per unit of width, in s's pixels
  const coarse = [];
  for (const mirrored of [false, true]) {
    const smp = samplesOf(t, mirrored, 6);
    if (smp.length < 14) continue;
    for (let cw = Math.max(4, Math.round(s.W * 0.14)); cw <= Math.round(s.W * 1.4); cw += 2) {
      const ch = cw * k;
      if (ch > s.H * 1.4 || ch < 4) continue;
      for (let y0 = Math.round(-0.4 * ch); y0 <= Math.round(s.H - 0.6 * ch); y0 += 2) {
        for (let x0 = Math.round(-0.4 * cw); x0 <= Math.round(s.W - 0.6 * cw); x0 += 2) {
          const cap = coarse.length >= 6 ? coarse[5].diff * smp.length : Infinity;
          const r = boxDiff(s, smp, x0, y0, cw, ch, cap);
          if (!r) continue;
          coarse.push({ ...r, mirrored, x0, y0, cw });
          coarse.sort((a, b) => a.diff - b.diff);
          if (coarse.length > 6) coarse.pop();
        }
      }
    }
  }
  let best = null;
  for (const c of coarse) {
    const smp = samplesOf(t, c.mirrored, 12);
    for (let cw = c.cw - 2; cw <= c.cw + 2; cw += 0.5) for (let y0 = c.y0 - 2; y0 <= c.y0 + 2; y0 += 0.5) for (let x0 = c.x0 - 2; x0 <= c.x0 + 2; x0 += 0.5) {
      const r = boxDiff(s, smp, x0, y0, cw, cw * k, best ? best.diff * smp.length * 1.05 : Infinity);
      if (r && (!best || r.diff < best.diff)) best = { diff: r.diff, inside: r.inside, mirrored: c.mirrored, box: [x0 / s.W, y0 / s.H, cw / s.W, cw * k / s.H] };
    }
  }
  if (best) best.corr = correlation(s, samplesOf(t, best.mirrored, 12), best.box[0] * s.W, best.box[1] * s.H, best.box[2] * s.W, best.box[3] * s.H);
  return best;
}

/** Pearson correlation between the samples and the box's colours where they land (−1 to 1). */
function correlation(s, smp, x0, y0, cw, ch) {
  const a = [], b = [];
  for (const p of smp) {
    const x = Math.floor(x0 + p.u * cw), y = Math.floor(y0 + p.v * ch);
    if (x < 0 || y < 0 || x >= s.W || y >= s.H) continue;
    const k = (y * s.W + x) * 4;
    if (s.data[k + 3] < 250) continue;
    a.push(p.r, p.g, p.b); b.push(s.data[k], s.data[k + 1], s.data[k + 2]);
  }
  const n = a.length; if (n < 6) return 0;
  const ma = a.reduce((t, v) => t + v, 0) / n, mb = b.reduce((t, v) => t + v, 0) / n;
  let sab = 0, saa = 0, sbb = 0;
  for (let i = 0; i < n; i++) { sab += (a[i] - ma) * (b[i] - mb); saa += (a[i] - ma) ** 2; sbb += (b[i] - mb) ** 2; }
  return saa && sbb ? sab / Math.sqrt(saa * sbb) : 0;
}

/** findCrops(root, assets, cache) → [{ wide, tight, box, mirrored, diff, inside }]: `tight` is `wide` zoomed in. */
export async function findCrops(root, assets, cache = {}, { maxDiff = 16, share = 0.4, minCorr = 0.9 } = {}) {
  const pics = assets.filter(a => PICTURE.has(a.ext));
  const stamp = a => `${a.path}|${a.bytes}|${Math.round(a.mtime || 0)}`;
  for (const a of pics) {
    const key = stamp(a);
    if (!thumbs.has(key)) { try { thumbs.set(key, await thumb(path.join(root, a.path))); } catch { thumbs.set(key, null); } }
    a._t = thumbs.get(key);
    if (a._t && (a._t.w < 48 || a._t.h < 48)) a._t = null; // icons
  }
  const found = [];
  const used = new Set();
  for (const S of pics) for (const T of pics) {
    if (S === T || !S._t || !T._t) continue;
    const pairKey = `pair2|${stamp(S)}|${stamp(T)}`;
    used.add(pairKey);
    if (!(pairKey in cache)) {
      let hit = null;
      if (paletteInside(T._t, S._t) >= 0.93) {
        const at = locate(S._t, T._t, { w: T._t.w, h: T._t.h });
        if (at && at.diff <= T._t.spread * share && at.diff <= maxDiff && at.corr >= minCorr) hit = at;
      }
      cache[pairKey] = hit;
    }
    const hit = cache[pairKey];
    if (!hit) continue;
    // Keep the pair once, with the picture that shows more as the wide one.
    const [, , bw, bh] = hit.box;
    if (bw * bh > 1.02) continue; // T shows more than S: the reverse pair says it
    found.push({ wide: S.path, tight: T.path, box: hit.box.map(v => +v.toFixed(4)), mirrored: hit.mirrored, diff: +hit.diff.toFixed(1), corr: +hit.corr.toFixed(3), inside: +hit.inside.toFixed(2) });
  }
  for (const a of pics) delete a._t;
  // Answers for files that changed or went away.
  for (const k of Object.keys(cache)) if (/^pair\d*\|/.test(k) && !used.has(k)) delete cache[k];
  // The same pair seen from both sides: keep the closer reading.
  const seen = new Map();
  for (const f of found) {
    const k = [f.wide, f.tight].sort().join('|');
    if (!seen.has(k) || seen.get(k).diff > f.diff) seen.set(k, f);
  }
  return [...seen.values()].sort((x, y) => x.diff - y.diff);
}
