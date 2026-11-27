import { camera, snap, type Camera, type Circle } from './reveal-math.js';

/*
 * How the faces move on the affiliates reveal. The sentence comes in first, alone, in the middle of the screen
 * (owner, 2026-11-27: "imagine sentence animates in first and animates in the middle then the circles like zoom like
 * they do but they land around it"); then the faces come in, from past the screen's edges, as one camera draws back
 * towards the words. Its still point is the middle of the words and every face is clear of them, so no face ever
 * passes over them: scaled about a point inside the words, a face clear of them only ever moves further off.
 *
 * Three and more orbit the sentence (approved from mockups, 2026-11-27: "make them rotate around it", "I want it to
 * look more like this" of an even ring of pictures round a short title, "this is more of an eye shape", "orbit faster
 * then stop and hover and bump into each other"). They sit on an eye: a wide, flat ellipse round the words, as wide as
 * the screen allows (`ring`). They come in spinning fast and spiral in as the camera lands; the spin slows to a stop,
 * two that sit close knock into the one ahead as it stops, and from then on every face hovers. Five and more are all
 * one size; three and four are bigger and uneven ("vary the sizes more"), and never stop: their ring slows to a
 * gentle spin that carries on ("make 3 and 4 keep spinning slowly").
 *
 * One affiliate is a portrait above the words, their caption under it (`alone`); two are a pair, the top match in
 * front of the second (`pair`). For both, the words ease down to make room as the faces arrive, so faces and words end
 * up centred together, and the faces settle, float and sway as the camera lands.
 *
 * Every position is a sum of smooth curves on numbers fixed before the first frame: a frame is a little arithmetic,
 * with nothing allocated. The whole of it is checked before it plays: no two faces ever touching (bar the pair, which
 * overlap on purpose) and none ever within 4 px of the words.
 */

const BUMP_GAP = 2;
/** How long a face's knock into its neighbour takes, in and back. */
const NUDGE = 0.42;
/** The settle: how far each face carries on towards the words (a share of its distance), at most, and its swing. */
const SETTLE = 0.035, SETTLE_MOST = 6, SETTLE_HZ = 1.5, SETTLE_DECAY = 0.26;
/** The float: how far each face drifts, how much it breathes, and how long the float takes to come in. */
const FLOAT = 2.2, BREATHE = 0.008, FLOAT_IN = 0.9;
/** The sway of the whole group: how far it drifts across and down, and how far it turns (radians). */
const SWAY_X = 3, SWAY_Y = 3.5, SWAY_TURN = 0.018;
/** How far out the camera starts: every face this many times further from the words, and as many times bigger. */
const FROM = 3.2;
/** The clear space kept round the words: more than the settle, the float and the sway together can take away. */
const CLEAR = 18;
/** One affiliate: their face at most this share of the room's width, and this far above the words (or their caption). */
const ONE = 0.585, ONE_GAP = 26;
/** Two: each face this share of the room's width, the second this share of a face to the side, and the room under them. */
const PAIR = 0.414, PAIR_STEP = 0.827, PAIR_GAP = 30;
/** The ring's camera, slower than the others' so its faces spiral in, and its spin: how long, and how far round. */
const RING_ZOOM = 1.5, SPIN_TIME = 1.75, SPIN = 0.85;
/** Three and four never stop: px a second along the ring, about a lap a minute. */
const KEEP_SPEED = 16;
/** Once the ring stops, every face hovers this far, coming in over this long. */
const HOVER = 2.2, HOVER_IN = 0.8;
/** The ring reaches this far past the room's sides, towards the screen's edges. */
const EDGE = 10;
/** On the ring: the pairs that knock sit this far apart, every other two at least this far. */
const CLOSE = 14, OPEN = 20;
/** Three and four on a 362 px room: bigger and uneven, the top match first. Five and more are all one size. */
const FEW: Record<number, readonly number[]> = { 3: [80, 60, 46], 4: [80, 52, 66, 44] };
const ringSize = (n: number) => (n <= 8 ? 50 : n >= 20 ? 40 : 50 - ((n - 8) * 10) / 12);

export interface Region { x0: number; y0: number; x1: number; y1: number }
/** The words: their centre and half sizes. */
export interface Words { cx: number; cy: number; hw: number; hh: number }

/** A face that knocks into a neighbour: the neighbour, towards it (a unit vector), how far, and when. */
export interface Bump { i: number; j: number; dx: number; dy: number; reach: number; gap: number; at: number }

