/**
 * A backer's question, answered from the Founder's Backers page (2026-11-29, the owner: "when the backer puts a
 * question it doesn't show the buttons on the question card").
 *
 * A backer asks in the checkout's last box; the Founder reads it on their homepage's Questions screen and answers
 * there. The answer goes into the campaign's own FAQ, the section the public page already shows, and, where they
 * tick it, to their backers as an update (§18, Backer-only). Answering the same question again changes its answer
 * in place: a backer's question is one FAQ.
 *
 * §20 allows an FAQ clarification directly while live, but an FAQ may never quietly move a promise kept elsewhere:
 * an answer that names a date, a price or a refund term is refused here, with the way to it, exactly as a live
 * edit of an FAQ answer is held for review (`editing-logic.ts`, `commitmentsIn`).
 */

import { and, eq, sql } from 'drizzle-orm';
import type { Database } from '../db/client.js';
import { campaignFaqs } from '../db/schema/build.js';
import type { AuditWriter } from '../auth/audit.js';
import { commitmentsIn } from './editing-logic.js';
import { postUpdate } from './updates.js';

export const QUESTION_MAX = 500;
export const ANSWER_MAX = 4_000;

/** One FAQ, as the Backers page matches a backer's question to it. */
export interface BackerFaq { id: string; question: string; answer: string }

/** A question as the FAQ keeps it: its own words, without the quote marks a card draws around them. */
export function faqQuestionOf(text: string): string {
  return text.trim().replace(/^[“"']+|[”"']+$/g, '').trim();
}

const sameQuestion = (a: string, b: string) => faqQuestionOf(a).toLowerCase() === faqQuestionOf(b).toLowerCase();

/** The campaign's FAQ, in its order. */
export async function readCampaignFaqs(db: Database, campaignId: string): Promise<BackerFaq[]> {
  return db
    .select({ id: campaignFaqs.id, question: campaignFaqs.question, answer: campaignFaqs.answer })
    .from(campaignFaqs)
    .where(eq(campaignFaqs.campaignId, campaignId))
    .orderBy(campaignFaqs.sortOrder, campaignFaqs.createdAt);
}

export type AnswerOutcome =
  | { ok: true; faq: BackerFaq; update: 'posted' | 'not_posted' | null; updateProblem?: string }
  | { ok: false; code: 'invalid_value' | 'needs_review'; message: string; next?: string };

export async function answerBackerQuestion(
  db: Database,
  deps: { audit: AuditWriter },
  input: { campaignId: string; founderUserId: string; question: unknown; answer: unknown; update: unknown },
): Promise<AnswerOutcome> {
  const question = typeof input.question === 'string' ? faqQuestionOf(input.question) : '';
  const answer = typeof input.answer === 'string' ? input.answer.trim() : '';
  if (!question || question.length > QUESTION_MAX) return { ok: false, code: 'invalid_value', message: 'That question could not be read.' };
  if (!answer) return { ok: false, code: 'invalid_value', message: 'Write an answer first.' };
  if (answer.length > ANSWER_MAX) return { ok: false, code: 'invalid_value', message: `Keep an answer under ${ANSWER_MAX.toLocaleString('en-US')} characters.` };

  const promises = commitmentsIn(answer);
  if (promises.length > 0) {
    return {
      ok: false,
      code: 'needs_review',
      message: `This answer names ${promises.join(', ')}, which is a promise your campaign already makes, so it can’t go into your FAQ from here.`,
      next: 'Answer without it, or ask Proovd to change it from Manage Shop.',
    };
  }

  const actor = `founder:${input.founderUserId}`;
  const faqs = await readCampaignFaqs(db, input.campaignId);
  const existing = faqs.find((faq) => sameQuestion(faq.question, question));
  let faq: BackerFaq;
  if (existing) {
    await db
      .update(campaignFaqs)
      .set({ answer })
      .where(and(eq(campaignFaqs.id, existing.id), eq(campaignFaqs.campaignId, input.campaignId)));
    faq = { ...existing, answer };
  } else {
    const [{ next } = { next: 0 }] = await db
      .select({ next: sql<number>`coalesce(max(${campaignFaqs.sortOrder}), -1)::int + 1` })
      .from(campaignFaqs)
      .where(eq(campaignFaqs.campaignId, input.campaignId));
    const [row] = await db
      .insert(campaignFaqs)
      .values({ campaignId: input.campaignId, question, answer, sortOrder: Number(next) })
      .returning({ id: campaignFaqs.id, question: campaignFaqs.question, answer: campaignFaqs.answer });
    faq = row!;
  }
  await deps.audit({
    action: 'live_edit.applied',
    targetType: 'campaign',
    targetId: input.campaignId,
    internalReason: `§20 column 1: a backer's question answered in the FAQ from the Founder's Backers page (${existing ? 'answer changed' : 'added'}).`,
    priorValue: existing ? { faqId: existing.id, answer: existing.answer } : null,
    newValue: { faqId: faq.id, question: faq.question, answer: faq.answer },
    actorId: input.founderUserId,
  });

  if (input.update !== true) return { ok: true, faq, update: null };
  // To their backers too, as a Backer-only update. The FAQ is kept whatever becomes of this.
  const posted = await postUpdate(db, deps, { campaignId: input.campaignId, author: actor, audience: 'backer_only', title: question, body: answer });
  return posted.status === 'posted'
    ? { ok: true, faq, update: 'posted' }
    : { ok: true, faq, update: 'not_posted', updateProblem: 'message' in posted ? posted.message : 'The update could not be posted.' };
}
