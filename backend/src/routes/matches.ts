import { readOptimizedAsset } from '../storage/image-optimization.js';
/**
 * Matches (2026-11-16) — the affiliates Admin sets for a Founder, and what
 * each side says. One router for all three sides, because they read and write
 * the same few records (`affiliates/matches.ts`):
 *
 *  · Admin   sets and removes a Founder's affiliates (Application review),
 *            adds an affiliate to the list, and makes an invitation link.
 *            Reads a post an affiliate handed in and accepts it or asks for a
 *            change, and moves the campaign's sim day (2026-11-19). Removes a
 *            post it had accepted, and slides an accepted post's picture left
 *            or right for the Founder's dashboard (2026-11-20).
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
import type { AuditWriter } from '../auth/audit.js';
import type { TokenService } from '../auth/token-service.js';
import { requireAdmin, requireFreshSession, requireRole } from '../auth/guards.js';
import { readAdminReauthWindowSeconds } from '../settings/service.js';
import type { ObjectStorage } from '../storage/object-storage.js';
import { campaigns } from '../db/schema/domain.js';
import { founderClaimProfiles } from '../db/schema/vetting.js';
import type { PanelActor } from '../founders/panel/service.js';
import type { Notifier } from '../notifications/send.js';
import { notifyPostVerification, type LaunchNotificationContext } from '../launch/notifications.js';
import { notifyPostVerificationDue } from '../notifications/internal-queue.js';
import { setSimDay } from '../campaign/sim.js';
import logger from '../lib/logger.js';
import { sendAffiliateInvitation } from '../affiliates/invitation.js';
import { keepPostStill, readKeptStillForAdmin, type PostStills } from '../live/post-stills.js';
import {
  affiliateAsset,
  affiliateInvitationTarget,
  createAffiliate,
  decideMatchPost,
  endAffiliateMatch,
  founderSeesProspect,
  issueInvitationLink,
  listAffiliateDirectory,
  listAffiliateAudiences,
  listCampaignMatches,
  listFounderMatches,
  moveMatchPostStill,
  readAffiliateMatches,
  readAffiliateRecord,
  recordAffiliateDecision,
  recordFounderDecision,
  removeCampaignMatch,
  removeMatchPost,
  saveOwnAffiliateDetails,
  setAffiliatePhoto,
  setCampaignMatch,
  submitMatchPost,
  type MatchRefusal,
} from '../affiliates/matches.js';
import { publicInstagramGrid } from '../affiliates/instagram.js';
import { completedTikTokGrid, profileCountProgress } from '../affiliates/profile-grid.js';
import { socialAccount } from '../affiliates/account-insights.js';
import { accountInsightImports } from '../affiliates/account-insight-imports.js';
import { rememberTikTokPosts, rememberBrowserTikTokGrid, finishSavedTikTokViews } from '../affiliates/tiktok-history.js';
import { channelMetricsReader } from '../affiliates/channel-metrics.js';
import { tikTokFeedReader } from '../affiliates/tiktok-feed.js';
import { tikTokImports } from '../affiliates/tiktok-imports.js';
import { readVideoAddress, SHOWCASE_LIMITS } from '../affiliates/showcase-shape.js';
import { PASTED_PICTURE_MAX, lookupChannel, readChannelAddress, readPicture, readSitePicture, readXPost, resolveVideo, setAffiliateShowcase, setStatOrder, setStatVisibility, type PublicFetch } from '../affiliates/showcase.js';
import type { WebGet } from '../affiliates/public-web.js';
import { siteIconReader } from '../affiliates/site-icon.js';
import { isLinkedOriginal, isLinkedVideo, readShowcaseOriginal, readShowcaseVideo, showcaseImageRef, showcaseVideoRef } from '../affiliates/showcase-images.js';
import { ALLOWED_IMAGE_TYPES, MAX_UPLOAD_BYTES } from '../storage/media.js';
import { affiliateProspects } from '../db/schema/affiliates.js';
import type { SpotifyApi } from '../affiliates/spotify-api.js';
import { readPost } from '../affiliates/blog.js';

export interface MatchesRouterDeps {
  localEmailTesting?: boolean;
  db: Database;
  auth: Auth;
  /** §17's check writes its own audit event, so deciding a post needs the writer every other decision uses. */
  audit: AuditWriter;
  tokens: TokenService;
  storage: ObjectStorage;
  /** Where invitation and tracking links point. */
  appBaseUrl: string;
  /**
   * §27.6: a post handed in tells Admin, as the launched Creator's do. Absent → it is still in the Admin panel.
   * §27.4: a post Admin decides tells the affiliate, with the same message the launch panel's check sends.
   */
  notifier?: Notifier | undefined;
  context?: LaunchNotificationContext | undefined;
  internalRecipient?: string | undefined;
  /** How a channel's videos are read from YouTube and TikTok. Absent → the network; a test stands in for it. */
  publicFetch?: PublicFetch | undefined;
  /** How a website Admin names is read, for its pictures. Absent → the network, through `public-web.ts`. */
  publicWeb?: WebGet | undefined;
  /** Spotify's Web API with Proovd's own key, for a show's whole list of episodes. Absent → a Spotify show is listed the keyless way. */
  spotify?: SpotifyApi | null | undefined;
  /**
   * How an accepted post's still is read from its platform (2026-11-20,
   * `live/post-stills.ts`). Null or absent: none is read when a post is
   * accepted (the test harness, which must not reach the network).
   */
  postStills?: PostStills | undefined;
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
    refusal.code === 'not_found'
      ? 404
      : refusal.code === 'invalid_value' || refusal.code === 'out_of_range'
        ? 400
        : // Decided or removed already: the request is fine, the post has moved on.
          refusal.code === 'already_decided' || refusal.code === 'already_removed'
          ? 409
          : 422;
  res.status(status).json({ error: refusal.code, title, whatHappened: refusal.message, next: refusal.next });
}

