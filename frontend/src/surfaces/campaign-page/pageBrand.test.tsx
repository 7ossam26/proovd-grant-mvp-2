/**
 * The campaign page's brand, read off the framed page for the checkout to wear
 * (2026-11-20).
 *
 * `brand-theme.js` sets the brand on the page's root as custom properties. The
 * helper hands on exactly those, by name, with the page's font; and the
 * template's own defaults where there is no frame or no brand on the page.
 */

import { afterEach, describe, expect, it } from 'vitest';
import { render } from '@testing-library/react';
import { useRef } from 'react';
import { TEMPLATE_BRAND, TEMPLATE_FONT, readPageBrand, usePageBrand, type PageBrand } from './pageBrand.js';

afterEach(() => {
  document.body.innerHTML = '';
});

/** A frame whose document the page has themed, as `brand-theme.js` `apply` does. */
function framedPage(tokens: Record<string, string>, data: Record<string, string> = { brandTheme: 'true', brandMode: 'light' }, font: string | null = "'DM Sans', Arial, sans-serif") {
  const frame = document.createElement('iframe');
  document.body.appendChild(frame);
  const doc = frame.contentDocument!;
  const root = doc.documentElement;
  for (const [name, value] of Object.entries(tokens)) {
    root.style.setProperty(`--brand-${name}`, value);
    // The page sets each under a second name too; only `--brand-…` is handed on.
    root.style.setProperty(`--campaign-${name}`, value);
  }
  Object.assign(root.dataset, data);
  if (font !== null) {
    const page = doc.createElement('div');
    page.id = 'campaign-page';
    page.style.fontFamily = font;
    doc.body.appendChild(page);
  }
  return frame;
}

const VIOLET = { solid: '#9147FF', surface: '#FFFFFF', ink: '#1B1230', body: '#4A4458', border: '#E6E0F0', 'on-solid': '#FFFFFF', muted: '#6F6880' };

describe('readPageBrand', () => {
  it('hands on what the page set on its root, under the page’s own names, with its font', () => {
    const brand = readPageBrand(framedPage(VIOLET));
    expect(brand.vars).toEqual({
      '--brand-solid': '#9147FF',
      '--brand-surface': '#FFFFFF',
      '--brand-ink': '#1B1230',
      '--brand-body': '#4A4458',
      '--brand-border': '#E6E0F0',
      '--brand-on-solid': '#FFFFFF',
      '--brand-muted': '#6F6880',
      // As the page's own style gives it back (a browser writes the quotes its own way).
      '--brand-font': '"DM Sans", Arial, sans-serif',
    });
    expect(brand.mode).toBe('light');
    expect(brand.gradient).toBe(false);
    // Nothing of the template's defaults is mixed in under a brand the page set.
    expect(brand.vars).not.toHaveProperty('--brand-tint');
  });

  it('says when the page is dark, and when its primary is a gradient', () => {
    const gradient = 'linear-gradient(120deg, #FF7A18, #AF002D)';
    const brand = readPageBrand(
      framedPage({ ...VIOLET, surface: '#101014', 'solid-gradient': gradient }, { brandTheme: 'true', brandMode: 'dark', brandGradient: 'true' }),
    );
    expect(brand.mode).toBe('dark');
    expect(brand.gradient).toBe(true);
    expect(brand.vars['--brand-solid-gradient']).toBe(gradient);
    // The mark with no gradient behind it is not one.
    expect(readPageBrand(framedPage(VIOLET, { brandTheme: 'true', brandMode: 'light', brandGradient: 'true' })).gradient).toBe(false);
  });

  it('wears the template’s own defaults where there is no frame, no theme, or no brand on the page', () => {
    expect(readPageBrand(null)).toBe(TEMPLATE_BRAND);
    expect(readPageBrand(undefined)).toBe(TEMPLATE_BRAND);
    // A frame that has loaded nothing of the page.
    const empty = document.createElement('iframe');
    document.body.appendChild(empty);
    expect(readPageBrand(empty)).toBe(TEMPLATE_BRAND);
    // Properties on the root, but the page has not marked itself themed.
    expect(readPageBrand(framedPage(VIOLET, {}))).toBe(TEMPLATE_BRAND);
    // Themed, with no fill or no ground: not a brand.
    expect(readPageBrand(framedPage({ ink: '#1B1230' }))).toBe(TEMPLATE_BRAND);

    expect(TEMPLATE_BRAND.vars['--brand-ink']).toBe('#121212');
    expect(TEMPLATE_BRAND.vars['--brand-surface']).toBe('#ffffff');
    expect(TEMPLATE_BRAND.vars['--brand-font']).toBe(TEMPLATE_FONT);
    expect(TEMPLATE_BRAND.mode).toBe('light');
  });

  it('falls back to the template’s font when the page gives none', () => {
    expect(readPageBrand(framedPage(VIOLET, { brandTheme: 'true' }, null)).vars['--brand-font']).toBe(TEMPLATE_FONT);
    expect(readPageBrand(framedPage(VIOLET, { brandTheme: 'true' }, 'Georgia, serif')).vars['--brand-font']).toBe('Georgia, serif');
  });
});

describe('usePageBrand', () => {
  function Wearer({ frame, drawn, reread, seen }: { frame: HTMLIFrameElement; drawn: boolean; reread?: number; seen: (brand: PageBrand) => void }) {
    const ref = useRef<HTMLIFrameElement | null>(frame);
    seen(usePageBrand(ref, drawn, reread));
    return null;
  }

  it('waits for the page to say it has drawn, and looks again when asked', () => {
    const frame = framedPage(VIOLET);
    let brand: PageBrand = TEMPLATE_BRAND;
    const seen = (next: PageBrand) => { brand = next; };
    const view = render(<Wearer frame={frame} drawn={false} seen={seen} />);
    expect(brand).toBe(TEMPLATE_BRAND);

    view.rerender(<Wearer frame={frame} drawn seen={seen} />);
    expect(brand.vars['--brand-solid']).toBe('#9147FF');

    // The page's content arrived and changed its colour after it first drew.
    frame.contentDocument!.documentElement.style.setProperty('--brand-solid', '#0E7C66');
    view.rerender(<Wearer frame={frame} drawn seen={seen} />);
    expect(brand.vars['--brand-solid']).toBe('#9147FF');
    view.rerender(<Wearer frame={frame} drawn reread={1} seen={seen} />);
    expect(brand.vars['--brand-solid']).toBe('#0E7C66');
  });
});
