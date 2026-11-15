/**
 * Local test invites — DEVELOPMENT ONLY.
 *
 * `POST /api/dev/founder-test-invite` creates a fresh test Founder with a real
 * invited draft (named by an optional `{"name": "…"}` body, "Maya Test …"
 * otherwise) and returns its invitation link, so the whole Founder flow can
 * be walked against the real server without an Admin creating each invite by
 * hand. The frontend's `/draft/reference` (pitch-demo builds only) calls it and
 * forwards to the new link, so every visit starts a brand-new invite.
 *
 * `app.ts` mounts this router only when `nodeEnv === 'development'`; in every
 * other environment the path does not exist. It deliberately has no Admin
 * guard, which is why it must never be mounted anywhere else.
 *
 * It runs the same steps, in the same order, as the Admin directory's
 * create-and-invite route, except that it ends with `createManualInvitationLink`
 * (a link, no email) instead of `sendInvitation`. Nothing is skipped: the
 * Application Review gate and every other rule applies to these Founders.
 *
 * `POST /api/dev/founder-test-invite/campaigns/:campaignId/approve-review`
 * stands in for the Admin's "Approve application" on a TEST Founder only, so a
 * walk does not stop at Application Review. It records the same decision the
 * Admin route records (opening the round first if the Founder has not yet), with
 * a `system:dev-test-invite` reviewer, and refuses any campaign whose Founder
 * was not created by this router.
 */

import express, { Router } from 'express';
import { desc, eq } from 'drizzle-orm';
import { campaignDrafts, founderProspects } from '../db/schema/invitations.js';
import { campaignApplicationReviews } from '../db/schema/admin-founder-panel.js';
import {
  decideApplicationReview,
  openApplicationReview,
  updateInvitePrefills,
} from '../founders/panel/service.js';
import type { Database } from '../db/client.js';
import type { AuditWriter } from '../auth/audit.js';
import type { TokenService } from '../auth/token-service.js';
import {
  addFounder,
  recordInvitationSender,
  updateFounderField,
  type ActorContext,
} from '../founders/mutations.js';
import {
  composeInvitation,
  createManualInvitationLink,
  type InvitationContext,
} from '../invitations/service.js';
import { setCampaignPath } from '../vetting/service.js';

export interface DevTestInviteDeps {
  db: Database;
  audit: AuditWriter;
  tokens: TokenService;
  context: InvitationContext;
}

export const DEV_TEST_INVITE_PATH = '/api/dev/founder-test-invite';
export const devApproveReviewPath = (campaignId: string) =>
  `${DEV_TEST_INVITE_PATH}/campaigns/${encodeURIComponent(campaignId)}/approve-review`;

/** Marks every Founder this router creates; the approve route only acts on these. */
export const TEST_INVITE_SOURCE = 'Local test invite';

const ACTOR = 'system:dev-test-invite';
// Satisfies both the founder-mutation and the Admin-panel actor shapes.
const WHO = {
  actor: ACTOR,
  mfaContext: 'development_only_test_invite',
  reauthContext: 'development_only_test_invite',
} satisfies ActorContext;

/** The sample a test invite carries. Recognisably fake, so it is easy to bulk-delete later. */
const SAMPLE = {
  productName: 'Maya Labs',
  problem:
    'Independent physiotherapists lose hours every week to last-minute cancellations they cannot refill.',
  solution:
    'A waitlist that texts the next patient the moment a slot opens, so the clinic stays full.',
  whatWeUnderstood:
    'A scheduling tool for independent physiotherapists that fills cancelled slots from a waitlist.',
  whyInvited: 'This is a local test invite created for walking the Founder flow.',
  expectedSetupTime: 'About two hours of your time, spread over a week or two.',
  senderName: 'Seif',
  senderEmail: 'seif@example.com',
  owner: 'Seif',
  viewsCount: 24_800,
};

