import { MONEY_MADE, type MoneyShareId } from './founder-home-data.js';

/**
 * The Payouts page's sample content: how a sale splits, said the way this page
 * says it, and the six steps from goal to payout. Nothing here is measured; the
 * page only renders in pitch-demo builds, like the rest of the homepage.
 */

export interface PayoutSlice {
  id: MoneyShareId;
  /** Percent of each sale, from the same split the Money Made card shows. */
  share: number;
  /** The words beside the cake. */
  label: string;
  /** The words on the bar. */
  bar: string;
}

const WORDS: Record<MoneyShareId, { label: string; bar: string }> = {
  founder: { label: 'You keep', bar: 'You keep' },
  creators: { label: 'Creators', bar: 'Creator' },
  proovd: { label: 'Proovd', bar: 'Proovd' },
};

export const PAYOUT_SPLIT: readonly PayoutSlice[] = MONEY_MADE.shares.map(share => ({ id: share.id, share: share.share, ...WORDS[share.id] }));

export const STRIPE_CARD_FEE = 'Stripe’s card fee of 2.9% + 30¢ per charge comes out of your part.';

export interface PayoutStep {
  title: string;
  detail: string;
}

export const PAYOUT_STEPS: readonly PayoutStep[] = [
  { title: 'Target met', detail: 'Your campaign closes and your 90 days start.' },
  { title: 'Build', detail: 'Up to 90 days to finish your product.' },
  { title: 'Check', detail: 'Proovd checks it against your delivery checklist.' },
  { title: 'Final notice', detail: 'Backers get one last chance to cancel.' },
  { title: 'Charge', detail: 'Final charges land in your Stripe balance, usually ready in 2 business days.' },
  // Word joiners hold "7—14" together; a line may otherwise break after the dash.
  { title: 'Payout', detail: 'Stripe pays your bank. Your first-ever payout can take 7⁠—⁠14 days.' },
];

/** The step the sample campaign is on: building. */
export const PAYOUT_STEP_NOW = 1;

/** What Stripe will ask for, said before the founder is sent there. */
export const PAYOUT_SETUP_POINTS = [
  { icon: 'bank', text: 'Get paid straight to your bank, through your own Stripe account.' },
  { icon: 'id', text: 'Stripe will ask for your ID, tax details, and bank account.' },
  { icon: 'lock', text: 'Your ID and bank details stay with Stripe, not Proovd.' },
] as const;

/** Where Open Stripe goes: the founder signs in to their own Stripe there. */
export const STRIPE_DASHBOARD_URL = 'https://dashboard.stripe.com/';
/** Where Withdraw goes: payouts are made from the founder's own Stripe. */
export const STRIPE_PAYOUTS_URL = 'https://dashboard.stripe.com/payouts';

export type WithdrawalStatus = 'in-transit' | 'paid';
export interface Withdrawal {
  id: string;
  /** The day it was sent, as an ISO date. */
  date: string;
  /** Dollars. */
  amount: number;
  status: WithdrawalStatus;
  /** The bank it went to, as Stripe shows it. */
  bank: string;
}

/** Sent from the founder's Stripe to their bank, newest first. */
export const PAYOUT_WITHDRAWALS: readonly Withdrawal[] = [
  { id: 'po-3', date: '2026-11-08', amount: 1_500, status: 'in-transit', bank: 'Chase •••• 4821' },
  { id: 'po-2', date: '2026-10-31', amount: 1_500, status: 'paid', bank: 'Chase •••• 4821' },
  { id: 'po-1', date: '2026-10-24', amount: 1_000, status: 'paid', bank: 'Chase •••• 4821' },
];

export interface PayoutBalance {
  /** The founder's cut once the campaign pays out, as Money Made shows it. */
  projected: number;
  /** In their Stripe balance now, ready to withdraw. */
  available: number;
  /** Already sent to their bank, in transit or paid. */
  withdrawn: number;
  /** What's left of the projection after the two above. */
  toCome: number;
}

export function payoutBalance(projected: number, available: number, withdrawals: readonly Withdrawal[]): PayoutBalance {
  const withdrawn = withdrawals.reduce((sum, withdrawal) => sum + withdrawal.amount, 0);
  return { projected, available, withdrawn, toCome: Math.max(0, projected - available - withdrawn) };
}

export const PAYOUT_BALANCE = payoutBalance(MONEY_MADE.yourCut, 3_240, PAYOUT_WITHDRAWALS);

/** "$24,500", or "$1,500.50" when there are cents. */
export function dollars(amount: number, cents: 'auto' | 'always' = 'auto') {
  const whole = Number.isInteger(amount) && cents === 'auto';
  return amount.toLocaleString('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: whole ? 0 : 2, maximumFractionDigits: whole ? 0 : 2 });
}

/** "Nov 8, 2026", read as the calendar day it names wherever the page is opened. */
export function withdrawalDay(date: string) {
  return new Date(`${date}T12:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
}
