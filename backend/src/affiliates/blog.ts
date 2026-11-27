/**
 * Reading a blog (2026-11-19): its latest posts, from the feed it publishes for
 * readers, and each post as plain readable text a Founder can scroll through
 * on Proovd ("a readable scrollable version of the blog posts", the user).
 *
 * ── Where a blog's posts come from ─────────────────────────────────────────
 * Almost every blog publishes a feed (RSS or Atom) for readers' apps, and names
 * it in its pages (`<link rel="alternate" type="application/rss+xml">`):
 * WordPress, Substack, Ghost, Medium, Blogger, Hugo, Jekyll. That is read
 * first. A post's text is taken from the feed where the feed carries it whole,
 * and otherwise from the post's own page, by finding the part of the page that
 * is the writing (`readArticle`).
 *
 * ── What is kept ───────────────────────────────────────────────────────────
 * Words, and what kind of words they are: headings, paragraphs, quotes, list
 * items, code (`PostBlock`). No markup, no links, no scripts, no pictures in
 * the text: nothing from a page is ever drawn as anything but text. A post's
 * own picture is kept apart, as its cover, shrunk in Admin's browser.
 *
 * Every page and feed is read through `public-web.ts`, which only connects to
 * public addresses.
 */

import { SHOWCASE_LIMITS, type PostBlock, type PostBlockKind } from './showcase-shape.js';
import { refusedTarget, webGet, type Fetched, type WebGet } from './public-web.js';

export type BlogRefusal = { ok: false; code: string; message: string; next: string };
const refuse = (code: string, message: string, next: string): BlogRefusal => ({ ok: false, code, message, next });

/** A page or a feed is read no further than this. */
export const PAGE_MAX = 3_000_000;
/** As many of a blog's posts as are offered to choose from. */
const MOST_POSTS = 20;
/** Fewer words than this is not a post Proovd found: a page of links, or a teaser. */
const LEAST_WORDS = 40;

/* ── Text ─────────────────────────────────────────────────────────────────── */

const NAMED: Record<string, string> = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', mdash: '—', ndash: '–', hellip: '…', rsquo: '’', lsquo: '‘',
  rdquo: '”', ldquo: '“', sbquo: '‚', bdquo: '„', laquo: '«', raquo: '»', copy: '©', reg: '®', trade: '™', bull: '•',
  middot: '·', deg: '°', times: '×', divide: '÷', euro: '€', pound: '£', yen: '¥', cent: '¢', sect: '§', para: '¶',
  prime: '′', Prime: '″', thinsp: ' ', ensp: ' ', emsp: ' ', zwnj: '', zwj: '', shy: '', eacute: 'é', egrave: 'è',
  ecirc: 'ê', aacute: 'á', agrave: 'à', acirc: 'â', oacute: 'ó', ograve: 'ò', ocirc: 'ô', uacute: 'ú', ugrave: 'ù',
  iacute: 'í', ntilde: 'ñ', ccedil: 'ç', uuml: 'ü', ouml: 'ö', auml: 'ä', euml: 'ë', iuml: 'ï', szlig: 'ß', aring: 'å',
  oslash: 'ø', aelig: 'æ', Eacute: 'É', Aacute: 'Á', Oacute: 'Ó', Uacute: 'Ú', Uuml: 'Ü', Ouml: 'Ö', Auml: 'Ä', iexcl: '¡',
  iquest: '¿', larr: '←', rarr: '→', uarr: '↑', darr: '↓', minus: '−', plusmn: '±', frac12: '½', frac14: '¼', frac34: '¾',
};

/** `&amp;`, `&#8217;`, `&eacute;` → their characters. A name that is not one is left as it was written. */
export function decodeEntities(text: string): string {
  return text.replace(/&(#[xX][0-9a-fA-F]{1,6}|#\d{1,7}|[A-Za-z][A-Za-z0-9]{1,8});/g, (whole, name: string) => {
    if (name.startsWith('#')) {
      const code = name[1] === 'x' || name[1] === 'X' ? Number.parseInt(name.slice(2), 16) : Number.parseInt(name.slice(1), 10);
      if (!Number.isFinite(code) || code <= 0 || code > 0x10ffff || (code >= 0xd800 && code <= 0xdfff)) return '�';
      return String.fromCodePoint(code);
    }
    return NAMED[name] ?? whole;
  });
}

/** A line break written into a paragraph, held apart from the spaces that are collapsed around it. */
const BREAK = ' ';

/** Spaces collapsed, line breaks kept as one, the invisible taken out. */
function tidyText(text: string): string {
  return text
    .replace(/[​‌‍﻿­]/g, '')
    .replace(/[ \t\r\n\f\v    ]+/g, ' ')
    .replace(new RegExp(` ?${BREAK}+ ?`, 'g'), '\n')
    .trim();
}

const countWords = (text: string): number => text.match(/\S+/g)?.length ?? 0;

/* ── Reading markup as a stream of tags and text ──────────────────────────── */

type Token =
  | { type: 'open'; name: string; attrs: string; closed: boolean }
  | { type: 'close'; name: string }
  | { type: 'text'; text: string };

