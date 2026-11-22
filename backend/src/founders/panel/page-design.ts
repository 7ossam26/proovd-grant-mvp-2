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
 *
 * More settings ride along (2026-11-16), each absent while it says nothing:
 *  · `checks` — the feature list's check marks: the box colour, the icon's
 *    colour (each null to follow the brand) and which icon. Absent while they
 *    are the defaults (brand box, white tick). `page-design.js` on the page.
 *  · `ideas` — the lines the idea box types out in turn, set by Admin. Absent
 *    while the page uses its own examples.
 *  · `reviews` — the reviews section: whether it shows, its heading, and each
 *    review (quote, name, label). A campaign's page leaves the section out
 *    until Admin switches it on with at least one review. Unlike the rest it
 *    can change once the campaign is live — reviews arrive then — with a reason.
 *  · `interview` — the founder interview's transcript. Its audio is an upload
 *    (`campaign_assets`, purpose `interview_audio`), like a product shot.
 *  · `updates` (2026-11-17) — the page's update inbox, as Admin writes it:
 *    each update's title, day, lead line and body, in order. Absent, the page
 *    shows its sample updates; an empty list shows none. Before launch only;
 *    a live campaign's real updates are §18's (`campaign_updates`).
 *  · `checkout` (2026-11-20) — what Admin sets for the checkout form a backer
 *    fills in when they preorder: the job its first question asks about, the
 *    alternatives the Founder named, and the kinds of people its last question
 *    offers (`reservations/checkout-form.ts`). It is not drawn on the page; it
 *    is kept here because this is where Admin sets the campaign page up. It
 *    can change once the campaign is live, with a reason, like the reviews.
 */

import { normalizeCheckoutSettings, type CheckoutFormSettings } from '../../reservations/checkout-form.js';

/** The icons a check mark can show; `tick` is the page's own. */
export const CHECK_ICONS = ['tick', 'plus', 'star', 'arrow', 'dot'] as const;
export type CheckIcon = (typeof CHECK_ICONS)[number];

export interface PageDesignChecks {
  box: string | null;
  tick: string | null;
  icon: CheckIcon;
}

/** The idea box: at most this many lines, each as long as the box takes (its `maxlength`). */
export const MAX_IDEAS = 12;
export const MAX_IDEA_LENGTH = 140;

export interface PageDesignBrand {
  /** The main colour, always `#RRGGBB` (a gradient primary's first stop). */
  color: string;
  mode: 'light' | 'dark';
  vibe: number;
  /** The palette: each `color` is `#RRGGBB` or a gradient (`normalizeSwatch`). */
  colors: Array<{ color: string; role: string }>;
}

export interface PageDesignItem {
  text?: string[];
  suppressBreaks?: boolean;
  color?: string;
  fill?: string;
}

export interface PageDesignReview {
  quote: string;
  name: string;
  /** The small line beside the name ("Backer", "Verified buyer"); empty shows none. */
  label: string;
}

export interface PageDesignReviews {
  on: boolean;
  /** Null keeps the page's own ("Here's what people like you are saying about …"). */
  heading: string | null;
  items: PageDesignReview[];
}

export const MAX_REVIEWS = 40;
export const MAX_REVIEW_QUOTE = 600;
export const MAX_REVIEW_NAME = 80;
export const MAX_REVIEW_LABEL = 60;
export const MAX_REVIEWS_HEADING = 200;
/** A three-minute interview runs to about 500 words; this leaves room for a long one. */
export const MAX_TRANSCRIPT = 20_000;

export interface PageDesignUpdate {
  title: string;
  /** The day it is dated, `YYYY-MM-DD`; the page writes it as "10 Oct" and "Saturday, October 10, 2026". */
  date: string;
  /** The line under the title in the list; empty shows none. */
  lead: string;
  /** The rest, paragraphs kept; empty shows none. */
  body: string;
}

export interface PageDesignUpdates {
  items: PageDesignUpdate[];
}

export const MAX_UPDATES = 20;
export const MAX_UPDATE_TITLE = 140;
export const MAX_UPDATE_LEAD = 400;
export const MAX_UPDATE_BODY = 4000;

