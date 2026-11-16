/**
 * Matches (2026-11-16) — the affiliates Admin sets for a Founder, and what
 * each side says. One router for all three sides, because they read and write
 * the same few records (`affiliates/matches.ts`):
 *
 *  · Admin   sets and removes a Founder's affiliates (Application review),
 *            adds an affiliate to the list, and makes an invitation link.
 *  · Founder sees their matches and accepts or passes on each.
 *  · The affiliate sees every Founder pitch they are set for, answers it, and
 *            ends a partnership they had accepted.
 *
 * ── Guards ──────────────────────────────────────────────────────────────────
 * Admin reads sit behind `requireAdmin`; every Admin write is also FRESH, the
 * panel's own posture. The Founder's routes check the campaign is theirs in
 * the query (§11). The affiliate's carry no id that could be somebody else's:
 * a match is found through the session's own prospect, and an association id
 * in the path is checked against it. They are mounted under `/api/creator`,
 * so the policy-reacceptance and standing gates in front of that prefix apply.
 */

import { Router, type Request, type RequestHandler, type Response } from 'express';
import express from 'express';
import { and, eq } from 'drizzle-orm';
import type { Database } from '../db/client.js';
import type { Auth } from '../auth/auth.js';
import type { TokenService } from '../auth/token-service.js';
import { requireAdmin, requireFreshSession, requireRole } from '../auth/guards.js';
import { readAdminReauthWindowSeconds } from '../settings/service.js';
import type { ObjectStorage } from '../storage/object-storage.js';
import { campaigns } from '../db/schema/domain.js';
import { founderClaimProfiles } from '../db/schema/vetting.js';
import type { PanelActor } from '../founders/panel/service.js';
import type { Notifier } from '../notifications/send.js';
import type { LaunchNotificationContext } from '../launch/notifications.js';
import { notifyPostVerificationDue } from '../notifications/internal-queue.js';
import {
  affiliateAsset,
  createAffiliate,
  endAffiliateMatch,
  issueInvitationLink,
  listAffiliateDirectory,
  listCampaignMatches,
  listFounderMatches,
  readAffiliateMatches,
  readAffiliateRecord,
  recordAffiliateDecision,
  recordFounderDecision,
  removeCampaignMatch,
  setAffiliatePhoto,
  setCampaignMatch,
  submitMatchPost,
  type MatchRefusal,
} from '../affiliates/matches.js';

export interface MatchesRouterDeps {
  db: Database;
  auth: Auth;
  tokens: TokenService;
  storage: ObjectStorage;
  /** Where invitation and tracking links point. */
  appBaseUrl: string;
  /** §27.6: a post handed in tells Admin, as the launched Creator's do. Absent → it is still in the Admin panel. */
  notifier?: Notifier | undefined;
  context?: LaunchNotificationContext | undefined;
  internalRecipient?: string | undefined;
}

function whoOf(req: Request): PanelActor {
  const session = req.authSession;
  return {
    actor: `user:${req.authUser?.id ?? 'unknown'}`,
    mfaContext: 'password_session_admin_role_verified',
    reauthContext: session ? `session_established_at=${session.createdAt.toISOString()}` : 'session_unavailable',
  };
}

/** §27.1's shape, so each client can say what happened in the surface that asked. */
function sendRefusal(res: Response, refusal: MatchRefusal, title = 'That could not be saved'): void {
  const status =
    refusal.code === 'not_found' ? 404 : refusal.code === 'invalid_value' || refusal.code === 'out_of_range' ? 400 : 422;
  res.status(status).json({ error: refusal.code, title, whatHappened: refusal.message, next: refusal.next });
}

const param = (req: Request, name: string): string => String(req.params[name] ?? '');
const bodyOf = (req: Request): Record<string, unknown> =>
  req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? (req.body as Record<string, unknown>) : {};

