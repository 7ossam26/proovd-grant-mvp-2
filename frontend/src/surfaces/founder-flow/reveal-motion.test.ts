import { describe, expect, it } from 'vitest';
import { clean, plan, type Motion, type Words } from './reveal-motion.js';

// Today's phones, 360 to 430 wide: the headline in the middle of the room above the button, as the screen sets it for
// each count: two lines for one and two, three short lines for three and four, two smaller lines for five and more.
const PHONES: readonly (readonly [number, number])[] = [[360, 640], [375, 548], [375, 625], [390, 659], [402, 684], [412, 730], [430, 750]];
const START = 0.7;
function screen(W: number, H: number, N: number) {
  const bottom = H - 24 - Math.min(60, Math.max(52, 0.0381 * H + 32.2)) - 24;
  const region = { x0: 20, y0: 76, x1: W - 20, y1: bottom }, cy = (64 + bottom) / 2;
  const big = Math.min(27, Math.max(23, 0.062 * W)), small = Math.min(23, Math.max(19, 0.0522 * W));
  // The lines as Satoshi sets them: 197 and 246 px wide at 24.9 px, 159 px (three lines) and 208 px at 21 px.
  const words: Words = N <= 2 ? { cx: W / 2, cy, hw: ((N === 1 ? 197.4 : 246.2) / 2) * (big / 24.9), hh: (2 * 1.16 * big + 3) / 2 }
    : N <= 4 ? { cx: W / 2, cy, hw: 80 * (small / 21), hh: (3 * 1.16 * small + 3) / 2 }
    : { cx: W / 2, cy, hw: 104 * (small / 21), hh: (2 * 1.16 * small + 3) / 2 };
  const caption = N === 1 ? 56 : 0;
  return { region, words, caption, motion: plan({ N, region, words, caption, most: 30, dpr: 3, start: START }) };
}
/** Every face at time t. */
function frameAt(motion: Motion, t: number) {
  const n = motion.rest.length, x = new Float64Array(n), y = new Float64Array(n), r = new Float64Array(n);
  motion.at(t, x, y, r);
  return { x, y, r };
}
/** Every face every 1/60 s from `from` for `seconds`. */
const frames = (motion: Motion, from: number, seconds: number) =>
  Array.from({ length: Math.round(seconds * 60) + 1 }, (_, k) => frameAt(motion, from + k / 60));
/** How far a circle is from the words' box, edge to edge. */
const offWords = (w: Words, wy: number, x: number, y: number, r: number) =>
  Math.hypot(x - Math.max(w.cx - w.hw, Math.min(w.cx + w.hw, x)), y - Math.max(wy - w.hh, Math.min(wy + w.hh, y))) - r;

