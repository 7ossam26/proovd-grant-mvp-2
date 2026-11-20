/**
 * A gradient the Founder set reaches the campaign page as a gradient (2026-11-20).
 *
 * The page's theme (`public/campaign-reference/brand-theme.js`) and the script
 * that hands it the Founder's palette (`founder-content.js`) are plain scripts
 * the page loads, not modules, so they are run here as the page runs them: in
 * the document, in the page's order.
 */

import { beforeEach, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const script = (name: string) => readFileSync(resolve(__dirname, '../../../public/campaign-reference', name), 'utf8');
const GRADIENT = 'linear-gradient(180deg, #FE5E9B, #FFC43C)';

interface Brand {
  settingsKey: string;
  gradient(value: unknown): { angle: number; stops: [string, string] } | null;
  swatch(value: unknown): string | null;
  solidOf(value: unknown): string | null;
  contrast(a: string, b: string): number;
  palette(color: string, mode: string, vibe: number, colors?: Array<{ color: string; role: string }>): Record<string, string>;
  normalizeSettings(input: unknown): { color: string; mode: string; vibe: number; colors: Array<{ color: string; role: string }> };
  roleAssignments(input: unknown): Array<{ index: number; role: string; label: string }>;
  apply(color: string, mode: string, vibe: number, colors?: Array<{ color: string; role: string }>): void;
  saveSettings(color: string, mode: string, vibe: number, colors?: Array<{ color: string; role: string }>): boolean;
  readSettings(): { color: string; colors: Array<{ color: string; role: string }> };
}

const root = () => document.documentElement;
const token = (name: string) => root().style.getPropertyValue(`--brand-${name}`);

function loadTheme(): Brand {
  const scope = window as unknown as { ProovdCampaignScope: unknown; ClipzyBrand: Brand };
  scope.ProovdCampaignScope = { key: (area: string) => `proovd:campaign-reference:test:${area}` };
  new Function(script('brand-theme.js'))();
  return scope.ClipzyBrand;
}

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  root().removeAttribute('style');
  delete root().dataset['brandGradient'];
});