export interface Motion {
  /** Where every face rests (on a ring, where the spin stops). */
  rest: Circle[];
  bumps: Bump[];
  /** When the camera starts, when it lands, and when the faces' life has fully come in (seconds from the first frame). */
  start: number;
  land: number;
  alive: number;
  /** How many times its resting size every face is drawn at t: `from` as the camera starts, 1 once it has landed. */
  zoom(t: number): number;
  from: number;
  /** How far the words move down to make room as the camera comes in (one or two), and how far they have at t. */
  drop: number;
  dropAt(t: number): number;
  /** Faces that overlap by design (two affiliates), which no check counts as touching. */
  overlap: boolean;
  /** Fills x, y and r with every face at time t (seconds from the first frame); nothing is allocated. */
  at(t: number, x: Float64Array, y: Float64Array, r: Float64Array): void;
  /** The same screen with no life in it: every face standing where it rests. */
  quiet(): Motion;
}

const clamp01 = (p: number) => Math.min(1, Math.max(0, p));
const smooth = (p: number) => { const q = clamp01(p); return q * q * (3 - 2 * q); };
/** How far a circle at (x, y), radius r, is from the words, edge to edge, the words `wy` down. */
const offWords = (w: Words, wy: number, x: number, y: number, r: number) =>
  Math.hypot(Math.max(Math.abs(x - w.cx) - w.hw, 0), Math.max(Math.abs(y - wy) - w.hh, 0)) - r;

/** Knocks: a face drifting too far and back; its neighbour gives way as they meet, starting softly, a little before. */
function knock(bumps: readonly Bump[], time: number, x: Float64Array, y: Float64Array) {
  for (const b of bumps) {
    const q = (time - b.at) / NUDGE;
    if (q <= 0 || q >= 1) continue;
    const off = b.reach * Math.sin(Math.PI * q) ** 2, d = off - (b.gap - BUMP_GAP), give = d <= -2 ? 0 : d >= 2 ? d : ((d + 2) * (d + 2)) / 8;
    x[b.i] += b.dx * off; y[b.i] += b.dy * off;
    x[b.j] += b.dx * give; y[b.j] += b.dy * give;
  }
}

/**
 * One affiliate: their face, the caption under it, then the words, centred together where the words first stand; the
 * face as wide as `ONE` of the room, or less on a short screen. Says how far the words move down to make room.
 */
export function alone(region: Region, words: Words, caption: number, dpr: number): { rest: Circle[]; drop: number } {
  const h = 2 * words.hh, gap = caption + ONE_GAP;
  const d = Math.max(48, Math.min(ONE * (region.x1 - region.x0), region.y1 - region.y0 - gap - h - 2 * ONE_GAP));
  const top = Math.max(region.y0, words.cy - (d + gap + h) / 2);
  const face = snap([{ x: words.cx, y: top + d / 2, d, t: 'L' }], dpr)[0]!;
  return { rest: [face], drop: face.y + face.d / 2 + gap + words.hh - words.cy };
}

/**
 * Two affiliates (2026-11-27, the owner's pick of three sketches: "two overlapping"): two faces the same size side by
 * side, the top match on the left in front of the second, then the words, centred together where the words first
 * stand. Says how far the words move down to make room.
 */
export function pair(region: Region, words: Words, dpr: number): { rest: Circle[]; drop: number } {
  const h = 2 * words.hh;
  const d = Math.max(48, Math.min(PAIR * (region.x1 - region.x0), region.y1 - region.y0 - PAIR_GAP - h - 2 * ONE_GAP));
  const top = Math.max(region.y0, words.cy - (d + PAIR_GAP + h) / 2), y = top + d / 2, step = PAIR_STEP * d;
  const rest = snap([{ x: words.cx - step / 2, y, d, t: 'L' }, { x: words.cx + step / 2, y, d, t: 'L' }], dpr);
  return { rest, drop: y + d / 2 + PAIR_GAP + words.hh - words.cy };
}

