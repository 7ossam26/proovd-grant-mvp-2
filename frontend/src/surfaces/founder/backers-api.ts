/**
 * A real campaign's backers, for its homepage's Backers page (2026-11-29): every
 * pre-order the campaign page's checkout has taken, newest first
 * (`backend/src/reservations/founder-backers.ts`, which says who may see what).
 * Apart from `api.ts`, whose calls are the rest of the Founder's.
 */

import type { BackerAnswersView } from './api.js';

/** Where a pre-order is, as the backend words it. */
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

export type CheckoutFeeling = 'very' | 'somewhat' | 'support';

export interface FounderBackerAnswers {
  /** Question 2: Need it, Nice to have or Showing support. */
  feeling: { id: CheckoutFeeling; label: string };
  /** Question 1: what they mostly use today. Their own words read `Other: …`. */
  uses: string;
  /** Question 3: what they want the product to help them do. */
  want: string;
  /** Question 4: which kind of person they are. Their own words read `Other: …`. */
  describes: string;
  /** The last box: their questions for the Founder. Null when left empty. */
  note: string | null;
}

export interface FounderBackerRow {
  /** The pre-order this row is about. */
  reference: string;
  /** As §19's operational share gives it to the Founder; null where nothing was shared. */
  email: string | null;
  /** The name they gave, only where they allowed their answers to be seen with it. */
  name: string | null;
  plan: string | null;
  /** The plan's price as they reserved it, before tax: integer cents, as a decimal string. */
  amountCents: string;
  currency: string;
  /** ISO instant. */
  reservedAt: string;
  status: FounderBackerStatus;
  statusLabel: string;
  /** Whether the pre-order still stands. */
  backing: boolean;
  /** The affiliate whose link they came through, by public handle; null when they came without one. */
  via: string | null;
  /** Their checkout answers, only where they allowed it. */
  answers: FounderBackerAnswers | null;
}

export interface FounderHomeBackers {
  rows: FounderBackerRow[];
  /** People still backing, each counted once. */
  backing: number;
  /** Everyone's answers, counted, with nobody attached who did not allow it. */
  summary: BackerAnswersView;
  /** The campaign's FAQ: a backer's question already answered there opens on its answer (2026-11-29). */
  faqs?: { id: string; question: string; answer: string }[];
  /** The campaign's community link, where a question can be talked over. */
  community?: string | null;
}

/** What answering a backer's question did: the FAQ it is in, and whether it went to the backers as an update. */
export interface BackerAnswerResult {
  faq: { id: string; question: string; answer: string };
  update: 'posted' | 'not_posted' | null;
  updateProblem?: string;
}

/**
 * Answers a backer's question into the campaign's FAQ, and to its backers as an update where `update` is set
 * (2026-11-29). A refusal throws with the server's words in `detail`, as the rest of the homepage's calls do.
 */
export async function answerBackerQuestion(campaignId: string, input: { question: string; answer: string; update: boolean }): Promise<BackerAnswerResult> {
  const response = await fetch(`${campaignBackersPath(campaignId)}/answers`, {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'content-type': 'application/json', accept: 'application/json' },
    body: JSON.stringify(input),
  });
  const body = (await response.json().catch(() => null)) as (BackerAnswerResult & { whatHappened?: string; next?: string }) | null;
  if (!response.ok || !body) {
    throw Object.assign(new Error(`Answer not saved (${response.status})`), { detail: { whatHappened: body?.whatHappened, next: body?.next } });
  }
  return body;
}

export const campaignBackersPath = (campaignId: string): string =>
  `/api/founder/campaigns/${encodeURIComponent(campaignId)}/home/backers`;

/** The campaign's backers. Throws when they could not be read; the page says so and asks again. */
export async function fetchCampaignBackers(campaignId: string): Promise<{ backers: FounderHomeBackers }> {
  const response = await fetch(campaignBackersPath(campaignId), { credentials: 'same-origin', cache: 'no-store' });
  if (!response.ok) throw new Error(`Backers not read (${response.status})`);
  return (await response.json()) as { backers: FounderHomeBackers };
}
