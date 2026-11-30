/**
 * A campaign's real backers, for its Founder's homepage (2026-11-29, the owner:
 * "make the backers page from the founder dashboard take actual backer stuff
 * from the campaign page checkout"). Every pre-order made through the campaign
 * page's checkout, newest first, with what the Backers page shows of it.
 *
 * ── Who may see what, as the rules already written say ──────────────────────
 *  · The email is the one §19's operational share gives the Founder
 *    (`founder_operational_shares`, written with every pre-order), the same
 *    address the Founder's own notifications name a new backer by. A row with
 *    no share carries none.
 *  · The plan, its price and the pre-order's state are the purchase details that
 *    share is for.
 *  · The name a backer gave, and their answers to the checkout form, sit beside
 *    the row only where the backer ticked the optional consent "…and to see my
 *    identifiable survey answers" (`founder_marketing_consent`, §19, §25.7): the
 *    rule `backer-answers.ts` applies, restated for one row. Everyone else's
 *    answers are still counted and read in `summary`, which is that module's
 *    own view, with nobody attached to them.
 *  · The affiliate a backer came through is named by their public handle and
 *    never their legal name (`affiliateHandleOf`, as the Founder's notifications
 *    name affiliates). A backer who arrived without a link has none.
 *  · No phone number, billing address or card detail is read.
 *
 * A pre-order an Idea campaign's reward change replaced is left out: the new
 * one stands for the same backer. One that was canceled or ended without a
 * charge stays, said as what happened to it.
 *
 * The amount is the plan's price as the backer reserved it, before sales tax
 * (the figure the Founder's "new backer" notification gives). Nothing else is
 * added to it.
 *
 * Reading this writes nothing and logs nothing.
 */

import { and, desc, eq, isNull } from 'drizzle-orm';
import type { Database } from '../db/client.js';
import { reservations } from '../db/schema/domain.js';
import { founderOperationalShares } from '../db/schema/reservations.js';
import { affiliateHandleOf } from '../founder-notifications/feed.js';
import { campaignBuild } from '../db/schema/build.js';
import { readCampaignFaqs, type BackerFaq } from '../campaign/backer-faq-answers.js';
import { readBackerAnswers, storedCheckoutAnswers, type BackerAnswersView } from './backer-answers.js';
import { CHECKOUT_OTHER, founderFeelingLabel, type CheckoutAnswers, type CheckoutFeeling } from './checkout-form.js';

/** Where a pre-order is, in a word a Founder reads. */
export type FounderBackerStatus =
  | 'reserved'
  | 'charge_due'
  | 'retrying'
  | 'charged'
  | 'disputed'
  | 'canceled'
  | 'not_charged'
  | 'card_failed'
  | 'refunded';

/**
 * Every reservation status, in plain words. `backing` is whether the pre-order
 * still stands: the same set `backer-answers.ts` counts as a backer.
 */
export const FOUNDER_BACKER_STATUSES: Readonly<Record<string, { status: FounderBackerStatus; label: string; backing: boolean }>> = {
  reserved_active: { status: 'reserved', label: 'Reserved', backing: true },
  pending_capture: { status: 'charge_due', label: 'Charge due', backing: true },
  capture_failed_retrying: { status: 'retrying', label: 'Card retrying', backing: true },
  captured: { status: 'charged', label: 'Charged', backing: true },
  disputed: { status: 'disputed', label: 'Disputed', backing: true },
  reserved_canceled: { status: 'canceled', label: 'Canceled', backing: false },
  threshold_not_met_no_charge: { status: 'not_charged', label: 'Not charged', backing: false },
  killed_no_charge: { status: 'not_charged', label: 'Not charged', backing: false },
  capture_failed_dropped: { status: 'card_failed', label: 'Card failed', backing: false },
  refunded: { status: 'refunded', label: 'Refunded', backing: false },
  reversed: { status: 'refunded', label: 'Refunded', backing: false },
};

/** A status this build does not know is said as what it is not: still standing it is not claimed to be. */
const UNKNOWN_STATUS = { status: 'not_charged' as const, label: 'Not charged', backing: false };

export interface FounderBackerAnswers {
  /** Question 2, and how the Founder is shown it: Need it, Nice to have or Showing support. */
  feeling: { id: CheckoutFeeling; label: string };
  /** Question 1. What they wrote themselves reads "Other: …". */
  uses: string;
  /** Question 3, as they wrote it. */
  want: string;
  /** Question 4. What they wrote themselves reads "Other: …". */
  describes: string;
  /** The last box: their questions for the Founder. Null when left empty. */
  note: string | null;
}

