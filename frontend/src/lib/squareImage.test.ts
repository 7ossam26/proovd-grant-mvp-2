import { describe, expect, it } from 'vitest';
import { PHOTO_DATA_URL_MAX, SQUARE_PHOTO_SIZE, squareCrop } from './squareImage.js';

describe('a photo as a small square picture (2026-11-16)', () => {
  it('takes the largest centred square, whatever the shape', () => {
    expect(squareCrop(1200, 800)).toEqual({ sx: 200, sy: 0, side: 800 });
    expect(squareCrop(600, 1000)).toEqual({ sx: 0, sy: 200, side: 600 });
    expect(squareCrop(360, 360)).toEqual({ sx: 0, sy: 0, side: 360 });
  });

  it('makes the picture the Founder’s own upload makes, under the size the server keeps', () => {
    expect(SQUARE_PHOTO_SIZE).toBe(360);
    expect(PHOTO_DATA_URL_MAX).toBe(200_000);
  });
});
