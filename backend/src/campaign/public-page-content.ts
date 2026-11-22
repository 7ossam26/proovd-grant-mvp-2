/**
 * The designed campaign page, for a backer (2026-11-20).
 *
 * The page a backer opens is the one the Founder sees in Manage Shop and Admin
 * approves, so its content comes from the same read (`readCampaignPageContent`)
 * — the saved campaign, with nothing from anybody's browser. It is given for
 * exactly the campaigns that have a public page (`hasPublicPage`, the gate the
 * public campaign endpoint applies) and for no others.
 *
 * A backer has no session, so the page's files have no owner to check. Each one
 * is addressed through a public route scoped to the campaign, and that route
 * serves a file only when this campaign's own page content points at it: an
 * upload the page does not use, a removed or unapproved file, an older logo or
 * recording, and any file of another campaign all answer as a file that does
 * not exist, so nothing can be read by guessing an id.
 */

import { and, eq, isNull } from 'drizzle-orm';
import type { Database } from '../db/client.js';
import { campaignAssets } from '../db/schema/workspace.js';
import { readCampaignPageContent, type CampaignPageContent } from './page-content.js';
import { hasPublicPage } from './public-page.js';

/** Where a backer's browser loads one of the page's files from. */
export function publicPageFilePath(campaignId: string, assetId: string): string {
  return `/api/campaign/${encodeURIComponent(campaignId)}/page-files/${encodeURIComponent(assetId)}`;
}

/**
 * The page's content as a backer is given it, or null when the campaign has no
 * public page.
 *
 * The Founder's social profiles are left out: the page draws none of them, and
 * an address anyone can read should hand out no more than the page shows.
 */
export async function readPublicPageContent(
  db: Database,
  campaignId: string,
): Promise<CampaignPageContent | null> {
  if (!(await hasPublicPage(db, campaignId))) return null;
  const content = await readCampaignPageContent(db, campaignId, (assetId) =>
    publicPageFilePath(campaignId, assetId),
  );
  return content ? { ...content, socials: [] } : null;
}

/** Every upload a page's content points at, when each is addressed by its bare id. */
export function pageFileIds(content: CampaignPageContent): Set<string> {
  const ids = new Set<string>(content.visuals.map((visual) => visual.src));
  if (content.workflowShot) ids.add(content.workflowShot.src);
  if (content.logo) ids.add(content.logo.src);
  if (content.interview.audio) ids.add(content.interview.audio.src);
  return ids;
}

export interface PublicPageFile {
  storageKey: string;
  contentType: string;
  /** The stored file's SHA-256, when it was recorded: what a browser's copy is checked against. */
  checksumSha256: string | null;
}

/**
 * One of the page's files, or null for anything a backer may not read.
 *
 * The content is built again with each upload addressed by its bare id, so the
 * list of files comes from the page's own mapping (which uploads are approved,
 * which logo and recording are the latest) and cannot drift from what the page
 * shows.
 */
export async function findPublicPageFile(
  db: Database,
  campaignId: string,
  assetId: string,
): Promise<PublicPageFile | null> {
  if (!(await hasPublicPage(db, campaignId))) return null;
  const content = await readCampaignPageContent(db, campaignId, (id) => id);
  if (!content || !pageFileIds(content).has(assetId)) return null;

  const [asset] = await db
    .select({
      storageKey: campaignAssets.storageKey,
      contentType: campaignAssets.contentType,
      checksumSha256: campaignAssets.checksumSha256,
    })
    .from(campaignAssets)
    .where(
      and(
        eq(campaignAssets.id, assetId),
        eq(campaignAssets.campaignId, campaignId),
        eq(campaignAssets.state, 'stored'),
        isNull(campaignAssets.removedAt),
      ),
    )
    .limit(1);
  return asset ?? null;
}
