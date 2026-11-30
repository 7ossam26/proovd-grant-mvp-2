/**
 * Admin's service keys (2026-11-30): the Apify token Admin's account imports run on, which Admin can change here
 * rather than in the server's environment (`integrations/apify-token.ts`). Reading where it stands is an Admin's;
 * changing it also needs a recent sign-in, as every sensitive Admin write does. The token itself never comes back.
 */

import express, { Router, type RequestHandler } from 'express';
import type { Database } from '../db/client.js';
import type { Auth } from '../auth/auth.js';
import { requireAdmin, requireFreshSession } from '../auth/guards.js';
import { readAdminReauthWindowSeconds } from '../settings/service.js';
import type { ApifyTokens } from '../integrations/apify-token.js';

export const ADMIN_APIFY_PATH = '/api/admin/integrations/apify';

export function createAdminIntegrationsRouter({ db, auth, apify }: { db: Database; auth: Auth; apify: ApifyTokens }): Router {
  const router = Router();
  const admin = requireAdmin(auth);
  const fresh = requireFreshSession(auth, () => readAdminReauthWindowSeconds(db));
  const json: RequestHandler = express.json({ limit: '8kb' });
  const actorOf = (req: express.Request) => `user:${req.authUser?.id ?? 'unknown'}`;
  const reauthOf = (req: express.Request) =>
    req.authSession ? `session_established_at=${req.authSession.createdAt.toISOString()}` : 'session_unavailable';

  router.get(ADMIN_APIFY_PATH, admin, async (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({ apify: await apify.status() });
  });

  router.put(ADMIN_APIFY_PATH, admin, fresh, json, async (req, res) => {
    const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
    const who = req.authUser as { name?: string | null; email?: string | null } | undefined;
    const result = await apify.save({ token: body['token'], actor: actorOf(req), actorName: who?.name?.trim() || who?.email || null, reauthContext: reauthOf(req) });
    if (!result.ok) {
      res.status(result.code === 'invalid_value' ? 400 : result.code === 'refused' ? 422 : 503)
        .json({ error: result.code, title: 'The token wasn’t saved', whatHappened: result.message, next: result.next });
      return;
    }
    res.setHeader('Cache-Control', 'no-store');
    res.json({ apify: result.status });
  });

  router.delete(ADMIN_APIFY_PATH, admin, fresh, async (req, res) => {
    const result = await apify.clear({ actor: actorOf(req), reauthContext: reauthOf(req) });
    res.setHeader('Cache-Control', 'no-store');
    res.json({ apify: result.status });
  });

  return router;
}
