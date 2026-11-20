import { describe, expect, it } from 'vitest';
import { normalizeBrand, normalizeSwatch, readPageDesign } from './page-design.js';

const GRADIENT = 'linear-gradient(180deg, #FE5E9B, #FFC43C)';

describe('the page design’s brand keeps a gradient the Founder set (2026-11-20)', () => {
  it('takes what Admin’s editor sends for a palette with a gradient, and keeps the gradient whole', () => {
    // Exactly the message `editor.html` posts (`proovd:campaign:brand`) when the primary is a gradient.
    const sent = {
      color: '#FE5E9B',
      mode: 'light',
      vibe: 70,
      colors: [
        { color: GRADIENT, role: 'primary' },
        { color: '#F9EDDF', role: 'auto' },
        { color: '#000000', role: 'auto' },
      ],
    };
    expect(normalizeBrand(sent)).toEqual(sent);
  });

  it('stores a gradient in one written form', () => {
    expect(normalizeSwatch('linear-gradient( 45deg ,#fe5e9b , #ffc43c )')).toBe('linear-gradient(45deg, #FE5E9B, #FFC43C)');
    expect(normalizeSwatch('linear-gradient(0deg, #000000, #ffffff)')).toBe('linear-gradient(0deg, #000000, #FFFFFF)');
    expect(normalizeSwatch('linear-gradient(360deg, #000000, #ffffff)')).toBe('linear-gradient(360deg, #000000, #FFFFFF)');
    expect(normalizeSwatch('#0e7c66')).toBe('#0E7C66');
  });

  it('refuses every other gradient, so nothing looser reaches the page’s CSS', () => {
    for (const value of [
      'linear-gradient(361deg, #000000, #ffffff)',
      'linear-gradient(90deg, #000, #fff)',
      'linear-gradient(90deg, #00000080, #ffffff)',
      'linear-gradient(90deg, red, blue)',
      'linear-gradient(to right, #000000, #ffffff)',
      'linear-gradient(90deg, #000000, #ffffff, #ff0000)',
      'linear-gradient(90deg, #000000 10%, #ffffff)',
      'linear-gradient(90.5deg, #000000, #ffffff)',
      'linear-gradient(90deg, #000000, #ffffff);background:url(//example.test)',
      'radial-gradient(#000000, #ffffff)',
      'url(//example.test)',
      '',
      null,
      7,
    ]) {
      expect(normalizeSwatch(value)).toBeNull();
      expect(normalizeBrand({ color: '#000000', mode: 'light', vibe: 50, colors: [{ color: value, role: 'auto' }] })).toBe('invalid');
    }
    // The main colour itself is always a plain colour: a gradient primary's first stop.
    expect(normalizeBrand({ color: GRADIENT, mode: 'light', vibe: 50 })).toBe('invalid');
  });

  it('reads a stored brand with a gradient back, and still drops a malformed one rather than trusting it', () => {
    const brand = { color: '#FE5E9B', mode: 'dark', vibe: 20, colors: [{ color: GRADIENT, role: 'primary' }] };
    expect(readPageDesign({ v: 1, brand, items: {} })?.brand).toEqual(brand);
    const broken = { ...brand, colors: [{ color: 'linear-gradient(90deg, red, blue)', role: 'primary' }] };
    expect(readPageDesign({ v: 1, brand: broken, items: {} })?.brand).toBeNull();
  });
});