describe('the page’s theme with a gradient in the palette', () => {
  it('keeps a gradient as one palette entry, in one written form', () => {
    const brand = loadTheme();
    expect(brand.swatch('linear-gradient( 180deg ,#fe5e9b , #ffc43c )')).toBe(GRADIENT);
    expect(brand.solidOf(GRADIENT)).toBe('#FE5E9B');
    expect(brand.gradient(GRADIENT)).toEqual({ angle: 180, stops: ['#FE5E9B', '#FFC43C'] });
    const settings = brand.normalizeSettings({
      color: '#F9EDDF',
      colors: [{ color: '#F9EDDF', role: 'primary' }, { color: '#000000', role: 'auto' }, { color: GRADIENT, role: 'auto' }],
    });
    expect(settings.colors.map((entry) => entry.color)).toEqual(['#F9EDDF', '#000000', GRADIENT]);
    // The main colour is always a plain one: a gradient primary gives its first stop.
    expect(brand.normalizeSettings({ color: '#000000', colors: [{ color: GRADIENT, role: 'primary' }] }).color).toBe('#FE5E9B');
  });

  it('takes nothing looser than an angle and two six-digit stops', () => {
    const brand = loadTheme();
    for (const value of [
      'linear-gradient(361deg, #000000, #ffffff)',
      'linear-gradient(90deg, #000, #fff)',
      'linear-gradient(90deg, red, blue)',
      'linear-gradient(to right, #000000, #ffffff)',
      'linear-gradient(90deg, #000000, #ffffff, #ff0000)',
      'linear-gradient(90deg, #000000, #ffffff);background:url(//example.test)',
      'url(//example.test)',
      null,
    ]) {
      expect(brand.swatch(value)).toBeNull();
    }
    // A gradient between two equal stops is that colour.
    expect(brand.swatch('linear-gradient(90deg, #abcdef, #ABCDEF)')).toBe('#ABCDEF');
  });

  it('paints a gradient primary as a gradient, with a label that reads on both stops', () => {
    const brand = loadTheme();
    const colors = [{ color: GRADIENT, role: 'primary' }, { color: '#F9EDDF', role: 'auto' }, { color: '#000000', role: 'auto' }];
    const palette = brand.palette('#FE5E9B', 'light', 50, colors);
    expect(palette['solid-gradient']).toBe(GRADIENT);
    expect(palette['graphic-gradient']).toBe(GRADIENT);
    expect(brand.gradient(palette['hover-gradient'])?.angle).toBe(180);
    // Everything that needs one colour keeps a plain one, from the first stop.
    expect(palette['solid']).toBe('#FE5E9B');
    for (const name of ['solid', 'hover', 'accent', 'graphic', 'tint', 'on-solid', 'ink', 'surface']) {
      expect(palette[name]).toMatch(/^#[0-9a-f]{6}$/i);
    }
    // White fails on the yellow stop, so the label is the deep ink, readable on both.
    expect(brand.contrast(palette['on-solid']!, '#FE5E9B')).toBeGreaterThanOrEqual(4.5);
    expect(brand.contrast(palette['on-solid']!, '#FFC43C')).toBeGreaterThanOrEqual(4.5);
    // A gradient of two deep stops takes a white label.
    const deep = brand.palette('#1D4ED8', 'light', 50, [{ color: 'linear-gradient(135deg, #1D4ED8, #7C3AED)', role: 'primary' }]);
    expect(deep['on-solid']).toBe('#ffffff');
    expect(deep['button-border']).toBe('transparent');
  });

  it('leaves a palette of plain colours with no gradient tokens at all', () => {
    const brand = loadTheme();
    const palette = brand.palette('#FE5E9B', 'light', 50, [{ color: '#FE5E9B', role: 'primary' }, { color: '#FFC43C', role: 'auto' }]);
    expect(Object.keys(palette).filter((name) => name.endsWith('-gradient'))).toEqual([]);
    // A gradient that is not the primary changes no fill either.
    const supporting = brand.palette('#F9EDDF', 'light', 50, [
      { color: '#F9EDDF', role: 'primary' },
      { color: '#000000', role: 'auto' },
      { color: GRADIENT, role: 'auto' },
    ]);
    expect(Object.keys(supporting).filter((name) => name.endsWith('-gradient'))).toEqual([]);
    expect(brand.roleAssignments({ color: '#F9EDDF', colors: [{ color: '#F9EDDF', role: 'primary' }, { color: '#000000', role: 'auto' }, { color: GRADIENT, role: 'auto' }] })[2]).toMatchObject({ role: 'secondary' });
  });

  it('marks the page while the primary is a gradient, and clears the mark for a plain colour', () => {
    const brand = loadTheme();
    brand.apply('#FE5E9B', 'light', 50, [{ color: GRADIENT, role: 'primary' }]);
    expect(root().dataset['brandGradient']).toBe('true');
    expect(token('solid-gradient')).toBe(GRADIENT);
    expect(token('solid')).toBe('#FE5E9B');
    // Choosing a plain colour for that entry replaces the gradient.
    brand.apply('#2255AA', 'light', 50, [{ color: '#2255AA', role: 'primary' }]);
    expect(root().dataset['brandGradient']).toBeUndefined();
    expect(token('solid-gradient')).toBe('');
    expect(token('hover-gradient')).toBe('');
    expect(token('graphic-gradient')).toBe('');
    expect(token('solid')).toBe('#2255AA');
  });

  it('saves and reads back a gradient entry in this browser’s brand settings', () => {
    const brand = loadTheme();
    expect(brand.saveSettings('#FE5E9B', 'light', 50, [{ color: GRADIENT, role: 'primary' }, { color: '#000000', role: 'auto' }])).toBe(true);
    expect(brand.readSettings().colors).toEqual([{ color: GRADIENT, role: 'primary' }, { color: '#000000', role: 'auto' }]);
    expect(brand.readSettings().color).toBe('#FE5E9B');
  });
});

describe('the Founder’s setup palette on the page', () => {
  /** Runs the page's own two scripts over a cached copy of `content`, as a reload does. */
  function loadPage(content: Record<string, unknown>): Brand {
    const scope = window as unknown as { ProovdCampaignScope: { key(area: string): string } };
    scope.ProovdCampaignScope = { key: (area: string) => `proovd:campaign-reference:test:${area}` };
    sessionStorage.setItem(scope.ProovdCampaignScope.key('page-content'), JSON.stringify(content));
    new Function(script('founder-content.js'))();
    const brand = loadTheme();
    document.dispatchEvent(new Event('DOMContentLoaded'));
    return brand;
  }

  it('applies a gradient that is first in the palette as the page’s primary', () => {
    loadPage({ name: 'Lumen', colors: [GRADIENT, '#F9EDDF', '#000000'], design: null });
    expect(root().dataset['brandGradient']).toBe('true');
    expect(token('solid-gradient')).toBe(GRADIENT);
    expect(token('solid')).toBe('#FE5E9B');
  });

  it('keeps the first colour as the primary when the gradient comes later', () => {
    loadPage({ name: 'Lumen', colors: ['#F9EDDF', '#000000', GRADIENT], design: null });
    expect(root().dataset['brandGradient']).toBeUndefined();
    expect(token('solid')).toBe('#F9EDDF');
  });

  it('applies the brand Admin saved, gradient entry included', () => {
    loadPage({
      name: 'Lumen',
      colors: ['#123456'],
      design: { v: 1, items: {}, brand: { color: '#FE5E9B', mode: 'light', vibe: 70, colors: [{ color: GRADIENT, role: 'primary' }, { color: '#000000', role: 'auto' }] } },
    });
    expect(root().dataset['brandGradient']).toBe('true');
    expect(token('solid-gradient')).toBe(GRADIENT);
  });

  it('lets a colour chosen in this browser’s editor win over the setup palette', () => {
    localStorage.setItem('proovd:campaign-reference:test:brand-settings', JSON.stringify({ color: '#2255AA', mode: 'light', vibe: 50, colors: [{ color: '#2255AA', role: 'primary' }] }));
    loadPage({ name: 'Lumen', colors: [GRADIENT], design: null });
    expect(root().dataset['brandGradient']).toBeUndefined();
    expect(token('solid')).toBe('#2255AA');
  });
});
