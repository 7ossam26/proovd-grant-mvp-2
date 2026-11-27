/**
 * The affiliates reveal on phones (AffiliateReveal.tsx; owner, 2026-11-26: "make them circles ... smooth world
 * class animation ... no mint rings"): where every face lands, and the one camera that pulls back to show them.
 * Pure geometry, no DOM. Diameters are in top-match units until `fit`, viewport px after.
 *
 * The group: size is rank. The top match is the largest, at the middle; the next ones touch it in a fixed,
 * mirror-symmetric ring (a diagonal pair, a podium, a tripod, an X, rosettes); past nine an outer layer is added two
 * at a time as mirror pairs. Every touching gap is exactly 8 px, and the group fits the frame exactly.
 *
 * The camera: a pure dolly towards one fixed point, zooming in log space, so equal times give equal zoom ratios. It
 * breathes back for a moment, then speeds up, cruises and settles to a stop.
 */

export const GAP = 8, G = 0.06, MIN_FACE = 36, ASPECTS = [0.6, 0.8, 1, 1.25] as const;

export type Tier = 'L' | 'M' | 'S' | 'S2' | 'XS';
/** One face: its centre and diameter. */
export interface Circle { x: number; y: number; d: number; t: Tier }
/** Where the group may land, in viewport px. */
export interface Frame { x: number; y: number; w: number; h: number }

const TIER: Record<Tier, number> = { L: 1, M: 0.62, S: 0.48, S2: 0.42, XS: 0.34 };
/** Ring 1, clockwise from 12 o'clock: its slots, and whether slot 0 sits on 12 o'clock (or 12 o'clock is a gap). */
const RING: Record<number, readonly [string, boolean]> = {
  3: ['MMM', true], 4: ['MMMM', false], 5: ['MSMMS', true], 6: ['MSMSMS', true], 7: ['SMSMMSM', true], 8: ['SMSMSMSM', true],
};
/** Small groups stay airy: the top match is never wider than this share of the frame's shorter side. */
const CAP = (k: number) => (k === 2 ? 0.58 : k <= 5 ? 0.5 : k <= 8 ? 0.48 : Infinity);
const hyp = Math.hypot, RAD = Math.PI / 180;
const ORDER: readonly Tier[] = ['L', 'M', 'S', 'S2', 'XS'];

interface Placed extends Circle { rr: number }

function ring1(k1: number): Circle[] {
  const out: Circle[] = [{ x: 0, y: 0, d: 1, t: 'L' }];
  const put = (a: number, t: Tier) => { const d = TIER[t], r = 0.5 + d / 2 + G; out.push({ x: r * Math.cos(a), y: r * Math.sin(a), d, t }); };
  if (k1 === 1) put(-40 * RAD, 'M'); // two: a rising diagonal, to the upper right
  else if (k1 === 2) { put(14 * RAD, 'M'); put(166 * RAD, 'M'); } // three: a podium, 14° below the horizontal
  else if (k1 >= 3) {
    const [seq, onTop] = RING[k1]!;
    const tiers = [...seq] as Tier[];
    const w = (t: Tier) => 2 * Math.asin((TIER[t] / 2 + G / 2) / (0.5 + TIER[t] / 2 + G));
    const spare = (2 * Math.PI - tiers.reduce((s, t) => s + w(t), 0)) / k1;
    let a = -Math.PI / 2 + (onTop ? 0 : spare / 2 + w(tiers[0]!) / 2);
    tiers.forEach((t, j) => { if (j) a += w(tiers[j - 1]!) / 2 + spare + w(t) / 2; put(a, t); });
  }
  return out;
}

