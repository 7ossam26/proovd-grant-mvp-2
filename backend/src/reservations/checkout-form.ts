/**
 * The campaign page's checkout form (2026-11-20), for the backend: what Admin
 * sets for it, the questions it makes, how an answer is read, and where a
 * campaign's own words for it come from.
 *
 * What a backer fills in when they preorder: who they are (name, email, and a
 * phone number if they like), four questions about how much they need the
 * product, and one last box for anything they want to ask the Founder. It takes
 * the place of §19's two fixed questions, which the checkout no longer asks.
 * The owner wrote every question and every answer; they are kept word for word.
 *
 * ── Restated from @proovd/shared (checkout/checkout-form.ts) ────────────────
 * The backend cannot import @proovd/shared at runtime (rootDir: src, and the
 * production image ships only backend/dist), so everything down to "The read"
 * is restated here, and `tests/checkout-form.test.ts` fails if the two ever
 * differ. The shared file says why each part is the way it is.
 *
 * ── Personal data ───────────────────────────────────────────────────────────
 * A backer's name, email, phone number and answers are personal data. Nothing
 * here logs them, and none of them goes into the audit trail: the reservation
 * row is the one place they are kept (`reservations.backer_name`,
 * `reservations.checkout_answers`, migration 0099).
 */

import { eq } from 'drizzle-orm';
import type { Database } from '../db/client.js';
import { campaigns } from '../db/schema/domain.js';
import { campaignDrafts, founderProspects } from '../db/schema/invitations.js';
import { founderClaimProfiles } from '../db/schema/vetting.js';
import { campaignBuild } from '../db/schema/build.js';

export type CheckoutModel = 'idea' | 'product';

/* ── What Admin sets ───────────────────────────────────────────────────────── */

export interface CheckoutFormSettings {
  /**
   * Question 1 as Admin wrote it, whole (2026-11-30, the owner: "I want the admin to write the full question").
   * One saved before then is only the job the old wording ended with ("stay on one task"), and is still asked
   * that way (`checkoutUsesQuestion`). Null until Admin writes it.
   */
  job: string | null;
  /** The alternatives the Founder named: none yet, or two to four. */
  alternatives: string[];
  /** Who question 4 offers: the Founder's target segments and a couple of neighbouring ones. Roles or situations only. */
  segments: string[];
}

export const CHECKOUT_JOB_MAX = 120;
export const CHECKOUT_ALTERNATIVES_MIN = 2;
export const CHECKOUT_ALTERNATIVES_MAX = 4;
export const CHECKOUT_SEGMENTS_MAX = 8;
/** An alternative's or a segment's name. */
export const CHECKOUT_CHOICE_MAX = 60;

/* ── What a backer writes ──────────────────────────────────────────────────── */

export const BACKER_NAME_MAX = 120;
/** What is typed beside "Other". */
export const CHECKOUT_OTHER_MAX = 120;
/** Question 3 asks for a sentence; this leaves room for a long one. */
export const CHECKOUT_WANT_MAX = 300;
export const CHECKOUT_NOTE_MAX = 1000;

const tidy = (value: string): string => value.replace(/\s+/g, ' ').trim();

/** Question 1 as Admin wrote it, tidied: one space between words, and one question mark at its end. */
export function checkoutJob(raw: string): string {
  const question = tidy(raw).replace(/[\s?.!]+$/, '');
  return question ? `${question}?` : '';
}

function names(raw: unknown, most: number): string[] | 'invalid' {
  if (raw === undefined || raw === null) return [];
  if (!Array.isArray(raw)) return 'invalid';
  const out: string[] = [];
  for (const entry of raw) {
    if (typeof entry !== 'string') return 'invalid';
    const name = tidy(entry);
    if (name.length > CHECKOUT_CHOICE_MAX) return 'invalid';
    // The same name twice, however it is capitalised, is one answer.
    if (name && !out.some((kept) => kept.toLowerCase() === name.toLowerCase())) out.push(name);
  }
  return out.length > most ? 'invalid' : out;
}

/**
 * What Admin set, tidied: null when there is nothing to keep, 'invalid' when it
 * is not something the form can ask. One named alternative is refused: the
 * Founder lists two to four, or none yet.
 */
