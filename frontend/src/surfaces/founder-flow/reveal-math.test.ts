import { describe, expect, it } from 'vitest';
import { HOLD, camera, cameraClock, layout, snap, startDiameter, type Circle, type Frame } from './reveal-math.js';

// The frames the group lands in on today's phones, 360 to 430 wide (fw × fh, under the bar and above the headline).
const FRAMES: readonly (readonly [number, number])[] = [
  [320, 374.9], [335, 283.7], [335, 357.8], [350, 392.6], [350, 570.1], [353, 387.3], [372, 452.2], [390, 468.9], [390, 650.9],
];
const frameOf = (w: number, h: number): Frame => ({ x: 20, y: 76, w, h });
const gaps = (cs: readonly Circle[]) => {
  let least = Infinity;
  for (let i = 0; i < cs.length; i++) for (let j = i + 1; j < cs.length; j++) {
    const a = cs[i]!, b = cs[j]!;
    least = Math.min(least, Math.hypot(a.x - b.x, a.y - b.y) - a.d / 2 - b.d / 2);
  }
  return least;
};
const sweep = (fn: (cs: Circle[], N: number, frame: Frame) => void) => {
  for (const [w, h] of FRAMES) for (let N = 1; N <= 60; N++) {
    const frame = frameOf(w, h);
    fn(layout(N, frame, N === 1 ? 56 : 0), N, frame);
  }
};

describe('where the affiliates land', () => {
  it('keeps every face inside the frame, exactly 8 px apart or more, on the device grid too', () => {
    sweep((cs, _N, f) => {
      for (const c of cs) {
        expect(c.x - c.d / 2).toBeGreaterThanOrEqual(f.x - 0.01);
        expect(c.x + c.d / 2).toBeLessThanOrEqual(f.x + f.w + 0.01);
        expect(c.y - c.d / 2).toBeGreaterThanOrEqual(f.y - 0.01);
        expect(c.y + c.d / 2).toBeLessThanOrEqual(f.y + f.h + 0.01);
      }
      if (cs.length < 2) return;
      expect(gaps(cs)).toBeGreaterThanOrEqual(7.99);
      expect(gaps(snap(cs, 2))).toBeGreaterThanOrEqual(7.25);
      expect(gaps(snap(cs, 3))).toBeGreaterThanOrEqual(7.45);
    });
  });

  it('puts the top match first, largest, and at the middle, with faces of 36 px or more, mirrored', () => {
    sweep((cs, N, f) => {
      const top = cs[0]!;
      for (const c of cs) expect(c.d).toBeLessThanOrEqual(top.d + 1e-9);
      expect(Math.min(...cs.map(c => c.d))).toBeGreaterThanOrEqual(36);
      if (N < 3) return;
      const cx = f.x + f.w / 2, cy = f.y + f.h / 2;
      expect(Math.hypot(top.x - cx, top.y - cy)).toBeLessThanOrEqual(0.22 * top.d);
      // Every face has its twin across the middle line.
      for (const c of cs) {
        expect(cs.some(o => Math.abs(o.x - (2 * cx - c.x)) < 1e-6 && Math.abs(o.y - c.y) < 1e-6 && Math.abs(o.d - c.d) < 1e-6)).toBe(true);
      }
    });
  });

  it('never draws fewer as there are more, and at most 30', () => {
    for (const [w, h] of FRAMES) {
      let drawn = 0;
      for (let N = 1; N <= 60; N++) {
        const now = layout(N, frameOf(w, h), N === 1 ? 56 : 0).length;
        expect(now).toBeGreaterThanOrEqual(drawn);
        drawn = now;
      }
      expect(drawn).toBe(w === 335 && h === 283.7 ? 20 : w === 335 && h === 357.8 ? 29 : 30);
    }
    expect(layout(47, frameOf(350, 392.6), 0, 19)).toHaveLength(19);
  });

  it('does not jump when the frame is a pixel shorter', () => {
    sweep((cs, N, f) => {
      const shorter = layout(N, { ...f, h: f.h - 1 }, N === 1 ? 56 : 0);
      if (shorter.length !== cs.length) return;
      expect(Math.abs(shorter[0]!.d - cs[0]!.d) / cs[0]!.d).toBeLessThanOrEqual(0.01);
    });
  });

  it('draws the sizes the design was checked at on a 390 × 664 phone', () => {
    const f = frameOf(350, 392.6);
    const sizes = (N: number) => { const cs = layout(N, f, N === 1 ? 56 : 0); return [Math.round(cs[0]!.d), Math.round(Math.min(...cs.map(c => c.d)))]; };
    expect(sizes(1)[0]).toBe(273);
    expect(sizes(2)).toEqual([203, 127]);
    expect(sizes(3)).toEqual([152, 95]);
    expect(sizes(11)).toEqual([165, 70]);
    expect(sizes(30)).toEqual([116, 39]);
  });
});

describe('the camera', () => {
  it('runs its clock from 0 to 1 without ever going back, and hands the drift on to the pull with no jolt', () => {
    for (const S0 of [1.35, 1.7, 2.2, 2.81, 4.48, 7]) {
      const { u, total } = cameraClock(S0);
      expect(u(0)).toBe(0);
      expect(u(total)).toBe(1);
      let last = 0;
      for (let t = 0; t <= total + 0.05; t += 1 / 240) { const now = u(t); expect(now).toBeGreaterThanOrEqual(last - 1e-12); last = now; }
      const h = 1e-6, before = (u(HOLD) - u(HOLD - h)) / h, after = (u(HOLD + h) - u(HOLD)) / h;
      expect(Math.abs(after - before)).toBeLessThan(1e-3);
      // It comes to rest: no speed left at the landing.
      expect((u(total) - u(total - h)) / h).toBeLessThan(1e-3);
    }
  });

  it('opens on a face as wide as its photo allows', () => {
    expect(startDiameter(390, 600, 165, 320)).toBeCloseTo(464, 1);
    expect(startDiameter(390, 600, 165, 640)).toBeCloseTo(721.9, 1);
    expect(startDiameter(375, 484, 123, 320)).toBeCloseTo(486, 1);
    // A monogram or a tiny photo opens modestly.
    expect(startDiameter(390, 600, 165, null)).toBeCloseTo(363, 1);
    expect(startDiameter(390, 600, 165, 200)).toBeCloseTo(363, 1);
  });

  it('opens the top match at the stage centre and lands every face exactly on its place', () => {
    const rest = snap(layout(11, frameOf(350, 392.6)), 3);
    const S = { x: 195, y: 364 }, cam = camera(rest, S, 739.1);
    const first = cam.at(0)[0]!;
    expect(first.X).toBeCloseTo(S.x, 6);
    expect(first.Y).toBeCloseTo(S.y, 6);
    expect(first.D).toBeCloseTo(739.1, 6);
    cam.at(cam.clock.total).forEach((seen, i) => {
      expect(seen.X).toBeCloseTo(rest[i]!.x, 9);
      expect(seen.Y).toBeCloseTo(rest[i]!.y, 9);
      expect(seen.D).toBeCloseTo(rest[i]!.d, 9);
    });
  });

  it('lands within a second', () => {
    for (const S0 of [1.35, 2.7, 4.5, 7]) expect(cameraClock(S0).total).toBeLessThanOrEqual(HOLD + 0.8);
  });
});
