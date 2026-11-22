/**
 * First-post submission and verification — Spec §17, §33.4.7, §33.4.8.
 *
 * §17 steps 4–5: a Creator submits the public post URL, and Admin verifies the
 * live post against the seven checks. The three outcomes and their effects:
 *
 *   passed            → valid post-activation traffic stays provisionally
 *                       attributable and may later finalize (Phase 14b/19).
 *   correction_needed → pause the Creator's link, name the exact correction and
 *                       its due time, and prevent invalid earnings finalizing.
 *   rejected          → pause the link, open an enforcement review, preserve the
 *                       evidence. The public launch is NOT reversed.
 *
 * ── Verification releases US$0 (§33.4.7) ────────────────────────────────────
 * Nothing here writes a payment flag, touches an allocation, or moves money.
 * The outcome decides only whether traffic through the link may finalize — a
 * compliance gate, never a payment trigger. §33.4.7 tests exactly this.
 *
 * ── A rejection pauses the Creator, not the campaign (§33.4.8) ───────────────
 * The pause is on the tracking link (`paused_at`) and the association (active →
 * paused). `campaigns.status` is never touched: a rejected post leaves the page
 * live. The absence of any write to `campaigns` here is the enforcement.
 *
 * ── Duplicate verification is idempotent (§33.4.6) ──────────────────────────
 * Verification is a conditional UPDATE from `submitted`; a second verify of an
 * already-decided submission matches nothing and returns `already_verified`,
 * so no second transition, no second pause, and no second message.
 *
 * ── A pass starts the campaign's sim (2026-11-19) ───────────────────────────
 * The first post Admin passes for a campaign starts its sim at day 1
 * (`campaign/sim.ts`), in the same transaction, so a post is never passed
 * without it. That is one number for the dashboards to draw from. It is not a
 * lifecycle change: `campaigns.status` and the launch are still never touched.
 * A later pass leaves the day where Admin moved it.
 *
 * ── An accepted post can be removed (2026-11-20) ────────────────────────────
 * Admin may take a passed post off afterwards (`removeAcceptedPost`). It is
 * the one change a decided post can still take, and it is not a fourth §17
 * outcome: the post becomes `removed`, so it stops counting as accepted
 * everywhere, and nothing else follows. The affiliate's link and association
 * stay as they were, no enforcement opens, and no money moves.
 *
 * The sim day stays where it is, even when the post was the campaign's only
 * accepted one. The day moves only when Admin moves it; a removal that reset it
 * would throw away the day Admin had walked the campaign to, and would restart
 * it at day 1 on the next accept. Admin can move it back by hand.
 */

import { and, desc, eq, isNull, sql } from 'drizzle-orm';
import type { Database } from '../db/client.js';
import { campaignAffiliateAssociations } from '../db/schema/domain.js';
import { trackingLinks } from '../db/schema/decisions.js';
import { creatorPostSubmissions, type CreatorPostSubmission } from '../db/schema/launch.js';
import type { AuditWriter } from '../auth/audit.js';
import { transitionAssociation } from '../affiliates/recruitment.js';
import { OUTCOME_EFFECTS, checklistComplete, failedChecks, type PostOutcome } from './logic.js';
import { readSimDay, startSim } from '../campaign/sim.js';
import { affiliateHandleOf, tellFounder } from '../founder-notifications/feed.js';

type Executor = Pick<Database, 'select' | 'insert' | 'update'>;

export interface PostVerificationDeps {
  audit: AuditWriter;
}

/* ── Submit (§17 step 4) ───────────────────────────────────────────────────── */

export type SubmitOutcome =
  | { status: 'submitted'; submission: CreatorPostSubmission; alreadyExisted: boolean }
  | { status: 'not_found' }
  | { status: 'not_active'; message: string };

/**
 * A Creator submits a post URL. It is refused unless their tracking link has
 * been activated — a post carries a working link, and a working link exists only
 * after step 2 (this is "posts third", after "links second"). A `paused` Creator
 * may still resubmit, because that is exactly how a correction is fixed; a Creator
 * who has not launched (`ready`, link inactive) cannot. Re-submitting the exact
 * same URL is idempotent by the unique (association,url) index; a different URL is
 * a new submission (a resubmission after a correction).
 */
