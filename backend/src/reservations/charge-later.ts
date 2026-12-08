/**
 * The checkout's two later charges and its v2 terms (2026-11-29, the owner's checkout remake).
 *
 * An Idea pre-order is shown, and agreed to, as: nothing today; a $3 fee to hold the spot, only if the campaign's
 * goal is reached when pre-orders close (not refunded, and not part of the plan's price); and the plan's full price
 * only when the app is out and working, unless the backer cancels. The page draws these words from the quote, the
 * backer ticks "I understand these two charges.", and the pre-order keeps exactly what was shown (the label, both
 * charges, the terms and their hash, in the backer's own time zone) beside the §19 consent it already stores.
 *
 * Version 2.1 (2026-12-04, the owner): the $3 is a fee that Proovd and the campaign's creators split, so it no longer
 * counts toward the price. Version 2.0 had it count, and charged "the rest" later.
 *
 * Nothing here charges anything. The close batch still charges the authorized total at close; the two-charge server
 * model is a separate, owner-approved piece of work (checkout-v/final.md §12). On the local test server pre-orders
 * are simulated, so nothing is charged at all.
 */

import { createHash } from 'node:crypto';
import { formatCents } from './restated.js';

export const CHARGE_LATER_VERSION = '2.1' as const;
export const CHARGE_LATER_LABEL = 'I understand these two charges.';
export const TERMS_TITLE = 'Pre-order terms';
export const TERMS_ACTION_LABEL = 'Pre-order — $0 today';
/** What holds a backer's spot when the goal is reached. */
export const HOLD_CENTS = 300n;

export interface ChargeLaterRow {
  key: 'hold' | 'rest';
  /** '$3', '$389', or '$389.50' when there are cents. */
  amount: string;
  condition: string;
  detail: string[];
}

export interface ChargeLater {
  version: typeof CHARGE_LATER_VERSION;
  label: string;
  rows: ChargeLaterRow[];
  /** The label and both rows, as one text: what is kept when the backer ticks the box. */
  text: string;
}

export interface TermsParagraph {
  heading: string | null;
  text: string;
}

export interface PreorderTerms {
  version: typeof CHARGE_LATER_VERSION;
  title: string;
  actionLabel: string;
  paragraphs: TermsParagraph[];
  /** sha256 hex of JSON.stringify(paragraphs). */
  hash: string;
}

export interface CloseTimes {
  /** ISO instant. */
  closeAt: string;
  /** 'Sat, Dec 12, 10:16 PM EST' in the viewer's zone. */
  closeLocal: string;
  /** 'Sat, Dec 12, 2026, 10:16 PM EST'. */
  closeLocalLong: string;
  /** 'Dec 13, 2026, 3:16 AM UTC'. */
  closeUtc: string;
  /** 'Dec 13, 3:16 AM UTC'. */
  closeUtcShort: string;
}

/** The viewer's IANA zone, or UTC where none was sent or it is not one. */
export function viewerZone(timeZone: unknown): string {
  if (typeof timeZone !== 'string' || !timeZone.trim() || timeZone.length > 64) return 'UTC';
  try {
    new Intl.DateTimeFormat('en-US', { timeZone });
    return timeZone;
  } catch {
    return 'UTC';
  }
}

function parts(date: Date, timeZone: string, options: Intl.DateTimeFormatOptions): Record<string, string> {
  return Object.fromEntries(
    new Intl.DateTimeFormat('en-US', { timeZone, hour12: true, ...options })
      .formatToParts(date)
      .map((part) => [part.type, part.value]),
  );
}

