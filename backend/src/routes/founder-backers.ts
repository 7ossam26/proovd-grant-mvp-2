/**
 * The Founder's real backers, for the Backers page of their homepage
 * (2026-11-29): every pre-order the campaign page's checkout has taken, newest
 * first, with the plan, the amount, where it stands, which affiliate it came
 * through, and the backer's answers where they allowed it. The rules for who
 * sees what are in `reservations/founder-backers.ts`.
 *
 * Its own router beside `founder-home.ts`, campaign-scoped as that one is: the
 * session decides whose campaign it is, never the parameter, and a campaign
 * that is somebody else's answers exactly what one that does not exist does.
 *
 * Read only. Nothing here writes, and nothing needs a fresh sign-in or an audit
 * row: it shows the Founder what §19 already shares with them.
 */

import { Router, json } from 'express';
import type express from 'express';
import type { Database } from '../db/client.js';
import type { Auth } from '../auth/auth.js';
import { requireRole } from '../auth/guards.js';
import { findFounderCampaign } from '../workspace/service.js';
import { isCampaignId } from '../founder-notifications/feed.js';
import { readFounderHomeBackers } from '../reservations/founder-backers.js';
import { answerBackerQuestion } from '../campaign/backer-faq-answers.js';
import type { AuditWriter } from '../auth/audit.js';

export const FOUNDER_BACKERS_PATH = '/api/founder/campaigns/:campaignId/home/backers';

export interface FounderBackersRouterDeps {
  db: Database;
  auth: Auth;
  /** For answering a backer's question into the FAQ (2026-11-29). */
  audit: AuditWriter;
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

export function createFounderBackersRouter(deps: FounderBackersRouterDeps): Router {
  const { db, auth, audit } = deps;
  const router = Router();
  const founder = requireRole(auth, 'founder');

  router.get(FOUNDER_BACKERS_PATH, founder, async (req, res) => {
    const campaignId = String(req.params['campaignId'] ?? '');
    // Checked before the query: an id that is not one would be an error from the database, not a 404.
    const campaign = isCampaignId(campaignId)
      ? await findFounderCampaign(db, { campaignId, founderUserId: req.authUser?.id ?? '' })
      : null;
    if (!campaign) {
      notFound(res);
      return;
    }
    // Backers' emails and words: nothing between should keep a copy.
    res.setHeader('Cache-Control', 'private, no-store');
    res.json({ backers: await readFounderHomeBackers(db, campaign.campaignId) });
  });

  /**
   * A backer's question, answered from the Questions screen (2026-11-29): into the campaign's FAQ, and to its
   * backers as an update where the Founder ticks it (`campaign/backer-faq-answers.ts`).
   */
  router.post(`${FOUNDER_BACKERS_PATH}/answers`, founder, json(), async (req, res) => {
    const campaignId = String(req.params['campaignId'] ?? '');
    const campaign = isCampaignId(campaignId)
      ? await findFounderCampaign(db, { campaignId, founderUserId: req.authUser?.id ?? '' })
      : null;
    if (!campaign) {
      notFound(res);
      return;
    }
    const body = (req.body ?? {}) as Record<string, unknown>;
    const result = await answerBackerQuestion(db, { audit }, {
      campaignId: campaign.campaignId,
      founderUserId: req.authUser?.id ?? '',
      question: body['question'],
      answer: body['answer'],
      update: body['update'],
    });
    if (!result.ok) {
      res.status(422).json({ error: result.code, title: 'The answer wasn’t saved', whatHappened: result.message, ...(result.next ? { next: result.next } : {}) });
      return;
    }
    res.json({ faq: result.faq, update: result.update, ...(result.updateProblem ? { updateProblem: result.updateProblem } : {}) });
  });

  return router;
}
