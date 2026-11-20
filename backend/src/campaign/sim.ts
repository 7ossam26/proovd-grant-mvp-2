/**
 * The campaign's sim day (2026-11-19, migration 0094).
 *
 * ── What it is ──────────────────────────────────────────────────────────────
 * One number on the campaign, `campaigns.sim_day`: which day of its 14 the
 * dashboards are showing while Admin walks a campaign through its run by hand.
 * Null means there is no sim.
 *
 * ── How it moves ────────────────────────────────────────────────────────────
 * It starts at day 1 when Admin accepts the first post an affiliate handed in
 * for the campaign (`verifyPost`, in the transaction that passes the post). A
 * later accepted post never resets it. From then it moves only when Admin
 * moves it, forward or back. Nothing advances it by itself: no clock, no sweep.
 *
 * ── Who reads it ────────────────────────────────────────────────────────────
 * Admin's match reads, the Founder's posts read and the affiliate's matches
 * read each carry the day. The dashboards work their numbers out from it in
 * the browser, so the day is all the backend stores, starts, moves and reports.
 *
 * ── What it is not ──────────────────────────────────────────────────────────
 * It is not the campaign's real day. `campaign_live_at`, `campaign_close_at`,
 * `status`, links and money never read it, and nothing here writes them.
 *
 * Kept free of the panel service and the matches module, so the post check can
 * import it without pulling either in.
 */

import { and, eq, inArray, isNull } from 'drizzle-orm';
import type { Database } from '../db/client.js';
import { campaigns } from '../db/schema/domain.js';
import { auditEvents } from '../db/schema/integrity.js';
import type { PanelActor } from '../founders/panel/service.js';
import { CAMPAIGN_RUN_DAYS } from './logic.js';

/** How many days the sim has: every campaign's run. */
export const SIM_DAYS = CAMPAIGN_RUN_DAYS;

export type SimRefusal = { ok: false; code: string; message: string; next: string };

const refuse = (code: string, message: string, next: string): SimRefusal => ({ ok: false, code, message, next });

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** A day the sim can be on: a whole number from 1 to 14, and a number, never text that looks like one. */
export function isSimDay(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= SIM_DAYS;
}

/**
 * Starts the sim at day 1 if it has not started. Called inside the transaction
 * that accepts a post. Once it has started this matches no row, so a later
 * accept leaves the day where Admin moved it.
 */
export async function startSim(tx: Pick<Database, 'update'>, campaignId: string): Promise<boolean> {
  const started = await tx
    .update(campaigns)
    .set({ simDay: 1 })
    .where(and(eq(campaigns.id, campaignId), isNull(campaigns.simDay)))
    .returning({ id: campaigns.id });
  return started.length === 1;
}

/** The campaign's sim day, or null when it has none (or there is no such campaign). */
export async function readSimDay(db: Pick<Database, 'select'>, campaignId: string): Promise<number | null> {
  if (!UUID.test(campaignId)) return null;
  const [row] = await db.select({ simDay: campaigns.simDay }).from(campaigns).where(eq(campaigns.id, campaignId)).limit(1);
  return row?.simDay ?? null;
}

/** The sim day of each of these campaigns that has one. */
export async function readSimDays(db: Pick<Database, 'select'>, campaignIds: readonly string[]): Promise<Map<string, number>> {
  const out = new Map<string, number>();
  const ids = [...new Set(campaignIds)].filter((id) => UUID.test(id));
  if (ids.length === 0) return out;
  const rows = await db.select({ id: campaigns.id, simDay: campaigns.simDay }).from(campaigns).where(inArray(campaigns.id, ids));
  for (const row of rows) if (row.simDay !== null) out.set(row.id, row.simDay);
  return out;
}

const NO_CAMPAIGN = () => refuse('not_found', 'There is no campaign at that address.', 'Go back to the Affiliates list. Nothing has changed.');

/**
 * Admin moves the sim to a day, forward or back.
 *
 * The campaign row is locked while it moves, so two moves cannot cross, and
 * the move is written to `audit_events` (`campaign.sim_day_set`) with the day
 * it left and the day it reached, in the same transaction. Asking for the day
 * it is already on changes nothing and records nothing.
 */
export async function setSimDay(
  db: Database,
  who: PanelActor,
  input: { campaignId: string; day: unknown },
): Promise<{ ok: true; simDay: number; previous: number } | SimRefusal> {
  const day = input.day;
  if (!isSimDay(day)) {
    return refuse('invalid_value', `The day is a whole number from 1 to ${SIM_DAYS}.`, 'Nothing has changed. Pick a day and try again.');
  }
  if (!UUID.test(input.campaignId)) return NO_CAMPAIGN();

  return db.transaction(async (tx) => {
    const [campaign] = await tx
      .select({ id: campaigns.id, simDay: campaigns.simDay })
      .from(campaigns)
      .where(eq(campaigns.id, input.campaignId))
      .for('update');
    if (!campaign) return NO_CAMPAIGN();
    if (campaign.simDay === null) {
      return refuse(
        'not_started',
        'This campaign’s dashboards have not started, so there is no day to move yet.',
        'Accept one of its posts first. That starts the dashboards at day 1. Nothing has changed.',
      );
    }

    const previous = campaign.simDay;
    if (previous !== day) {
      await tx.update(campaigns).set({ simDay: day }).where(eq(campaigns.id, input.campaignId));
      await tx.insert(auditEvents).values({
        actor: who.actor,
        mfaContext: who.mfaContext,
        reauthContext: who.reauthContext,
        targetType: 'campaign',
        targetId: input.campaignId,
        action: 'campaign.sim_day_set',
        internalReason: `Admin moved the campaign’s sim from day ${previous} to day ${day}. The dashboards follow it; nothing else does.`,
        priorValue: { simDay: previous },
        newValue: { simDay: day },
      });
    }
    return { ok: true as const, simDay: day, previous };
  });
}