export async function submitPost(
  db: Database,
  deps: PostVerificationDeps,
  input: { associationId: string; postUrl: string; channel?: string | undefined; submittedBy: string; now?: Date },
): Promise<SubmitOutcome> {
  const now = input.now ?? new Date();

  const [association] = await db
    .select({ id: campaignAffiliateAssociations.id, campaignId: campaignAffiliateAssociations.campaignId, status: campaignAffiliateAssociations.status })
    .from(campaignAffiliateAssociations)
    .where(eq(campaignAffiliateAssociations.id, input.associationId))
    .limit(1);
  if (!association) return { status: 'not_found' };

  const [link] = await db
    .select({ active: trackingLinks.active, pausedAt: trackingLinks.pausedAt })
    .from(trackingLinks)
    .where(eq(trackingLinks.associationId, input.associationId))
    .limit(1);

  const launched = link?.active === true;
  const canPost = association.status === 'active' || association.status === 'paused';
  if (!launched || !canPost) {
    return {
      status: 'not_active',
      message:
        'Your tracking link is not live yet, so there is no working link to post. Submit your post once the campaign is live.',
    };
  }

  const [inserted] = await db
    .insert(creatorPostSubmissions)
    .values({
      associationId: input.associationId,
      campaignId: association.campaignId,
      postUrl: input.postUrl,
      channel: input.channel ?? null,
      submittedAt: now,
      submittedBy: input.submittedBy,
    })
    .onConflictDoNothing({ target: [creatorPostSubmissions.associationId, creatorPostSubmissions.postUrl] })
    .returning();

  if (inserted) {
    await deps.audit({
      action: 'creator_post.submitted',
      targetType: 'campaign_affiliate_association',
      targetId: input.associationId,
      internalReason: `first-post URL submitted for §17 verification`,
      newValue: { submissionId: inserted.id, postUrl: input.postUrl },
      actorId: input.submittedBy.replace(/^user:/, ''),
    });
    // The Founder's own list (2026-11-19): a post is in, and Proovd is checking it.
    await tellFounder(db, {
      campaignId: association.campaignId,
      kind: 'post_submitted',
      dedupeKey: `post_submitted:${inserted.id}`,
      detail: { who: await affiliateHandleOf(db, input.associationId), associationId: input.associationId },
    });
    return { status: 'submitted', submission: inserted, alreadyExisted: false };
  }

  // Idempotent re-submit of the same URL: return the existing row unchanged.
  const [existing] = await db
    .select()
    .from(creatorPostSubmissions)
    .where(
      and(
        eq(creatorPostSubmissions.associationId, input.associationId),
        eq(creatorPostSubmissions.postUrl, input.postUrl),
      ),
    )
    .limit(1);
  return { status: 'submitted', submission: existing!, alreadyExisted: true };
}

/* ── Verify (§17 step 5) ───────────────────────────────────────────────────── */

export type VerifyOutcome =
  | {
      status: 'verified';
      outcome: PostOutcome;
      submission: CreatorPostSubmission;
      linkPaused: boolean;
      associationPaused: boolean;
      associationResumed: boolean;
    }
  | { status: 'already_verified'; submission: CreatorPostSubmission }
  | { status: 'not_found' }
  | { status: 'checklist_incomplete'; failed: string[] };

export interface VerifyInput {
  submissionId: string;
  outcome: PostOutcome;
  /** The seven §17 checks, each with its recorded boolean result. */
  checklist: Record<string, boolean>;
  correctionDetail?: string | undefined;
  correctionDueAt?: Date | undefined;
  enforcementReason?: string | undefined;
  evidence?: Record<string, unknown> | undefined;
  actor: string;
  now?: Date;
}

/**
 * Admin records the §17 verification outcome. A `passed` outcome requires every
 * check true; a `correction_needed`/`rejected` outcome pauses the link and the
 * Creator and, for a rejection, opens enforcement and preserves evidence — and
 * moves no money and never touches the page launch.
 */
