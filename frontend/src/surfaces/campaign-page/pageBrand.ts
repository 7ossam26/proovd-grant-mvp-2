/**
 * The campaign page's brand, for something outside the page that has to wear it
 * (2026-11-20): the checkout, which opens over the page as its next page and
 * must look like part of the Founder's own site.
 *
 * The page works its brand out itself (`/campaign-reference/brand-theme.js`):
 * from the Founder's colours, light or dark, and the Vibe, it sets a family of
 * custom properties on its own root, `--brand-solid`, `--brand-ink`,
 * `--brand-surface` and the rest, and paints with them. The page is framed and
 * the frame is same-origin, so those properties can be read off the framed
 * document once the page says it has drawn. They are read rather than worked
 * out a second time here, so the checkout cannot come to a different colour
 * from the page it opened from.
 *
 * What is handed on is exactly what the page set, under the page's own names,
 * and its font as `--brand-font`. Where there is no frame, or the page has no
 * brand on it yet, it is the template's own defaults: near-black on white.
 */

import { useMemo, type RefObject } from 'react';

export interface PageBrand {
  /** The page's `--brand-…` properties and `--brand-font`, to set inline on whatever wears the brand. */
  vars: Readonly<Record<string, string>>;
  mode: 'light' | 'dark';
  /** The primary colour is a gradient: fills paint `--brand-solid-gradient` over the plain colour, as the page's do. */
  gradient: boolean;
}

/** The template's font (`Main.dc.html`, `#campaign-page`). */
export const TEMPLATE_FONT = "'DM Sans', Arial, sans-serif";

/**
 * The template with no brand on it: the colours its own styles fall back to
 * (`var(--brand-ink,#121212)` and so on), and a muted grey and a control
 * border dark enough to read on white.
 */
export const TEMPLATE_BRAND: PageBrand = {
  vars: {
    '--brand-surface': '#ffffff',
    '--brand-section': '#f5f5f5',
    '--brand-raised': '#f7f7f7',
    '--brand-border': '#e3e3e3',
    '--brand-control-border': '#8c8c8c',
    '--brand-ink': '#121212',
    '--brand-body': '#555555',
    '--brand-muted': '#6b6b6b',
    '--brand-accent': '#121212',
    '--brand-focus': '#121212',
    '--brand-solid': '#121212',
    '--brand-hover': '#2a2a2a',
    '--brand-on-solid': '#ffffff',
    '--brand-on-hover': '#ffffff',
    '--brand-tint': '#f2f2f2',
    '--brand-on-tint': '#121212',
    '--brand-font': TEMPLATE_FONT,
  },
  mode: 'light',
  gradient: false,
};

const BRAND_PROPERTY = /^--brand-[a-z0-9-]+$/;

/**
 * The brand on the framed page right now, or the template's defaults.
 *
 * Only the properties the page set on its root are taken, by the names it set
 * them under, and only once it has marked itself themed (`data-brand-theme`).
 * A frame that cannot be read (not loaded, or not ours) gives the defaults.
 */
export function readPageBrand(frame: HTMLIFrameElement | null | undefined): PageBrand {
  let doc: Document | null = null;
  try {
    doc = frame?.contentDocument ?? null;
  } catch {
    doc = null;
  }
  const root = doc?.documentElement;
  if (!doc || !root || root.dataset['brandTheme'] !== 'true') return TEMPLATE_BRAND;

  const vars: Record<string, string> = {};
  for (let index = 0; index < root.style.length; index += 1) {
    const name = root.style.item(index);
    if (!BRAND_PROPERTY.test(name)) continue;
    const value = root.style.getPropertyValue(name).trim();
    if (value) vars[name] = value;
  }
  // A page with no fill and no ground on it has no brand to wear.
  if (!vars['--brand-solid'] || !vars['--brand-surface']) return TEMPLATE_BRAND;

  const page = doc.getElementById('campaign-page');
  const font = page?.style.fontFamily.trim() || (page ? doc.defaultView?.getComputedStyle(page).fontFamily.trim() : '') || TEMPLATE_FONT;
  return {
    vars: { ...vars, '--brand-font': font },
    mode: root.dataset['brandMode'] === 'dark' ? 'dark' : 'light',
    gradient: root.dataset['brandGradient'] === 'true' && Boolean(vars['--brand-solid-gradient']),
  };
}

/**
 * The framed page's brand, read once the page has drawn and again whenever
 * `reread` changes (each time the checkout opens, say, so a brand that arrived
 * with the page's content after it first drew is the one worn). Before the
 * page has drawn it is the template's defaults.
 */
export function usePageBrand(frame: RefObject<HTMLIFrameElement | null>, drawn: boolean, reread: unknown = null): PageBrand {
  // `reread` is not read: it is only a reason to look at the page again.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => (drawn ? readPageBrand(frame.current) : TEMPLATE_BRAND), [frame, drawn, reread]);
}
