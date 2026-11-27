import { parse, serializeOuter, type DefaultTreeAdapterTypes as DOM } from 'parse5';
import type { ListedPost } from './blog.js';
import { refusedTarget } from './public-web.js';
import { SHOWCASE_LIMITS } from './showcase-shape.js';

type Element = DOM.Element;
const attr = (el: Element, key: string) => el.attrs.find(a => a.name === key)?.value ?? '';
function* elements(parent: DOM.ParentNode): Generator<Element> {
  const stack = [...parent.childNodes].reverse();
  while (stack.length) {
    const node = stack.pop()!;
    if (!('tagName' in node) || ['script', 'style', 'template', 'noscript'].includes(node.tagName)) continue;
    yield node;
    for (let i = node.childNodes.length - 1; i >= 0; i--) stack.push(node.childNodes[i]!);
  }
}
function text(el: Element): string {
  const words: string[] = [];
  const stack = [...el.childNodes].reverse();
  while (stack.length) {
    const node = stack.pop()!;
    if ('value' in node) words.push(node.value);
    else if ('childNodes' in node && !['svg', 'script', 'style'].includes(node.nodeName)) {
      for (let i = node.childNodes.length - 1; i >= 0; i--) stack.push(node.childNodes[i]!);
    }
  }
  return words.join(' ').replace(/\s+/g, ' ').trim();
}
function parent(el: Element): Element | null {
  return el.parentNode && 'tagName' in el.parentNode ? el.parentNode : null;
}

// Next.js may send the publication dates to the client without rendering them on the cards.
function embeddedDates(html: string) {
  const dates = new Map<string, string>();
  const chunks: string[] = [];
  for (const part of html.matchAll(/self\.__next_f\.push\(\[1,("(?:[^"\\]|\\.)*")\]\)/g)) {
    try { chunks.push(JSON.parse(part[1]!)); } catch { /* Ignore incomplete script data. */ }
  }
  for (const record of chunks.join('').split('\n')) {
    const at = record.indexOf(':');
    if (at < 0 || !/publishDate|datePublished|publishedAt/.test(record)) continue;
    const stack: unknown[] = [];
    try { stack.push(JSON.parse(record.slice(at + 1))); } catch { continue; }
    while (stack.length) {
      const value = stack.pop();
      if (!value || typeof value !== 'object') continue;
      const obj = value as Record<string, unknown>;
      const date = obj['publishDate'] ?? obj['datePublished'] ?? obj['publishedAt'];
      if (typeof obj['slug'] === 'string' && typeof obj['title'] === 'string' &&
          typeof date === 'string' && Number.isFinite(Date.parse(date))) {
        dates.set(obj['slug'] + '\n' + obj['title'], new Date(date).toISOString());
      }
      for (const child of Object.values(obj)) if (child && typeof child === 'object') stack.push(child);
    }
  }
  return dates;
}

export function publicationListing(html: string, base: string) {
  const address = (value: string) => {
    if (!value) return null;
    try {
      const url = new URL(value, base);
      url.hash = '';
      return !refusedTarget(url.href) && url.href.length <= SHOWCASE_LIMITS.url ? url.href : null;
    } catch { return null; }
  };
  const posts = new Map<string, ListedPost>();
  let logo: string | null = null;
  const home = new URL(base);
  for (const el of elements(parse(html))) {
    if (el.tagName !== 'a') continue;
    const url = address(attr(el, 'href'));
    if (!url) continue;
    const dest = new URL(url);
    const domain = (u: URL) => u.hostname.replace(/^www\./, '');
    if (domain(dest) !== domain(home) && !domain(dest).endsWith('.' + domain(home))) continue;
    const inside = [...elements(el)];
    const img = inside.find(n => n.tagName === 'img');
    if (dest.pathname === '/') {
      if (!logo && (img || inside.some(n => n.tagName === 'svg')) &&
          (/home|logo/i.test(attr(el,'aria-label') + ' ' + (img ? attr(img,'alt') : '')) || parent(el)?.tagName === 'header' || headerLink(el))) {
        logo = img ? address(attr(img,'data-src') || attr(img,'src')) : null;
        const svg = inside.find(n => n.tagName === 'svg');
        if (!logo && svg) {
          const markup = serializeOuter(svg).replace(/^<svg(?![^>]*\sxmlns=)/, '<svg xmlns="http://www.w3.org/2000/svg"');
          if (Buffer.byteLength(markup) < 100_000) logo = 'data:image/svg+xml;base64,' + Buffer.from(markup).toString('base64');
        }
      }
      continue;
    }
    if (posts.size >= 20 || posts.has(url) || url === base || headerLink(el) ||
        /^\/(tools|courses|products|pricing|careers|authors|tags|categories)(\/|$)/i.test(dest.pathname)) continue;
    const heading = inside.find(n => /^h[1-6]$/.test(n.tagName));
    const outer = parent(el);
    const wrapsTitle = outer && /^h[1-6]$/.test(outer.tagName);
    const articlePath = /\/(articles?|posts?|p|news|blog|newsletter[s]?|issues?|\d{4})\/[^/]+/i.test(dest.pathname);
    if (!heading && !wrapsTitle && !articlePath) continue;
    const title = (heading ? text(heading) : attr(el,'title') || text(el) || (img ? attr(img,'alt') : '')).trim();
    if (!title || /^(read more|continue reading|view all|learn more)\b/i.test(title)) continue;
    let context = inside;
    // Adjacent cover, headline and date can be separate elements in one card.
    let container = outer;
    for (let depth = 0; container && depth < 3 && !['body','main','section','ul'].includes(container.tagName); depth++, container = parent(container)) {
      const children = [...elements(container)];
      if (children.filter(n => /^h[1-6]$/.test(n.tagName)).length > 1 ||
          children.some(n => n.tagName === 'a' && address(attr(n,'href')) !== url && /\/(articles?|p|posts?)\//.test(attr(n,'href')))) break;
      context = children;
    }
    const image = img ?? context.find(n => n.tagName === 'img');
    const time = context.find(n => n.tagName === 'time');
    const rawDate = time ? attr(time,'datetime') || text(time) : context.filter(n => n.childNodes.length === 1)
      .map(text).find(s => /^(?:[A-Za-z]{3,9} \d{1,2}, \d{4}|\d{4}-\d{2}-\d{2})$/.test(s));
    const date = rawDate ? Date.parse(rawDate) : NaN;
    posts.set(url, {url, title: title.slice(0, SHOWCASE_LIMITS.title), publishedAt: Number.isFinite(date) ? new Date(date).toISOString() : null,
      cover: image ? address(attr(image,'data-src') || attr(image,'src') || attr(image,'srcset').split(/\s+/)[0] || '') : null, excerpt: null});
  }
  if ([...posts.values()].some(p => !p.publishedAt)) {
    const dates = embeddedDates(html);
    for (const post of posts.values()) {
      const slug = new URL(post.url).pathname.split('/').filter(Boolean).at(-1);
      post.publishedAt ??= dates.get(slug + '\n' + post.title) ?? null;
    }
  }
  return { posts: [...posts.values()], logo };
}
function headerLink(el: Element): boolean {
  for (let at = parent(el); at; at = parent(at)) if (['header','nav','footer'].includes(at.tagName)) return true;
  return false;
}