export async function verifyPost(
  db: Database,
  deps: PostVerificationDeps,
  input: VerifyInput,
): Promise<VerifyOutcome> {
  const now = input.now ?? new Date();
  const effect = OUTCOME_EFFECTS[input.outcome];

  // A pass must actually pass every check. A correction/rejection records which
  // checks failed but does not require the whole checklist to be complete.
  if (input.outcome === 'passed' && !checklistComplete(input.checklist)) {
    return { status: 'checklist_incomplete', failed: failedChecks(input.checklist) };
  }

  const result = await db.transaction(async (tx): Promise<VerifyOutcome> => {
    const [submission] = await tx
      .select()
      .from(creatorPostSubmissions)
      .where(eq(creatorPostSubmissions.id, input.submissionId))
      .for('update')
      .limit(1);
    if (!submission) return { status: 'not_found' };
    if (submission.status !== 'submitted') {
      // §33.4.6: a duplicate verification changes nothing.
      return { status: 'already_verified', submission };
    }

    const [updated] = await tx
      .update(creatorPostSubmissions)
      .set({
        status: input.outcome,
        verifiedAt: now,
        verifiedBy: input.actor,
        checklist: input.checklist,
        correctionDetail: input.correctionDetail ?? null,
        correctionDueAt: input.correctionDueAt ?? null,
        enforcementReason: effect.opensEnforcement ? (input.enforcementReason ?? 'serious breach') : null,
        evidence: effect.opensEnforcement ? (input.evidence ?? { note: 'evidence preserved for enforcement review' }) : (input.evidence ?? null),
        updatedAt: now,
      })
      .where(and(eq(creatorPostSubmissions.id, submission.id), eq(creatorPostSubmissions.status, 'submitted')))
      .returning();

    // The first post accepted for a campaign starts its sim at day 1; a later
    // one changes nothing. Before the link below, the order the launch takes
    // the two in (campaign, then links).
    const simStarted = input.outcome === 'passed' ? await startSim(tx, submission.campaignId) : false;

    let linkPaused = false;
    let associationPaused = false;
    let associationResumed = false;

    if (effect.pausesLink) {
      // Pause the link (keep active/activated_at — the 0017 CHECK still holds).
      const paused = await tx
        .update(trackingLinks)
        .set({
          pausedAt: now,
          pausedReason:
            input.outcome === 'rejected'
              ? 'first-post rejected (serious breach) — §17'
              : 'first-post correction required — §17',
          pausedBy: input.actor,
        })
        .where(and(eq(trackingLinks.associationId, submission.associationId), isNull(trackingLinks.pausedAt)))
        .returning({ id: trackingLinks.id });
      linkPaused = paused.length === 1;

      // Pause the Creator (active → paused). If already paused, this is a no-op.
      associationPaused = Boolean(
        await transitionAssociation(submission.associationId, 'active', 'paused', input.actor, tx),
      );
    } else {
      // Passed: if this Creator was paused by an earlier correction and has now
      // corrected it, resume the link and the association.
      const resumed = await tx
        .update(trackingLinks)
        .set({ pausedAt: null, pausedReason: null, pausedBy: null })
        .where(eq(trackingLinks.associationId, submission.associationId))
        .returning({ id: trackingLinks.id });
      if (resumed.length === 1) {
        associationResumed = Boolean(
          await transitionAssociation(submission.associationId, 'paused', 'active', input.actor, tx),
        );
      }
    }

    await deps.audit({
      action: `creator_post.${input.outcome}`,
      targetType: 'campaign_affiliate_association',
      targetId: submission.associationId,
      internalReason:
        `§17 first-post verification: ${input.outcome}. ` +
        (input.outcome === 'passed'
          ? 'Post-activation traffic stays provisionally attributable; no money released (§33.4.7).'
          : `Creator and link paused${effect.opensEnforcement ? ', enforcement review opened, evidence preserved' : ''}; ` +
            'invalid earnings blocked; the public launch is not reversed (§33.4.8).'),
      newValue: {
        submissionId: submission.id,
        outcome: input.outcome,
        failedChecks: failedChecks(input.checklist),
        linkPaused,
        associationPaused,
        associationResumed,
        ...(simStarted ? { simStarted: true, simDay: 1 } : {}),
      },
      actorId: input.actor.replace(/^admin:|^user:/, '') || null,
    });

    return {
      status: 'verified',
      outcome: input.outcome,
      submission: updated ?? submission,
      linkPaused,
      associationPaused,
      associationResumed,
    };
  });

  // The Founder's own list (2026-11-19): told when Proovd approves a post, which is when it starts to count for them.
  if (result.status === 'verified' && result.outcome === 'passed') {
    await tellFounder(db, {
      campaignId: result.submission.campaignId,
      kind: 'post_approved',
      dedupeKey: `post_approved:${result.submission.id}`,
      detail: {
        who: await affiliateHandleOf(db, result.submission.associationId),
        associationId: result.submission.associationId,
      },
    });
  }

  return result;
}

/* ── Remove an accepted post (2026-11-20) ──────────────────────────────────── */