/** An ellipse measured along its length from the top, clockwise, so faces moving together keep their spacing. */
interface Track { P: number; at(s: number, out: Float64Array): void }
function track(a: number, b: number): Track {
  const N = 720, px = new Float64Array(N + 1), py = new Float64Array(N + 1), acc = new Float64Array(N + 1);
  for (let k = 0; k <= N; k++) {
    const f = -Math.PI / 2 + (2 * Math.PI * k) / N;
    px[k] = a * Math.cos(f); py[k] = b * Math.sin(f);
    if (k) acc[k] = acc[k - 1]! + Math.hypot(px[k]! - px[k - 1]!, py[k]! - py[k - 1]!);
  }
  const P = acc[N]!;
  return {
    P,
    at(s, out) {
      s = ((s % P) + P) % P;
      let lo = 0, hi = N;
      while (hi - lo > 1) { const m = (lo + hi) >> 1; if (acc[m]! <= s) lo = m; else hi = m; }
      const t = (s - acc[lo]!) / (acc[hi]! - acc[lo]! || 1);
      out[0] = px[lo]! + t * (px[hi]! - px[lo]!);
      out[1] = py[lo]! + t * (py[hi]! - py[lo]!);
    },
  };
}

/** Faces on a ring: their sizes, where each rests along it, the ones set close behind their neighbour, and whether it ever stops. */
export interface Ring { sizes: number[]; arcs: number[]; close: number[]; track: Track; a: number; b: number; keep: boolean }

/** Where the ring puts each face at t, before the camera: the fast spin slowing to a stop, or to a gentle spin. */
const spinAt = (R: Ring, t: number, life: number) =>
  -SPIN * R.track.P * Math.pow(1 - clamp01(t / SPIN_TIME), 3) + (R.keep && life ? KEEP_SPEED * Math.max(0, t) : 0);
const zoomAt = (t: number) => Math.exp(Math.log(FROM) * Math.pow(1 - clamp01(t / RING_ZOOM), 4));

/**
 * The faces evenly round the ring, the top match at the top, each gap a touch uneven, with two set close (seven and
 * more) to knock as it stops; as many as fit with `OPEN` between neighbours.
 */
function fit(T: Track, each: readonly number[]): Pick<Ring, 'sizes' | 'arcs' | 'close'> | null {
  const share = (i: number) => 1 + 0.08 * Math.sin(i * 2.7);
  for (let n = each.length; n >= Math.min(3, each.length); n--) {
    const sizes = each.slice(0, n), close = n >= 7 ? [Math.round(0.36 * n), Math.round(0.73 * n)] : [];
    // The gap before each face; the top match's is the one that closes the ring.
    const open = sizes.map((_, i) => i).filter(i => !close.includes(i));
    const k = (T.P - sizes.reduce((p, q) => p + q, 0) - close.length * CLOSE) / open.reduce((p, i) => p + share(i), 0);
    if (k * Math.min(...open.map(share)) < OPEN) continue;
    const arcs = [0];
    for (let i = 1; i < n; i++) arcs.push(arcs[i - 1]! + (sizes[i - 1]! + sizes[i]!) / 2 + (close.includes(i) ? CLOSE : k * share(i)));
    return { sizes, arcs, close };
  }
  return null;
}

/**
 * The ring round the words: an eye as wide as the screen allows for the faces at its sides, three fifths as tall, or
 * taller where a face needs it to stay `CLEAR` off the words as it spirals in (or anywhere on it, for a ring that never
 * stops), inside the room; the faces smaller, and so fewer, where even that will not do.
 */
export function ring(N: number, region: Region, words: Words, most: number): Ring {
  const n0 = Math.min(N, most), keep = n0 <= 4, k = Math.min(1.1, Math.max(0.8, (region.x1 - region.x0) / 362));
  const pt = new Float64Array(2);
  let last: Ring | null = null;
  for (let tries = 0, scale = 1; tries < 14; tries++, scale *= 0.94) {
    const each = (FEW[n0] ?? Array<number>(n0).fill(ringSize(n0))).map(d => d * k * scale);
    const big = Math.max(...each), side = keep ? big : Math.max(...each.slice(1));
    // As tall as it may be: no taller than wide, and inside the room above and below the words.
    const a = words.cx - (region.x0 - EDGE) - side / 2, tallest = Math.max(8, Math.min(a, words.cy - region.y0 - big / 2, region.y1 - words.cy - big / 2));
    for (let b = Math.min(Math.round(a * 0.6), tallest); b <= tallest; b += 2) {
      const T = track(a, b), f = fit(T, each);
      if (!f) break;
      const R: Ring = { ...f, track: T, a, b, keep };
      last = R;
      let clear = true;
      // Spiralling in: every face, every frame, until the spin stops.
      for (let t = 0; t <= SPIN_TIME && clear; t += 1 / 60) {
        const z = zoomAt(t), off = spinAt(R, t, 0);
        for (let i = 0; i < f.sizes.length; i++) {
          T.at(f.arcs[i]! + off, pt);
          if (offWords(words, words.cy, words.cx + z * pt[0]!, words.cy + z * pt[1]!, (z * f.sizes[i]!) / 2) < CLEAR) { clear = false; break; }
        }
      }
      // A ring that never stops: every face anywhere on it.
      if (keep) for (let i = 0; i < f.sizes.length && clear; i++) for (let s = 0; s < T.P; s += 3) {
        T.at(s, pt);
        if (offWords(words, words.cy, words.cx + pt[0]!, words.cy + pt[1]!, f.sizes[i]! / 2) < CLEAR) { clear = false; break; }
      }
      if (clear) return R;
    }
  }
  return last ?? { sizes: [], arcs: [], close: [], track: track(1, 1), a: 1, b: 1, keep };
}

