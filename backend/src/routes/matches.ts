import { pitchAssetUrl } from '../affiliates/pitch-media.js';
import { POST_FILE_LIMIT, postFileExtension, postUploadRef } from '../live/post-file-types.js';
import { creatorPostSubmissions } from '../db/schema/launch.js';
import { issuePostUpload, matchesPostFile, readPostUpload } from '../live/post-media.js';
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
import { keepMissingStills, keepPostStill, readKeptStillForAdmin, type PostStills } from '../live/post-stills.js';
import {
  affiliateAsset,
  affiliateInvitationTarget,
  createAffiliate,
  decideMatchPost,
  editMatchPost,
  endAffiliateMatch,
  withdrawMatchPost,
  adminEditPostWords,
  adminReplacePostMedia,
  adminSubmitMatchPost,
  postAssociationOf,
  founderSeesProspect,
  issueInvitationLink,
  listAffiliateDirectory,
  listAffiliateAudiences,
  listCampaignMatches,
  listFounderMatches,
  keepAffiliateSiteIcons,
  moveMatchPostStill,
  cropMatchPostStill,
  listMatchPagePictures,
  matchPagePicture,
  readAffiliateMatches,
  readAffiliateRecord,
  recordAffiliateDecision,
  recordFounderDecision,
  giftMatchBonus,
  sendCreatorRequest,
  answerCreatorRequest,
  removeCampaignMatch,
  orderCampaignMatches,
  removeMatchPost,
  saveOwnAffiliateDetails,
  setAffiliatePhoto,
  setCampaignMatch,
  canUploadMatchPost,
  countPostsAwaitingAdmin,
  submitMatchPost,
  type MatchRefusal,
} from '../affiliates/matches.js';
import { publicInstagramGrid } from '../affiliates/instagram.js';
import { completedTikTokGrid, profileCountProgress, useReaderApifyToken } from '../affiliates/profile-grid.js';
import type { ApifyTokens } from '../integrations/apify-token.js';
import { socialAccount } from '../affiliates/account-insights.js';
import { accountInsightImports } from '../affiliates/account-insight-imports.js';
import { rememberTikTokPosts, rememberBrowserTikTokGrid, finishSavedTikTokViews } from '../affiliates/tiktok-history.js';
import { channelMetricsReader } from '../affiliates/channel-metrics.js';
import { tikTokFeedReader } from '../affiliates/tiktok-feed.js';
import { tikTokImports } from '../affiliates/tiktok-imports.js';
import { readVideoAddress, SHOWCASE_LIMITS } from '../affiliates/showcase-shape.js';
import { PASTED_PICTURE_MAX, lookupChannel, readChannelAddress, readKeptEpisode, readKeptXPost, readPicture, readSitePicture, readXPost, resolveVideo, setAffiliateShowcase, setStatOrder, setStatVisibility, type PublicFetch } from '../affiliates/showcase.js';
import type { KeptEpisode } from '../affiliates/podcast-episode.js';
import { webGet, type WebGet } from '../affiliates/public-web.js';
import { siteIconReader } from '../affiliates/site-icon.js';
import { askForPostIcons, keepPostIcon, setPostIconKeeper } from '../affiliates/post-icons-kept.js';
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
  /**
   * How an affiliate's links' icons are read to keep them with the affiliate (2026-12-03). Null: none is read or kept
   * (the test harness, which must not reach the network). Absent: the guarded reader reads the sites.
   */
  iconWeb?: WebGet | null | undefined;
  /** The Apify token Admin can change in the panel (2026-11-30). Without it, the server's own. */
  apify?: ApifyTokens | undefined;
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