export function normalizeCheckoutSettings(raw: unknown): CheckoutFormSettings | null | 'invalid' {
  if (raw === null) return null;
  if (typeof raw !== 'object' || Array.isArray(raw)) return 'invalid';
  const record = raw as Record<string, unknown>;
  const sentJob = record['job'];
  if (sentJob !== undefined && sentJob !== null && typeof sentJob !== 'string') return 'invalid';
  const job = typeof sentJob === 'string' ? checkoutJob(sentJob) : '';
  if (job.length > CHECKOUT_JOB_MAX) return 'invalid';
  const alternatives = names(record['alternatives'], CHECKOUT_ALTERNATIVES_MAX);
  const segments = names(record['segments'], CHECKOUT_SEGMENTS_MAX);
  if (alternatives === 'invalid' || segments === 'invalid') return 'invalid';
  if (alternatives.length > 0 && alternatives.length < CHECKOUT_ALTERNATIVES_MIN) return 'invalid';
  if (!job && alternatives.length === 0 && segments.length === 0) return null;
  return { job: job || null, alternatives, segments };
}

/* ── The questions ─────────────────────────────────────────────────────────── */

/** Everything the form's words are made from. */
export interface CheckoutFormFacts {
  model: CheckoutModel;
  /** [product]: the campaign's name. */
  product: string;
  /** [company]: the Founder's business. */
  company: string;
  /** [founder]: the Founder, as their campaign page names them. */
  founder: string;
  settings: CheckoutFormSettings | null;
}

export const CHECKOUT_USES_WORKAROUND = 'A workaround (spreadsheet, notes, something I made)';
export const CHECKOUT_USES_NOTHING = 'Nothing — I just live with it';
export const CHECKOUT_OTHER = 'Other';
export const CHECKOUT_WANT_HINT = 'A sentence is perfect. The more specific, the more useful.';
export const CHECKOUT_DESCRIBES_QUESTION = 'Which best describes you?';

export type CheckoutFeeling = 'very' | 'somewhat' | 'support';

/** Question 2's three answers: as a backer reads them, and as the Founder is shown them. */
export const CHECKOUT_FEELINGS: ReadonlyArray<{ id: CheckoutFeeling; label: string; founderLabel: string }> = [
  { id: 'very', label: 'Very disappointed — I need this', founderLabel: 'Need it' },
  { id: 'somewhat', label: 'Somewhat disappointed — it’d be nice to have', founderLabel: 'Nice to have' },
  { id: 'support', label: 'Not really — I’m mainly backing it to show support', founderLabel: 'Showing support' },
];

/** How the Founder is shown one of question 2's answers. */
export function founderFeelingLabel(id: CheckoutFeeling): string {
  return CHECKOUT_FEELINGS.find((feeling) => feeling.id === id)!.founderLabel;
}

export const checkoutIntro = (founder: string, company: string): string =>
  `Help ${founder} out with building ${company} the way you want it`;

/** Question 1: Admin's own words; with none written yet it asks about "this", and names nothing. */
export const checkoutUsesQuestion = (job: string | null): string =>
  !job ? 'What do you mostly use today for this?' : job.endsWith('?') ? job : `What do you mostly use today to ${job}?`;

/** Question 2: an Idea campaign's product may never be built; a Product campaign's already is. */
export const checkoutFeelingQuestion = (model: CheckoutModel, product: string): string =>
  model === 'idea' ? `If ${product} never gets built, how would you feel?` : `If you couldn’t get ${product}, how would you feel?`;

export const checkoutWantQuestion = (product: string): string => `In a sentence, what do you want ${product} to help you do?`;

export const checkoutAlreadyUseLabel = (product: string): string => `${product} — I already use it`;

export const checkoutNoteQuestion = (founder: string): string => `Any questions for ${founder}? What would you like to see?`;

export interface CheckoutChoice {
  id: string;
  label: string;
  /** Choosing it asks for a line of the backer's own. */
  asksText?: true;
}

/** The form as a backer is shown it. */
export interface CheckoutFormView {
  intro: string;
  uses: { question: string; choices: CheckoutChoice[] };
  feeling: { question: string; choices: CheckoutChoice[] };
  want: { question: string; hint: string };
  /** With no choices it is a line the backer writes themselves. */
  describes: { question: string; choices: CheckoutChoice[] };
  note: { question: string };
}

const ALTERNATIVE = 'alternative:';
const SEGMENT = 'segment:';