const param = (req: Request, name: string): string => String(req.params[name] ?? '');
const bodyOf = (req: Request): Record<string, unknown> =>
  req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? (req.body as Record<string, unknown>) : {};

export function createMatchesRouter({ db, auth, audit, tokens, storage, appBaseUrl, notifier, context, localEmailTesting, internalRecipient, publicFetch, publicWeb, spotify, postStills }: MatchesRouterDeps): Router {
  const router = Router();
  const admin = requireAdmin(auth);
  const fresh = requireFreshSession(auth, () => readAdminReauthWindowSeconds(db));
  const founder = requireRole(auth, 'founder');
  const affiliate = requireRole(auth, 'affiliate');
  const publicMetrics = channelMetricsReader(publicFetch);
  const insights = accountInsightImports(db, process.env['APIFY_TIKTOK_FREE_TOKEN']);
  const publicTikTokFeed = tikTokFeedReader(publicWeb);
  const useApify = Boolean(process.env['APIFY_TIKTOK_FREE_TOKEN'] && process.env['INSTAGRAM_REELS_READER_URL']);
  const readTikTokAccount: typeof publicTikTokFeed = async (handle, publish) => {
    // Keep the free recent-post preview while the reader handles the full account in one Apify run.
    const preview = await publicTikTokFeed(handle, useApify ? undefined : publish);
    if (preview && 'inventoryComplete' in preview && preview.inventoryComplete)
      await insights.saveTikTok(handle, preview, new Date()).catch(error => logger.warn({ err: error }, 'could not save account insights'));
    if (useApify && preview) publish?.(preview);
    return preview;
  };
  const accountImports = tikTokImports(async (handle, publish) => {
    const seenAt = new Date();
    const readGrid: typeof completedTikTokGrid = async (name, progress) => {
      const grid = await completedTikTokGrid(name, progress);
      await insights.saveTikTok(name, grid, seenAt).catch(error => logger.warn({ err: error }, 'could not save account insights'));
      return grid;
    };
    const result = await lookupChannel('https://www.tiktok.com/@' + handle, publicFetch, publicWeb, spotify ?? null, Date.now,
      publicInstagramGrid, readGrid, readTikTokAccount, publish);
    if ('ok' in result) throw new Error(result.message);
    return rememberTikTokPosts(db, result, seenAt).catch(error => {
      logger.warn({ err: error }, 'could not retain public TikTok import');
      return result;
    });
  });
  function finishSavedImports(req: Request, prospectId: string, channelLinks: string[]) {
    void finishSavedTikTokViews(db, whoOf(req), prospectId, channelLinks, accountImports.completion)
      .catch(err => logger.warn({ err, prospectId }, 'could not save completed TikTok views'));
  }
  router.get('/api/affiliate-channel/metrics', requireRole(auth, 'admin', 'founder'), async (req, res) => {
    const metrics = await publicMetrics(req.query['url']);
    res.setHeader('Cache-Control', 'private, max-age=60');
    res.json(metrics);
  });
  const siteIcon = siteIconReader(publicWeb);
  router.get('/api/affiliate-channel/site-icon', requireRole(auth, 'admin', 'founder'), async (req, res) => {
    const icon = await siteIcon(req.query['url']);
    res.setHeader('Cache-Control', `private, max-age=${icon ? 86400 : 300}`);
    res.json({ icon });
  });
  const json: RequestHandler = express.json({ limit: '32kb' });
  router.get('/api/affiliate-channel/insights', requireRole(auth, 'admin', 'founder'), async (req, res) => {
    const account = socialAccount(req.query['url']);
    res.setHeader('Cache-Control', 'private, no-store');
    res.json(account ? await insights.read(account, account.platform !== 'tiktok') : { status: 'empty', snapshot: null });
  });
  router.get('/api/admin/affiliate-channel/insights', admin, async (req, res) => {
    const account = socialAccount(req.query['url']);
    res.setHeader('Cache-Control', 'private, no-store');
    res.json(account ? await insights.read(account, true) : { status: 'empty', snapshot: null });
  });
  router.post('/api/admin/affiliate-channel/insights', admin, json, async (req, res) => {
    const account = socialAccount(bodyOf(req)['url']);
    if (!account) { res.status(400).json({ title: 'Enter a public profile link.' }); return; }
    try { res.json(await insights.start(account)); }
    catch { res.status(502).json({ title: 'The account scan could not start. Check the provider connection and available credits.' }); }
  });
  /** A profile picture: a data URL under 200 KB, and the JSON around it. */
  const photoJson: RequestHandler = express.json({ limit: '320kb' });
  /** A multi-platform showcase can include 200 KB covers and article text for each selected post. */
  const showcaseJson: RequestHandler = express.json({ limit: '12mb' });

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

  /**
   * Admin decides a post an affiliate handed in, after reading it (2026-11-19):
   * `{ outcome: 'accept' }`, or `{ outcome: 'ask_for_change', detail }` with
   * what needs to change. §17's own check underneath (`decideMatchPost`), so
   * the first accepted post starts the campaign's sim at day 1. Answers with
   * the post as it now stands and the campaign's sim day.
   *
   * Beside the launch panel's `/verify`, which takes the seven checks one by
   * one; this is the same decision made from the Affiliates tab.
   */
  router.post('/api/admin/post-submissions/:submissionId/decide', admin, fresh, json, async (req, res) => {
    const body = bodyOf(req);
    const submissionId = param(req, 'submissionId');
    const result = await decideMatchPost(
      db,
      { audit },
      {
        submissionId,
        outcome: body['outcome'],
        detail: body['detail'],
        // `admin:`, as `/verify` records who checked a post.
        actor: `admin:${req.authUser?.id ?? ''}`,
      },
    );
    if (!result.ok) {
      sendRefusal(
        res,
        result,
        result.code === 'not_found'
          ? 'Post not found'
          : result.code === 'already_decided'
            ? 'This post is already decided'
            : 'Your decision was not saved',
      );
      return;
    }
    // §27.4: the affiliate is told, with the message `/verify` sends. The
    // decision has committed, so a message that fails is logged, not answered
    // as a decision that failed.
    if (notifier && context) {
      try {
        await notifyPostVerification(db, notifier, context, { submissionId });
      } catch (error) {
        logger.warn({ err: error, submissionId }, 'post decision message not sent');
      }
    }
    res.json({ post: result.post, simDay: result.simDay });
    // An accepted post's still is read now, for the Founder's homepage to draw it with, apart from this answer:
    // a platform that is slow or down never holds up a decision.
    if (postStills && result.post.status === 'passed') {
      void keepPostStill(db, submissionId, postStills.fetch, postStills.web).catch((error: unknown) => {
        logger.warn({ err: error, submissionId }, 'post still not read');
      });
    }
  });

  /**
   * Admin removes a post it had accepted (2026-11-20). The post stops showing
   * on the Founder's dashboard and stops counting as accepted; the affiliate's
   * own list says Proovd removed it. Only an accepted post can be removed: one
   * still waiting, sent back or rejected is refused, and so is a second removal.
   *
   * The campaign's sim day does not move, also when this was its only accepted
   * post. Nothing is sent to the affiliate or the Founder. Answers with the post
   * as it now stands and the sim day, as `/decide` does. The body is not read.
   */
  router.post('/api/admin/post-submissions/:submissionId/remove', admin, fresh, json, async (req, res) => {
    const result = await removeMatchPost(
      db,
      { audit },
      {
        submissionId: param(req, 'submissionId'),
        // `admin:`, as `/decide` and `/verify` record who decided a post.
        actor: `admin:${req.authUser?.id ?? ''}`,
      },
    );
    if (!result.ok) {
      sendRefusal(
        res,
        result,
        result.code === 'not_found'
          ? 'Post not found'
          : result.code === 'already_removed'
            ? 'This post is already removed'
            : 'The post was not removed',
      );
      return;
    }
    res.json({ post: result.post, simDay: result.simDay });
  });

  /**
   * An accepted post's still, where Proovd holds the picture itself, for Admin's
   * panel to draw beside the post (2026-11-20). The Founder's own route for it
   * is their campaign's; this is Admin's, for any campaign's accepted post. The
   * picture never changes once kept, so the browser may hold on to it. A still
   * that is an address on its platform's picture host is loaded from there, and
   * never comes through here.
   */
  router.get('/api/admin/post-submissions/:submissionId/still', admin, async (req, res) => {
    const still = await readKeptStillForAdmin(db, param(req, 'submissionId'));
    if (!still) {
      res.status(404).json({ error: 'not_found' });
      return;
    }
    res.setHeader('Content-Type', still.type);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, max-age=86400');
    res.send(still.bytes);
  });

  /**
   * Admin slides an accepted post's picture left or right (2026-11-20):
   * `{ position }`, a whole number from 0 (the picture's left edge) to 100 (its
   * right), or null to put it back on the centre. The Founder's dashboard draws
   * the post from there. Only for an accepted post that has a picture. Answers
   * with where the frame now looks.
   */
  router.put('/api/admin/post-submissions/:submissionId/still-position', admin, fresh, json, async (req, res) => {
    const result = await moveMatchPostStill(
      db,
      { audit },
      {
        submissionId: param(req, 'submissionId'),
        position: bodyOf(req)['position'],
        // `admin:`, as the other post writes record who made them.
        actor: `admin:${req.authUser?.id ?? ''}`,
      },
    );
    if (!result.ok) {
      sendRefusal(res, result, result.code === 'not_found' ? 'Post not found' : 'The picture was not moved');
      return;
    }
    res.json({ stillX: result.stillX });
  });

  /**
   * Admin moves a campaign's sim to a day, 1 to 14, forward or back
   * (2026-11-19). The day moves only here: nothing advances it by itself. The
   * Founder's and the affiliate's dashboards both follow it. Refused until a
   * post has been accepted for the campaign, which is what starts the sim.
   */
  router.post('/api/admin/campaigns/:campaignId/sim-day', admin, fresh, json, async (req, res) => {
    const result = await setSimDay(db, whoOf(req), { campaignId: param(req, 'campaignId'), day: bodyOf(req)['day'] });
    if (!result.ok) {
      sendRefusal(
        res,
        result,
        result.code === 'not_found' ? 'Campaign not found' : result.code === 'not_started' ? 'The dashboards have not started' : 'The day was not moved',
      );
      return;
    }
    res.json({ simDay: result.simDay, previous: result.previous });
  });

  /** A new affiliate on Proovd's list, with no campaign yet. The directory itself is `GET /api/admin/creators`. */
  router.post('/api/admin/creators', admin, fresh, json, async (req, res) => {
    const result = await createAffiliate(db, whoOf(req), bodyOf(req));
    if (!result.ok) {
      sendRefusal(res, result, 'The affiliate was not added');
      return;
    }
    finishSavedImports(req, result.prospectId, []);
    res.status(201).json({ prospectId: result.prospectId });
  });

  /**
   * The Affiliates tab's list: every person, across every campaign.
   *
   * Its own address. A sibling of `/api/admin/creators/:prospectId` would be
   * read as an id, and `/api/admin/affiliates` is `admin-affiliates.ts`'s list
   * of ONE campaign's relationships, which refuses a request with no campaign.
   */
  router.get('/api/admin/affiliate-directory/audiences', admin, async (_req, res) => {
    res.json({ audiences: await listAffiliateAudiences(db) });
  });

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

  /**
   * What the affiliate has to show a Founder (2026-11-19): their three videos,
   * pictures and numbers, set whole.
   */
  router.put('/api/admin/creators/:prospectId/showcase', admin, fresh, showcaseJson, async (req, res) => {
    const result = await setAffiliateShowcase(db, whoOf(req), { prospectId: param(req, 'prospectId'), showcase: bodyOf(req) }, storage);
    if (!result.ok) {
      sendRefusal(res, result, 'That was not saved');
      return;
    }
    finishSavedImports(req, param(req, 'prospectId'), result.showcase.channels.map(channel => channel.url));
    res.json({ showcase: result.showcase });
  });

  router.patch('/api/admin/creators/:prospectId/showcase/stat-order', admin, fresh, json, async (req, res) => {
    const result = await setStatOrder(db, whoOf(req), param(req, 'prospectId'), bodyOf(req).order);
    if (!result.ok) { sendRefusal(res, result, 'The order was not saved'); return; }
    res.json({ ok: true });
  });

  router.patch(['/api/admin/creators/:prospectId/showcase/stat-visibility', '/api/admin/creators/:prospectId/showcase/totals'], admin, fresh, json, async (req, res) => {
    const { metric, visible } = bodyOf(req);
    const result = await setStatVisibility(db, whoOf(req), param(req, 'prospectId'), metric, visible);
    if (!result.ok) { sendRefusal(res, result, 'The statistic was not saved'); return; }
    res.json({ ok: true });
  });

  router.post(['/api/admin/creators/:prospectId/showcase/images', '/api/admin/creators/:prospectId/showcase/videos'], admin, fresh, json, async (req, res) => {
    const { hash, type, size } = bodyOf(req);
    const video = req.path.endsWith('/videos');
    const src = `/api/affiliate-showcase/${video ? 'videos' : 'images'}/${param(req, 'prospectId')}/${hash}`;
    const ref = video ? showcaseVideoRef(src) : showcaseImageRef(src);
    const contentType = video ? (type === 'video/mp4' ? type : null) : ALLOWED_IMAGE_TYPES.find(mime => mime === type);
    if (!ref || !contentType || typeof size !== 'number' || !Number.isSafeInteger(size) || size < 1 || size > MAX_UPLOAD_BYTES) {
      res.status(400).json({ whatHappened: video ? 'Choose an MP4 up to 25 MB.' : 'Choose a JPG, PNG, WebP or GIF up to 25 MB.' });
      return;
    }
    const [prospect] = await db.select({ id: affiliateProspects.id }).from(affiliateProspects).where(eq(affiliateProspects.id, ref.prospectId)).limit(1);
    if (!prospect) { res.sendStatus(404); return; }
    if (!storage.configured) { res.status(503).json({ whatHappened: 'Media storage is unavailable. Try saving again later.' }); return; }
    const { url, requiredHeaders } = await storage.presignUpload({ key: ref.key, contentType, contentLength: size });
    res.json({ url: storage.browserUploadReceiver ? new URL(url).pathname : url, requiredHeaders, src });
  });

  router.get('/api/affiliate-showcase/videos/:prospectId/:hash', requireRole(auth, 'admin', 'founder'), async (req, res) => {
    const ref = showcaseVideoRef(req.path);
    if (!ref || (req.authUser?.role !== 'admin' && !(await founderSeesProspect(db, req.authUser!.id, ref.prospectId))) ||
        !(await isLinkedVideo(db, ref))) { res.sendStatus(404); return; }
    const bytes = await readShowcaseVideo(storage, ref);
    if (!bytes) { res.sendStatus(404); return; }
    res.set({ 'Accept-Ranges': 'bytes', 'Cache-Control': 'private, no-cache', 'X-Content-Type-Options': 'nosniff' }).type('video/mp4');
    const ranges = req.range(bytes.length);
    if (ranges === -1) { res.set('Content-Range', `bytes */${bytes.length}`).status(416).end(); return; }
    if (Array.isArray(ranges) && ranges.type === 'bytes' && ranges.length === 1) {
      const { start, end } = ranges[0]!;
      res.set('Content-Range', `bytes ${start}-${end}/${bytes.length}`).status(206).send(bytes.subarray(start, end + 1));
    } else res.send(bytes);
  });

  router.get('/api/affiliate-showcase/images/:prospectId/:hash', requireRole(auth, 'admin', 'founder'), async (req, res) => {
    const ref = showcaseImageRef(req.path);
    if (!ref || (req.authUser?.role !== 'admin' && !(await founderSeesProspect(db, req.authUser!.id, ref.prospectId)))) {
      res.sendStatus(404); return;
    }
    const image = await isLinkedOriginal(db, ref) && await readShowcaseOriginal(storage, ref);
    if (!image) { res.sendStatus(404); return; }
    res.set('Cache-Control', 'private, no-cache').set('X-Content-Type-Options', 'nosniff').type(image.type).send(image.bytes);
  });

  /**
   * A channel read from its address: its latest videos, to pick three from,
   * and the numbers they add up to. Their own address, outside
   * `/api/admin/creators/:prospectId`, since they are about no one on file yet.
   * Public TikTok observations are shared across admin sessions by creator ID.
   */
  router.get('/api/admin/affiliate-channel/instagram-counts/:handle', admin, async (req, res) => {
    res.set('Cache-Control', 'private, no-store').json(await profileCountProgress('instagram', param(req, 'handle')));
  });
  router.get('/api/admin/affiliate-channel/tiktok-counts/:handle', admin, async (req, res) => {
    res.set('Cache-Control', 'private, no-store').json(await profileCountProgress('tiktok', param(req, 'handle')));
  });
  router.get('/api/admin/affiliate-channel/tiktok-result/:handle', admin, async (req, res) => {
    res.set('Cache-Control', 'private, no-store').json(accountImports.latest(param(req, 'handle')));
  });
  router.post('/api/admin/affiliate-channel/tiktok-history/:handle', admin, photoJson, async (req, res) => {
    const handle = param(req, 'handle').toLowerCase();
    if (!/^[\w.]{1,32}$/.test(handle)) { res.sendStatus(400); return; }
    res.set('Cache-Control', 'private, no-store').json({ saved: await rememberBrowserTikTokGrid(db, handle, req.body) });
  });

  router.post('/api/admin/affiliate-channel/videos', admin, json, async (req, res) => {
    const url = bodyOf(req)['url'];
    const channel = typeof url === 'string' && url.trim().length <= SHOWCASE_LIMITS.url ? readChannelAddress(url) : null;
    res.set('Cache-Control', 'private, no-store');
    if (channel?.platform === 'tiktok' && channel.handle && readVideoAddress(url as string)?.platform !== 'tiktok') {
      res.json(await accountImports.read(channel.handle.slice(1)));
      return;
    }
    const result = await lookupChannel(url, publicFetch, publicWeb, spotify ?? null, Date.now, publicInstagramGrid);
    if ('ok' in result) {
      sendRefusal(res, result, 'That channel could not be read');
      return;
    }
    res.json(result);
  });

  /**
   * One of a blog's posts, read whole as plain text (2026-11-19): from its
   * blog's feed where that carries it, else from its own page. Its cover comes
   * back as an address, for Admin's browser to shrink. Nothing is stored.
   */
  router.post('/api/admin/affiliate-channel/post', admin, json, async (req, res) => {
    const body = bodyOf(req);
    const result = await readPost(body['url'], body['feed'], publicWeb);
    if (!result.ok) {
      sendRefusal(res, result, 'That post could not be read');
      return;
    }
    res.setHeader('Cache-Control', 'private, no-store');
    res.json({ post: result.post });
  });

  /** Read the public post and its attachments for the showcase editor. */
  router.post('/api/admin/affiliate-channel/message', admin, json, async (req, res) => {
    const result = await readXPost(bodyOf(req)['url'], publicFetch);
    if (!result.ok) {
      sendRefusal(res, result, 'That post could not be read');
      return;
    }
    res.setHeader('Cache-Control', 'private, no-store');
    res.json({ message: result.message });
  });

  // Older X posts already have their edited text saved. Their visible card only needs the missing media.
  router.get('/api/affiliate-channel/x-post', requireRole(auth, 'admin', 'founder'), async (req, res) => {
    const result = await readXPost(req.query['url'], publicFetch);
    if (!result.ok) { sendRefusal(res, result, 'That post could not be read'); return; }
    const { media, photo } = result.message;
    res.setHeader('Cache-Control', 'private, max-age=' + (media ? 3600 : 60));
    res.json({ media, photo });
  });

  /** One video read from its address: its plain address, title and still, where its platform gives them. */
  router.post('/api/admin/affiliate-channel/video', admin, json, async (req, res) => {
    const result = await resolveVideo(bodyOf(req)['url'], publicFetch, PASTED_PICTURE_MAX);
    if (!result.ok) {
      sendRefusal(res, result, 'That video could not be read');
      return;
    }
    res.setHeader('Cache-Control', 'private, no-store');
    res.json({ video: result.video, playable: result.playable, minimumAge: result.minimumAge });
  });

  /**
   * One of a website's pictures, for Admin's browser to draw and to shrink the
   * ones chosen (2026-11-19). Only ever a picture: the bytes are checked to be
   * a PNG, JPEG, WebP or GIF and sent as that, whatever the site called them,
   * so nothing a site sends can run on this origin. A GET, so an `<img>` can
   * ask for it; the address is a public picture's, and nothing is stored.
   */
  router.get('/api/admin/affiliate-channel/site-picture', admin, async (req, res) => {
    const result = await readSitePicture(typeof req.query['url'] === 'string' ? req.query['url'] : null, publicWeb);
    if (!result.ok) {
      sendRefusal(res, result, 'That picture could not be read');
      return;
    }
    res.setHeader('Content-Type', result.type);
    res.setHeader('Cache-Control', 'private, max-age=600');
    res.setHeader('Content-Disposition', 'inline');
    res.end(result.bytes);
  });

  /**
   * A profile picture read from its own address on YouTube, TikTok or Instagram,
   * which Admin copied in their browser. It comes back whole; the browser crops
   * and shrinks it as it does an uploaded one. Nothing is stored.
   */
  router.post('/api/admin/affiliate-channel/picture', admin, json, async (req, res) => {
    const result = await readPicture(bodyOf(req)['url'], publicFetch);
    if (!result.ok) {
      sendRefusal(res, result, 'That picture could not be read');
      return;
    }
    res.setHeader('Cache-Control', 'private, no-store');
    res.json({ picture: result.picture });
  });

  router.post('/api/admin/creators/:prospectId/send-invitation', admin, fresh, async (req, res) => {
    const target = await affiliateInvitationTarget(db, param(req, 'prospectId'));
    if (!target.ok) { sendRefusal(res, target, 'Invitation was not sent'); return; }
    if (!notifier || !context) { res.sendStatus(503); return; }
    const result = await sendAffiliateInvitation({ db, tokens, notifier }, {
      associationId: target.associationId, actor: whoOf(req).actor, context,
      directorySender: { name: req.authUser!.name, email: req.authUser!.email },
    });
    if (!result.ok) {
      res.status(400).json({ error: 'send_refused', title: 'Invitation was not sent', whatHappened: result.message,
        next: result.unresolved?.length ? 'Complete the invitation details: ' + result.unresolved.join(', ') : '' });
      return;
    }
    res.json({ simulated: localEmailTesting === true });
  });

  router.post('/api/admin/creators/:prospectId/invitation-link', admin, fresh, json, async (req, res) => {
    const result = await issueInvitationLink(db, tokens, whoOf(req), { prospectId: param(req, 'prospectId'), appBaseUrl, reuse: bodyOf(req).reuse === true });
    if (!result.ok) {
      sendRefusal(res, result, 'No invitation link was made');
      return;
    }
    res.setHeader('Cache-Control', 'private, no-store');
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

  /**
   * What they change about themselves in their homepage's settings (2026-11-20): their handle, audience and bio,
   * and their picture. Whose record it is comes from the session, never from the body.
   */
  router.put('/api/creator/details', affiliate, photoJson, async (req, res) => {
    const result = await saveOwnAffiliateDetails(db, req.authUser?.id ?? '', bodyOf(req));
    res.setHeader('Cache-Control', 'private, no-store');
    if (!result.ok) {
      sendRefusal(res, result, 'Your details were not saved');
      return;
    }
    res.json({ profile: result.profile });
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
      const object = await readOptimizedAsset(db, storage, param(req, 'assetId'), asset.storageKey);
      res.setHeader('Content-Type', object.contentType);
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
