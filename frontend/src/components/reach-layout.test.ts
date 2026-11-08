import { describe, expect, it } from 'vitest';
import { REACH_RINGS, reachPhoneBounds, reachSceneUnit, reachClearanceUnit } from './reach-layout.js';

describe('reach scene scaling', () => {
  it('preserves laptop proportions when every dimension scales together', () => {
    for (const scale of [0.25, 0.5, 1, 1.5]) {
      expect(reachSceneUnit(1280 * scale, 720 * scale, 820 * scale, 113.152 * scale)).toBeCloseTo(691.2 * scale);
    }
  });

  it('reserves additional room for text wrapping without changing ring proportions', () => {
    const twoLines = reachSceneUnit(390, 844, 335, 47);
    const fourLines = reachSceneUnit(390, 844, 335, 94);
    expect(fourLines).toBeGreaterThan(twoLines);
    expect(fourLines).toBeCloseTo(691.2 * 94 / 113.152);
  });
});

describe('orbit clearance at every viewport width', () => {
  it.each([
    [768, 1024, 660, 90],
    [820, 1180, 705, 96],
    [1024, 768, 820, 104],
    [768, 1024, 660, 180],
    [390, 844, 335, 102],
    [1025, 768, 820, 91],
    [1180, 820, 820, 104],
    [1280, 720, 820, 113],
    [1681, 1050, 820, 120],
  ])('keeps both circular paths outside the text layer at %dx%d with a %dx%d heading', (width, height, textWidth, textHeight) => {
    const base = reachSceneUnit(width, height, textWidth, textHeight);
    const unit = reachClearanceUnit(base, textWidth, textHeight);
    const halfWidth = textWidth / 2 + 8;
    const halfHeight = textHeight / 2 + 8;
    let overlaps = 0;
    for (let ring = 0; ring < REACH_RINGS.length; ring++) {
      for (let angle = 0.5; angle < 360; angle++) {
        for (const rotation of [-5, 0, 5]) for (const exitRadius of [1, 1.12, 1.24]) {
          const bounds = reachPhoneBounds(ring, angle * Math.PI / 180, rotation, exitRadius);
          if (bounds.left * unit < halfWidth && bounds.right * unit > -halfWidth && bounds.top * unit < halfHeight && bounds.bottom * unit > -halfHeight) overlaps++;
        }
      }
    }
    expect(overlaps).toBe(0);
    expect(unit).toBeGreaterThanOrEqual(base);
  });
});
