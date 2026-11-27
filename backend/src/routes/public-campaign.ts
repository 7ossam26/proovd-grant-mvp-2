import { createHash } from 'node:crypto';
import { readOptimizedAsset } from '../storage/image-optimization.js';
/**
 * The public campaign data endpoint — Spec §18, §33.6 (Phase 14b).
 *
 * `GET /api/campaign/:campaignId` returns the Backer-facing view the frontend
 * `CampaignPage` renders, plus the attribution the visitor's cookie resolves to
 * ("You came through [handle]", §18) and the ended state. Public and
 * session-less: a campaign page is read by anyone with the link.
 *
 * ── The winner cookie is read here, server-side ─────────────────────────────
 * The per-campaign attribution cookie is HttpOnly, so only the server reads it.
 * A direct return to this endpoint with a valid cookie resolves the same winner
 * it did before (§33.6.1's "direct return preserves") — this route never writes
 * a cookie, so nothing it does can replace one. Only `/c/:code` sets the winner.
 *
 * ── The designed page, and its files (2026-11-20) ───────────────────────────
 * `GET /api/campaign/:campaignId/page-content` returns the designed campaign
 * page's content — the page the Founder sees in Manage Shop and Admin approves
 * — for the same campaigns the route above serves, and
 * `GET /api/campaign/:campaignId/page-files/:assetId` serves the uploads that
 * content points at and nothing else (`campaign/public-page-content.ts`). Every
 * refusal on the three routes is the same 404, so an id that is unknown, not
 * public yet, or simply not this page's file cannot be told apart.
 */

import { Router, type Response } from 'express';
import type { Database } from '../db/client.js';
import { buildPublicCampaign } from '../campaign/public-page.js';
import { findPublicPageFile, readPublicPageContent } from '../campaign/public-page-content.js';
import { listPublicUpdates, serializeUpdate } from '../campaign/updates.js';
import { resolveAttribution } from '../attribution/service.js';
import { attributionCookieName, verifyAttribution, parseCookieHeader } from '../attribution/cookies.js';
import { ObjectNotStored, type ObjectStorage } from '../storage/object-storage.js';

export interface PublicCampaignRouterDeps {
  db: Database;
  /** Verifies the winner cookie's signature. `BETTER_AUTH_SECRET`. */
  secret: string;
  /** Where the page's uploads are read from: the storage the Founder's own view of them uses. */
  storage: ObjectStorage;
}

/** A real id, so a mistyped one never reaches a uuid column and fails differently from an unknown one. */
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * How long a browser or a cache in front of the app may keep a page file. A
 * file's bytes never change (its storage key is fixed), but whether the page
 * still uses it can, so this is an hour rather than for good, and after it a
 * copy is checked against the file's checksum instead of sent again.
 */
const PAGE_FILE_MAX_AGE_SECONDS = 3600;

const notFound = (res: Response): void => {
  res.status(404).json({ error: 'not_found' });
};

export function createPublicCampaignRouter(deps: PublicCampaignRouterDeps): Router {
  const router = Router();
  const { db, secret, storage } = deps;

  router.get('/api/campaign/:campaignId', async (req, res) => {
    const campaignId = req.params.campaignId;
    // A non-UUID id is a mistyped or hostile path — the same 404 as a real id
    // that has no public page, so nothing distinguishes them.
    if (!/^[0-9a-fA-F-]{36}$/.test(campaignId)) {
      res.status(404).json({ error: 'not_found' });
      return;
    }

    const result = await buildPublicCampaign(db, campaignId);
    if (!result) {
      res.status(404).json({ error: 'not_found' });
      return;
    }

    // Resolve the "You came through [handle]" attribution from the cookie, if any.
    let attribution: { handle: string | null; status: string } | null = null;
    const cookies = parseCookieHeader(req.headers.cookie);
    const payload = verifyAttribution(cookies[attributionCookieName(campaignId)], secret);
    if (payload) {
      const resolved = await resolveAttribution(db, {
        campaignId,
        trackingLinkId: payload.l,
      });
      if (resolved) attribution = { handle: resolved.handle, status: resolved.status };
    }

    // §18 item 12: the public updates (general + milestone; never Backer-only).
    const updates = await listPublicUpdates(db, campaignId);

    res.json({
      campaign: result.campaign,
      ended: result.ended,
      indexable: result.indexable,
      attribution,
      updates: updates.map(serializeUpdate),
    });
  });

  /**
   * The designed page's content, as saved: what Admin approved, the same for
   * every visitor. Always checked with the server before a kept copy is used,
   * so a change Admin saves shows on the next visit.
   */
  router.get('/api/campaign/:campaignId/page-content', async (req, res) => {
    const campaignId = req.params.campaignId;
    const content = UUID.test(campaignId) ? await readPublicPageContent(db, campaignId) : null;
    if (!content) {
      notFound(res);
      return;
    }
    res.setHeader('Cache-Control', 'no-cache');
    res.json({ content });
  });

  /**
   * One of the page's files: a product visual, the logo or the interview's
   * recording. Read from storage and sent as the Founder's own view of an
   * upload is (`routes/founder.ts`, `…/uploads/:assetId/view`): the stored
   * content type, never sniffed, and nothing in the file may run. The whole
   * file is sent each time; storage reads have no byte ranges to pass on.
   */
  router.get('/api/campaign/:campaignId/page-files/:assetId', async (req, res) => {
    const { campaignId, assetId } = req.params;
    const file =
      UUID.test(campaignId) && UUID.test(assetId) ? await findPublicPageFile(db, campaignId, assetId) : null;
    if (!file) {
      notFound(res);
      return;
    }

    res.setHeader('Cache-Control', `public, max-age=${PAGE_FILE_MAX_AGE_SECONDS}`);
    try {
      const object = await readOptimizedAsset(db, storage, assetId, file.storageKey);
      res.setHeader('ETag', '"' + createHash('sha256').update(object.body).digest('hex') + '"');
      if (req.fresh) { res.status(304).end(); return; }
      res.setHeader('Content-Type', object.contentType);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
      res.send(object.body);
    } catch (error) {
      res.removeHeader('Cache-Control');
      res.removeHeader('ETag');
      // A record with no stored file behind it is, to a backer, no file.
      if (error instanceof ObjectNotStored) {
        notFound(res);
        return;
      }
      res.status(503).json({ error: 'unavailable' });
    }
  });

  return router;
}