/** Elements whose insides are never words to read, skipped whole. */
const SKIPPED = new Set(['script', 'style', 'noscript', 'template', 'textarea', 'title', 'svg', 'math', 'iframe', 'object', 'video', 'audio', 'canvas', 'select', 'head']);
const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'param', 'source', 'track', 'wbr', 'keygen']);

/** Tags and text, in order, in one pass. Never throws, whatever the markup. */
function* tokens(html: string): Generator<Token> {
  const lower = html.toLowerCase();
  const TAG = /<(\/?)([a-zA-Z][\w:-]*)([^>]*)>|<!--[\s\S]*?(?:-->|$)|<!\[CDATA\[([\s\S]*?)(?:\]\]>|$)|<![^>]*>|<\?[^>]*>/y;
  let at = 0;
  while (at < html.length) {
    const next = html.indexOf('<', at);
    if (next < 0) {
      yield { type: 'text', text: html.slice(at) };
      return;
    }
    if (next > at) yield { type: 'text', text: html.slice(at, next) };
    TAG.lastIndex = next;
    const found = TAG.exec(html);
    if (!found) {
      yield { type: 'text', text: '<' };
      at = next + 1;
      continue;
    }
    at = TAG.lastIndex;
    if (found[4] !== undefined) {
      yield { type: 'text', text: found[4] };
      continue;
    }
    if (!found[2]) continue;
    const name = found[2].toLowerCase();
    if (found[1]) {
      yield { type: 'close', name };
      continue;
    }
    const attrs = found[3] ?? '';
    const closed = /\/\s*$/.test(attrs);
    if (SKIPPED.has(name) && !closed) {
      const end = lower.indexOf(`</${name}`, at);
      const after = end < 0 ? -1 : html.indexOf('>', end);
      at = after < 0 ? html.length : after + 1;
      continue;
    }
    yield { type: 'open', name, attrs, closed };
  }
}

/** One attribute's value from a tag's attributes, decoded; null where it has none. */
export function attributeOf(attrs: string, name: string): string | null {
  const found = new RegExp(`(?:^|[\\s/])${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s"'>]+))`, 'i').exec(attrs);
  const value = found ? (found[1] ?? found[2] ?? found[3] ?? '') : '';
  return value.trim() ? decodeEntities(value.trim()) : null;
}

/* ── Markup to readable text ──────────────────────────────────────────────── */

/** Elements that end one piece of text and start the next. */
const BLOCK = new Set([
  'p', 'div', 'section', 'article', 'main', 'header', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'li', 'ul', 'ol', 'dl', 'dt', 'dd',
  'blockquote', 'pre', 'table', 'thead', 'tbody', 'tfoot', 'tr', 'td', 'th', 'caption', 'hr', 'address', 'center',
  'details', 'summary', 'body', 'html', 'hgroup', 'figure',
]);
/** Elements that are a page's furniture, not its writing: left out whole. */
const LEFT_OUT = new Set(['nav', 'footer', 'aside', 'form', 'button', 'figure', 'figcaption', 'dialog', 'menu', 'label', 'input', 'fieldset', 'header']);
/** Class and id names that blogs give their furniture: sharing, signing up, comments, related posts. */
const FURNITURE = new Set([
  'sharedaddy', 'sd-sharing-enabled', 'jp-relatedposts', 'wp-block-buttons', 'entry-footer', 'entry-meta', 'post-meta',
  'comments-area', 'comment-respond', 'respond', 'comments', 'post-navigation', 'nav-links', 'navigation', 'breadcrumb',
  'breadcrumbs', 'author-box', 'author-bio', 'author-info', 'author-card', 'subscription-widget-wrap', 'subscribe-widget',
  'button-wrapper', 'footnote-anchor', 'post-footer', 'share-dialog', 'gh-post-upgrade-cta', 'kg-signup-card',
  'post-share', 'gh-comments', 'newsletter-signup', 'sidebar', 'widget-area', 'tags', 'post-tags', 'related-posts',
  'social-share', 'share-buttons', 'subscribe', 'subscription', 'paywall', 'cookie-banner', 'skip-link', 'screen-reader-text', 'sr-only',
]);
const FURNITURE_START = /^(share|sharing|subscribe|subscription|comment|comments|related|newsletter|signup|sign-up|sidebar|widget|advert|ads|promo|cookie|social)[-_]/i;