/** The ring's motion, its camera starting at `start`; `life` 0 is the same ring standing still. */
function ringMotion(R: Ring, words: Words, start: number, life: number): Motion {
  const n = R.sizes.length, pt = new Float64Array(2), stop = start + SPIN_TIME;
  const rest: Circle[] = R.arcs.map((s, i) => { R.track.at(s, pt); return { x: words.cx + pt[0]!, y: words.cy + pt[1]!, d: R.sizes[i]!, t: 'S' }; });
  // Each close pair: the one behind knocks into the one ahead, as the ring stops.
  const bumps: Bump[] = life ? R.close.map((j, m) => {
    const a = rest[j - 1]!, b = rest[j]!, l = Math.hypot(b.x - a.x, b.y - a.y) || 1, gap = l - (a.d + b.d) / 2;
    return { i: j - 1, j, dx: (b.x - a.x) / l, dy: (b.y - a.y) / l, reach: gap + 3, gap, at: stop - 0.4 + 0.2 * m };
  }) : [];
  return {
    rest, bumps, start, land: start + RING_ZOOM, alive: stop + HOVER_IN, from: FROM, drop: 0, overlap: false,
    zoom: t => zoomAt(t - start),
    dropAt: () => 0,
    at(time, x, y, r) {
      const t = time - start, z = zoomAt(t), off = spinAt(R, t, life), f = life * smooth((time - stop + 0.1) / HOVER_IN);
      for (let i = 0; i < n; i++) {
        R.track.at(R.arcs[i]! + off, pt);
        let px = pt[0]!, py = pt[1]!;
        if (f > 0) { px += f * HOVER * Math.sin(time * 1.7 + i * 2.4); py += f * HOVER * Math.sin(time * 1.3 + i * 1.6); }
        x[i] = words.cx + z * px; y[i] = words.cy + z * py; r[i] = (z * R.sizes[i]!) / 2;
      }
      knock(bumps, time, x, y);
    },
    quiet: () => ringMotion(R, words, start, 0),
  };
}

/**
 * One or two faces, the camera starting at `start`: as it lands each settles, carrying on a few pixels towards the
 * words and easing back, then floats and sways. `soft` scales that down (1 is full) when a screen is too tight for
 * it; `drop` is how far the words move down as the camera comes in.
 */
