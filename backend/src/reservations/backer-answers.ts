/**
 * What a campaign's backers answered at the checkout, for its Founder
 * (2026-11-20). The form is `checkout-form.ts`; the answers are kept on each
 * reservation (`reservations.checkout_answers`, migration 0099).
 *
 * ── Who may read what ───────────────────────────────────────────────────────
 * The form opens by telling the backer whose questions these are ("Help
 * [founder] out with building [company] the way you want it"), so what they
 * answer is for the Founder to read. Who said it is another matter, and the
 * rule for that was already written: identifiable survey answers reach the
 * Founder only under the optional consent a backer may tick before they
 * authorize ("…and to see my identifiable survey answers", §19, §25.7).
 *
 *  · Every backer with a pre-order that still stands is counted, and their
 *    answers are listed, without anything that says who they are.
 *  · A backer who ticked that consent has their name and email beside their
 *    answers. Nobody else does, and a phone number never does.
 *  · A row with no name carries no pre-order reference and no time, and those
 *    rows are put in an order that follows nothing, so they cannot be matched
 *    against the Founder's list of backers' emails (§19's operational share).
 *
 * A backer who canceled, or whose pre-order ended without a charge, is left
 * out: they are no longer backing it. A backer with more than one pre-order
 * (a Product campaign allows several) is counted once, by their latest answers.
 *
 * The three answers to question 2 are shown to a Founder in the owner's words:
 * Need it, Nice to have, Showing support.
 *
 * Nothing here is logged, and reading it writes nothing.
 */

import { createHash } from 'node:crypto';
import { and, desc, eq, inArray } from 'drizzle-orm';
import type { Database } from '../db/client.js';
import { reservations } from '../db/schema/domain.js';
import {
  CHECKOUT_DESCRIBES_QUESTION,
  CHECKOUT_FEELINGS,
  CHECKOUT_OTHER,
  checkoutFeelingQuestion,
  checkoutUsesQuestion,
  checkoutWantQuestion,
  type CheckoutAnswers,
  type CheckoutFeeling,
} from './checkout-form.js';

/**
 * A pre-order that still stands: placed and not withdrawn, or already charged.
 * Canceled, a threshold miss, a dropped card, a kill, a refund and a reversal
 * are all somebody who is no longer backing the campaign.
 */
const STANDING = ['reserved_active', 'pending_capture', 'capture_failed_retrying', 'captured', 'disputed'] as const;

const USES_KINDS: ReadonlyArray<CheckoutAnswers['uses']['kind']> = ['alternative', 'workaround', 'nothing', 'other', 'already'];

/** The answers a reservation holds, or null when it holds none that can be read (a pre-order from before the form). */
export function storedCheckoutAnswers(raw: unknown): CheckoutAnswers | null {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return null;
  const record = raw as Record<string, unknown>;
  const part = (key: string): Record<string, unknown> | null => {
    const value = record[key];
    return typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
  };
  const asked = part('asked');
  const uses = part('uses');
  const describes = part('describes');
  const feeling = CHECKOUT_FEELINGS.find((entry) => entry.id === record['feeling'])?.id;
  if (record['v'] !== 1 || !asked || !uses || !describes || !feeling) return null;
  const usesKind = USES_KINDS.find((kind) => kind === uses['kind']);
  const describesKind = describes['kind'] === 'segment' || describes['kind'] === 'other' ? describes['kind'] : null;
  if (!usesKind || !describesKind || typeof uses['text'] !== 'string' || typeof describes['text'] !== 'string') return null;
  if (typeof record['want'] !== 'string' || typeof asked['product'] !== 'string') return null;
  return {
    v: 1,
    asked: {
      model: asked['model'] === 'idea' ? 'idea' : 'product',
      product: asked['product'],
      job: typeof asked['job'] === 'string' ? asked['job'] : null,
    },
    uses: { kind: usesKind, text: uses['text'] },
    feeling,
    want: record['want'],
    describes: { kind: describesKind, text: describes['text'] },
    note: typeof record['note'] === 'string' && record['note'] ? record['note'] : null,
  };
}

export interface BackerAnswerCount {
  label: string;
  count: number;
}

export interface BackerAnswerRow {
  /** Who answered, only where they allowed the Founder to see their answers with their name. */
  backer: { name: string | null; email: string } | null;
  /** Question 2, in the Founder's words: Need it, Nice to have or Showing support. */
  feeling: string;
  /** Question 1. What they wrote themselves reads "Other: …". */
  uses: string;
  /** Question 3, as they wrote it. */
  want: string;
  /** Question 4. What they wrote themselves reads "Other: …". */
  describes: string;
  /** The last box: their questions for the Founder and what they would like to see. Null when left empty. */
  note: string | null;
}

export interface BackerAnswersView {
  /** Backers whose pre-order still stands. */
  backers: number;
  /** How many of them answered the form. A pre-order from before the form has no answers. */
  answered: number;
  /** Question 2, always all three, in the form's order. */
  feeling: Array<{ id: CheckoutFeeling; label: string; count: number }>;
  /** Question 1, the most chosen first. Everything backers wrote themselves is one line, "Other". */
  uses: BackerAnswerCount[];
  /** Question 4, the most chosen first, with "Other" the same way. */
  describes: BackerAnswerCount[];
  answers: BackerAnswerRow[];
}