export function buildCheckoutForm(facts: CheckoutFormFacts): CheckoutFormView {
  const alternatives = facts.settings?.alternatives ?? [];
  const segments = facts.settings?.segments ?? [];
  return {
    intro: checkoutIntro(facts.founder, facts.company),
    uses: {
      question: checkoutUsesQuestion(facts.settings?.job ?? null),
      choices: [
        ...alternatives.map((name) => ({ id: `${ALTERNATIVE}${name}`, label: name })),
        { id: 'workaround', label: CHECKOUT_USES_WORKAROUND },
        { id: 'nothing', label: CHECKOUT_USES_NOTHING },
        { id: 'other', label: CHECKOUT_OTHER, asksText: true as const },
        ...(facts.model === 'product' ? [{ id: 'already', label: checkoutAlreadyUseLabel(facts.product) }] : []),
      ],
    },
    feeling: {
      question: checkoutFeelingQuestion(facts.model, facts.product),
      choices: CHECKOUT_FEELINGS.map((feeling) => ({ id: feeling.id, label: feeling.label })),
    },
    want: { question: checkoutWantQuestion(facts.product), hint: CHECKOUT_WANT_HINT },
    describes: {
      question: CHECKOUT_DESCRIBES_QUESTION,
      choices: segments.length
        ? [...segments.map((name) => ({ id: `${SEGMENT}${name}`, label: name })), { id: 'other', label: CHECKOUT_OTHER, asksText: true as const }]
        : [],
    },
    note: { question: checkoutNoteQuestion(facts.founder) },
  };
}

/* ── The answers ───────────────────────────────────────────────────────────── */

/** What the checkout sends: each question's choice by its id, and the lines typed. */
export interface CheckoutAnswersInput {
  uses: string;
  usesOther?: string;
  feeling: string;
  want: string;
  describes: string;
  describesOther?: string;
  note?: string;
}

export type CheckoutUsesKind = 'alternative' | 'workaround' | 'nothing' | 'other' | 'already';

/**
 * The answers as they are kept with the preorder. Each holds the words the
 * backer chose or wrote, and `asked` holds the words of the questions that
 * change by campaign, so an answer still reads true after Admin changes the
 * job, a name on a list, or the product's name.
 */
export interface CheckoutAnswers {
  v: 1;
  asked: { model: CheckoutModel; product: string; job: string | null };
  uses: { kind: CheckoutUsesKind; text: string };
  feeling: CheckoutFeeling;
  want: string;
  describes: { kind: 'segment' | 'other'; text: string };
  note: string | null;
}

export type CheckoutAnswerField = 'uses' | 'usesOther' | 'feeling' | 'want' | 'describes' | 'describesOther' | 'note';
/** The order the form asks in, which is the order its mistakes are said in. */
export const CHECKOUT_ANSWER_FIELDS: readonly CheckoutAnswerField[] = ['uses', 'usesOther', 'feeling', 'want', 'describes', 'describesOther', 'note'];
export type CheckoutAnswerErrors = Partial<Record<CheckoutAnswerField, string>>;

export type CheckoutAnswersRead = { ok: true; value: CheckoutAnswers } | { ok: false; errors: CheckoutAnswerErrors };

const record = (raw: unknown): Record<string, unknown> =>
  (typeof raw === 'object' && raw !== null && !Array.isArray(raw) ? raw : {}) as Record<string, unknown>;
const written = (value: unknown): string => (typeof value === 'string' ? tidy(value) : '');
const tooLong = (most: number): string => `Keep this under ${most} characters.`;

/** A choice the form offers, or a name from a list as it stood when the form was opened. */
const chosen = (choices: readonly CheckoutChoice[], value: unknown, list: string): value is string =>
  typeof value === 'string' && (choices.some((choice) => choice.id === value) || (value.startsWith(list) && tidy(value.slice(list.length)) !== ''));

/** The line written beside Other: what is wrong with it, or null. */
const ownLine = (value: unknown, missing: string): string | null => {
  const text = written(value);
  if (!text) return missing;
  return text.length > CHECKOUT_OTHER_MAX ? tooLong(CHECKOUT_OTHER_MAX) : null;
};

