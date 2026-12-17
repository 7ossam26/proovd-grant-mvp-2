/**
 * A campaign launches by itself two days after it reaches Ready to launch (2026-12-01).
 *
 * The owner: "when it gets to launch i don't want the admins to launch i want it to launch automatically after two
 * days and I want the button to say launch earlier". Ready to launch is the stage a campaign reaches when Admin
 * approves its review (`approveReview`: the move to `approved`). Two days from that move, the campaign is given a
 * launch time of that moment, under every check a launch time already has (`scheduleCampaignLive`: the approved
 * version, and outside local development every launch-required Creator ready), and the launch sweep beside it
 * launches it on the same run (`sweepScheduledLaunches`).
 *
 * A campaign held back by a check is not forced through: it stays in Ready to launch, and the panel says why, until
 * the check passes; then the next run launches it. One Admin already gave a launch time to keeps it.
 *
 * "Launch earlier" is the launch route itself: with no time yet it launches now, as it always has, and with a time
 * still to come it brings that time forward to now first (`bringLaunchForward`).
 */

import { and, eq, gt, inArray, isNull, lte, max } from 'drizzle-orm';
import type { Database } from '../db/client.js';
import { campaigns, campaignStatusHistory } from '../db/schema/domain.js';
import { auditEvents } from '../db/schema/integrity.js';
import type { AuditWriter } from '../auth/audit.js';
import { scheduleCampaignLive, type ScheduleRules } from '../creator-payment/readiness.js';
import type { StripeModeValue } from '../payments/stripe-client.js';

/** How long a campaign waits in Ready to launch before it launches by itself. */
export const AUTO_LAUNCH_AFTER_MS = 2 * 86_400_000;

/** When the campaign reached Ready to launch: its latest move to `approved`, or null if it never made one. */
export async function readyToLaunchSince(db: Pick<Database, 'select'>, campaignId: string): Promise<Date | null> {
  const [row] = await db
    .select({ since: max(campaignStatusHistory.occurredAt) })
    .from(campaignStatusHistory)
    .where(and(eq(campaignStatusHistory.campaignId, campaignId), eq(campaignStatusHistory.toStatus, 'approved')));
  return row?.since ?? null;
}

/** When it launches by itself: two days after it reached Ready to launch. */
export const autoLaunchAt = (since: Date | null): Date | null => (since ? new Date(since.getTime() + AUTO_LAUNCH_AFTER_MS) : null);

export interface AutoLaunchDeps extends ScheduleRules {
  audit: AuditWriter;
  mode: StripeModeValue;
}

export interface AutoLaunchSweep {
  /** Given a launch time of now; the launch sweep launches them. */
  scheduled: string[];
  /** Two days in, and held back by a check: they stay until it passes. */
  held: Array<{ campaignId: string; reason: string }>;
}

/**
 * Gives every campaign two days into Ready to launch, with no launch time yet, a launch time of now. Run just before
 * `sweepScheduledLaunches`, which then launches them.
 */
export async function sweepAutoLaunches(db: Database, deps: AutoLaunchDeps, now: Date = new Date()): Promise<AutoLaunchSweep> {
  const cutoff = new Date(now.getTime() - AUTO_LAUNCH_AFTER_MS);
  const since = max(campaignStatusHistory.occurredAt);
  const due = await db
    .select({ id: campaigns.id })
    .from(campaigns)
    .innerJoin(
      campaignStatusHistory,
      and(eq(campaignStatusHistory.campaignId, campaigns.id), eq(campaignStatusHistory.toStatus, 'approved')),
    )
    .where(and(eq(campaigns.rulesVersion, 'legacy'), inArray(campaigns.status, ['approved', 'creator_prep']), isNull(campaigns.campaignLiveAt)))
    .groupBy(campaigns.id)
    .having(lte(since, cutoff));

  const sweep: AutoLaunchSweep = { scheduled: [], held: [] };
  for (const { id } of due) {
    const outcome = await scheduleCampaignLive(
      db,
      { audit: deps.audit, mode: deps.mode, ...(deps.creatorlessLaunch ? { creatorlessLaunch: true } : {}) },
      { campaignId: id, liveAt: now, actor: 'system:auto_launch', now, immediately: true },
    );
    if (outcome.ok) sweep.scheduled.push(id);
    else sweep.held.push({ campaignId: id, reason: outcome.blockers?.join(' ') || outcome.message });
  }
  return sweep;
}

/**
 * "Launch earlier": a launch time still to come is brought forward to now, so the launch that follows can go. Only a
 * campaign in `creator_prep` with a future time is touched; one recorded change, with the time it replaced.
 */
export async function bringLaunchForward(
  db: Database,
  input: { campaignId: string; actor: string; now?: Date },
): Promise<{ broughtForwardFrom: Date | null }> {
  const now = input.now ?? new Date();
  return db.transaction(async (tx) => {
    const [row] = await tx
      .select({ liveAt: campaigns.campaignLiveAt })
      .from(campaigns)
      .where(and(eq(campaigns.id, input.campaignId), eq(campaigns.rulesVersion, 'legacy'), eq(campaigns.status, 'creator_prep'), gt(campaigns.campaignLiveAt, now)))
      .for('update')
      .limit(1);
    if (!row?.liveAt) return { broughtForwardFrom: null };
    await tx
      .update(campaigns)
      .set({ campaignLiveAt: now, updatedAt: now })
      .where(eq(campaigns.id, input.campaignId));
    await tx.insert(auditEvents).values({
      actor: input.actor,
      targetType: 'campaign',
      targetId: input.campaignId,
      action: 'campaign.launch_brought_forward',
      internalReason: 'Admin launched the campaign earlier than its launch time.',
      priorValue: { campaignLiveAt: row.liveAt.toISOString() },
      newValue: { campaignLiveAt: now.toISOString() },
    });
    return { broughtForwardFrom: row.liveAt };
  });
}