export type RemoveOutcome =
  | { status: 'removed'; submission: CreatorPostSubmission }
  /** Not an accepted post: still waiting, sent back, rejected, or removed already. Nothing changed. */
  | { status: 'not_accepted'; submission: CreatorPostSubmission }
  | { status: 'not_found' };

/**
 * Admin removes a post it had accepted. Only a `passed` post can be removed;
 * anything else is answered as it stands and changes nothing, so a second
 * removal is a no-op.
 *
 * The row keeps who decided last and when, as every decision does: `verifiedBy`
 * and `verifiedAt` become the Admin who removed it and the moment they did. Who
 * accepted it, and when, goes into the audit event as its prior value, beside
 * the `creator_post.passed` event the acceptance wrote. The seven checks stay
 * on the row as they were recorded.
 *
 * Nothing else is touched: not the affiliate's link or association, not the
 * campaign, and not its sim day (see the head of this file).
 */
export async function removeAcceptedPost(
  db: Database,
  deps: PostVerificationDeps,
  input: { submissionId: string; actor: string; now?: Date },
): Promise<RemoveOutcome> {
  const now = input.now ?? new Date();

  return db.transaction(async (tx): Promise<RemoveOutcome> => {
    const [submission] = await tx
      .select()
      .from(creatorPostSubmissions)
      .where(eq(creatorPostSubmissions.id, input.submissionId))
      .for('update')
      .limit(1);
    if (!submission) return { status: 'not_found' };
    if (submission.status !== 'passed') return { status: 'not_accepted', submission };

    const [updated] = await tx
      .update(creatorPostSubmissions)
      .set({ status: 'removed', verifiedAt: now, verifiedBy: input.actor, updatedAt: now })
      .where(and(eq(creatorPostSubmissions.id, submission.id), eq(creatorPostSubmissions.status, 'passed')))
      .returning();

    // For the trail: how many accepted posts the campaign has left, and the day its sim was left on.
    const [left] = await tx
      .select({ accepted: sql<number>`count(*)::int` })
      .from(creatorPostSubmissions)
      .where(and(eq(creatorPostSubmissions.campaignId, submission.campaignId), eq(creatorPostSubmissions.status, 'passed')));
    const simDay = await readSimDay(tx, submission.campaignId);

    await deps.audit(
      {
        action: 'creator_post.removed',
        targetType: 'campaign_affiliate_association',
        targetId: submission.associationId,
        internalReason:
          'Admin removed a post it had accepted. It no longer counts as an accepted post and is not shown to the Founder. ' +
          'The affiliate, their link and the campaign’s sim day are left as they were; no money moves (§33.4.7).',
        priorValue: {
          status: 'passed',
          verifiedAt: submission.verifiedAt?.toISOString() ?? null,
          verifiedBy: submission.verifiedBy,
        },
        newValue: {
          submissionId: submission.id,
          outcome: 'removed',
          postUrl: submission.postUrl,
          acceptedPostsLeft: left?.accepted ?? 0,
          simDay,
        },
        actorId: input.actor.replace(/^admin:|^user:/, '') || null,
      },
      tx,
    );

    return { status: 'removed', submission: updated ?? submission };
  });
}

/* ── Reads ─────────────────────────────────────────────────────────────────── */

export async function findSubmission(
  db: Executor,
  submissionId: string,
): Promise<CreatorPostSubmission | null> {
  const [row] = await db
    .select()
    .from(creatorPostSubmissions)
    .where(eq(creatorPostSubmissions.id, submissionId))
    .limit(1);
  return row ?? null;
}

/** The Creator's most recent submission for one association. */
export async function findLatestSubmission(
  db: Executor,
  associationId: string,
): Promise<CreatorPostSubmission | null> {
  const [row] = await db
    .select()
    .from(creatorPostSubmissions)
    .where(eq(creatorPostSubmissions.associationId, associationId))
    .orderBy(desc(creatorPostSubmissions.submittedAt))
    .limit(1);
  return row ?? null;
}

/** Every submission on a campaign, for the Admin verification panel. */
export async function listCampaignSubmissions(
  db: Executor,
  campaignId: string,
): Promise<CreatorPostSubmission[]> {
  return db
    .select()
    .from(creatorPostSubmissions)
    .where(eq(creatorPostSubmissions.campaignId, campaignId))
    .orderBy(desc(creatorPostSubmissions.submittedAt));
}
