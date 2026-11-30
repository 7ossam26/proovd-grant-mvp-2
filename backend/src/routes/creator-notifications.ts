/**
 * The Creator's notifications (2026-11-29): the list behind the bell on their
 * homepage, and what is read in it. The Creator's counterpart to
 * `founder-notifications.ts`.
 *
 * The same guard as `GET /api/creator/matches`, and mounted after the
 * `/api/creator` gates as that router is: whose list it is comes from the
 * session's own affiliate record, never from the request. An account that is
 * not linked to one has an empty list.
 *
 * Apart from `routes/notifications.ts`, the history of emails Proovd sent,
 * which keeps no read state on purpose. Reading a list and marking it read move
 * nothing, so neither needs a fresh sign-in or an audit row.
 */

import { Router } from 'express';
import express from 'express';
import type { Database } from '../db/client.js';
import type { Auth } from '../auth/auth.js';
import { requireRole } from '../auth/guards.js';
import { markCreatorNotificationsRead, readCreatorNotifications } from '../creator-notifications/feed.js';

export const CREATOR_NOTIFICATIONS_PATH = '/api/creator/notifications';

export interface CreatorNotificationsRouterDeps {
  db: Database;
  auth: Auth;
}

export function createCreatorNotificationsRouter(deps: CreatorNotificationsRouterDeps): Router {
  const { db, auth } = deps;
  const router = Router();
  const affiliate = requireRole(auth, 'affiliate');
  const json = express.json({ limit: '16kb' });

  /** The newest notifications, at most fifty, and how many of all of them are unread. */
  router.get(CREATOR_NOTIFICATIONS_PATH, affiliate, async (req, res) => {
    res.setHeader('Cache-Control', 'private, no-store');
    res.json(await readCreatorNotifications(db, { userId: req.authUser?.id ?? '' }));
  });

  /** Marks the ones named read, or all of them when none are named. */
  router.post(`${CREATOR_NOTIFICATIONS_PATH}/read`, affiliate, json, async (req, res) => {
    res.setHeader('Cache-Control', 'private, no-store');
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
    res.json(await markCreatorNotificationsRead(db, { userId: req.authUser?.id ?? '', ids: given as string[] | undefined }));
  });

  return router;
}
