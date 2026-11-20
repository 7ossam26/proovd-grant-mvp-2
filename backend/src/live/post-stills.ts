/**
 * A post's still (2026-11-20): the picture its platform shows for it.
 *
 * The Founder's homepage draws each post Proovd has accepted, and the owner
 * asked for the post's own picture there: "it should show the posts thumbnail
 * from the video not the creators profile pic". Proovd holds a post as its
 * address and nothing else, so its still is read from the platform, with the
 * same reader the affiliate showcase uses for a pasted video (`resolveVideo`):
 * YouTube's is an address on its own picture host, TikTok's and Spotify's are
 * fetched and held as a small data URL, because their addresses are signed and
 * stop working after a while.
 *
 * ── Read once, and kept ──────────────────────────────────────────────────────
 * It is read when Admin accepts the post, and for a post accepted before this
 * existed, the next time its campaign's posts are listed. Either way it is
 * read apart from the request that asked: a platform that is slow or down
 * never holds up a decision or a page. One that could not be read is asked for
 * again after a while, not on every listing.
 *
 * ── Never part of the §17 record ────────────────────────────────────────────
 * The still is a picture for a dashboard. Nothing about a post's verification,
 * a link or any money reads it, and the submission's own facts (who, what
 * address, when) stay immutable by their trigger; these two columns are not
 * among them.
 */

import { and, eq, isNull, lt, or } from 'drizzle-orm';
import type { Database } from '../db/client.js';
import { creatorPostSubmissions } from '../db/schema/launch.js';
import { resolveVideo, type PublicFetch } from '../affiliates/showcase.js';

/**
 * How large a still Proovd holds may be, as a data URL: about 750 KB of picture. It is kept in its own column and
 * served as the picture it is, never sent inside a list, so it has more room than a showcase's (200 KB), which
 * TikTok's own covers are often a little over.
 */
export const POST_STILL_MAX = 1_000_000;
/** How long a post whose still could not be read waits before it is asked for again. */
export const POST_STILL_ASK_AGAIN_MS = 30 * 60_000;
/** As many posts as one listing sets off reading for. */
const MOST_AT_ONCE = 6;
/** The posts being read just now, so two listings a moment apart do not both ask the platform. */
const reading = new Set<string>();

/**
 * How stills are read: the platforms' stand-in where a caller has one (a
 * test), or the server's own fetch. Null, where a route is given it, means no
 * still is ever read there: the test harness, which must not reach the network.
 */
export type PostStills = { fetch?: PublicFetch | undefined } | null;

/** The still a post's platform gives for its address, or null where it gives none (or did not answer). */
export async function readPostStill(postUrl: string, fetcher?: PublicFetch): Promise<string | null> {
  const found = await resolveVideo(postUrl, fetcher, POST_STILL_MAX);
  return found.ok ? found.video.thumbnail : null;
}

/** Reads one post's still and keeps it. Says what it kept: the one already held, the one just read, or null. */
export async function keepPostStill(db: Database, submissionId: string, fetcher?: PublicFetch): Promise<string | null> {
  if (reading.has(submissionId)) return null;
  reading.add(submissionId);
  try {
    const [row] = await db
      .select({ postUrl: creatorPostSubmissions.postUrl, still: creatorPostSubmissions.still })
      .from(creatorPostSubmissions)
      .where(eq(creatorPostSubmissions.id, submissionId))
      .limit(1);
    if (!row) return null;
    if (row.still) return row.still;
    const still = await readPostStill(row.postUrl, fetcher);
    await db
      .update(creatorPostSubmissions)
      .set({ ...(still ? { still } : {}), stillCheckedAt: new Date() })
      .where(eq(creatorPostSubmissions.id, submissionId));
    return still;
  } finally {
    reading.delete(submissionId);
  }
}

/**
 * Reads the stills a campaign's accepted posts are still missing: ones never
 * asked for, and ones that could not be read long enough ago. Says how many it
 * kept.
 */
export async function keepMissingStills(db: Database, campaignId: string, fetcher?: PublicFetch, now: Date = new Date()): Promise<number> {
  const due = await db
    .select({ id: creatorPostSubmissions.id })
    .from(creatorPostSubmissions)
    .where(
      and(
        eq(creatorPostSubmissions.campaignId, campaignId),
        eq(creatorPostSubmissions.status, 'passed'),
        isNull(creatorPostSubmissions.still),
        or(isNull(creatorPostSubmissions.stillCheckedAt), lt(creatorPostSubmissions.stillCheckedAt, new Date(now.getTime() - POST_STILL_ASK_AGAIN_MS))),
      ),
    )
    .limit(MOST_AT_ONCE);
  let kept = 0;
  for (const row of due) {
    if (await keepPostStill(db, row.id, fetcher)) kept += 1;
  }
  return kept;
}

/** Where a Founder's page loads a post's still from: its platform's own address, or this campaign's route for one Proovd holds. */
export function postStillAddress(campaignId: string, submissionId: string, still: string | null | undefined): string | null {
  if (!still) return null;
  if (!still.startsWith('data:')) return still;
  return `/api/founder/campaigns/${encodeURIComponent(campaignId)}/home/posts/${encodeURIComponent(submissionId)}/still`;
}

const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const HELD = /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=]+)$/;

/** A still Proovd holds, as the picture it is: one of this campaign's posts', or null. */
export async function readKeptStill(db: Database, input: { campaignId: string; submissionId: string }): Promise<{ type: string; bytes: Buffer } | null> {
  if (!ID.test(input.submissionId)) return null;
  const [row] = await db
    .select({ still: creatorPostSubmissions.still })
    .from(creatorPostSubmissions)
    .where(and(eq(creatorPostSubmissions.id, input.submissionId), eq(creatorPostSubmissions.campaignId, input.campaignId)))
    .limit(1);
  const held = HELD.exec(row?.still ?? '');
  return held ? { type: held[1]!, bytes: Buffer.from(held[2]!, 'base64') } : null;
}