/**
 * What is missing from the answers, question by question, in words that can
 * stand beside each field. Empty when the form can go on. Everything is asked
 * for but the last box. The checkout runs this before it goes on to payment,
 * and the server runs the same check before it saves a card.
 */
export function checkCheckoutInput(form: CheckoutFormView, raw: unknown): CheckoutAnswerErrors {
  const sent = record(raw);
  const errors: CheckoutAnswerErrors = {};

  if (!chosen(form.uses.choices, sent['uses'], ALTERNATIVE)) errors.uses = 'Choose what you mostly use today.';
  else if (sent['uses'] === 'other') {
    const wrong = ownLine(sent['usesOther'], 'Say what you use today.');
    if (wrong) errors.usesOther = wrong;
  }

  if (!form.feeling.choices.some((choice) => choice.id === sent['feeling'])) errors.feeling = 'Choose how you would feel.';

  const want = written(sent['want']);
  if (!want) errors.want = 'Write a sentence about what you want it to help you do.';
  else if (want.length > CHECKOUT_WANT_MAX) errors.want = tooLong(CHECKOUT_WANT_MAX);

  // With no list to choose from, question 4 is the line the backer writes.
  const ownOnly = form.describes.choices.length === 0;
  const fromList = sent['describes'] !== 'other' && chosen(form.describes.choices, sent['describes'], SEGMENT);
  if (!fromList && (ownOnly || sent['describes'] === 'other')) {
    const wrong = ownLine(sent['describesOther'], 'Say what best describes you.');
    if (wrong) errors.describesOther = wrong;
  } else if (!fromList) errors.describes = 'Choose what best describes you.';

  if (written(sent['note']).length > CHECKOUT_NOTE_MAX) errors.note = tooLong(CHECKOUT_NOTE_MAX);
  return errors;
}

/**
 * Reads what the checkout sent against the form as the campaign asks it now:
 * what is missing, or the answers as they are kept.
 *
 * A name that is no longer on Admin's list (it changed while the form was
 * open) is kept as the backer's own words, under Other, so nothing they said
 * is lost and nothing is counted under a name Admin has taken away.
 */
export function readCheckoutAnswers(facts: CheckoutFormFacts, raw: unknown): CheckoutAnswersRead {
  const errors = checkCheckoutInput(buildCheckoutForm(facts), raw);
  if (Object.keys(errors).length > 0) return { ok: false, errors };
  const sent = record(raw);
  const alternatives = facts.settings?.alternatives ?? [];
  const segments = facts.settings?.segments ?? [];
  /** A name off a list, or the backer's own words where the list no longer has it. */
  const named = <Kind extends string>(id: string, list: string, names: readonly string[], kind: Kind): { kind: Kind | 'other'; text: string } => {
    const name = tidy(id.slice(list.length)).slice(0, CHECKOUT_OTHER_MAX);
    return { kind: names.includes(name) ? kind : 'other', text: name };
  };

  const usesChoice = sent['uses'] as string;
  const uses: CheckoutAnswers['uses'] =
    usesChoice === 'workaround'
      ? { kind: 'workaround', text: CHECKOUT_USES_WORKAROUND }
      : usesChoice === 'nothing'
        ? { kind: 'nothing', text: CHECKOUT_USES_NOTHING }
        : usesChoice === 'already'
          ? { kind: 'already', text: checkoutAlreadyUseLabel(facts.product) }
          : usesChoice === 'other'
            ? { kind: 'other', text: written(sent['usesOther']) }
            : named(usesChoice, ALTERNATIVE, alternatives, 'alternative');

  const describesChoice = typeof sent['describes'] === 'string' ? sent['describes'] : '';
  const describes: CheckoutAnswers['describes'] =
    describesChoice.startsWith(SEGMENT) && tidy(describesChoice.slice(SEGMENT.length)) !== ''
      ? named(describesChoice, SEGMENT, segments, 'segment')
      : { kind: 'other', text: written(sent['describesOther']) };

  return {
    ok: true,
    value: {
      v: 1,
      asked: { model: facts.model, product: facts.product, job: facts.settings?.job ?? null },
      uses,
      feeling: sent['feeling'] as CheckoutFeeling,
      want: written(sent['want']),
      describes,
      note: written(sent['note']) || null,
    },
  };
}

/* ── Who the backer is ─────────────────────────────────────────────────────── */