export function motionFor(rest: Circle[], cam: Camera, soft = 1, start = 0, drop = 0, overlap = false): Motion {
  const n = rest.length, land = cam.clock.total, Q = cam.Q, S0 = cam.S0;
  // The settle: towards the camera's still point, the outer faces first.
  const far = Math.max(1, ...rest.map(c => Math.hypot(c.x - Q.x, c.y - Q.y)));
  const settle = rest.map(c => {
    const d = Math.hypot(Q.x - c.x, Q.y - c.y);
    return { ux: d > 1 ? (Q.x - c.x) / d : 0, uy: d > 1 ? (Q.y - c.y) / d : 0, amp: soft * Math.min(SETTLE_MOST, SETTLE * d), at: land - 0.2 - 0.08 * (d / far) };
  });
  // The float: each face on its own slow rhythm, set by its rank.
  const float = rest.map((_, i) => ({
    px: 3.3 + 0.37 * (i % 5), py: 4.1 + 0.29 * (i % 7), pb: 4.6 + 0.41 * (i % 4),
    ax: (i * 2.39996) % (2 * Math.PI), ay: (i * 1.61803) % (2 * Math.PI), ab: (i * 0.73) % (2 * Math.PI),
    amp: soft * FLOAT * (i === 0 ? 0.8 : 1),
  }));
  const alive = land + 0.35 + FLOAT_IN, w = 2 * Math.PI * SETTLE_HZ, TAU = 2 * Math.PI;
  const zoom = (time: number) => cam.scale(Math.max(0, Math.min(time - start, land)));
  return {
    rest, bumps: [], start, land: start + land, alive: start + alive, drop, overlap, from: S0, zoom,
    // The words move with the camera: all the way down as it lands, fastest as it starts, easing in to rest.
    dropAt(time) {
      return drop ? drop * clamp01((S0 - zoom(time)) / (S0 - 1)) : 0;
    },
    at(time, x, y, r) {
      const t = time - start;
      const s = zoom(time), f = smooth((t - land - 0.35) / FLOAT_IN);
      const turn = f * soft * SWAY_TURN * Math.sin((TAU * t) / 6.4), cos = Math.cos(turn), sin = Math.sin(turn);
      const sx = f * soft * SWAY_X * Math.sin((TAU * t) / 5.3 + 0.6), sy = f * soft * SWAY_Y * Math.sin((TAU * t) / 4.3 + 1.9);
      for (let i = 0; i < n; i++) {
        const c = rest[i]!, st = settle[i]!, fl = float[i]!;
        let px = Q.x + s * (c.x - Q.x), py = Q.y + s * (c.y - Q.y), pr = (s * c.d) / 2;
        const q = t - st.at;
        if (q > 0) {
          // Carries on and eases back: a decaying swing that starts from rest, so it begins without a jolt.
          const k = st.amp * Math.sin(w * q) * Math.exp(-q / SETTLE_DECAY) * (1 - Math.exp(-q / 0.05));
          px += st.ux * k; py += st.uy * k;
        }
        if (f > 0) {
          px += f * fl.amp * Math.sin((TAU * t) / fl.px + fl.ax);
          py += f * fl.amp * Math.sin((TAU * t) / fl.py + fl.ay);
          pr *= 1 + f * soft * BREATHE * Math.sin((TAU * t) / fl.pb + fl.ab);
        }
        // The whole group, turned a little about the words and drifted.
        x[i] = Q.x + cos * (px - Q.x) - sin * (py - Q.y) + sx;
        y[i] = Q.y + sin * (px - Q.x) + cos * (py - Q.y) + sy;
        r[i] = pr;
      }
    },
    quiet: () => motionFor(rest, cam, 0, start, drop, overlap),
  };
}

/**
 * No two faces ever closer than touching (bar a pair that overlaps by design), and none within 4 px of the words
 * (`words` where they first stand, followed as they move), through the entrance and `seconds` of life after it.
 */
export function clean(motion: Motion, words: Words | null = null, seconds = 12): boolean {
  const n = motion.rest.length, x = new Float64Array(n), y = new Float64Array(n), r = new Float64Array(n);
  for (let t = motion.start; t <= motion.alive + seconds; t += 1 / 60) {
    motion.at(t, x, y, r);
    const wy = words ? words.cy + motion.dropAt(t) : 0;
    for (let i = 0; i < n; i++) {
      if (!motion.overlap) for (let j = i + 1; j < n; j++) if (Math.hypot(x[i]! - x[j]!, y[i]! - y[j]!) < r[i]! + r[j]! + 0.5) return false;
      if (words && offWords(words, wy, x[i]!, y[i]!, r[i]!) < 4) return false;
    }
  }
  return true;
}

/**
 * Plans the reveal for one screen, the camera starting at `start`: three and more on a ring round the words; one or two
 * above them, snapped to the device grid, the camera drawing back to the middle of the words where they come to
 * rest, softened if that is what keeps it clean.
 */
export function plan(opts: { N: number; region: Region; words: Words; caption: number; most: number; dpr: number; start: number }): Motion {
  const W = opts.words;
  if (opts.N >= 3) return ringMotion(ring(opts.N, opts.region, W, opts.most), W, opts.start, 1);
  const two = opts.N === 2;
  const { rest, drop } = two ? pair(opts.region, W, opts.dpr) : alone(opts.region, W, opts.caption, opts.dpr);
  const Q = { x: W.cx, y: W.cy + drop }, V = rest[0]!;
  // A camera whose still point is the middle of the words: the top match starts FROM times further out and bigger.
  const cam = camera(rest, { x: Q.x + FROM * (V.x - Q.x), y: Q.y + FROM * (V.y - Q.y) }, FROM * V.d);
  for (const soft of [1, 0.6, 0.3]) {
    const m = motionFor(rest, cam, soft, opts.start, drop, two);
    if (clean(m, W)) return m;
  }
  return motionFor(rest, cam, 0, opts.start, drop, two);
}