export function createMatchesRouter({ db, auth, tokens, storage, appBaseUrl, notifier, context, internalRecipient }: MatchesRouterDeps): Router {
  const router = Router();
  const admin = requireAdmin(auth);
  const fresh = requireFreshSession(auth, () => readAdminReauthWindowSeconds(db));
  const founder = requireRole(auth, 'founder');
  const affiliate = requireRole(auth, 'affiliate');
  const json: RequestHandler = express.json({ limit: '32kb' });
  /** A profile picture: a data URL under 200 KB, and the JSON around it. */
  const photoJson: RequestHandler = express.json({ limit: '320kb' });

  /* ══ Admin ═══════════════════════════════════════════════════════════════ */

  const ADMIN_MATCHES = '/api/admin/campaigns/:campaignId/matches';

  async function sendCampaignMatches(res: Response, campaignId: string, status = 200): Promise<void> {
    const view = await listCampaignMatches(db, campaignId);
    if (!view) {
      sendRefusal(res, { ok: false, code: 'not_found', message: 'There is no campaign at that address.', next: 'Go back to the Founder record.' });
      return;
    }
    res.status(status).json(view);
  }

  /** The affiliates set for this Founder, and everyone else on the list who could be. */
  router.get(ADMIN_MATCHES, admin, async (req, res) => {
    await sendCampaignMatches(res, param(req, 'campaignId'));
  });

  /** Sets an affiliate for this Founder at a percentage, or changes the percentage. */
  router.post(ADMIN_MATCHES, admin, fresh, json, async (req, res) => {
    const body = bodyOf(req);
    const campaignId = param(req, 'campaignId');
    const result = await setCampaignMatch(db, whoOf(req), {
      campaignId,
      prospectId: typeof body['prospectId'] === 'string' ? body['prospectId'] : '',
      percent: body['percent'],
    });
    if (!result.ok) {
      sendRefusal(res, result);
      return;
    }
    await sendCampaignMatches(res, campaignId, 201);
  });

  router.delete(`${ADMIN_MATCHES}/:associationId`, admin, fresh, json, async (req, res) => {
    const campaignId = param(req, 'campaignId');
    const result = await removeCampaignMatch(db, whoOf(req), { campaignId, associationId: param(req, 'associationId') });
    if (!result.ok) {
      sendRefusal(res, result);
      return;
    }
    await sendCampaignMatches(res, campaignId);
  });

  /** A new affiliate on Proovd's list, with no campaign yet. The directory itself is `GET /api/admin/creators`. */
  router.post('/api/admin/creators', admin, fresh, json, async (req, res) => {
    const result = await createAffiliate(db, whoOf(req), bodyOf(req));
    if (!result.ok) {
      sendRefusal(res, result, 'The affiliate was not added');
      return;
    }
    res.status(201).json({ prospectId: result.prospectId });
  });

  /**
   * The Affiliates tab's list: every person, across every campaign.
   *
   * Its own address. A sibling of `/api/admin/creators/:prospectId` would be
   * read as an id, and `/api/admin/affiliates` is `admin-affiliates.ts`'s list
   * of ONE campaign's relationships, which refuses a request with no campaign.
   */
  router.get('/api/admin/affiliate-directory', admin, async (_req, res) => {
    res.setHeader('Cache-Control', 'private, no-store');
    res.json({ affiliates: await listAffiliateDirectory(db) });
  });

  /** One affiliate for the Affiliates tab: every Founder they are set for, and who they could be. */
  router.get('/api/admin/creators/:prospectId/matches', admin, async (req, res) => {
    const record = await readAffiliateRecord(db, param(req, 'prospectId'));
    if (!record) {
      sendRefusal(
        res,
        { ok: false, code: 'not_found', message: 'There is no affiliate at that address.', next: 'Go back to the Affiliates list.' },
        'Affiliate not found',
      );
      return;
    }
    res.setHeader('Cache-Control', 'private, no-store');
    res.json(record);
  });

  /** A live invitation link to pass on by hand. Issuing one replaces any earlier link. */
  /** The affiliate's profile picture: a small data URL, or null to take it off. */
  router.put('/api/admin/creators/:prospectId/photo', admin, fresh, photoJson, async (req, res) => {
    const result = await setAffiliatePhoto(db, whoOf(req), { prospectId: param(req, 'prospectId'), photo: bodyOf(req)['photo'] });
    if (!result.ok) {
      sendRefusal(res, result, 'The picture was not saved');
      return;
    }
    res.json({ photo: result.photo });
  });

  router.post('/api/admin/creators/:prospectId/invitation-link', admin, fresh, json, async (req, res) => {
    const result = await issueInvitationLink(db, tokens, whoOf(req), { prospectId: param(req, 'prospectId'), appBaseUrl });
    if (!result.ok) {
      sendRefusal(res, result, 'No invitation link was made');
      return;
    }
    res.status(201).json({ url: result.url, expiresAt: result.expiresAt, associationId: result.associationId });
  });

  /* ══ The Founder ═════════════════════════════════════════════════════════ */

  /** The caller's own campaign, or false — §11's boundary, in the query. */
  async function ownsCampaign(campaignId: string, founderUserId: string): Promise<boolean> {
    if (!/^[0-9a-f-]{36}$/i.test(campaignId) || !founderUserId) return false;
    const [row] = await db
      .select({ id: campaigns.id })
      .from(campaigns)
      .innerJoin(founderClaimProfiles, eq(founderClaimProfiles.campaignId, campaigns.id))
      .where(and(eq(campaigns.id, campaignId), eq(founderClaimProfiles.claimedUserId, founderUserId)))
      .limit(1);
    return Boolean(row);
  }
  const notYours = (res: Response) =>
    res.status(404).json({
      error: 'not_found',
      title: 'Not found',
      whatHappened: 'We could not find that campaign on your account.',
      next: 'Go back to your dashboard.',
    });

  router.get('/api/founder/campaigns/:campaignId/matches', founder, async (req, res) => {
    const campaignId = param(req, 'campaignId');
    if (!(await ownsCampaign(campaignId, req.authUser?.id ?? ''))) {
      notYours(res);
      return;
    }
    res.setHeader('Cache-Control', 'private, no-store');
    res.json({ matches: await listFounderMatches(db, campaignId) });
  });

  router.post('/api/founder/campaigns/:campaignId/matches/:associationId/decision', founder, json, async (req, res) => {
    const campaignId = param(req, 'campaignId');
    if (!(await ownsCampaign(campaignId, req.authUser?.id ?? ''))) {
      notYours(res);
      return;
    }
    const result = await recordFounderDecision(db, {
      campaignId,
      associationId: param(req, 'associationId'),
      decision: bodyOf(req)['decision'],
    });
    if (!result.ok) {
      sendRefusal(res, result, 'Your answer was not saved');
      return;
    }
    res.json({ match: result.match });
  });

  /* ══ The affiliate ═══════════════════════════════════════════════════════ */

  const assetUrl = (associationId: string, assetId: string) =>
    `/api/creator/matches/${encodeURIComponent(associationId)}/assets/${encodeURIComponent(assetId)}`;

  /** Who they are and every Founder pitch they are set for: what the flow and the homepage draw. */
  router.get('/api/creator/matches', affiliate, async (req, res) => {
    const view = await readAffiliateMatches(db, req.authUser?.id ?? '', { appBaseUrl, assetUrl });
    res.setHeader('Cache-Control', 'private, no-store');
    if (!view) {
      res.status(404).json({
        error: 'not_found',
        title: 'No affiliate record',
        whatHappened: 'This account is not linked to an affiliate record.',
        next: 'Contact support and a person will check.',
      });
      return;
    }
    res.json(view);
  });

  router.post('/api/creator/matches/:associationId/decision', affiliate, json, async (req, res) => {
    const result = await recordAffiliateDecision(db, {
      userId: req.authUser?.id ?? '',
      associationId: param(req, 'associationId'),
      decision: bodyOf(req)['decision'],
    });
    if (!result.ok) {
      sendRefusal(res, result, 'Your answer was not saved');
      return;
    }
    res.json({ state: result.state });
  });

  /** A post the affiliate made for a partnership: recorded for Admin to see and check (§17). */
  router.post('/api/creator/matches/:associationId/posts', affiliate, json, async (req, res) => {
    const body = bodyOf(req);
    const result = await submitMatchPost(db, {
      userId: req.authUser?.id ?? '',
      associationId: param(req, 'associationId'),
      url: body['url'],
      channel: body['channel'],
    });
    if (!result.ok) {
      sendRefusal(res, result, 'Your post was not handed in');
      return;
    }
    if (!result.alreadyHandedIn) {
      // §27.6: tells Admin the post is there to see; deduped on the submission.
      await notifyPostVerificationDue(
        { db, ...(notifier ? { notifier } : {}), ...(context ? { context } : {}), ...(internalRecipient ? { internalRecipient } : {}) },
        {
          submissionId: result.post.id,
          associationId: param(req, 'associationId'),
          campaignId: result.campaignId,
          postUrl: result.post.url,
          channel: result.post.channel,
          resubmission: false,
        },
      );
    }
    res.status(result.alreadyHandedIn ? 200 : 201).json({ post: result.post });
  });

  router.post('/api/creator/matches/:associationId/end', affiliate, json, async (req, res) => {
    const result = await endAffiliateMatch(db, { userId: req.authUser?.id ?? '', associationId: param(req, 'associationId') });
    if (!result.ok) {
      sendRefusal(res, result, 'The partnership was not ended');
      return;
    }
    res.json({ ended: true });
  });

  /** A campaign visual or logo in a pitch — only for a campaign this affiliate is set for. */
  router.get('/api/creator/matches/:associationId/assets/:assetId', affiliate, async (req, res) => {
    const asset = await affiliateAsset(db, {
      userId: req.authUser?.id ?? '',
      associationId: param(req, 'associationId'),
      assetId: param(req, 'assetId'),
    });
    if (!asset) {
      res.status(404).json({ error: 'not_found' });
      return;
    }
    try {
      const object = await storage.getObject(asset.storageKey);
      res.setHeader('Content-Type', asset.contentType);
      res.setHeader('Cache-Control', 'private, no-store');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
      res.send(object.body);
    } catch {
      res.status(404).json({ error: 'not_found' });
    }
  });

  return router;
}
