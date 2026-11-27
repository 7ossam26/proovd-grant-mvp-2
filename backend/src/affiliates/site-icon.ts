import { lookup } from 'node:dns/promises';
import { inspectMedia } from '../storage/media.js';
import { attributeOf, textOf } from './blog.js';
import { publicAddresses, refusedTarget, webGet, type Fetched, type WebGet } from './public-web.js';

export function iconData(file: Fetched | null): string | null {
  if (!file || !file.bytes.length) return null;
  const bytes = file.bytes;
  let mime: string | null = inspectMedia(bytes).detectedType;
  if (!mime?.startsWith('image/')) {
    if (bytes.length >= 22 && bytes.readUInt32LE(0) === 65536 && bytes.readUInt16LE(4) > 0) mime = 'image/x-icon';
    else if ((file.type === 'image/svg+xml' || /\.svg$/i.test(new URL(file.url).pathname)) &&
      /^\s*(?:<\?xml[^>]*>\s*)?(?:<!--[\s\S]*?-->\s*)*<svg[\s>]/i.test(bytes.toString('utf8', 0, 4096))) mime = 'image/svg+xml';
    else return null;
  }
  // Returned in JSON and drawn only as an image, including SVG favicons.
  return `data:${mime};base64,${bytes.toString('base64')}`;
}

async function isPublicSite(hostname: string): Promise<boolean> {
  const records = await lookup(hostname, { all: true }).catch(() => []);
  return publicAddresses(records).length > 0;
}

async function readIcon(url: string, web: WebGet, publicSite: typeof isPublicSite) {
  let publicResponse = false;
  const onAccessDenied = () => { publicResponse = true; };
  const page = await web(url, { maxBytes: 2_000_000, onAccessDenied });
  const base = page?.url ?? url;
  const icons = new Set<string>();
  if (page && (!page.type || page.type.includes('html'))) {
    const head = textOf(page).split(/<\/head\s*>/i, 1)[0] ?? '';
    const links = (head.match(/<link\b[^>]*>/gi) ?? []).map(tag => ({
      rel: (attributeOf(tag, 'rel') ?? '').toLowerCase().split(/\s+/), href: attributeOf(tag, 'href'),
    }));
    for (const rel of ['icon', 'apple-touch-icon', 'apple-touch-icon-precomposed']) {
      for (const entry of links) {
        if (!entry.href || !entry.rel.includes(rel) || icons.size >= 3) continue;
        try {
          const link = new URL(entry.href, base).href;
          if (!refusedTarget(link)) icons.add(link);
        } catch { /* An unusable declaration does not rule out another icon. */ }
      }
    }
  }
  icons.add(new URL('/favicon.ico', base).href);
  for (const link of icons) {
    const icon = iconData(await web(link, { maxBytes: 128_000, onAccessDenied }));
    if (icon) return icon;
  }
  // A public site can block both its page and its root icon. The directory only needs its hostname.
  const hostname = new URL(base).hostname;
  if (page || publicResponse || await publicSite(hostname)) {
    return iconData(await web(`https://www.google.com/s2/favicons?domain=${encodeURIComponent(hostname)}&sz=128`, { maxBytes: 128_000 }));
  }
  return null;
}

/** Coalesce concurrent preview requests and keep a bounded cache of hits and misses. */
export function siteIconReader(web: WebGet = webGet, publicSite = isPublicSite) {
  const cache = new Map<string, { until: number; icon: Promise<string | null> }>();
  return (raw: unknown): Promise<string | null> => {
    if (typeof raw !== 'string' || raw.length > 2000 || refusedTarget(raw)) return Promise.resolve(null);
    const url = new URL(raw);
    url.hash = '';
    const key = url.href;
    const hit = cache.get(key);
    if (hit && hit.until > Date.now()) return hit.icon;
    if (cache.size >= 128) cache.delete(cache.keys().next().value!);
    const entry = { until: Date.now() + 300_000, icon: readIcon(key, web, publicSite).catch(() => null) };
    cache.set(key, entry);
    void entry.icon.then(icon => { if (icon) entry.until = Date.now() + 86_400_000; });
    return entry.icon;
  };
}