export interface FounderBackerRow {
  /** The pre-order this row is about. Quoted to support. */
  reference: string;
  /** As §19's operational share gives it to the Founder; null where nothing was shared. */
  email: string | null;
  /** The name they gave, only where they allowed their answers to be seen with it. */
  name: string | null;
  /** The plan they chose, as they saw it at checkout. */
  plan: string | null;
  /** The plan's price as they reserved it, before tax: integer cents, as a decimal string. */
  amountCents: string;
  currency: string;
  /** ISO instant they reserved. */
  reservedAt: string;
  status: FounderBackerStatus;
  /** The status in a Founder's words. */
  statusLabel: string;
  /** Whether the pre-order still stands. */
  backing: boolean;
  /** The affiliate whose link they came through, by public handle; null when they came without one. */
  via: string | null;
  /** Their checkout answers, only where they allowed it; null otherwise and for a pre-order from before the form. */
  answers: FounderBackerAnswers | null;
}

export interface FounderHomeBackers {
  /** Every pre-order, newest first. */
  rows: FounderBackerRow[];
  /** People still backing, each counted once (a Product campaign allows several pre-orders). */
  backing: number;
  /** Everyone's answers, counted, with nobody attached who did not allow it (`backer-answers.ts`). */
  summary: BackerAnswersView;
  /** The campaign's FAQ, so a backer's question already answered there opens on its answer (2026-11-29). */
  faqs: BackerFaq[];
  /** The campaign's community link (its Discord, say), where a question can be talked over; null with none. */
  community: string | null;
}

const ownWords = (kind: string, text: string): string => (kind === 'other' ? `${CHECKOUT_OTHER}: ${text}` : text);

function answersOf(answers: CheckoutAnswers): FounderBackerAnswers {
  return {
    feeling: { id: answers.feeling, label: founderFeelingLabel(answers.feeling) },
    uses: ownWords(answers.uses.kind, answers.uses.text),
    want: answers.want,
    describes: ownWords(answers.describes.kind, answers.describes.text),
    note: answers.note,
  };
}

/** A campaign's backers. The caller has already checked that the campaign is the Founder's own. */
export async function readFounderHomeBackers(db: Database, campaignId: string): Promise<FounderHomeBackers> {
  const [rows, summary, faqs, build] = await Promise.all([
    db
      .select({
        id: reservations.id,
        status: reservations.status,
        plan: reservations.rewardTitle,
        subtotalCents: reservations.rewardSubtotalCents,
        currency: reservations.currency,
        reservedAt: reservations.reservedAt,
        createdAt: reservations.createdAt,
        reservationEmail: reservations.backerEmail,
        name: reservations.backerName,
        consented: reservations.founderMarketingConsent,
        answers: reservations.checkoutAnswers,
        associationId: reservations.attributionAssociationId,
        sharedEmail: founderOperationalShares.backerEmail,
        sharedPlan: founderOperationalShares.rewardTitle,
      })
      .from(reservations)
      .leftJoin(founderOperationalShares, eq(founderOperationalShares.reservationId, reservations.id))
      .where(and(eq(reservations.campaignId, campaignId), isNull(reservations.replacedByReservationId)))
      .orderBy(desc(reservations.createdAt), desc(reservations.id)),
    readBackerAnswers(db, campaignId),
    readCampaignFaqs(db, campaignId),
    db.select({ community: campaignBuild.communityUrl }).from(campaignBuild).where(eq(campaignBuild.campaignId, campaignId)).limit(1),
  ]);

  // Each affiliate once: a campaign has a handful, however many backers they bring.
  const handles = new Map<string, string | null>();
  for (const id of new Set(rows.map((row) => row.associationId).filter((id): id is string => !!id))) {
    handles.set(id, await affiliateHandleOf(db, id));
  }

  return {
    rows: rows.map((row) => {
      const said = FOUNDER_BACKER_STATUSES[row.status] ?? UNKNOWN_STATUS;
      // backer-answers.ts's rule: named only with the consent, and only where there is an address to name.
      const named = row.consented && !!(row.sharedEmail ?? row.reservationEmail);
      const answers = named ? storedCheckoutAnswers(row.answers) : null;
      return {
        reference: row.id,
        email: row.sharedEmail ?? null,
        name: named ? row.name?.trim() || null : null,
        plan: row.plan ?? row.sharedPlan ?? null,
        amountCents: row.subtotalCents.toString(),
        currency: row.currency,
        reservedAt: (row.reservedAt ?? row.createdAt).toISOString(),
        status: said.status,
        statusLabel: said.label,
        backing: said.backing,
        via: row.associationId ? (handles.get(row.associationId) ?? null) : null,
        answers: answers ? answersOf(answers) : null,
      };
    }),
    backing: summary.backers,
    summary,
    faqs,
    community: build[0]?.community?.trim() || null,
  };
}