// 2026-11-27, the owner: the sentence first, in the middle, then the faces; "just focus on their animations being
// smooth and having life"; three and more orbiting on an eye-shaped ring, approved from mockups.
describe('the faces on the affiliates reveal', () => {
  it('come in after the words, land within a second and a half, and never touch each other or the words', () => {
    for (const [W, H] of PHONES) for (const N of [1, 2, 3, 4, 5, 6, 8, 11, 19, 30, 47]) {
      const { words, motion } = screen(W, H, N);
      expect(motion.start).toBe(START);
      expect(motion.land - motion.start).toBeLessThanOrEqual(1.5 + 1e-9);
      expect(motion.zoom(START)).toBeGreaterThan(3);
      expect(motion.zoom(motion.land)).toBeCloseTo(1, 3);
      expect(clean(motion, words, 20)).toBe(true);
    }
  });

  it('move smoothly once landed: no jolt between one frame and the next', () => {
    for (const [W, H] of PHONES) for (const N of [1, 2, 3, 4, 5, 11, 30]) {
      const { motion } = screen(W, H, N), seen = frames(motion, motion.land, 8);
      for (let k = 2; k < seen.length; k++) for (let i = 0; i < motion.rest.length; i++) {
        const vx = (seen[k]!.x[i]! - seen[k - 1]!.x[i]!) * 60, vy = (seen[k]!.y[i]! - seen[k - 1]!.y[i]!) * 60;
        const ux = (seen[k - 1]!.x[i]! - seen[k - 2]!.x[i]!) * 60, uy = (seen[k - 1]!.y[i]! - seen[k - 2]!.y[i]!) * 60;
        expect(Math.hypot(vx, vy)).toBeLessThan(200);
        expect(Math.hypot(vx - ux, vy - uy)).toBeLessThan(50);
      }
    }
  });

  it('puts five and more on a wide, flat ring round the words, one size, the top match at the top', () => {
    for (const [W, H] of PHONES) for (const N of [5, 6, 11, 19, 30]) {
      const { region, words, motion } = screen(W, H, N), rest = motion.rest;
      expect(rest.length).toBeGreaterThanOrEqual(Math.min(N, 12));
      expect(new Set(rest.map(c => c.d)).size).toBe(1);
      expect(rest[0]!.x).toBeCloseTo(words.cx, 0);
      expect(rest[0]!.y).toBeLessThan(words.cy);
      // An eye: much wider than it is tall, all the way round the words (plain to see with a ring of eleven or more).
      const xs = rest.map(c => c.x), ys = rest.map(c => c.y);
      if (N >= 11) expect(Math.max(...xs) - Math.min(...xs)).toBeGreaterThan(1.5 * (Math.max(...ys) - Math.min(...ys)));
      expect(rest.some(c => c.y > words.cy + words.hh)).toBe(true);
      for (const c of rest) {
        // Room for the words to breathe, and inside the room, reaching to 10 px past its sides.
        expect(offWords(words, words.cy, c.x, c.y, c.d / 2)).toBeGreaterThanOrEqual(18);
        expect(c.x - c.d / 2).toBeGreaterThanOrEqual(region.x0 - 10.5);
        expect(c.x + c.d / 2).toBeLessThanOrEqual(region.x1 + 10.5);
        expect(c.y - c.d / 2).toBeGreaterThanOrEqual(region.y0);
        expect(c.y + c.d / 2).toBeLessThanOrEqual(region.y1);
      }
    }
  });

  it('stops five and more, then hovers; three and four bigger and uneven, never stopping', () => {
    for (const [W, H] of PHONES) {
      for (const N of [5, 11, 30]) {
        const { motion } = screen(W, H, N), a = frameAt(motion, motion.alive + 4), b = frameAt(motion, motion.alive + 14);
        for (let i = 0; i < motion.rest.length; i++) expect(Math.hypot(a.x[i]! - b.x[i]!, a.y[i]! - b.y[i]!)).toBeLessThan(2 * 2.2 * Math.SQRT2 + 0.5);
      }
      for (const N of [3, 4]) {
        const { words, motion } = screen(W, H, N), d = motion.rest.map(c => c.d);
        expect(motion.rest).toHaveLength(N);
        expect(Math.max(...d) / Math.min(...d)).toBeGreaterThan(1.6);
        expect(motion.rest[0]!.d).toBe(Math.max(...d));
        // Ten seconds on, every face has carried on round the ring, still clear of the words.
        const a = frameAt(motion, motion.alive + 4), b = frameAt(motion, motion.alive + 14);
        for (let i = 0; i < N; i++) {
          expect(Math.hypot(a.x[i]! - b.x[i]!, a.y[i]! - b.y[i]!)).toBeGreaterThan(60);
          expect(offWords(words, words.cy, b.x[i]!, b.y[i]!, b.r[i]!)).toBeGreaterThan(4);
        }
      }
    }
  });

  it('knocks a face into the one ahead as the ring stops, that one giving way', () => {
    const { motion } = screen(402, 684, 11);
    expect(motion.bumps).toHaveLength(2);
    const b = motion.bumps[0]!, still = frameAt(motion.quiet(), b.at + 0.21), now = frameAt(motion, b.at + 0.21);
    // Halfway through it, against the same ring with no life in it.
    expect((now.x[b.i]! - still.x[b.i]!) * b.dx + (now.y[b.i]! - still.y[b.i]!) * b.dy).toBeGreaterThan(b.gap);
    expect((now.x[b.j]! - still.x[b.j]!) * b.dx + (now.y[b.j]! - still.y[b.j]!) * b.dy).toBeGreaterThan(1);
  });

  it('lands one affiliate above the words, which ease down to make room, face, caption and words centred together', () => {
    for (const [W, H] of PHONES) {
      const { region, words, caption, motion } = screen(W, H, 1), face = motion.rest[0]!;
      expect(motion.drop).toBeGreaterThan(40);
      // The words stand where they first rose until the camera starts, and are all the way down as it lands.
      expect(motion.dropAt(0)).toBe(0);
      expect(motion.dropAt(START)).toBe(0);
      expect(motion.dropAt(motion.land)).toBeCloseTo(motion.drop, 6);
      let last = 0;
      for (let t = START; t <= motion.land; t += 1 / 60) { const d = motion.dropAt(t); expect(d).toBeGreaterThanOrEqual(last - 1e-9); last = d; }
      const wordsTop = words.cy + motion.drop - words.hh, wordsBottom = words.cy + motion.drop + words.hh;
      expect(wordsTop - (face.y + face.d / 2 + caption)).toBeGreaterThanOrEqual(18);
      // A portrait, not a poster, and centred in the room: as much room above the face as under the words.
      expect(face.d).toBeLessThanOrEqual(0.6 * (region.x1 - region.x0));
      expect(Math.abs((face.y - face.d / 2 - (region.y0 - 12)) - (region.y1 - wordsBottom))).toBeLessThan(14);
    }
  });

  it('lands two side by side, the same size, the top match on the left in front, the words easing down under them', () => {
    for (const [W, H] of PHONES) {
      const { words, motion } = screen(W, H, 2), a = motion.rest[0]!, b = motion.rest[1]!;
      expect(motion.rest).toHaveLength(2);
      expect(motion.overlap).toBe(true);
      expect(a.d).toBe(b.d);
      expect(a.y).toBe(b.y);
      // Overlapping, by about a sixth of a face.
      expect(b.x - a.x).toBeLessThan(a.d);
      expect(b.x - a.x).toBeGreaterThan(0.75 * a.d);
      expect(Math.abs((a.x + b.x) / 2 - words.cx)).toBeLessThan(1);
      expect(motion.drop).toBeGreaterThan(40);
      expect(words.cy + motion.drop - words.hh - (a.y + a.d / 2)).toBeGreaterThanOrEqual(18);
    }
  });
});