export interface BackerContact {
  name: string;
  email: string;
  /** Empty when the backer gave none: the number is theirs to leave out. */
  phone: string;
}

export type BackerContactField = 'name' | 'email' | 'phone';

export type BackerContactRead =
  | { ok: true; value: BackerContact }
  | { ok: false; errors: Partial<Record<BackerContactField, string>> };

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** A name and an email are asked for; a phone number only has to be one when it is given. */
export function readBackerContact(raw: unknown): BackerContactRead {
  const sent = record(raw);
  const errors: Partial<Record<BackerContactField, string>> = {};
  const name = written(sent['name']);
  if (!name) errors.name = 'Enter your name.';
  else if (name.length > BACKER_NAME_MAX) errors.name = tooLong(BACKER_NAME_MAX);
  const email = typeof sent['email'] === 'string' ? sent['email'].trim() : '';
  if (!email) errors.email = 'Enter your email address.';
  else if (!EMAIL.test(email) || email.length > 254) errors.email = 'Enter an email address like name@example.com.';
  const phone = typeof sent['phone'] === 'string' ? sent['phone'].trim() : '';
  const digits = phone.replace(/\D+/g, '').length;
  if (phone && (digits < 7 || digits > 15 || phone.length > 40)) errors.phone = 'Enter a phone number with its area code, or leave this empty.';
  if (Object.keys(errors).length > 0) return { ok: false, errors };
  return { ok: true, value: { name, email, phone } };
}

/* ── The read ──────────────────────────────────────────────────────────────── */

const said = (value: string | null | undefined): string | null => {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
};

/**
 * What a stored page design holds for the form, read tolerantly: anything that
 * is not what Admin can save is left out rather than trusted.
 */
export function storedCheckoutSettings(pageDesign: unknown): CheckoutFormSettings | null {
  if (typeof pageDesign !== 'object' || pageDesign === null || Array.isArray(pageDesign)) return null;
  const raw = (pageDesign as Record<string, unknown>)['checkout'];
  if (raw === undefined) return null;
  const settings = normalizeCheckoutSettings(raw);
  return settings === 'invalid' ? null : settings;
}

/**
 * A campaign's own words for its checkout form, or null for a campaign that
 * does not exist or has no type yet.
 *
 * [product] is the campaign's name as its page gives it (the build's title,
 * else the invitation's product, else the business). [company] is the
 * Founder's business, and the product's name where none is recorded. [founder]
 * is the Founder as their page names them. Each has a plain stand-in, so the
 * form never shows an empty place in a sentence.
 */
export async function readCheckoutFormFacts(
  db: Pick<Database, 'select'>,
  campaignId: string,
): Promise<CheckoutFormFacts | null> {
  const [campaign] = await db
    .select({ type: campaigns.type })
    .from(campaigns)
    .where(eq(campaigns.id, campaignId))
    .limit(1);
  if (!campaign || !campaign.type) return null;

  const [[build], [business], [person]] = await Promise.all([
    db
      .select({
        title: campaignBuild.title,
        founderDisplayName: campaignBuild.founderDisplayName,
        pageDesign: campaignBuild.pageDesign,
      })
      .from(campaignBuild)
      .where(eq(campaignBuild.campaignId, campaignId))
      .limit(1),
    db
      .select({
        name: founderProspects.businessName,
        product: founderProspects.productName,
        productOverride: campaignDrafts.overrideProduct,
      })
      .from(campaignDrafts)
      .innerJoin(founderProspects, eq(founderProspects.id, campaignDrafts.prospectId))
      .where(eq(campaignDrafts.campaignId, campaignId))
      .limit(1),
    db
      .select({ preferredName: founderClaimProfiles.preferredName, legalName: founderClaimProfiles.legalName })
      .from(founderClaimProfiles)
      .where(eq(founderClaimProfiles.campaignId, campaignId))
      .limit(1),
  ]);

  const company = said(business?.name);
  const product = said(build?.title) ?? said(business?.productOverride) ?? said(business?.product) ?? company ?? 'this product';
  return {
    model: campaign.type === 'pre_build' ? 'idea' : 'product',
    product,
    company: company ?? product,
    founder: said(build?.founderDisplayName) ?? said(person?.preferredName) ?? said(person?.legalName) ?? 'the Founder',
    settings: storedCheckoutSettings(build?.pageDesign ?? null),
  };
}