/** The token is the path segment after `/draft/`; the link's host depends on configuration. */
function tokenOf(invitationUrl: string): string | null {
  const match = /\/draft\/([^/?#]+)/.exec(invitationUrl);
  return match?.[1] ? decodeURIComponent(match[1]) : null;
}

export function createDevTestInviteRouter({ db, audit, tokens, context }: DevTestInviteDeps): Router {
  const router = Router();
  const mutations = { db, audit };

  // Its own body parsing, like every router here (app.ts has no global one).
  router.post(DEV_TEST_INVITE_PATH, express.json({ limit: '1kb' }), async (req, res, next) => {
    const fail = (step: string, message: string) =>
      res.status(422).json({
        error: 'test_invite_failed',
        title: 'The test invite was not created',
        whatHappened: `${step}: ${message}`,
        next: 'Check the backend log, or create the invite from the Admin Founders panel.',
      });

    try {
      const stamp = new Date().toISOString().replace(/[-:T.Z]/g, '').slice(4, 14);
      // An optional `name` ({"name":"Mohab"}) names the test Founder; without
      // one it is "Maya Test …" as before. Its address stays a fake one.
      const body = req.body as { name?: unknown } | undefined;
      const name = typeof body?.name === 'string' ? body.name.trim().replace(/\s+/g, ' ').slice(0, 80) : '';
      const handle = name.toLowerCase().replace(/[^a-z0-9]+/g, '.').replace(/^\.+|\.+$/g, '') || 'maya';
      const created = await addFounder(
        mutations,
        {
          legalName: name || `Maya Test ${stamp}`,
          email: `${handle}.test.${stamp}.${Math.random().toString(36).slice(2, 6)}@example.com`,
          productName: SAMPLE.productName,
          invitationSource: TEST_INVITE_SOURCE,
          internalOwner: SAMPLE.owner,
          problem: SAMPLE.problem,
          solution: SAMPLE.solution,
        },
        WHO,
      );

      const business = await updateFounderField(
        mutations,
        { prospectId: created.prospectId, key: 'bizLegal', value: SAMPLE.productName },
        WHO,
      );
      if (!business.ok) return fail('Business', business.message);

      const path = await setCampaignPath(db, created.draftId, { type: 'pre_build', actor: ACTOR });
      if (!path.ok) return fail('Campaign path', path.message);

      // The reach screen's figure is an Admin prefill; without one it counts to 0.
      const prefills = await updateInvitePrefills(db, WHO, {
        draftId: created.draftId,
        patch: { viewsCount: SAMPLE.viewsCount },
      });
      if (!prefills.ok) return fail('Reach number', prefills.message);

      const composed = await composeInvitation(db, created.draftId, {
        whatWeUnderstood: SAMPLE.whatWeUnderstood,
        whyInvited: SAMPLE.whyInvited,
        expectedSetupTime: SAMPLE.expectedSetupTime,
        actor: ACTOR,
      });
      if (!composed.ok) return fail('Invitation', composed.message);

      const sender = await recordInvitationSender(
        mutations,
        { draftId: created.draftId, senderName: SAMPLE.senderName, senderEmail: SAMPLE.senderEmail },
        WHO,
      );
      if (!sender.ok) return fail('Sender', sender.message);

      const link = await createManualInvitationLink(
        { db, tokens },
        { draftId: created.draftId, actor: ACTOR, context },
      );
      if (!link.ok) {
        return fail('Link', link.message + (link.unresolved?.length ? ` (${link.unresolved.join(', ')})` : ''));
      }

      const token = tokenOf(link.invitationUrl);
      if (!token) return fail('Link', 'The invitation link had no token in it.');

      res.status(201).json({
        token,
        path: `/draft/${encodeURIComponent(token)}`,
        prospectId: created.prospectId,
        campaignId: created.campaignId,
      });
    } catch (error) {
      next(error);
    }
  });

  router.post(`${DEV_TEST_INVITE_PATH}/campaigns/:campaignId/approve-review`, async (req, res, next) => {
    const campaignId = req.params['campaignId'] as string;
    const refused = (status: number, whatHappened: string) =>
      res.status(status).json({
        error: 'test_approval_refused',
        title: 'The application was not approved',
        whatHappened,
        next: 'Approve it from the Admin Founders panel instead.',
      });

    try {
      if (!/^[0-9a-f-]{36}$/i.test(campaignId)) return refused(404, 'There is no campaign at that address.');
      const [owner] = await db
        .select({ source: founderProspects.invitationSource })
        .from(campaignDrafts)
        .innerJoin(founderProspects, eq(founderProspects.id, campaignDrafts.prospectId))
        .where(eq(campaignDrafts.campaignId, campaignId))
        .limit(1);
      if (!owner) return refused(404, 'There is no campaign at that address.');
      if (owner.source !== TEST_INVITE_SOURCE) {
        return refused(403, 'Only Founders created by /draft/reference can be approved this way.');
      }

      // Read the latest round first: opening a round after a decided one starts a
      // NEW round, so pressing approve twice would otherwise approve twice.
      const [latest] = await db
        .select({ outcome: campaignApplicationReviews.outcome })
        .from(campaignApplicationReviews)
        .where(eq(campaignApplicationReviews.campaignId, campaignId))
        .orderBy(desc(campaignApplicationReviews.round))
        .limit(1);
      if (latest?.outcome === 'approved') {
        res.json({ alreadyApproved: true });
        return;
      }

      const opened = await openApplicationReview(db, WHO, { campaignId });
      if (!opened.ok) return refused(422, opened.message);
      const decided = await decideApplicationReview(db, WHO, {
        campaignId,
        outcome: 'approved',
        internalReason: 'Approved by the local test-invite shortcut (development only).',
      });
      if (!decided.ok) return refused(422, decided.message);
      res.json({ review: decided.review, alreadyApproved: false });
    } catch (error) {
      next(error);
    }
  });

  return router;
}