export function createMatchesRouter({ db, auth, audit, tokens, storage, appBaseUrl, notifier, context, localEmailTesting, internalRecipient, publicFetch, publicWeb, spotify, postStills, iconWeb, apify }: MatchesRouterDeps): Router {
  const router = Router();
  const admin = requireAdmin(auth);
  const fresh = requireFreshSession(auth, () => readAdminReauthWindowSeconds(db));
  const founder = requireRole(auth, 'founder');
  const affiliate = requireRole(auth, 'affiliate');
  const publicMetrics = channelMetricsReader(publicFetch);
  // The Apify token Admin saved in the panel, else the server's (2026-11-30, `integrations/apify-token.ts`): asked for
  // on each import, so a change in the panel applies to the next one.
  const apifyToken = apify ? () => apify.current() : async () => process.env['APIFY_TIKTOK_FREE_TOKEN'] || undefined;
  if (apify) useReaderApifyToken(() => apify.adminToken());
  const insights = accountInsightImports(db, apifyToken);
  const publicTikTokFeed = tikTokFeedReader(publicWeb);
  const readTikTokAccount: typeof publicTikTokFeed = async (handle, publish) => {
    const useApify = Boolean(await apifyToken() && process.env['INSTAGRAM_REELS_READER_URL']);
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
    // Their links' icons, fetched once now that Admin has added or saved them, and kept with them (2026-12-03).
    keepIcons(prospectId);
  }
  router.get('/api/affiliate-channel/metrics', requireRole(auth, 'admin', 'founder'), async (req, res) => {
    const metrics = await publicMetrics(req.query['url']);
    res.setHeader('Cache-Control', 'private, max-age=60');
    res.json(metrics);
  });
  const siteIcon = siteIconReader(publicWeb);
  /**
   * An affiliate's link icons, fetched once and kept on their record (2026-12-03, migration 0124), in the background:
   * after Admin saves them, and the first time a Founder sees one added before. One fetch at a time per affiliate.
   */
  const iconReader = iconWeb === null ? null : siteIconReader(iconWeb ?? publicWeb);
  const keepingIcons = new Set<string>();
  // Asked again while one runs (Admin saved a new link meanwhile): run once more after it, for the links it missed.
  const keepAgain = new Set<string>();
  /**
   * A community post's own icon (2026-12-03, migration 0125), kept in the background: when it is handed in, and the
   * first time a page lists one handed in before. One fetch at a time per post; none under test.
   */
  const keepingPostIcons = new Set<string>();
  setPostIconKeeper(iconReader ? (ids) => {
    for (const id of ids) {
      if (keepingPostIcons.has(id)) continue;
      keepingPostIcons.add(id);
      void keepPostIcon(db, id, iconReader)
        .catch(err => logger.warn({ err, submissionId: id }, 'could not keep the community post’s icon'))
        .finally(() => keepingPostIcons.delete(id));
    }
  } : null);
  function keepIcons(prospectId: string) {
    if (!iconReader) return;
    if (keepingIcons.has(prospectId)) { keepAgain.add(prospectId); return; }
    keepingIcons.add(prospectId);
    void keepAffiliateSiteIcons(db, prospectId, iconReader)
      .catch(err => logger.warn({ err, prospectId }, 'could not keep the affiliate’s link icons'))
      .finally(() => {
        keepingIcons.delete(prospectId);
        if (keepAgain.delete(prospectId)) keepIcons(prospectId);
      });
  }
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
  router.post('/api/admin/affiliate-channel/insights', admin, fresh, json, async (req, res) => {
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
    const campaignId = param(req, 'campaignId');
    await sendCampaignMatches(res, campaignId);
    // What its posts waiting to be checked are still missing, their page's title and picture, is read apart from this
    // answer (2026-12-01): there the next time the list is read, so Admin sees a post as the dashboard will draw it.
    // One sent back for a change is read too (2026-12-02): Admin looks at it again when it comes back.
    if (postStills) {
      void keepMissingStills(db, campaignId, postStills.fetch, undefined, postStills.web, ['passed', 'submitted', 'correction_needed']).catch((error: unknown) => {
        logger.warn({ err: error, campaignId }, 'waiting posts not read');
      });
    }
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

  /** Admin's order for this Founder's affiliates, first to last (2026-12-01): `{ order: associationId[] }`. */
  router.put(`${ADMIN_MATCHES}/order`, admin, fresh, json, async (req, res) => {
    const campaignId = param(req, 'campaignId');
    const result = await orderCampaignMatches(db, whoOf(req), { campaignId, order: bodyOf(req)['order'] });
    if (!result.ok) {
      sendRefusal(res, result);
      return;
    }
    await sendCampaignMatches(res, campaignId);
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
   * How many handed-in posts wait on Admin (2026-11-29): the count the panel's Founders tab carries, and each
   * campaign's share of it. Only a count is read, so the panel can ask again whenever it comes back into view.
   */
  router.get('/api/admin/post-submissions/awaiting', admin, async (_req, res) => {
    const byCampaign = await countPostsAwaitingAdmin(db);
    let total = 0;
    for (const waiting of byCampaign.values()) total += waiting;
    res.setHeader('Cache-Control', 'private, no-store');
    res.json({ total, campaigns: Object.fromEntries(byCampaign) });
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
   * Admin changes what is written about a post (2026-12-02): `{ caption, description }`, as its affiliate can. The
   * post itself and its check stay as they are. Answers with the post.
   */
  router.patch('/api/admin/post-submissions/:submissionId/words', admin, fresh, json, async (req, res) => {
    const body = bodyOf(req);
    const result = await adminEditPostWords(db, { audit }, {
      submissionId: param(req, 'submissionId'),
      caption: body['caption'],
      description: body['description'],
      actor: `admin:${req.authUser?.id ?? ''}`,
    });
    if (!result.ok) {
      sendRefusal(res, result, result.code === 'not_found' ? 'Post not found' : 'What it says was not changed');
      return;
    }
    res.json({ post: result.post });
  });

  /**
   * Admin uploads a new picture for a post (2026-12-03): `{ hash, ext, size }`, as an affiliate's upload for a post is
   * asked for, under the post's own partnership. Nothing about the post changes until it is put on it.
   */
  router.post('/api/admin/post-submissions/:submissionId/upload', admin, fresh, json, async (req, res) => {
    const associationId = await postAssociationOf(db, param(req, 'submissionId'));
    if (!associationId) {
      res.status(404).json({ error: 'not_found', title: 'Post not found', whatHappened: 'There is no post at that address.', next: 'Reload the page. Nothing has changed.' });
      return;
    }
    await issuePostUpload(storage, associationId, bodyOf(req), res);
  });

  /**
   * Admin puts the uploaded picture on the post (2026-12-03, the owner: "replace the image itself"): `{ src }`. Every
   * card of the post draws it; what the post was handed in as stays as it was. Answers with the post.
   */
  router.put('/api/admin/post-submissions/:submissionId/media', admin, fresh, json, async (req, res) => {
    const result = await adminReplacePostMedia(db, { audit }, storage, {
      submissionId: param(req, 'submissionId'),
      src: bodyOf(req)['src'],
      actor: `admin:${req.authUser?.id ?? ''}`,
    });
    if (!result.ok) {
      sendRefusal(res, result, result.code === 'not_found' ? 'Post not found' : 'The picture was not replaced');
      return;
    }
    res.json({ post: result.post });
  });

  /**
   * Admin hands a post in for an affiliate whose partnership with this Founder is on (2026-12-02): `{ url, channel,
   * caption?, description? }`, as the affiliate would. It waits to be checked as theirs do, and its page is read as
   * theirs is.
   */
  router.post('/api/admin/campaigns/:campaignId/matches/:associationId/posts', admin, fresh, json, async (req, res) => {
    const body = bodyOf(req);
    const result = await adminSubmitMatchPost(db, {
      adminId: req.authUser?.id ?? '',
      campaignId: param(req, 'campaignId'),
      associationId: param(req, 'associationId'),
      url: typeof body['url'] === 'string' ? body['url'].trim() : body['url'],
      channel: body['channel'],
      caption: body['caption'],
      description: body['description'],
    }, storage, publicWeb);
    if (!result.ok) {
      sendRefusal(res, result, 'The post was not handed in');
      return;
    }
    res.status(result.alreadyHandedIn ? 200 : 201).json({ post: result.post });
    if (!result.alreadyHandedIn) askForPostIcons([{ ...result.post, siteIcon: null }]);
    if (postStills && !result.alreadyHandedIn) {
      const submissionId = result.post.id;
      void keepPostStill(db, submissionId, postStills.fetch, postStills.web).catch((error: unknown) => {
        logger.warn({ err: error, submissionId }, 'post handed in by Admin not read');
      });
    }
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
   * Admin frames a post's picture (2026-12-01): `{ crop }`, as a showcase picture's is, or null to put it back to
   * the middle, for Live Posts, or for Active posts with `layout: 'tile'` (2026-12-02). Any post with a picture,
   * accepted or not yet. Answers with the framing that place now has.
   */
  router.put('/api/admin/post-submissions/:submissionId/still-crop', admin, fresh, json, async (req, res) => {
    const result = await cropMatchPostStill(db, { audit }, {
      submissionId: param(req, 'submissionId'),
      crop: bodyOf(req)['crop'] ?? null,
      actor: `admin:${req.authUser?.id ?? ''}`,
      layout: bodyOf(req)['layout'],
    }, storage, publicWeb);
    if (!result.ok) {
      sendRefusal(res, result, result.code === 'not_found' ? 'Post not found' : 'The picture was not framed');
      return;
    }
    res.json(result.layout === 'tile' ? { stillCropTile: result.crop } : { stillCrop: result.crop });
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
  router.post('/api/admin/affiliate-channel/tiktok-history/:handle', admin, fresh, photoJson, async (req, res) => {
    const handle = param(req, 'handle').toLowerCase();
    if (!/^[\w.]{1,32}$/.test(handle)) { res.sendStatus(400); return; }
    res.set('Cache-Control', 'private, no-store').json({ saved: await rememberBrowserTikTokGrid(db, handle, req.body) });
  });

  router.post('/api/admin/affiliate-channel/videos', admin, fresh, json, async (req, res) => {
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
  router.post('/api/admin/affiliate-channel/post', admin, fresh, json, async (req, res) => {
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
  router.post('/api/admin/affiliate-channel/message', admin, fresh, json, async (req, res) => {
    const result = await readXPost(bodyOf(req)['url'], publicFetch);
    if (!result.ok) {
      sendRefusal(res, result, 'That post could not be read');
      return;
    }
    res.setHeader('Cache-Control', 'private, no-store');
    res.json({ message: result.message });
  });

  // Older X posts already have their edited text saved. Their visible card only needs the missing media.
  // The post as X hands it over (2026-12-08) comes too: the Founder's matches draw it as the dashboard draws a post on
  // X, with who posted it, when, the post it quotes and its counts. Null where it could not be read.
  router.get('/api/affiliate-channel/x-post', requireRole(auth, 'admin', 'founder'), async (req, res) => {
    const [result, post] = await Promise.all([readXPost(req.query['url'], publicFetch), readKeptXPost(req.query['url'], publicFetch)]);
    // Either reading is enough: the post as X handed it over carries its attachments and who posted it too.
    if (!result.ok && !post) { sendRefusal(res, result, 'That post could not be read'); return; }
    const media = result.ok ? result.message.media : post?.media;
    const photo = result.ok ? result.message.photo : post?.author.photo ?? null;
    res.setHeader('Cache-Control', 'private, max-age=' + (media && post ? 3600 : 60));
    res.json({ media, photo, post });
  });

  /*
   * A podcast episode Admin chose for an affiliate's work (2026-12-08): its title, show, length, art and its whole
   * sound, so the Founder's matches play it on the dashboard's CD card instead of sending them to Apple or Spotify.
   * Read once an hour at most for each address, as every Founder looking at the same affiliate asks for the same one;
   * one that could not be read is tried again after five minutes. Apple's directory can be slow to begin its answer,
   * so each answer is waited for longer than the usual eight seconds, and a Founder's episodes start being read as
   * their matches are listed, before they reach that affiliate (`readEpisodesOf`).
   */
  const episodes = new Map<string, { until: number; read: Promise<KeptEpisode | null> }>();
  const EPISODE_WAIT_MS = 25_000;
  const episodeFor = (url: string): Promise<KeptEpisode | null> => {
    const held = episodes.get(url);
    if (held && Date.now() < held.until) return held.read;
    const read = readKeptEpisode(url, publicFetch, EPISODE_WAIT_MS).catch(() => null);
    if (episodes.size >= 500) episodes.delete(episodes.keys().next().value!);
    const entry = { until: Date.now() + 60 * 60 * 1000, read };
    episodes.set(url, entry);
    void read.then((episode) => { if (!episode) entry.until = Date.now() + 5 * 60 * 1000; });
    return read;
  };
  const readEpisodesOf = (matches: readonly { showcase?: { videos?: readonly { url: string; platform: string }[] } | null }[]) => {
    for (const match of matches) for (const video of match.showcase?.videos ?? []) if (video.platform === 'apple' || video.platform === 'spotify') void episodeFor(video.url);
  };
  router.get('/api/affiliate-channel/episode', requireRole(auth, 'admin', 'founder'), async (req, res) => {
    const url = typeof req.query['url'] === 'string' ? req.query['url'].trim().slice(0, SHOWCASE_LIMITS.url) : '';
    const episode = await episodeFor(url);
    if (!episode) {
      sendRefusal(res, { ok: false, code: 'not_found', message: 'That episode could not be read.', next: 'Open it where it was posted.' });
      return;
    }
    res.setHeader('Cache-Control', 'private, max-age=3600');
    res.json({ episode });
  });

  /** One video read from its address: its plain address, title and still, where its platform gives them. */
  router.post('/api/admin/affiliate-channel/video', admin, fresh, json, async (req, res) => {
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
  router.post('/api/admin/affiliate-channel/picture', admin, fresh, json, async (req, res) => {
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
    const matches = await listFounderMatches(db, campaignId, keepIcons);
    res.json({ matches });
    // Their episodes start being read now, so each CD has its sound by the time the Founder reaches it.
    readEpisodesOf(matches);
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

  /** A bonus gifted from the Founder's homepage: extra percent on this affiliate's own sales (2026-11-29). */
  router.post('/api/founder/campaigns/:campaignId/matches/:associationId/bonus', founder, json, async (req, res) => {
    const campaignId = param(req, 'campaignId');
    if (!(await ownsCampaign(campaignId, req.authUser?.id ?? ''))) {
      notYours(res);
      return;
    }
    const result = await giftMatchBonus(db, {
      campaignId,
      associationId: param(req, 'associationId'),
      percent: bodyOf(req)['percent'],
      founderUserId: req.authUser?.id ?? '',
    });
    if (!result.ok) {
      sendRefusal(res, result, 'The bonus was not gifted');
      return;
    }
    res.json({ bonus: result.bonus });
  });

  /** The Founder's answer to what an affiliate asked of them (2026-11-29): accept, decline, or a reply. */
  router.post('/api/founder/campaigns/:campaignId/matches/:associationId/requests/:requestId/answer', founder, json, async (req, res) => {
    const campaignId = param(req, 'campaignId');
    if (!(await ownsCampaign(campaignId, req.authUser?.id ?? ''))) {
      notYours(res);
      return;
    }
    const body = bodyOf(req);
    const result = await answerCreatorRequest(db, {
      campaignId,
      associationId: param(req, 'associationId'),
      requestId: param(req, 'requestId'),
      answer: body['answer'],
      reply: body['reply'],
    });
    if (!result.ok) {
      sendRefusal(res, result, 'Your answer was not sent');
      return;
    }
    res.json({ request: result.request });
  });

  /* ══ The affiliate ═══════════════════════════════════════════════════════ */



  /** Who they are and every Founder pitch they are set for: what the flow and the homepage draw. */
  router.get('/api/creator/matches', affiliate, async (req, res) => {
    const view = await readAffiliateMatches(db, req.authUser?.id ?? '', { appBaseUrl, assetUrl: pitchAssetUrl });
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

  /** What the affiliate asks of the Founder they partner with (2026-11-29): a tone, a meeting, or a message. */
  router.post('/api/creator/matches/:associationId/requests', affiliate, json, async (req, res) => {
    const body = bodyOf(req);
    const result = await sendCreatorRequest(db, {
      userId: req.authUser?.id ?? '',
      associationId: param(req, 'associationId'),
      kind: body['kind'],
      detail: body['detail'],
      message: body['message'],
    });
    if (!result.ok) {
      sendRefusal(res, result, 'Your request was not sent');
      return;
    }
    res.status(201).json({ request: result.request });
  });

  /** A post the affiliate made for a partnership: recorded for Admin to see and check (§17). */
  router.post('/api/creator/matches/:associationId/post-upload', affiliate, json, async (req, res) => {
    const id = param(req, 'associationId');
    if (!await canUploadMatchPost(db, req.authUser!.id, id)) { res.sendStatus(404); return; }
    await issuePostUpload(storage, id, bodyOf(req), res);
  });

  router.get('/api/post-media/:associationId/:file', requireRole(auth, 'admin', 'founder', 'affiliate'), async (req, res) => {
    const src = '/api/post-media/' + param(req, 'associationId') + '/' + param(req, 'file');
    const ref = postUploadRef(src);
    if (!ref) { res.sendStatus(404); return; }
    const user = req.authUser!;
    const posts = creatorPostSubmissions;
    const [visible] = await db.select({ id: posts.id }).from(posts)
      .leftJoin(founderClaimProfiles, eq(founderClaimProfiles.campaignId, posts.campaignId))
      .where(and(eq(posts.associationId, ref.associationId), eq(posts.postUrl, src),
        user.role === 'affiliate' ? eq(posts.submittedBy, 'user:' + user.id) : undefined,
        user.role === 'founder' ? and(eq(posts.status, 'passed'), eq(founderClaimProfiles.claimedUserId, user.id)) : undefined)).limit(1);
    const bytes = visible && await readPostUpload(storage, ref);
    if (!bytes) { res.sendStatus(404); return; }
    // Its address is its own content's hash, so it never changes: held for a day, it is not fetched again each time a
    // card is drawn (2026-11-29, the owner: pictures lagged on the dashboard).
    res.set({ 'Cache-Control': 'private, max-age=86400', 'Accept-Ranges': 'bytes', 'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': "default-src 'none'; frame-ancestors 'self'" }).type(ref.type);
    const ranges = req.range(bytes.length);
    if (ranges === -1) { res.set('Content-Range', 'bytes */' + bytes.length).status(416).end(); return; }
    if (Array.isArray(ranges) && ranges.type === 'bytes' && ranges.length === 1) {
      const { start, end } = ranges[0]!;
      res.set('Content-Range', 'bytes ' + start + '-' + end + '/' + bytes.length).status(206).send(bytes.subarray(start, end + 1));
      return;
    }
    res.send(bytes);
  });

  router.get('/api/post-preview/document', requireRole(auth, 'admin', 'founder', 'affiliate'), async (req, res) => {
    const input = req.query['url'];
    if (typeof input !== 'string' || input.length > 2000 || !URL.canParse(input)) { res.sendStatus(422); return; }
    const ext = postFileExtension(new URL(input).pathname);
    if (ext !== 'pdf' && ext !== 'txt') { res.sendStatus(422); return; }
    const file = await (publicWeb ?? webGet)(input, { maxBytes: POST_FILE_LIMIT });
    if (!file || !matchesPostFile(file.bytes, ext === 'pdf' ? 'application/pdf' : 'text/plain')) { res.sendStatus(404); return; }
    res.set({ 'Cache-Control': 'private, max-age=120', 'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': "default-src 'none'; frame-ancestors 'self'" })
      .type(ext === 'pdf' ? 'application/pdf' : 'text/plain').send(file.bytes);
  });

  router.get('/api/post-preview/image', requireRole(auth, 'admin', 'founder', 'affiliate'), async (req, res) => {
    const result = await readSitePicture(req.query['url'], publicWeb);
    if (!result.ok) { res.sendStatus(404); return; }
    res.set('Cache-Control', 'private, max-age=300').type(result.type).send(result.bytes);
  });

  router.get('/api/post-preview', requireRole(auth, 'admin', 'founder', 'affiliate'), async (req, res) => {
    const url = req.query['url'];
    if (typeof url !== 'string' || url.length > 2000) { res.sendStatus(422); return; }
    res.set('Cache-Control', 'private, max-age=120');
    if (/^https?:\/\/(?:www\.|mobile\.)?(?:x|twitter)\.com\//i.test(url)) {
      const result = await readXPost(url, publicFetch);
      res.json(result.ok ? { message: result.message } : {});
    } else if (readVideoAddress(url)?.platform === 'tiktok') {
      const target = readVideoAddress(url)?.id ? url : (await (publicWeb ?? webGet)(url, { maxBytes: 2_000_000 }))?.url ?? url;
      const result = await resolveVideo(target, publicFetch, PASTED_PICTURE_MAX);
      res.json(result.ok ? { video: result.video } : {});
    } else {
      const result = await readPost(url, undefined, publicWeb);
      res.json(result.ok ? { post: result.post } : {});
    }
  });

  router.post('/api/creator/matches/:associationId/posts', affiliate, json, async (req, res) => {
    const body = bodyOf(req);
    // A TikTok share link (vm.tiktok.com, tiktok.com/t/…, what the app's Share copies) names no video until it
    // is followed (2026-11-29): kept as it was, the Founder's Live Posts had no still and no player for it. It is
    // followed here, as the post preview does, and kept as the video's own address; a post's address can't change
    // once it is handed in. One that leads nowhere is kept as it was pasted.
    let url = body['url'];
    if (typeof url === 'string' && url.length <= 2000 && readVideoAddress(url)?.platform === 'tiktok' && !readVideoAddress(url)?.id) {
      const landed = (await (publicWeb ?? webGet)(url, { maxBytes: 2_000_000 }).catch(() => null))?.url;
      const video = landed ? readVideoAddress(landed) : null;
      if (video?.platform === 'tiktok' && video.id) url = video.url;
    }
    const result = await submitMatchPost(db, {
      userId: req.authUser?.id ?? '',
      associationId: param(req, 'associationId'),
      url,
      channel: body['channel'],
      caption: body['caption'],
      description: body['description'],
      // The picture they chose for it, and how it is framed (2026-12-01): absent from an older client.
      ...(body['picture'] !== undefined ? { picture: body['picture'] } : {}),
      ...(body['pictureCrop'] !== undefined ? { pictureCrop: body['pictureCrop'] } : {}),
      ...(body['pictureCropTile'] !== undefined ? { pictureCropTile: body['pictureCropTile'] } : {}),
      // The video from its page a community's post is shown by (2026-12-02): absent from an older client.
      ...(body['video'] !== undefined ? { video: body['video'] } : {}),
    }, storage, publicWeb);
    if (!result.ok) {
      sendRefusal(res, result, 'Your post was not handed in');
      return;
    }
    if (!result.alreadyHandedIn) {
      // A community post's own icon, kept in the background (2026-12-03).
      askForPostIcons([{ ...result.post, siteIcon: null }]);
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
    // A post handed in as a link has its page read now, apart from this answer (2026-12-01, the owner: a newsletter
    // "didn't fetch the heading or title"): its title, and its picture where its affiliate chose none. So Admin sees
    // it as the dashboard will draw it while checking it.
    if (postStills && !result.alreadyHandedIn && !result.post.url.startsWith('/api/post-media/')) {
      const submissionId = result.post.id;
      void keepPostStill(db, submissionId, postStills.fetch, postStills.web).catch((error: unknown) => {
        logger.warn({ err: error, submissionId }, 'handed-in post not read');
      });
    }
  });

  /**
   * The pictures on the page an affiliate is handing in (2026-12-01): a newsletter's, for them to choose its picture
   * from. Only for one of their own partnerships. Read from the public page, and nothing is stored.
   */
  router.get('/api/creator/matches/:associationId/page-pictures', affiliate, async (req, res) => {
    const result = await listMatchPagePictures(db, { userId: req.authUser?.id ?? '', associationId: param(req, 'associationId'), url: req.query['url'] }, publicWeb);
    if (!result.ok) {
      sendRefusal(res, result, 'The page could not be read');
      return;
    }
    res.setHeader('Cache-Control', 'private, no-store');
    res.json({ pictures: result.pictures, videos: result.videos });
  });

  /**
   * One of those pictures, for the affiliate's browser to draw (2026-12-01), as Admin's are
   * (`/api/admin/affiliate-channel/site-picture`): only ever a PNG, JPEG, WebP or GIF, sent as what its bytes are.
   */
  router.get('/api/creator/matches/:associationId/page-picture', affiliate, async (req, res) => {
    const result = await matchPagePicture(db, { userId: req.authUser?.id ?? '', associationId: param(req, 'associationId'), url: req.query['url'] }, publicWeb);
    if (!result.ok) {
      sendRefusal(res, result, 'That picture could not be read');
      return;
    }
    res.setHeader('Content-Type', result.type);
    res.setHeader('Cache-Control', 'private, max-age=600');
    res.setHeader('Content-Disposition', 'inline');
    res.end(result.bytes);
  });

  /** The affiliate changes what they wrote about one of their posts, and where it went up (2026-11-30). */
  router.patch('/api/creator/matches/:associationId/posts/:postId', affiliate, json, async (req, res) => {
    const body = bodyOf(req);
    const result = await editMatchPost(db, {
      userId: req.authUser?.id ?? '',
      associationId: param(req, 'associationId'),
      postId: param(req, 'postId'),
      caption: body['caption'],
      description: body['description'],
      channel: body['channel'],
      ...(body['pictureCrop'] !== undefined ? { pictureCrop: body['pictureCrop'] } : {}),
      ...(body['pictureCropTile'] !== undefined ? { pictureCropTile: body['pictureCropTile'] } : {}),
    });
    if (!result.ok) {
      sendRefusal(res, result, 'Your post was not changed');
      return;
    }
    res.json({ post: result.post });
  });

  /** The affiliate takes one of their posts back (2026-11-30): it stops counting and the Founder no longer sees it. */
  router.delete('/api/creator/matches/:associationId/posts/:postId', affiliate, async (req, res) => {
    const result = await withdrawMatchPost(db, {
      userId: req.authUser?.id ?? '',
      associationId: param(req, 'associationId'),
      postId: param(req, 'postId'),
    });
    if (!result.ok) {
      sendRefusal(res, result, 'Your post was not removed');
      return;
    }
    res.json({ removed: true });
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
      // An upload never changes under its id: held for an hour, the founder's logo and product shots are there at once
      // each time the affiliate's dashboard draws them again (2026-11-29, the owner: they lagged or didn't show).
      res.setHeader('Cache-Control', 'private, max-age=3600');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
      if (/^(audio|video)\//.test(object.contentType)) {
        const bytes = object.body;
        res.set('Accept-Ranges', 'bytes');
        const ranges = req.range(bytes.length);
        if (ranges === -1) { res.set('Content-Range', 'bytes */' + bytes.length).status(416).end(); return; }
        if (Array.isArray(ranges) && ranges.type === 'bytes' && ranges.length === 1) {
          const { start, end } = ranges[0]!;
          res.set('Content-Range', `bytes ${start}-${end}/${bytes.length}`).status(206).send(bytes.subarray(start, end + 1));
          return;
        }
      }
      res.send(object.body);
    } catch {
      res.status(404).json({ error: 'not_found' });
    }
  });

  return router;
}