/** The outer layer, mirror pairs only: each the best spot touching two placed faces on the right half, mirrored. */
function addPairs(cs: Circle[], sizes: number[], A: number): Circle[] | null {
  const sa = Math.sqrt(A), P: Placed[] = cs.map(c => ({ ...c, rr: c.d / 2 + G / 2 }));
  for (const d of sizes) {
    const rr = d / 2 + G / 2, w = d * d;
    let W = 0, CY = 0;
    for (const c of P) { W += c.d * c.d; CY += c.y * c.d * c.d; }
    let best: { x: number; y: number } | null = null, bs = Infinity;
    for (let i = 0; i < P.length; i++) for (let j = i + 1; j < P.length; j++) {
      const a = P[i]!, b = P[j]!, ra = a.rr + rr, rb = b.rr + rr, dx = b.x - a.x, dy = b.y - a.y, dd = hyp(dx, dy);
      if (dd < 1e-9 || dd > ra + rb || dd < Math.abs(ra - rb)) continue;
      const l = (ra * ra - rb * rb + dd * dd) / (2 * dd), h = Math.sqrt(Math.max(0, ra * ra - l * l));
      for (const sg of [1, -1]) {
        const p = { x: a.x + (dx * l + sg * h * dy) / dd, y: a.y + (dy * l - sg * h * dx) / dd };
        if (p.x < rr - 1e-9) continue; // the right half, clear of its own mirror
        if (P.some(c => hyp(p.x - c.x, p.y - c.y) < c.rr + rr - 1e-7)) continue; // touching nothing
        const s = hyp(p.x / sa, p.y * sa) + 0.9 * sa * Math.abs((CY + 2 * p.y * w) / (W + 2 * w));
        if (s < bs - 1e-9 || (best && Math.abs(s - bs) <= 1e-9 && p.y < best.y)) { bs = s; best = p; }
      }
    }
    if (!best) return null;
    const t: Tier = d === TIER.S2 ? 'S2' : 'XS';
    P.push({ x: best.x, y: best.y, d, rr, t }, { x: -best.x, y: best.y, d, rr, t });
  }
  return P;
}

function arrange(k: number, A: number): Circle[] | null {
  // Past nine the outer layer is always whole pairs, so no face is ever left alone on the middle line.
  const k1 = k >= 10 && k % 2 === 0 ? 7 : Math.min(k - 1, 8);
  const sizes: number[] = [];
  for (let r = k1 + 1; r < k; r += 2) sizes.push(r <= 18 ? TIER.S2 : TIER.XS);
  return sizes.length ? addPairs(ring1(k1), sizes, A) : ring1(k1);
}

/** Closed form: centres scale by D and every diameter loses GAP − G·D, so every touching gap is exactly GAP px. */
function fit(cs: Circle[], k: number, fw: number, fh: number): { D: number; circles: Circle[] } {
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const c of cs) { x0 = Math.min(x0, c.x - c.d / 2); x1 = Math.max(x1, c.x + c.d / 2); y0 = Math.min(y0, c.y - c.d / 2); y1 = Math.max(y1, c.y + c.d / 2); }
  let D = Math.min((fw + GAP) / (x1 - x0 + G), (fh + GAP) / (y1 - y0 + G));
  if (CAP(k) < Infinity) D = Math.min(D, (CAP(k) * Math.min(fw, fh) + GAP) / (1 + G));
  const delta = GAP - G * D, mx = (x0 + x1) / 2, my = (y0 + y1) / 2;
  return { D, circles: cs.map(c => ({ x: (c.x - mx) * D, y: (c.y - my) * D, d: c.d * D - delta, t: c.t })) };
}

/**
 * Where the first `k` of `N` affiliates land, rank 0 (the top match) first; `k` is the most whose smallest face is
 * still 36 px or more, never above `most`. `caption` is the height of the one affiliate's caption under their face.
 */
export function layout(N: number, frame: Frame, caption = 0, most = 30): Circle[] {
  const cx = frame.x + frame.w / 2, cy = frame.y + frame.h / 2;
  if (N <= 1) {
    const d = Math.min(0.78 * frame.w, frame.h - caption, 0.8 * Math.min(frame.w, frame.h));
    return [{ x: cx, y: cy - caption / 2, d, t: 'L' }];
  }
  for (let k = Math.min(N, most); k >= 2; k--) {
    let best: { D: number; circles: Circle[] } | null = null;
    for (const A of k >= 10 ? ASPECTS : [1]) {
      const cs = arrange(k, A);
      if (!cs) continue;
      const f = fit(cs, k, frame.w, frame.h);
      if (!best || f.D > best.D) best = f;
    }
    if (!best || (k > 2 && Math.min(...best.circles.map(c => c.d)) < MIN_FACE)) continue;
    // Within a tier, faces are taken in reading order: top to bottom, then left to right on one row.
    return best.circles.map(c => ({ ...c, x: cx + c.x, y: cy + c.y }))
      .sort((p, q) => ORDER.indexOf(p.t) - ORDER.indexOf(q.t) || (Math.abs(p.y - q.y) > 0.5 ? p.y - q.y : p.x - q.x));
  }
  return [];
}

