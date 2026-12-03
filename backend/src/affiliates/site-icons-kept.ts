/**
 * The icons of an affiliate's links, kept with the affiliate (2026-12-03, migration 0124; the owner: "I want it to
 * get pulled once when the admin loads and adds this affiliate and for it to be saved with the affiliate").
 *
 * A link that draws its site's own icon was fetched from the site on every page a Founder opened. Now each link's
 * icon is fetched once (`keepSiteIcons`), made small, and kept on the affiliate's record; a link with no icon keeps
 * null, so it is not fetched again either. Pages draw what is kept (`readSiteIcons`).
 *
 * NOT YET WIRED IN: the routes and the Founder's matches do not call this yet.
 */
import sharp from 'sharp';
import { eq, inArray, sql } from 'drizzle-orm';
import type { Database } from '../db/client.js';
import { affiliateProspects } from '../db/schema/affiliates.js';
import { channelPlatformOf } from './showcase-shape.js';

/** Each link's address to its icon as a data URL, or null where its site has none. */
export type SiteIcons = Record<string, string | null>;

/** Links drawn with a mark of Proovd's own, never their site's icon (ChannelLogo). */
const OWN_MARKS = new Set(['instagram', 'tiktok', 'youtube', 'spotify', 'apple', 'podcast']);
/** How big a kept icon is drawn from: three times the largest it shows. */
const ICON_SIZE = 96;
/** An icon that cannot be made smaller (an SVG, an ICO) is kept as it is up to this many characters. */
const KEEP_AS_IS = 24_000;

/** Whether a link is drawn with its site's own icon, and so wants one kept. */
export function wantsSiteIcon(url: string | null | undefined): url is string {
  if (!url || !/^https?:\/\//i.test(url)) return false;
  const platform = channelPlatformOf(url);
  return !platform || !OWN_MARKS.has(platform);
}

/** A fetched icon made small enough to keep: a picture becomes a 96px WebP; an SVG or ICO stays as it is if small. */
export async function smallIcon(data: string | null): Promise<string | null> {
  const found = data ? /^data:(image\/[\w.+-]+);base64,(.+)$/.exec(data) : null;
  if (!found) return null;
  const [, type, base64] = found;
  if (type !== 'image/svg+xml' && type !== 'image/x-icon' && type !== 'image/vnd.microsoft.icon') {
    try {
      const out = await sharp(Buffer.from(base64!, 'base64'), { animated: false })
        .resize(ICON_SIZE, ICON_SIZE, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 }, withoutEnlargement: true })
        .webp({ quality: 90 })
        .toBuffer();
      return `data:image/webp;base64,${out.toString('base64')}`;
    } catch { /* A picture sharp cannot read is kept as it came, if it is small. */ }
  }
  return data!.length <= KEEP_AS_IS ? data : null;
}

/** What a stored column holds, read without trusting its shape. */
export function siteIconsOf(value: unknown): SiteIcons {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  const out: SiteIcons = {};
  for (const [url, icon] of Object.entries(value as Record<string, unknown>)) {
    if (icon === null) out[url] = null;
    else if (typeof icon === 'string' && icon.startsWith('data:image/')) out[url] = icon;
  }
  return out;
}

/** The kept icons of each affiliate; nobody with none is in the map. */
export async function readSiteIcons(db: Database, prospectIds: readonly string[]): Promise<Map<string, SiteIcons>> {
  const ids = [...new Set(prospectIds)];
  if (ids.length === 0) return new Map();
  const rows = await db.select({ id: affiliateProspects.id, siteIcons: affiliateProspects.siteIcons }).from(affiliateProspects)
    .where(inArray(affiliateProspects.id, ids));
  return new Map(rows.map((row) => [row.id, siteIconsOf(row.siteIcons)]));
}

/** Fetches the icons of the links that have none kept yet, keeps them, and returns all of them. */
export async function keepSiteIcons(db: Database, prospectId: string, links: readonly (string | null | undefined)[],
  readIcon: (url: string) => Promise<string | null>): Promise<SiteIcons> {
  const [row] = await db.select({ siteIcons: affiliateProspects.siteIcons }).from(affiliateProspects)
    .where(eq(affiliateProspects.id, prospectId)).limit(1);
  if (!row) return {};
  const kept = siteIconsOf(row.siteIcons);
  const missing = [...new Set(links.filter(wantsSiteIcon))].filter((url) => !(url in kept));
  if (missing.length === 0) return kept;
  const found: SiteIcons = Object.fromEntries(await Promise.all(missing.map(async (url) => [url, await smallIcon(await readIcon(url).catch(() => null))] as const)));
  // Added to what is there, so two saves at once keep both.
  await db.update(affiliateProspects)
    .set({ siteIcons: sql`coalesce(${affiliateProspects.siteIcons}, '{}'::jsonb) || ${JSON.stringify(found)}::jsonb` })
    .where(eq(affiliateProspects.id, prospectId));
  return { ...kept, ...found };
}