export interface PageDesign {
  v: 1;
  brand: PageDesignBrand | null;
  items: Record<string, PageDesignItem>;
  checks?: PageDesignChecks;
  ideas?: string[];
  reviews?: PageDesignReviews;
  interview?: { transcript: string };
  updates?: PageDesignUpdates;
  checkout?: CheckoutFormSettings;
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

/** The Color step's gradient, exactly: whole degrees and two six-digit stops. */
const GRADIENT = /^linear-gradient\(\s*(\d{1,3})deg\s*,\s*(#[0-9a-f]{6})\s*,\s*(#[0-9a-f]{6})\s*\)$/i;

/**
 * One palette entry in the form it is stored: `#RRGGBB`, or a gradient the
 * Founder set (2026-11-20), `linear-gradient(<0–360>deg, #RRGGBB, #RRGGBB)`.
 * Null for anything else. Nothing looser is taken, because the page writes the
 * value into its CSS; the gradient is rebuilt from its parts, never kept as sent.
 */
export function normalizeSwatch(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  if (HEX.test(value)) return value.toUpperCase();
  const gradient = value.trim().match(GRADIENT);
  if (!gradient || Number(gradient[1]) > 360) return null;
  return `linear-gradient(${Number(gradient[1])}deg, ${gradient[2]!.toUpperCase()}, ${gradient[3]!.toUpperCase()})`;
}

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
      // A gradient entry is kept whole, so saving the brand here never flattens what the Founder set.
      const swatch = isRecord(entry) ? normalizeSwatch(entry['color']) : null;
      if (!isRecord(entry) || swatch === null) return 'invalid';
      const role = typeof entry['role'] === 'string' ? entry['role'] : 'auto';
      if (!ROLE.test(role)) return 'invalid';
      colors.push({ color: swatch, role });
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

/**
 * The check marks, or null for the defaults (brand box, white tick) — which is
 * also what a document of only defaults comes to. 'invalid' when the shape is wrong.
 */
export function normalizeChecks(raw: unknown): PageDesignChecks | null | 'invalid' {
  if (raw === null) return null;
  if (!isRecord(raw)) return 'invalid';
  const colour = (value: unknown): string | null | 'invalid' => {
    if (value === undefined || value === null) return null;
    return typeof value === 'string' && HEX.test(value) ? value.toUpperCase() : 'invalid';
  };
  const box = colour(raw['box']);
  const tick = colour(raw['tick']);
  const icon = raw['icon'] === undefined ? 'tick' : raw['icon'];
  if (box === 'invalid' || tick === 'invalid' || !(CHECK_ICONS as readonly unknown[]).includes(icon)) return 'invalid';
  if (box === null && tick === null && icon === 'tick') return null;
  return { box, tick, icon: icon as CheckIcon };
}

/**
 * The idea box's lines: whitespace tidied, empty lines and repeats dropped.
 * Null or an empty list is "use the page's own examples". 'invalid' for more
 * lines than the box cycles, a line longer than the box takes, or a non-string.
 */
export function normalizeIdeas(raw: unknown): string[] | 'invalid' {
  if (raw === null) return [];
  if (!Array.isArray(raw) || raw.length > MAX_IDEAS) return 'invalid';
  const out: string[] = [];
  for (const entry of raw) {
    if (typeof entry !== 'string') return 'invalid';
    const line = entry.replace(/\s+/g, ' ').trim();
    if (line.length > MAX_IDEA_LENGTH) return 'invalid';
    if (line && !out.includes(line)) out.push(line);
  }
  return out;
}

/** One line of copy: whitespace tidied; null when empty; 'invalid' when not a string or too long. */
const line = (value: unknown, max: number): string | null | 'invalid' => {
  if (value === undefined || value === null) return null;
  if (typeof value !== 'string') return 'invalid';
  const tidy = value.replace(/\s+/g, ' ').trim();
  if (tidy.length > max) return 'invalid';
  return tidy || null;
};

/**
 * The reviews section, or null when there is nothing to keep (off, no heading,
 * no reviews). A review needs its quote; the name and label may be empty.
 */
export function normalizeReviews(raw: unknown): PageDesignReviews | null | 'invalid' {
  if (raw === null) return null;
  if (!isRecord(raw)) return 'invalid';
  if (raw['on'] !== undefined && typeof raw['on'] !== 'boolean') return 'invalid';
  const heading = line(raw['heading'], MAX_REVIEWS_HEADING);
  if (heading === 'invalid') return 'invalid';
  const list = raw['items'] === undefined ? [] : raw['items'];
  if (!Array.isArray(list) || list.length > MAX_REVIEWS) return 'invalid';
  const items: PageDesignReview[] = [];
  for (const entry of list) {
    if (!isRecord(entry)) return 'invalid';
    const quote = line(entry['quote'], MAX_REVIEW_QUOTE);
    const name = line(entry['name'], MAX_REVIEW_NAME);
    const label = line(entry['label'], MAX_REVIEW_LABEL);
    if (quote === 'invalid' || name === 'invalid' || label === 'invalid' || quote === null) return 'invalid';
    items.push({ quote, name: name ?? '', label: label ?? '' });
  }
  const on = raw['on'] === true;
  if (!on && heading === null && items.length === 0) return null;
  return { on, heading, items };
}

/** The interview's transcript, paragraphs kept; null when empty. */
export function normalizeInterview(raw: unknown): { transcript: string } | null | 'invalid' {
  if (raw === null) return null;
  if (!isRecord(raw)) return 'invalid';
  const value = raw['transcript'];
  if (value === undefined || value === null) return null;
  if (typeof value !== 'string') return 'invalid';
  const transcript = value
    .replace(/\r\n?/g, '\n')
    .replace(/[ \t ]+/g, ' ')
    .replace(/ ?\n ?/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  if (transcript.length > MAX_TRANSCRIPT) return 'invalid';
  return transcript ? { transcript } : null;
}

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;
/** A real calendar day written `YYYY-MM-DD` (not 2026-02-30). */
const isDay = (value: unknown): value is string =>
  typeof value === 'string' && ISO_DAY.test(value) && new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) === value;

/** Text that keeps its paragraphs: spaces tidied, at most one blank line; '' when empty. */
const paragraphs = (value: unknown, max: number): string | 'invalid' => {
  if (value === undefined || value === null) return '';
  if (typeof value !== 'string') return 'invalid';
  const tidy = value
    .replace(/\r\n?/g, '\n')
    .replace(/[ \t ]+/g, ' ')
    .replace(/ ?\n ?/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  return tidy.length > max ? 'invalid' : tidy;
};

/**
 * The update inbox, or null to go back to the page's samples. An empty list
 * is kept: it says "no updates", and the page shows none. Each update needs
 * its title and a real day; its lead and body may be empty.
 */
export function normalizeUpdates(raw: unknown): PageDesignUpdates | null | 'invalid' {
  if (raw === null) return null;
  if (!isRecord(raw)) return 'invalid';
  const list = raw['items'] === undefined ? [] : raw['items'];
  if (!Array.isArray(list) || list.length > MAX_UPDATES) return 'invalid';
  const items: PageDesignUpdate[] = [];
  for (const entry of list) {
    if (!isRecord(entry)) return 'invalid';
    const title = line(entry['title'], MAX_UPDATE_TITLE);
    const lead = line(entry['lead'], MAX_UPDATE_LEAD);
    const body = paragraphs(entry['body'], MAX_UPDATE_BODY);
    if (title === 'invalid' || title === null || lead === 'invalid' || body === 'invalid' || !isDay(entry['date'])) return 'invalid';
    items.push({ title, date: entry['date'], lead: lead ?? '', body });
  }
  return { items };
}

/** The document, with each optional setting only when it says something. */
export function pageDesignOf(parts: {
  brand: PageDesignBrand | null;
  items: Record<string, PageDesignItem>;
  checks?: PageDesignChecks | null;
  ideas?: string[];
  reviews?: PageDesignReviews | null;
  interview?: { transcript: string } | null;
  updates?: PageDesignUpdates | null;
  checkout?: CheckoutFormSettings | null;
}): PageDesign {
  const { brand, items, checks, ideas, reviews, interview, updates, checkout } = parts;
  return {
    v: 1,
    brand,
    items,
    ...(checks ? { checks } : {}),
    ...(ideas?.length ? { ideas } : {}),
    ...(reviews ? { reviews } : {}),
    ...(interview ? { interview } : {}),
    // An empty list is a choice (no updates), so it is kept; only null drops it.
    ...(updates ? { updates } : {}),
    ...(checkout ? { checkout } : {}),
  };
}

/** A stored document, read tolerantly: anything malformed is left out rather than trusted. */
export function readPageDesign(raw: unknown): PageDesign | null {
  if (!isRecord(raw)) return null;
  const read = <T>(key: string, normalize: (value: unknown) => T | 'invalid', otherwise: T): T => {
    if (raw[key] === undefined) return otherwise;
    const value = normalize(raw[key]);
    return value === 'invalid' ? otherwise : value;
  };
  return pageDesignOf({
    brand: read('brand', normalizeBrand, null),
    items: read('items', normalizeItems, {}),
    checks: read('checks', normalizeChecks, null),
    ideas: read('ideas', normalizeIdeas, []),
    reviews: read('reviews', normalizeReviews, null),
    interview: read('interview', normalizeInterview, null),
    updates: read('updates', normalizeUpdates, null),
    checkout: read('checkout', normalizeCheckoutSettings, null),
  });
}

/** One line for History: what the design holds now. */
export function describePageDesign(design: PageDesign | null): string | null {
  if (!design) return null;
  const count = Object.keys(design.items).length;
  const parts = [`${count} change${count === 1 ? '' : 's'} on the page`];
  if (design.brand) parts.push(`brand ${design.brand.color}, ${design.brand.mode}, Vibe ${design.brand.vibe}`);
  if (design.checks) {
    const { icon, box, tick } = design.checks;
    parts.push(`check marks: ${icon}${box ? `, box ${box}` : ''}${tick ? `, icon ${tick}` : ''}`);
  }
  if (design.ideas?.length) parts.push(`${design.ideas.length} idea box line${design.ideas.length === 1 ? '' : 's'}`);
  if (design.reviews) {
    const n = design.reviews.items.length;
    parts.push(`reviews ${design.reviews.on ? 'shown' : 'hidden'} (${n} review${n === 1 ? '' : 's'})`);
  }
  if (design.interview) {
    const words = design.interview.transcript.split(/\s+/).filter(Boolean).length;
    parts.push(`interview transcript, ${words} word${words === 1 ? '' : 's'}`);
  }
  if (design.updates) {
    const n = design.updates.items.length;
    parts.push(`${n} update${n === 1 ? '' : 's'} in the inbox`);
  }
  if (design.checkout) {
    const { job, alternatives, segments } = design.checkout;
    parts.push(
      `checkout questions: ${job ? 'job written' : 'no job'}, ${alternatives.length} alternative${alternatives.length === 1 ? '' : 's'}, ${segments.length} segment${segments.length === 1 ? '' : 's'}`,
    );
  }
  return parts.join('; ');
}