/** When pre-orders close, in the viewer's zone and in UTC. */
export function closeTimes(closeAt: Date, timeZone: string): CloseTimes {
  const local = parts(closeAt, timeZone, {
    weekday: 'short', month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit', timeZoneName: 'short',
  });
  const utc = parts(closeAt, 'UTC', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' });
  const period = (p: Record<string, string>) => (p['dayPeriod'] ?? '').toUpperCase();
  return {
    closeAt: closeAt.toISOString(),
    closeLocal: `${local['weekday']}, ${local['month']} ${local['day']}, ${local['hour']}:${local['minute']} ${period(local)} ${local['timeZoneName']}`,
    closeLocalLong: `${local['weekday']}, ${local['month']} ${local['day']}, ${local['year']}, ${local['hour']}:${local['minute']} ${period(local)} ${local['timeZoneName']}`,
    closeUtc: `${utc['month']} ${utc['day']}, ${utc['year']}, ${utc['hour']}:${utc['minute']} ${period(utc)} UTC`,
    closeUtcShort: `${utc['month']} ${utc['day']}, ${utc['hour']}:${utc['minute']} ${period(utc)} UTC`,
  };
}

/** '$3', '$389', '$389.50': whole dollars drop their cents. */
export const shortMoney = (cents: bigint): string => {
  const formatted = formatCents(cents);
  return `$${formatted.endsWith('.00') ? formatted.slice(0, -3) : formatted}`;
};
/** '$392.00'. */
export const money = (cents: bigint): string => `$${formatCents(cents)}`;

/**
 * The two later charges: the $3 fee that holds the spot, then the plan's whole total. The fee is on top of the
 * price, not taken out of it (version 2.1); `restCents` keeps its name because the saved row's key is `rest`.
 */
export function splitCharges(totalCents: bigint): { holdCents: bigint; restCents: bigint } {
  return { holdCents: HOLD_CENTS, restCents: totalCents };
}

export interface ChargeLaterFacts {
  /** The campaign's name as the page shows it. */
  product: string;
  /** The reward's title. */
  plan: string;
  /** The Founder's legal name, the seller. */
  seller: string;
  statementDescriptor: string;
  orderThreshold: number | null;
  subtotalCents: bigint;
  taxCents: bigint;
  closeAt: Date;
}

const goalCount = (n: number) => n.toLocaleString('en-US');

/** The two later charges as the page shows them, in the viewer's zone. */
export function buildChargeLater(facts: ChargeLaterFacts, timeZone: string): ChargeLater {
  const total = facts.subtotalCents + facts.taxCents;
  const { holdCents, restCents } = splitCharges(total);
  const times = closeTimes(facts.closeAt, timeZone);
  const n = facts.orderThreshold;
  const rows: ChargeLaterRow[] = [
    {
      key: 'hold',
      amount: shortMoney(holdCents),
      condition: n ? `only if ${goalCount(n)} people pre-order by ${times.closeLocal}.` : `only if enough people pre-order by ${times.closeLocal}.`,
      detail: [
        'Charged when pre-orders close.',
        'It’s a fee to hold your spot, and isn’t refundable.',
        n ? `Fewer than ${goalCount(n)}, or you cancel before then?` : 'Not enough people, or you cancel before then?',
        'You pay nothing.',
      ],
    },
    {
      key: 'rest',
      amount: shortMoney(restCents),
      condition: `only when ${facts.product} is out and working, unless you cancel.`,
      detail: ['The price of your plan.', 'We’ll email you first.', 'No release date yet.'],
    },
  ];
  const text = [CHARGE_LATER_LABEL, ...rows.map((row) => [row.amount, row.condition, ...row.detail].join(' '))].join('\n');
  return { version: CHARGE_LATER_VERSION, label: CHARGE_LATER_LABEL, rows, text };
}

/** "yo plan", or the title as it is when it already says "plan". */
export const planLabel = (title: string): string => (/\bplan\b/i.test(title) ? title : `${title} plan`);

/** The v2 pre-order terms, one tap away on the page, in the viewer's zone, with their hash. */
export function buildTerms(facts: ChargeLaterFacts, timeZone: string): PreorderTerms {
  const total = facts.subtotalCents + facts.taxCents;
  const { holdCents, restCents } = splitCharges(total);
  const times = closeTimes(facts.closeAt, timeZone);
  const { product, seller } = facts;
  const n = facts.orderThreshold;
  const hold = shortMoney(holdCents);
  const paragraphs: TermsParagraph[] = [
    {
      heading: null,
      text: `You’re pre-ordering ${product}’s ${planLabel(facts.plan)} from ${seller} for ${money(total)} (plan ${money(facts.subtotalCents)} + sales tax ${money(facts.taxCents)}).`,
    },
    { heading: 'Today.', text: 'Nothing is charged. Stripe saves your card for the charges below.' },
    {
      heading: 'When pre-orders close',
      text:
        `(${times.closeLocalLong} · ${times.closeUtcShort}). ` +
        (n
          ? `If at least ${goalCount(n)} people have an active pre-order, we charge ${hold} to hold your spot. `
          : `If enough people have an active pre-order, we charge ${hold} to hold your spot. `) +
        `It’s a fee on top of the plan’s price, and isn’t refunded. ` +
        (n
          ? `If fewer than ${goalCount(n)} do, you’re never charged and your card won’t be used for ${product}.`
          : `If not enough do, you’re never charged and your card won’t be used for ${product}.`),
    },
    {
      heading: `When ${product} is out and working.`,
      text: `We email you how to get it and the date we’ll charge for your plan. You’ll get several emails before that date. Then we charge for your plan, ${money(restCents)}, unless you cancel first.`,
    },
    {
      heading: 'Cancelling.',
      text: `Cancel any time before a charge with the link in your emails. Before pre-orders close, it costs nothing. After that, cancelling stops the charge for your plan, and the ${hold} isn’t refunded.`,
    },
    {
      heading: `${product} is still being built.`,
      text: 'It may be late, and in rare cases it may never come out. Once a charge is made there are no change-of-mind refunds. Proovd’s Refund Policy (proovd.co/refunds) covers mistakes, charges you didn’t allow, and the other cases it lists.',
    },
    {
      heading: 'Who you’re buying from.',
      text: `${seller} is the seller. Proovd LLC runs this checkout on Stripe for ${seller}. Charges show on your statement as ${facts.statementDescriptor}. Questions: support@proovd.co.`,
    },
    {
      heading: 'Your details.',
      text: `When you pre-order, ${seller} gets your email and pre-order details right away, so they can give you access and help you. This isn’t marketing. Cancelling doesn’t take back what was already shared.`,
    },
    {
      heading: null,
      text: `By tapping “${TERMS_ACTION_LABEL}”, you allow ${seller} and Proovd LLC to make these charges to your saved card, and you agree to Proovd’s Terms of Service, Acceptable Use Policy, Refund Policy and Privacy Policy.`,
    },
  ];
  const hash = createHash('sha256').update(JSON.stringify(paragraphs), 'utf8').digest('hex');
  return { version: CHARGE_LATER_VERSION, title: TERMS_TITLE, actionLabel: TERMS_ACTION_LABEL, paragraphs, hash };
}

/** The sharing line an Idea checkout shows before the card field, with the seller's name. */
export const ideaSharingDisclosure = (seller: string): string =>
  `${seller} gets your email and pre-order details right away, to give you access and help you. It’s not for marketing.`;

/** What a quote and a saved pre-order carry about the two later charges; nulls for a Product campaign. */
export interface ChargeLaterView extends Omit<CloseTimes, 'closeUtcShort'> {
  holdAmount: string | null;
  restAmount: string | null;
  releaseMonth: string | null;
  orderThreshold: number | null;
  chargeLater: ChargeLater | null;
}

export function chargeLaterView(facts: ChargeLaterFacts, timeZone: string, idea: boolean): ChargeLaterView {
  const { closeUtcShort: _short, ...times } = closeTimes(facts.closeAt, timeZone);
  const { holdCents, restCents } = splitCharges(facts.subtotalCents + facts.taxCents);
  return {
    ...times,
    holdAmount: idea ? formatCents(holdCents) : null,
    restAmount: idea ? formatCents(restCents) : null,
    releaseMonth: null,
    orderThreshold: facts.orderThreshold,
    chargeLater: idea ? buildChargeLater(facts, timeZone) : null,
  };
}