/** A tag that is furniture by its class or id, or that is hidden. */
function isFurniture(attrs: string): boolean {
  if (/\s(hidden|aria-hidden\s*=\s*["']?true)/i.test(attrs)) return true;
  if (/style\s*=\s*["'][^"']*display\s*:\s*none/i.test(attrs)) return true;
  const names = `${attributeOf(attrs, 'class') ?? ''} ${attributeOf(attrs, 'id') ?? ''}`.split(/\s+/).filter(Boolean);
  return names.some((name) => FURNITURE.has(name.toLowerCase()) || FURNITURE_START.test(name));
}

/** What a piece of text is, from the elements it is inside. */
type Role = 'pre' | 'blockquote' | 'ul' | 'ol' | 'li' | 'h';
const roleOf = (name: string): Role | null =>
  name === 'pre' ? 'pre' : name === 'blockquote' ? 'blockquote' : name === 'ul' ? 'ul' : name === 'ol' ? 'ol' : name === 'li' ? 'li' : /^h[1-6]$/.test(name) ? 'h' : null;

/** Lines a blog writes around its posts that are not the post. */
const CHROME = /^(share|share this( post)?|share on .{1,30}|subscribe( now)?|subscribed|like|comment|comments|restack|leave a comment|read more|continue reading|click to share.*|loading\.*|advertisement|sponsored|related|tweet|email|print|copy link|facebook|twitter|linkedin|reddit|whatsapp|newsletter|pay what you like|edit (this page )?on github|fork on .{1,30}|discuss on .{1,30}|view source|back to top|previous( post)?|next( post)?)\s*[.:!›»→←]*$/i;

/** A line that files the post rather than being part of it: its tags, its categories. */
const FILING = /^(tags|tagged|tagged with|filed under|posted in|categories|category|topics)\s*:/i;

/** A line that is only a date, or only who wrote it: a post's byline, said by the page around it. */
const isBylineLine = (text: string): boolean =>
  text.length <= 60 &&
  (/^(by|written by|posted by)\s+\S/i.test(text) ||
    (/\b(19|20)\d{2}\b/.test(text) && Number.isFinite(Date.parse(text.replace(/^(published|posted|updated)( on)?\s+/i, '').replace(/(\d)(st|nd|rd|th)\b/g, '$1')))));

/**
 * A post's markup as readable pieces of text. Never throws, and nothing of the
 * markup survives but its words and what kind they are.
 */
export function htmlToBlocks(html: string): PostBlock[] {
  const blocks: PostBlock[] = [];
  const stack: Role[] = [];
  let text = '';
  let leftOut: { name: string; depth: number } | null = null;

  const kind = (): PostBlockKind => {
    for (let at = stack.length - 1; at >= 0; at -= 1) {
      const role = stack[at];
      if (role === 'pre') return 'code';
      if (role === 'h') return 'heading';
      if (role === 'li') {
        for (let up = at - 1; up >= 0; up -= 1) if (stack[up] === 'ul' || stack[up] === 'ol') return stack[up] === 'ol' ? 'number' : 'bullet';
        return 'bullet';
      }
      if (role === 'blockquote') return 'quote';
    }
    return 'paragraph';
  };
  const flush = () => {
    if (!text) return;
    const of = kind();
    if (of === 'code') {
      const value = text.replace(new RegExp(BREAK, 'g'), '\n').replace(/^\n+|\s+$/g, '');
      if (value) blocks.push({ kind: of, text: value });
    } else {
      // Paragraphs a page wrote with a blank line between them, and no paragraph tags, are paragraphs all the same.
      for (const part of text.split(new RegExp(`${BREAK}\\s*${BREAK}+`))) {
        const value = tidyText(part);
        if (value) blocks.push({ kind: of, text: value });
      }
    }
    text = '';
  };

  for (const token of tokens(html)) {
    if (leftOut) {
      if (token.type === 'open' && token.name === leftOut.name && !token.closed && !VOID.has(token.name)) leftOut.depth += 1;
      if (token.type === 'close' && token.name === leftOut.name) {
        leftOut.depth -= 1;
        if (leftOut.depth === 0) leftOut = null;
      }
      continue;
    }
    if (token.type === 'text') {
      text += decodeEntities(token.text);
      continue;
    }
    if (token.type === 'open') {
      if (token.name === 'br') {
        text += BREAK;
        continue;
      }
      if (token.name === 'hr') {
        flush();
        continue;
      }
      if (VOID.has(token.name)) continue;
      if (LEFT_OUT.has(token.name) || isFurniture(token.attrs)) {
        if (!token.closed) leftOut = { name: token.name, depth: 1 };
        continue;
      }
      if (BLOCK.has(token.name)) flush();
      const role = roleOf(token.name);
      if (role && !token.closed) stack.push(role);
      continue;
    }
    if (BLOCK.has(token.name)) flush();
    const role = roleOf(token.name);
    if (role) {
      const at = stack.lastIndexOf(role);
      if (at >= 0) stack.length = at;
    }
  }
  flush();
  return blocks.filter((block) => !CHROME.test(block.text) && !FILING.test(block.text) && /[\p{L}\p{N}]/u.test(block.text));
}

/** Pieces of text kept within the limits a showcase holds; `cut` says the post ran on past them. */
export function withinLimits(blocks: readonly PostBlock[]): { body: PostBlock[]; cut: boolean } {
  const body: PostBlock[] = [];
  let total = 0;
  for (const block of blocks) {
    if (body.length >= SHOWCASE_LIMITS.postBlocks || total >= SHOWCASE_LIMITS.postText) return { body, cut: true };
    const room = Math.min(SHOWCASE_LIMITS.blockText, SHOWCASE_LIMITS.postText - total);
    const text = block.text.length > room ? `${block.text.slice(0, room - 1).trimEnd()}…` : block.text;
    body.push({ kind: block.kind, text });
    total += text.length;
    if (text !== block.text) return { body, cut: true };
  }
  return { body, cut: false };
}

const wordsIn = (blocks: readonly PostBlock[]): number => blocks.reduce((sum, block) => sum + countWords(block.text), 0);

/* ── A page's own facts ───────────────────────────────────────────────────── */

/** A web address from a page, made whole, that the server may go to; null otherwise. */
function addressFrom(raw: string | null | undefined, base: string): string | null {
  if (!raw) return null;
  try {
    const url = new URL(raw.trim(), base);
    url.hash = '';
    return (url.protocol === 'https:' || url.protocol === 'http:') && !refusedTarget(url.toString()) && url.toString().length <= SHOWCASE_LIMITS.url ? url.toString() : null;
  } catch {
    return null;
  }
}

const isoDate = (raw: string | null | undefined): string | null => {
  if (!raw) return null;
  const time = Date.parse(raw.trim());
  return Number.isFinite(time) && time > Date.UTC(1995, 0, 1) && time < Date.now() + 86_400_000 * 2 ? new Date(time).toISOString() : null;
};

/** What a page's `<meta>` tags say: `og:title`, `article:published_time`, and the rest. */
export function metaOf(html: string): Map<string, string> {
  const out = new Map<string, string>();
  for (const tag of html.match(/<meta\b[^>]*>/gi) ?? []) {
    const key = (attributeOf(tag, 'property') ?? attributeOf(tag, 'name') ?? attributeOf(tag, 'itemprop') ?? '').toLowerCase();
    const value = attributeOf(tag, 'content');
    if (key && value && !out.has(key)) out.set(key, value);
  }
  return out;
}

/** The objects in a page's JSON-LD, flattened out of any `@graph`. */
function linkedData(html: string): Record<string, unknown>[] {
  const out: Record<string, unknown>[] = [];
  const add = (value: unknown) => {
    if (Array.isArray(value)) value.forEach(add);
    else if (value && typeof value === 'object') {
      out.push(value as Record<string, unknown>);
      const graph = (value as Record<string, unknown>)['@graph'];
      if (Array.isArray(graph)) graph.forEach(add);
    }
  };
  for (const found of html.matchAll(/<script\b[^>]*type\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      add(JSON.parse(found[1]!.trim()));
    } catch {
      // A site's broken JSON-LD is no reason not to read its page.
    }
  }
  return out;
}

const ARTICLE_TYPES = /^(Article|BlogPosting|NewsArticle|TechArticle|Report|SocialMediaPosting|OpinionNewsArticle|AnalysisNewsArticle)$/;
const typesOf = (node: Record<string, unknown>): string[] => (Array.isArray(node['@type']) ? node['@type'] : [node['@type']]).filter((value): value is string => typeof value === 'string');
const stringOf = (value: unknown): string | null => (typeof value === 'string' && value.trim() ? value.trim() : null);

export function publisherLogo(html: string, base: string): string | null {
  for (const node of linkedData(html)) {
    const publisher = node['publisher'] ?? (/Organization|NewsMediaOrganization/i.test(typesOf(node).join(' ')) ? node : null);
    if (!publisher || typeof publisher !== 'object') continue;
    const logo = (publisher as Record<string, unknown>)['logo'];
    const image = logo && typeof logo === 'object' ? logo as Record<string, unknown> : null;
    const address = addressFrom(stringOf(logo) ?? stringOf(image?.['url']) ?? stringOf(image?.['contentUrl']), base);
    if (address) return address;
  }
  return null;
}

/* ── Finding the writing on a page ────────────────────────────────────────── */

/** The insides of the element whose open tag starts at `start`, to its matching close. */
function insideOf(html: string, start: number): string {
  const open = /^<([a-zA-Z][\w:-]*)[^>]*>/.exec(html.slice(start, start + 4000));
  if (!open) return '';
  const name = open[1]!.toLowerCase();
  const begin = start + open[0].length;
  const same = new RegExp(`<(/?)${name.replace(/[^\w:-]/g, '')}\\b[^>]*>`, 'gi');
  same.lastIndex = begin;
  let depth = 1;
  for (let found = same.exec(html); found; found = same.exec(html)) {
    if (found[1]) {
      depth -= 1;
      if (depth === 0) return html.slice(begin, found.index);
    } else if (!/\/\s*>$/.test(found[0])) depth += 1;
  }
  return html.slice(begin);
}

/** Where a blog keeps the writing of a post, by the class names its themes give it. Most specific first. */
const CONTENT_CLASSES = [
  'entry-content', 'post-content', 'article-content', 'article-body', 'post-body', 'available-content', 'markup', 'gh-content',
  'post-full-content', 'single-content', 'c-entry-content', 'article__body', 'article__content', 'post__content', 'blog-post-content',
  'rich-text', 'markdown-body', 'content-body', 'story-body', 'prose', 'entry', 'post',
];

/** Places on a page the writing may be, most specific first, each with its insides. */
function regionsOf(html: string): { where: string; inside: string }[] {
  const out: { where: string; inside: string }[] = [];
  const seen = new Set<number>();
  const add = (where: string, start: number) => {
    if (seen.has(start) || out.length > 24) return;
    seen.add(start);
    out.push({ where, inside: insideOf(html, start) });
  };
  for (const name of CONTENT_CLASSES) {
    const pattern = new RegExp(`<[a-zA-Z][\\w-]*\\b[^>]*\\bclass\\s*=\\s*["'][^"']*(?<![\\w-])${name}(?![\\w-])[^"']*["'][^>]*>`, 'gi');
    let count = 0;
    for (let found = pattern.exec(html); found && count < 3; found = pattern.exec(html), count += 1) add(`.${name}`, found.index);
  }
  for (const found of html.matchAll(/<[a-zA-Z][\w-]*\b[^>]*\bitemprop\s*=\s*["']articleBody["'][^>]*>/gi)) add('[itemprop=articleBody]', found.index!);
  for (const found of html.matchAll(/<article\b[^>]*>/gi)) add('article', found.index!);
  for (const found of html.matchAll(/<main\b[^>]*>/gi)) add('main', found.index!);
  const body = /<body\b[^>]*>/i.exec(html);
  add('body', body ? body.index : 0);
  return out;
}

/** How much of a piece of the page is writing: the words in its paragraphs, quotes, lists and code. */
const scoreOf = (blocks: readonly PostBlock[]): number =>
  blocks.reduce((sum, block) => sum + (block.kind === 'heading' ? 0 : block.text.length), 0);

export interface ReadPage {
  title: string | null;
  site: string | null;
  publishedAt: string | null;
  /** The address of the picture the page chose to be shown by. */
  cover: string | null;
  blocks: PostBlock[];
  /** The page says it is one article: a post, not a list of them. */
  article: boolean;
  /**
   * The writing was found in no place a theme names for it, only in the page
   * as a whole: it may carry the page's menus and sidebars with it.
   */
  loose: boolean;
  /** The page holds many posts: a blog's front page or a list of its posts. */
  listing: boolean;
  /** The feeds the page names, made whole. */
  feeds: string[];
}

/**
 * The writing on a post's page, and what the page says of it. The writing is
 * the part of the page with the most of it, preferring the place a blog's theme
 * names for it; where the page's own JSON-LD carries the article's text and
 * the markup gave much less, that is used instead.
 */
export function readArticle(html: string, base: string): ReadPage {
  const meta = metaOf(html);
  const nodes = linkedData(html);
  const article = nodes.find((node) => typesOf(node).some((type) => ARTICLE_TYPES.test(type)));
  // Scripts and styles out first: what is inside them can look like markup and miscount the rest.
  const page = html.replace(/<(script|style|noscript|template)\b[\s\S]*?<\/\1\s*>/gi, '');

  const regions = regionsOf(page).map((region) => ({ ...region, blocks: htmlToBlocks(region.inside) }));
  const best = Math.max(0, ...regions.map((region) => scoreOf(region.blocks)));
  // The most specific place that holds most of the writing: a theme's own content box over the page around it.
  const chosen = regions.find((region) => best > 0 && scoreOf(region.blocks) >= best * 0.8) ?? null;
  let blocks = chosen?.blocks ?? [];

  const told = stringOf(article?.['articleBody']);
  if (told && told.length > scoreOf(blocks) * 1.5) {
    blocks = told.split(/\n{1,}/).map((line) => line.trim()).filter(Boolean).map((line) => ({ kind: 'paragraph' as const, text: line }));
  }

  const heading = /<h1\b[^>]*>([\s\S]*?)<\/h1>/i.exec(page)?.[1];
  const titleTag = /<title\b[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1];
  const title =
    meta.get('og:title') ?? stringOf(article?.['headline']) ?? (heading ? tidyText(decodeEntities(heading.replace(/<[^>]*>/g, ' '))) : null) ?? (titleTag ? tidyText(decodeEntities(titleTag)) : null);
  const image = article?.['image'];
  const imageAddress = stringOf(image) ?? (Array.isArray(image) ? stringOf(image[0]) : null) ?? (image && typeof image === 'object' ? stringOf((image as Record<string, unknown>)['url']) : null);
  const timeTag = /<time\b[^>]*\bdatetime\s*=\s*["']([^"']+)["']/i.exec(page)?.[1];
  const ogType = meta.get('og:type')?.toLowerCase() ?? '';

  return {
    title: title ? title.slice(0, SHOWCASE_LIMITS.title) : null,
    site: (meta.get('og:site_name') ?? meta.get('application-name') ?? null)?.slice(0, SHOWCASE_LIMITS.site) ?? null,
    publishedAt: isoDate(meta.get('article:published_time') ?? stringOf(article?.['datePublished']) ?? timeTag ?? meta.get('date') ?? null),
    cover: addressFrom(meta.get('og:image') ?? meta.get('og:image:url') ?? meta.get('twitter:image') ?? imageAddress, base),
    blocks: dropTitle(blocks, [title, heading ? tidyText(decodeEntities(heading.replace(/<[^>]*>/g, ' '))) : null]),
    // Only what the page says of itself: a home page full of posts' openings is not one post.
    article: ogType === 'article' || !!article,
    loose: !chosen || chosen.where === 'body' || chosen.where === 'main',
    // A page of many posts, each in its own article: a blog's front page, not one post.
    listing: (page.match(/<article\b/gi)?.length ?? 0) >= 3,
    feeds: feedLinks(html, base),
  };
}

/**
 * The post's own title at the top of its text, and the date or byline under
 * it, are said once, by the page around them, not twice.
 */
function dropTitle(blocks: PostBlock[], titles: readonly (string | null | undefined)[]): PostBlock[] {
  const plain = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  const said = titles.filter((title): title is string => !!title).map(plain);
  let start = 0;
  // Within its first few lines: a heading that is its title, or a line that is only a date or a name.
  while (start < Math.min(blocks.length, 4)) {
    const block = blocks[start]!;
    const isTitle = said.some((title) => plain(block.text) === title || (title.startsWith(plain(block.text)) && plain(block.text).length > 12));
    if (!isTitle && !isBylineLine(block.text)) break;
    start += 1;
  }
  return blocks.slice(start);
}

/* ── A blog's feed ────────────────────────────────────────────────────────── */

/** The feeds a page names for readers' apps: its posts first, never its comments. */
export function feedLinks(html: string, base: string): string[] {
  const out: string[] = [];
  for (const tag of html.match(/<link\b[^>]*>/gi) ?? []) {
    const rel = (attributeOf(tag, 'rel') ?? '').toLowerCase();
    const type = (attributeOf(tag, 'type') ?? '').toLowerCase();
    if (!/\balternate\b/.test(rel) || !/^application\/(rss|atom)\+xml$/.test(type)) continue;
    const href = addressFrom(attributeOf(tag, 'href'), base);
    if (!href || /comments?\b/i.test(attributeOf(tag, 'title') ?? '') || /\/comments?\/?/i.test(href)) continue;
    if (!out.includes(href)) out.push(href);
  }
  return out;
}

/** The feed a few blogging platforms keep at an address of their own, where their pages may not name it. */
export function knownFeed(page: string): string | null {
  let url: URL;
  try {
    url = new URL(page);
  } catch {
    return null;
  }
  const host = url.hostname.toLowerCase();
  const parts = url.pathname.split('/').filter(Boolean);
  if ((host === 'medium.com' || host === 'www.medium.com') && parts[0]?.startsWith('@')) return `https://medium.com/feed/${parts[0]}`;
  if (host.endsWith('.substack.com')) return `https://${host}/feed`;
  return null;
}

/** One post in a feed. */
export interface FeedItem {
  url: string;
  title: string;
  publishedAt: string | null;
  /** Its markup, as the feed carries it: the whole post, or only its opening. */
  html: string;
  cover: string | null;
}

/** The text of a feed element: what its CDATA holds, or its escaped words read. */
function feedText(raw: string): string {
  const cdata = [...raw.matchAll(/<!\[CDATA\[([\s\S]*?)\]\]>/g)].map((found) => found[1]);
  return cdata.length > 0 ? cdata.join('') : decodeEntities(raw);
}

/** The first of these elements' insides in a piece of a feed, read; null where there is none. */
function firstOf(chunk: string, names: readonly string[]): string | null {
  for (const name of names) {
    const found = new RegExp(`<${name}\\b[^>]*>([\\s\\S]*?)</${name}>`, 'i').exec(chunk);
    if (found && found[1]!.trim()) return feedText(found[1]!);
  }
  return null;
}

/** Whether these bytes are a feed rather than a page. */
export function looksLikeFeed(type: string | null, text: string): boolean {
  if (type && /(rss|atom)\+xml|\/xml$/.test(type)) return true;
  return /^\s*(<\?xml[^>]*>\s*)?(<!--[\s\S]*?-->\s*)*<(rss|feed|rdf:RDF)\b/i.test(text.slice(0, 4000));
}

/** A blog's feed read: its name and its posts, newest first. Null when it is not a feed with posts. */
export function readFeed(xml: string, base: string): { title: string | null; items: FeedItem[] } | null {
  const atom = /<feed\b/i.test(xml.slice(0, 4000)) && !/<rss\b/i.test(xml.slice(0, 4000));
  const splitter = atom ? /<entry\b[^>]*>([\s\S]*?)<\/entry>/gi : /<item\b[^>]*>([\s\S]*?)<\/item>/gi;
  const firstItem = xml.search(atom ? /<entry\b/i : /<item\b/i);
  const head = firstItem >= 0 ? xml.slice(0, firstItem) : xml;
  const name = firstOf(head, ['title']);
  const items: FeedItem[] = [];
  for (const found of xml.matchAll(splitter)) {
    const chunk = found[1]!;
    const link = atom
      ? (() => {
          const links = chunk.match(/<link\b[^>]*>/gi) ?? [];
          const alternate = links.find((tag) => !attributeOf(tag, 'rel') || attributeOf(tag, 'rel') === 'alternate') ?? links[0];
          return alternate ? attributeOf(alternate, 'href') : null;
        })()
      : firstOf(chunk, ['link']) ?? (/<guid\b[^>]*isPermaLink\s*=\s*["']?true[^>]*>([\s\S]*?)<\/guid>/i.exec(chunk)?.[1] ?? null);
    const url = addressFrom(link ? tidyText(feedText(link)) : null, base);
    const rawTitle = firstOf(chunk, ['title']);
    const title = rawTitle ? tidyText(decodeEntities(rawTitle.replace(/<[^>]*>/g, ' '))) : null;
    if (!url || !title) continue;
    const html = firstOf(chunk, ['content:encoded', 'content', 'description', 'summary']) ?? '';
    const media =
      /<media:(?:content|thumbnail)\b[^>]*\burl\s*=\s*["']([^"']+)["']/i.exec(chunk)?.[1] ??
      /<enclosure\b[^>]*\btype\s*=\s*["']image\/[^"']*["'][^>]*>/i.exec(chunk)?.[0]?.match(/\burl\s*=\s*["']([^"']+)["']/i)?.[1] ??
      /<img\b[^>]*\bsrc\s*=\s*["']([^"']+)["']/i.exec(html)?.[1] ??
      null;
    items.push({
      url,
      title: title.slice(0, SHOWCASE_LIMITS.title),
      publishedAt: isoDate(firstOf(chunk, ['pubDate', 'published', 'dc:date', 'updated', 'a10:updated'])),
      html,
      cover: addressFrom(media ? decodeEntities(media) : null, base),
    });
  }
  if (items.length === 0) return null;
  items.sort((a, b) => (b.publishedAt ?? '').localeCompare(a.publishedAt ?? ''));
  return { title: name ? tidyText(name).slice(0, SHOWCASE_LIMITS.site) : null, items };
}

/* ── Reading a page or a feed's bytes as text ─────────────────────────────── */

/** The bytes of a page or a feed as text, in the encoding it says it is in. */
export function textOf(page: Fetched): string {
  const head = page.bytes.subarray(0, 2048).toString('latin1');
  const said =
    page.charset ??
    /<\?xml[^>]*\bencoding\s*=\s*["']([\w-]+)["']/i.exec(head)?.[1] ??
    /<meta\b[^>]*charset\s*=\s*["']?([\w-]+)/i.exec(head)?.[1] ??
    'utf-8';
  try {
    return new TextDecoder(said.toLowerCase()).decode(page.bytes);
  } catch {
    return page.bytes.toString('utf8');
  }
}

const isPage = (type: string | null) => type === null || type.includes('html') || type === 'text/plain';

/* ── What Admin is offered, and what is kept ──────────────────────────────── */

/** One post Admin may choose. */
export interface ListedPost {
  url: string;
  title: string;
  publishedAt: string | null;
  /** Its first words, to tell it apart by. */
  excerpt: string | null;
  /** The address of its picture, drawn through Proovd's own server. */
  cover: string | null;
}

/** A post read whole, for Admin to keep: its cover still an address, to be shrunk in their browser. */
export interface ReadPost {
  url: string;
  title: string;
  site: string | null;
  publishedAt: string | null;
  cover: string | null;
  body: PostBlock[];
  cut: boolean;
}

function excerptOf(blocks: readonly PostBlock[]): string | null {
  const first = blocks.find((block) => block.kind === 'paragraph' || block.kind === 'quote')?.text ?? blocks[0]?.text;
  if (!first) return null;
  const plain = first.replace(/\s+/g, ' ');
  return plain.length > 220 ? `${plain.slice(0, 219).trimEnd()}…` : plain;
}

/** A blog's posts, as they are offered to choose from. */
export function listPosts(items: readonly FeedItem[]): ListedPost[] {
  return items.slice(0, MOST_POSTS).map((item) => ({
    url: item.url,
    title: item.title,
    publishedAt: item.publishedAt,
    excerpt: excerptOf(htmlToBlocks(item.html)),
    cover: item.cover,
  }));
}

/** What Proovd can read of a blog from a page of it or from its feed: its name, its feed, and its latest posts. */
export async function lookupBlog(
  page: Fetched,
  web: WebGet = webGet,
): Promise<{ name: string | null; feed: string | null; posts: ListedPost[] }> {
  const text = textOf(page);
  if (looksLikeFeed(page.type, text)) {
    const feed = readFeed(text, page.url);
    return { name: feed?.title ?? null, feed: feed ? page.url : null, posts: feed ? listPosts(feed.items) : [] };
  }
  if (!isPage(page.type)) return { name: null, feed: null, posts: [] };
  const read = readArticle(text, page.url);
  const known = knownFeed(page.url);
  for (const address of [...read.feeds.slice(0, 2), ...(known && !read.feeds.includes(known) ? [known] : [])]) {
    const got = await web(address, { maxBytes: PAGE_MAX });
    const feed = got ? readFeed(textOf(got), got.url) : null;
    if (feed) return { name: feed.title ?? read.site, feed: got!.url, posts: listPosts(feed.items) };
  }
  // No feed: the page may itself be one post.
  if (read.article && read.title && wordsIn(read.blocks) >= 150) {
    return { name: read.site, feed: null, posts: [{ url: page.url, title: read.title, publishedAt: read.publishedAt, excerpt: excerptOf(read.blocks), cover: read.cover }] };
  }
  return { name: read.site, feed: null, posts: [] };
}

/** An address the same post is at, whatever tracking or slash it was given with. */
function samePost(a: string, b: string): boolean {
  const plain = (raw: string) => {
    try {
      const url = new URL(raw);
      url.hash = '';
      for (const key of [...url.searchParams.keys()]) if (/^(utm_|ref$|source$|r$|s$|fbclid$|gclid$|mc_)/i.test(key)) url.searchParams.delete(key);
      return `${url.hostname.replace(/^www\./, '')}${url.pathname.replace(/\/+$/, '')}${url.search}`.toLowerCase();
    } catch {
      return raw;
    }
  };
  return plain(a) === plain(b);
}

/**
 * One post, read whole: from its blog's feed where the feed carries all of it,
 * else from its own page, whichever holds more of the writing.
 */
export async function readPost(rawUrl: unknown, rawFeed: unknown, web: WebGet = webGet): Promise<{ ok: true; post: ReadPost } | BlogRefusal> {
  const typed = typeof rawUrl === 'string' ? rawUrl.trim() : '';
  const url = typed.length <= SHOWCASE_LIMITS.url ? addressFrom(typed, 'https://invalid.invalid/') : null;
  if (!url || !/^https?:\/\//i.test(typed)) {
    return refuse('invalid_value', 'That is not the address of a post on a public website.', 'Paste the whole address of the post, starting https://.');
  }
  const feedAddress = typeof rawFeed === 'string' && rawFeed.trim() ? addressFrom(rawFeed.trim(), 'https://invalid.invalid/') : null;

  const [page, feedPage] = await Promise.all([web(url, { maxBytes: PAGE_MAX }), feedAddress ? web(feedAddress, { maxBytes: PAGE_MAX }) : Promise.resolve(null)]);
  const read = page && isPage(page.type) ? readArticle(textOf(page), page.url) : null;
  const feed = feedPage ? readFeed(textOf(feedPage), feedPage.url) : null;
  const item = feed?.items.find((entry) => samePost(entry.url, url) || (page ? samePost(entry.url, page.url) : false)) ?? null;
  const fromFeed = item ? dropTitle(htmlToBlocks(item.html), [item.title, read?.title]) : [];
  const fromPage = read ? dropTitle(read.blocks, [item?.title]) : [];
  // The feed's own copy is the cleaner. It is taken where it is whole: where it holds most of what the page does,
  // or where the page's writing could only be found in the page as a whole, menus and all. A feed that gives only
  // a post's opening says so at its end.
  const feedWhole = wordsIn(fromFeed) >= LEAST_WORDS && !/(…|\[\s*(…|\.\.\.)\s*\]|read more|continue reading|read the full)\W*$/i.test(fromFeed.at(-1)?.text ?? '');
  const blocks = fromFeed.length > 0 && (scoreOf(fromFeed) >= scoreOf(fromPage) * 0.8 || (feedWhole && read?.loose !== false)) ? fromFeed : fromPage;
  const title = item?.title ?? read?.title ?? null;

  // A blog's front page is not one of its posts: its own address is for the link the rest is read from.
  const front = page ? /^\/?$/.test(new URL(page.url).pathname) : false;
  if (!item && read && (front || read.listing) && !read.article) {
    return refuse('not_a_post', 'That is the blog’s front page, not one of its posts.', 'Put it in the link at the top to choose from its posts, or paste the address of one post.');
  }

  if (!title || wordsIn(blocks) < LEAST_WORDS) {
    if (title && (item || read?.article)) {
      return { ok: true, post: { url: item?.url ?? page?.url ?? url, title: title.slice(0, SHOWCASE_LIMITS.title),
        site: read?.site ?? feed?.title ?? null, publishedAt: item?.publishedAt ?? read?.publishedAt ?? null,
        cover: read?.cover ?? item?.cover ?? null, body: [], cut: true } };
    }
    return refuse(
      'unreadable',
      page ? 'Proovd could not find the writing on that page.' : 'That page could not be read.',
      'Check it is the address of one post, or choose another.',
    );
  }
  const { body, cut } = withinLimits(blocks);
  return {
    ok: true,
    post: {
      url: item?.url ?? page?.url ?? url,
      title: title.slice(0, SHOWCASE_LIMITS.title),
      site: (read?.site ?? feed?.title ?? null)?.slice(0, SHOWCASE_LIMITS.site) ?? null,
      publishedAt: item?.publishedAt ?? read?.publishedAt ?? null,
      cover: read?.cover ?? item?.cover ?? null,
      body,
      cut,
    },
  };
}