/** The still frame on the device-pixel grid: each face's top-left corner and diameter in whole device pixels. */
export const snap = (cs: readonly Circle[], dpr: number): Circle[] => cs.map(c => {
  const d = Math.round(c.d * dpr) / dpr, l = Math.round((c.x - d / 2) * dpr) / dpr, t = Math.round((c.y - d / 2) * dpr) / dpr;
  return { ...c, x: l + d / 2, y: t + d / 2, d };
});

/* ── The camera ──────────────────────────────────────────────────────────── */

/** The breath before the pull, in seconds, and how far the camera drifts back during it (owner, 2026-11-27: faster). */
export const HOLD = 0.15, DRIFT = 1.006;

/**
 * How wide the top match's face opens. A photo of about 520 px or more fills the whole stage under the bar; a smaller
 * one opens at no more than 1.45 CSS px per pixel it really has (never under 1.16 screen widths); a photo under
 * 240 px, or a monogram (`srcPx` null), opens modestly at 2.2 times its resting size.
 */
export function startDiameter(W: number, Hs: number, d0: number, srcPx: number | null): number {
  const cover = DRIFT * (Math.hypot(W, Hs) + 2);
  if (srcPx == null || srcPx < 240) return Math.min(cover, 2.2 * d0);
  let D = Math.min(cover, Math.max(1.16 * W, 1.45 * srcPx));
  const m = (Hs - D) / 2;
  // Not a sliver of page above and below it.
  if (D < cover && m >= 0 && m < 40) D = Math.min(cover, Hs + 2);
  return D;
}

/**
 * The share of the zoom done by time t (u, from 0 to 1). A constant drift through the hold hands its speed on to the
 * pull with no stop; the pull ramps up over its first 28 %, cruises to half way and settles to exactly zero speed.
 */
export function cameraClock(S0: number) {
  // The pull: 0.65–0.8 s, longer the further it has to go.
  const L = Math.log(S0), T = Math.min(0.8, Math.max(0.65, 0.62 + 0.08 * L));
  const uH = Math.log(DRIFT) / L, vH = uH / HOLD, a = 0.28 * T, b = 0.5 * T, c = T - b, PI = Math.PI;
  const V = (1 - uH - (a * vH) / 2) / (a / 2 + (b - a) + c / 2);
  const u = (t: number): number => {
    if (t <= 0) return 0;
    if (t <= HOLD) return vH * t;
    let s = t - HOLD;
    if (s <= a) return uH + vH * s + ((V - vH) / 2) * (s - (a / PI) * Math.sin((PI * s) / a));
    let acc = uH + (a * (vH + V)) / 2; s -= a;
    if (s <= b - a) return acc + V * s;
    acc += V * (b - a); s -= b - a;
    return s < c ? Math.min(1, acc + (V / 2) * (s + (c / PI) * Math.sin((PI * s) / c))) : 1;
  };
  return { u, L, T, total: HOLD + T };
}

/** Where every face is at time t, as the camera sees it: centre (X, Y) and diameter D; `e` is the exit push. */
export interface Seen { X: number; Y: number; D: number }

/** One camera for every face. `rest` is the snapped still frame, rank 0 first; `S` is where the top match opens. */
export function camera(rest: readonly Circle[], S: { x: number; y: number }, Dstart: number) {
  const V = rest[0]!, S0 = Math.max(1.35, Dstart / V.d);
  // The fixed point of the dolly: the top match moves straight from S to its place, shrinking as it goes.
  const Q = { x: (S0 * V.x - S.x) / (S0 - 1), y: (S0 * V.y - S.y) / (S0 - 1) };
  const clock = cameraClock(S0);
  const scale = (t: number) => Math.exp(clock.L * (1 - clock.u(t)));
  const at = (t: number, e = 1): Seen[] => {
    const s = scale(t);
    return rest.map(c => {
      const X = Q.x + s * (c.x - Q.x), Y = Q.y + s * (c.y - Q.y);
      return { X: V.x + e * (X - V.x), Y: V.y + e * (Y - V.y), D: e * s * c.d };
    });
  };
  return { S0, Q, V, clock, scale, at };
}
export type Camera = ReturnType<typeof camera>;
