/**
 * Extending a live campaign (2026-11-16).
 *
 * Every campaign closes 14 days after it goes live (`CAMPAIGN_RUN_DAYS`, stamped
 * at launch). Admin may give a LIVE campaign longer: the close moves later,
 * never earlier, and each extension is recorded in History with its reason
 * (`campaign_admin_field_edits`, key `campaign.campaign_close_at`) and in
 * `audit_events`, in the transaction that moves it.
 *
 * ── What moves with it ──────────────────────────────────────────────────────
 * Everything that reads `campaigns.campaign_close_at` when it runs: the close
 * sweep, the countdowns on the page and the dashboards, reminders.
 *
 * ── What does not ───────────────────────────────────────────────────────────
 * An attribution cookie already in a browser carries the close it was issued
 * with (§18), so a click from before the extension stays attributed until the
 * original close unless the Backer clicks a Creator link again. A mid-campaign
 * Creator addition keeps the hours it was offered (`mid_campaign_additions`),
 * and the "your campaign is live" emails already sent keep the old date — this
 * sends nothing.
 */

import { and, eq } from 'drizzle-orm';
import type { Database } from '../../db/client.js';
import { campaigns } from '../../db/schema/domain.js';
import { campaignAdminFieldEdits } from '../../db/schema/admin-founder-panel.js';
import {
  insertAuditEvent,
  lockCampaign,
  looksLikeId,
  refuse,
  type PanelActor,
  type PanelRefusal,
} from './service.js';

export interface ExtendCloseResult {
  ok: true;
  previousCloseAt: string;
  campaignCloseAt: string;
  editId: string;
}

const UNCHANGED = 'Nothing has changed.';

/** "Nov 29, 2026, 10:18 PM UTC" — how the Live stage shows the close. */
const utcMoment = (at: Date): string =>
  `${new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', dateStyle: 'medium', timeStyle: 'short' }).format(at)} UTC`;

export async function extendCampaignClose(
  db: Database,
  who: PanelActor,
  input: { campaignId: string; closeAt: unknown; internalReason: string; now?: Date },
): Promise<ExtendCloseResult | PanelRefusal> {
  if (!looksLikeId(input.campaignId)) {
    return refuse('not_found', 'There is no campaign at that address.', 'Go back to the Founder record.');
  }
  const reason = input.internalReason.trim();
  if (!reason) {
    return refuse('reason_required', 'A reason is required.', 'The extension is recorded in History with its reason. Nothing has changed.');
  }
  const closeAt = typeof input.closeAt === 'string' ? new Date(input.closeAt) : null;
  if (!closeAt || Number.isNaN(closeAt.getTime())) {
    return refuse('invalid_value', 'Pick the new close date and time.', UNCHANGED);
  }
  const now = input.now ?? new Date();

  return db.transaction(async (tx) => {
    const campaign = await lockCampaign(tx, input.campaignId);
    if (!campaign) {
      return refuse('not_found', 'There is no campaign at that address.', 'Go back to the Founder record.');
    }
    if (campaign.status !== 'live' || !campaign.campaignCloseAt) {
      return refuse(
        'not_live',
        'Only a live campaign can be extended. Before launch there is nothing to extend: the launch closes every campaign 14 days after it goes live.',
        UNCHANGED,
      );
    }
    const previous = campaign.campaignCloseAt;
    if (closeAt.getTime() <= previous.getTime()) {
      return refuse(
        'invalid_value',
        `An extension has to end later than the current close (${utcMoment(previous)}). A campaign is never shortened here.`,
        UNCHANGED,
      );
    }
    if (closeAt.getTime() <= now.getTime()) {
      return refuse('invalid_value', 'The new close has to be in the future.', UNCHANGED);
    }

    const moved = await tx
      .update(campaigns)
      .set({ campaignCloseAt: closeAt, updatedAt: now })
      .where(and(eq(campaigns.id, input.campaignId), eq(campaigns.status, 'live')))
      .returning({ id: campaigns.id });
    if (moved.length !== 1) {
      return refuse('not_live', 'The campaign changed while it was being extended.', 'Reload the stage. Nothing has changed.');
    }

    const [edit] = await tx
      .insert(campaignAdminFieldEdits)
      .values({
        campaignId: input.campaignId,
        fieldKey: 'campaign.campaign_close_at',
        priorValue: previous.toISOString(),
        newValue: closeAt.toISOString(),
        internalReason: reason.slice(0, 20000),
        materiality: 'material_to_creator_terms',
        actor: who.actor,
      })
      .returning({ id: campaignAdminFieldEdits.id });

    await insertAuditEvent(tx, who, {
      action: 'campaign.close_extended',
      targetType: 'campaign',
      targetId: input.campaignId,
      internalReason: reason,
      priorValue: { campaignCloseAt: previous.toISOString() },
      newValue: { campaignCloseAt: closeAt.toISOString() },
    });

    return {
      ok: true as const,
      previousCloseAt: previous.toISOString(),
      campaignCloseAt: closeAt.toISOString(),
      editId: edit!.id,
    };
  });
}
