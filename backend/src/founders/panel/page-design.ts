/**
 * The campaign page's design, as Admin sets it in the page editor (2026-11-16).
 *
 * Admin edits the page the way a Founder does — on the page itself, in the
 * same editor (`frontend/public/campaign-reference/editor.html`). What the
 * editor changes falls in two kinds, and they are stored apart:
 *
 *  · The page's COPY — headline, description, story, the copy on each product
 *    shot, plan names and lines, FAQs, the Founder's name. Each has its own
 *    column already, so the editor writes those through the register
 *    (`PATCH …/setup/:fieldKey`), and every surface that shows them agrees.
 *  · The page's DESIGN — the brand (colour, light or dark, Vibe, palette) and
 *    the editor's per-element changes: text in the page's own sections, and
 *    text and background colours. That has no column of its own; it is this
 *    document, in `campaign_build.page_design` (migration 0083).
 *
 * The Founder's page shows the design under any edits the Founder makes in
 * their own browser. The shape is the editor's own (`content-overrides.js`,
 * `brand-theme.js`), checked here: an element path, and only the properties
 * the editor writes. Images are not stored — a product shot or logo changes by
 * upload, never as a picture inside this document.
 */

export interface PageDesignBrand {
  color: string;
  mode: 'light' | 'dark';
  vibe: number;
  colors: Array<{ color: string; role: string }>;
}

export interface PageDesignItem {
  text?: string[];
  suppressBreaks?: boolean;
  color?: string;
  fill?: string;
}

export interface PageDesign {
  v: 1;
  brand: PageDesignBrand | null;
  items: Record<string, PageDesignItem>;
}

const HEX = /^#[0-9a-f]{6}$/i;
/** The editor's element path: an element id (or `body`), a bar, then child indexes. */
const PATH = /^[A-Za-z][\w-]{0,100}\|(?:\d{1,4}(?:\.\d{1,4}){0,40})?$/;
const ROLE = /^[a-z][a-z-]{0,23}$/;
const MAX_ITEMS = 400;
const MAX_RUNS = 60;
const MAX_TEXT = 4000;
/** The whole document, as JSON. Copy lives in its own columns, so this stays small. */
export const MAX_PAGE_DESIGN_BYTES = 200_000;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** The brand settings, or null to clear them; 'invalid' when the shape is wrong. */
export function normalizeBrand(raw: unknown): PageDesignBrand | null | 'invalid' {
  if (raw === null) return null;
  if (!isRecord(raw)) return 'invalid';
  const color = typeof raw['color'] === 'string' ? raw['color'] : '';
  const mode = raw['mode'];
  const vibe = raw['vibe'];
  if (!HEX.test(color) || (mode !== 'light' && mode !== 'dark')) return 'invalid';
  if (typeof vibe !== 'number' || !Number.isInteger(vibe) || vibe < 0 || vibe > 100) return 'invalid';
  const colors: PageDesignBrand['colors'] = [];
  if (raw['colors'] !== undefined) {
    if (!Array.isArray(raw['colors']) || raw['colors'].length > 8) return 'invalid';
    for (const entry of raw['colors']) {
      if (!isRecord(entry) || typeof entry['color'] !== 'string' || !HEX.test(entry['color'])) return 'invalid';
      const role = typeof entry['role'] === 'string' ? entry['role'] : 'auto';
      if (!ROLE.test(role)) return 'invalid';
      colors.push({ color: entry['color'].toUpperCase(), role });
    }
  }
  return { color: color.toUpperCase(), mode, vibe, colors };
}

/**
 * The editor's per-element changes, keeping only what it writes and this
 * stores: text runs, line-break suppression, text colour, background colour.
 * An image (`src`, `logo`) is dropped — those change by upload.
 */
export function normalizeItems(raw: unknown): Record<string, PageDesignItem> | 'invalid' {
  if (!isRecord(raw)) return 'invalid';
  const entries = Object.entries(raw);
  if (entries.length > MAX_ITEMS) return 'invalid';
  const out: Record<string, PageDesignItem> = {};
  for (const [path, value] of entries) {
    if (!PATH.test(path) || !isRecord(value)) return 'invalid';
    const item: PageDesignItem = {};
    if (value['text'] !== undefined) {
      const runs = value['text'];
      if (!Array.isArray(runs) || runs.length > MAX_RUNS || !runs.every((run) => typeof run === 'string' && run.length <= MAX_TEXT)) {
        return 'invalid';
      }
      item.text = runs as string[];
      if (value['suppressBreaks'] === true) item.suppressBreaks = true;
    }
    for (const prop of ['color', 'fill'] as const) {
      const colour = value[prop];
      if (colour === undefined) continue;
      if (typeof colour !== 'string' || !HEX.test(colour)) return 'invalid';
      item[prop] = colour.toUpperCase();
    }
    if (Object.keys(item).length) out[path] = item;
  }
  return out;
}

/** A stored document, read tolerantly: anything malformed is left out rather than trusted. */
export function readPageDesign(raw: unknown): PageDesign | null {
  if (!isRecord(raw)) return null;
  const brand = raw['brand'] === undefined ? null : normalizeBrand(raw['brand']);
  const items = raw['items'] === undefined ? {} : normalizeItems(raw['items']);
  return {
    v: 1,
    brand: brand === 'invalid' ? null : brand,
    items: items === 'invalid' ? {} : items,
  };
}

/** One line for History: what the design holds now. */
export function describePageDesign(design: PageDesign | null): string | null {
  if (!design) return null;
  const count = Object.keys(design.items).length;
  const parts = [`${count} change${count === 1 ? '' : 's'} on the page`];
  if (design.brand) parts.push(`brand ${design.brand.color}, ${design.brand.mode}, Vibe ${design.brand.vibe}`);
  return parts.join('; ');
}
