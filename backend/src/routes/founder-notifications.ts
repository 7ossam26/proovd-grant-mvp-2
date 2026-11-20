/**
 * The Founder's notifications (2026-11-19): the list on their homepage, what
 * is read in it, and which kinds of news they want.
 *
 * Its own router beside `founder-home.ts`, campaign-scoped as that one is: the
 * session decides whose campaign it is, never the parameter, and a campaign
 * that is somebody else's answers exactly what one that does not exist does.
 *
 * Apart from `routes/notifications.ts`, which lists the emails Proovd sent and
 * keeps no read state on purpose. This is the feed a Founder asked for on the
 * page itself: read and unread are the point of it.
 *
 * Nothing here needs a fresh sign-in or an audit row: reading a list and
 * marking it read move nothing, and a preference is the Founder's own.
 */

import { Router } from 'express';
import express from 'express';
import type { Database } from '../db/client.js';
import type { Auth } from '../auth/auth.js';
import { requireRole } from '../auth/guards.js';
import { findFounderCampaign } from '../workspace/service.js';
import {
  isCampaignId,
  markFounderNotificationsRead,
  readFounderNotificationPreferences,
  readFounderNotifications,
  saveFounderNotificationPreferences,
} from '../founder-notifications/feed.js';

export const FOUNDER_NOTIFICATIONS_PATH = '/api/founder/campaigns/:campaignId/notifications';

export interface FounderNotificationsRouterDeps {
  db: Database;
  auth: Auth;
}

function notFound(res: express.Response): void {
  res.status(404).json({
    error: 'not_found',
    title: 'Campaign not found',
    whatHappened: 'We could not find that campaign on your account.',
    next: 'Go back to your campaigns. If you think this is wrong, contact support.',
    support: '/support',
  });
}

export function createFounderNotificationsRouter(deps: FounderNotificationsRouterDeps): Router {
  const { db, auth } = deps;
  const router = Router();
  const founder = requireRole(auth, 'founder');
  const json = express.json({ limit: '16kb' });

  async function resolve(req: express.Request, res: express.Response): Promise<string | null> {
    const campaignId = String(req.params['campaignId'] ?? '');
    // Checked before the query: an id that is not one would be an error from the database, not a 404.
    const campaign = isCampaignId(campaignId)
      ? await findFounderCampaign(db, { campaignId, founderUserId: req.authUser?.id ?? '' })
      : null;
    if (!campaign) {
      notFound(res);
      return null;
    }
    return campaign.campaignId;
  }

  /** The newest notifications, how many are unread, and what is switched on. */
  router.get(FOUNDER_NOTIFICATIONS_PATH, founder, async (req, res) => {
    const campaignId = await resolve(req, res);
    if (!campaignId) return;
    const [feed, preferences] = await Promise.all([
      readFounderNotifications(db, { campaignId }),
      readFounderNotificationPreferences(db, campaignId),
    ]);
    res.json({ ...feed, preferences });
  });

  /** Marks the ones named read, or all of them when none are named. */
  router.post(`${FOUNDER_NOTIFICATIONS_PATH}/read`, founder, json, async (req, res) => {
    const campaignId = await resolve(req, res);
    if (!campaignId) return;
    const given = (req.body as { ids?: unknown } | undefined)?.ids;
    if (given !== undefined && (!Array.isArray(given) || given.some((id) => typeof id !== 'string'))) {
      res.status(400).json({
        error: 'invalid',
        title: 'Those notifications were not marked',
        whatHappened: 'The list of notifications to mark as read could not be understood.',
        next: 'Nothing has changed. Reload and try again.',
      });
      return;
    }
    res.json(await markFounderNotificationsRead(db, { campaignId, ids: given as string[] | undefined }));
  });

  /** Switches kinds of news on or off; only the groups named change. */
  router.put(`${FOUNDER_NOTIFICATIONS_PATH}/preferences`, founder, json, async (req, res) => {
    const campaignId = await resolve(req, res);
    if (!campaignId) return;
    const result = await saveFounderNotificationPreferences(db, { campaignId, patch: req.body });
    if (!result.ok) {
      res.status(400).json({
        error: 'invalid',
        title: 'Your notification settings were not saved',
        whatHappened: result.message,
        next: 'Nothing has changed.',
      });
      return;
    }
    res.json({ preferences: result.preferences });
  });

  return router;
}