interface AnsweredBacker {
  reservationId: string;
  name: string | null;
  email: string | null;
  consented: boolean;
  answers: CheckoutAnswers;
}

const ownWords = (text: string): string => `${CHECKOUT_OTHER}: ${text}`;

/**
 * One backer's answers as question and answer, each question worded as it was
 * when they were asked and each answer in the words they chose or wrote. For
 * Admin's own view of a backer (`backers/workspace/read.ts`), which shows what
 * was said rather than the Founder's three words for it. The last box is the
 * only one that can be empty.
 */
export function checkoutAnswersAsAsked(answers: CheckoutAnswers): Array<{ question: string; answer: string | null }> {
  return [
    {
      question: checkoutUsesQuestion(answers.asked.job),
      answer: answers.uses.kind === 'other' ? ownWords(answers.uses.text) : answers.uses.text,
    },
    {
      question: checkoutFeelingQuestion(answers.asked.model, answers.asked.product),
      answer: CHECKOUT_FEELINGS.find((entry) => entry.id === answers.feeling)!.label,
    },
    { question: checkoutWantQuestion(answers.asked.product), answer: answers.want },
    {
      question: CHECKOUT_DESCRIBES_QUESTION,
      answer: answers.describes.kind === 'other' ? ownWords(answers.describes.text) : answers.describes.text,
    },
    { question: 'Questions for the Founder, and what they would like to see', answer: answers.note },
  ];
}

function tally(labels: readonly string[]): BackerAnswerCount[] {
  const counts = new Map<string, number>();
  for (const label of labels) counts.set(label, (counts.get(label) ?? 0) + 1);
  return [...counts.entries()]
    .map(([label, count]) => ({ label, count }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
}

/** The view, from each backer's latest answers. Exported so the rules above can be tested without a database. */
export function buildBackerAnswers(backers: number, answered: readonly AnsweredBacker[]): BackerAnswersView {
  const row = (backer: AnsweredBacker, named: boolean): BackerAnswerRow => ({
    backer: named && backer.email ? { name: backer.name, email: backer.email } : null,
    feeling: CHECKOUT_FEELINGS.find((entry) => entry.id === backer.answers.feeling)!.founderLabel,
    uses: backer.answers.uses.kind === 'other' ? ownWords(backer.answers.uses.text) : backer.answers.uses.text,
    want: backer.answers.want,
    describes: backer.answers.describes.kind === 'other' ? ownWords(backer.answers.describes.text) : backer.answers.describes.text,
    note: backer.answers.note,
  });
  // Named answers keep the order they came in, newest first. The rest are put in an order that follows nothing.
  const scrambled = (backer: AnsweredBacker): string => createHash('sha256').update(backer.reservationId).digest('hex');
  const named = answered.filter((backer) => backer.consented && backer.email);
  const unnamed = answered
    .filter((backer) => !(backer.consented && backer.email))
    .sort((a, b) => scrambled(a).localeCompare(scrambled(b)));
  return {
    backers,
    answered: answered.length,
    feeling: CHECKOUT_FEELINGS.map((entry) => ({
      id: entry.id,
      label: entry.founderLabel,
      count: answered.filter((backer) => backer.answers.feeling === entry.id).length,
    })),
    uses: tally(answered.map((backer) => (backer.answers.uses.kind === 'other' ? CHECKOUT_OTHER : backer.answers.uses.text))),
    describes: tally(answered.map((backer) => (backer.answers.describes.kind === 'other' ? CHECKOUT_OTHER : backer.answers.describes.text))),
    answers: [...named.map((backer) => row(backer, true)), ...unnamed.map((backer) => row(backer, false))],
  };
}

/** A campaign's backers' answers. The caller has already checked that the campaign is the Founder's own. */
export async function readBackerAnswers(db: Pick<Database, 'select'>, campaignId: string): Promise<BackerAnswersView> {
  const rows = await db
    .select({
      id: reservations.id,
      backerIdentityId: reservations.backerIdentityId,
      name: reservations.backerName,
      email: reservations.backerEmail,
      consented: reservations.founderMarketingConsent,
      answers: reservations.checkoutAnswers,
    })
    .from(reservations)
    .where(and(eq(reservations.campaignId, campaignId), inArray(reservations.status, [...STANDING])))
    .orderBy(desc(reservations.createdAt));

  // One backer, one voice: their latest pre-order that holds answers speaks for them.
  const backers = new Set<string>();
  const latest = new Map<string, AnsweredBacker>();
  for (const row of rows) {
    backers.add(row.backerIdentityId);
    if (latest.has(row.backerIdentityId)) continue;
    const answers = storedCheckoutAnswers(row.answers);
    if (!answers) continue;
    latest.set(row.backerIdentityId, {
      reservationId: row.id,
      name: row.name?.trim() || null,
      email: row.email,
      consented: row.consented,
      answers,
    });
  }
  return buildBackerAnswers(backers.size, [...latest.values()]);
}
