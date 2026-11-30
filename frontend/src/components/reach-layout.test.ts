import { describe, expect, it } from 'vitest';
import {
  REACH_PHONES,
  REACH_RINGS,
  reachIsNarrow,
  reachPhoneBounds,
  reachUnit,
  reachSpin,
} from './reach-layout.js';

describe('reach scene unit (the reference sizing)', () => {
  it('fits the 924×540 frame to the window with a 4% margin', () => {
    expect(reachUnit(1280, 800)).toBeCloseTo(718.13, 1);
    expect(reachUnit(2000, 1240)).toBeCloseTo((2000 / (924 / 540)) * 0.96, 3);
    // A wide, short window is limited by its height.
    expect(reachUnit(2560, 900)).toBeCloseTo(900 * 0.96, 3);
  });

  it('uses the reference narrow rule on phones and portrait tablets', () => {
    expect(reachIsNarrow(390, 844)).toBe(true);
    expect(reachIsNarrow(768, 1024)).toBe(true);
    expect(reachIsNarrow(1280, 800)).toBe(false);
    expect(reachUnit(390, 844)).toBeCloseTo(Math.min(844 * 0.62, (390 / 0.8) * 0.96) * 1.27, 3);
    expect(reachUnit(768, 1024)).toBeCloseTo(Math.min(1024 * 0.62, (768 / 0.8) * 0.96), 3);
  });

  it('keeps the reference rings with more phones only at phone widths', () => {
    expect(REACH_RINGS).toEqual([
      { t: 90, y: 0, l: 0, s: 109, r: 137 },
      { t: 83, y: 18, l: 7, s: 122, r: 120 },
    ]);
    expect(REACH_PHONES).toEqual({ wide: 45, narrow: 36, phone: 54 });
    expect(reachSpin(390)).toBe(8);
    expect(reachSpin(768)).toBe(7.5);
    expect(reachSpin(1100)).toBe(6.75);
    expect(reachSpin(1440)).toBe(4.5);
  });
});

describe('the two rings', () => {
  it('never put a phone on top of a phone from the other ring, at any pair of angles', () => {
    const boxes = (ring: number) => {
      const out: ReturnType<typeof reachPhoneBounds>[] = [];
      for (let degree = 0; degree < 360; degree += 2) {
        for (const rotation of [-5, 5]) out.push(reachPhoneBounds(ring, degree * Math.PI / 180, rotation));
      }
      return out;
    };
    const inner = boxes(0);
    const outer = boxes(1);
    let gap = Infinity;
    for (const a of inner) {
      for (const b of outer) {
        const gx = Math.max(b.left - a.right, a.left - b.right);
        const gy = Math.max(b.top - a.bottom, a.top - b.bottom);
        gap = Math.min(gap, Math.max(gx, gy));
      }
    }
    // Pop overshoot included; at a 1280×800 window this is ~14px of air.
    expect(gap).toBeGreaterThan(0.018);
  });
});
