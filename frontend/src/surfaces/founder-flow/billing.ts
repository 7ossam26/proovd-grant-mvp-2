/**
 * How often a plan is billed (owner, 2026-11-30): every month, every year, or the
 * Founder's own words ("every 3 months", "once").
 *
 * While a plan is being edited the choice is `month`, `year`, or `custom:` followed
 * by the words written so far, so a custom period with nothing written yet is still
 * a custom period. It is saved as `month`, `year` or the words themselves
 * (`campaign_reward_packages.billing_period`, at most 40 characters). A plan saved
 * before periods existed has none; its editor opens on every month, and its pages
 * show no period until it is saved again.
 *
 * `both` (2026-11-30, the owner: "per month or per year or both (show yearly price as n * 12)"): the prices are
 * monthly, and the plan is offered yearly too at twelve times them. The campaign page and the live preview show a
 * Monthly / Yearly toggle for it.
 */
export const DEFAULT_BILLING = 'month';
export const BILLING_MAX = 40;
const CUSTOM = 'custom:';

export const isCustomBilling = (draft: string | undefined) => Boolean(draft?.startsWith(CUSTOM));
export const customBillingWords = (draft: string | undefined) => (isCustomBilling(draft) ? draft!.slice(CUSTOM.length) : '');
export const customBilling = (words: string) => `${CUSTOM}${words}`;

/** The editor's choice for a saved period. */
export function billingFromSaved(saved: string | null | undefined): string {
  if (!saved || saved === 'month' || saved === 'year' || saved === 'both') return saved || DEFAULT_BILLING;
  return customBilling(saved);
}

/** What is saved for the editor's choice: null while a custom period has no words. */
export function billingToSave(draft: string | undefined): string | null {
  const choice = draft || DEFAULT_BILLING;
  if (choice === 'month' || choice === 'year' || choice === 'both') return choice;
  const words = customBillingWords(choice).trim().replace(/\s+/g, ' ');
  return words ? words.slice(0, BILLING_MAX) : null;
}

/** A saved period in words: "a month", "a year", or the Founder's ("every 3 months"; a bare "3 months" reads as "every 3 months"). */
export function billingWords(saved: string | null | undefined): string | null {
  if (!saved) return null;
  if (saved === 'month' || saved === 'both') return 'a month';
  if (saved === 'year') return 'a year';
  const words = saved.trim().toLowerCase();
  return /^\d/.test(words) ? `every ${words}` : words;
}

/** Beside a price: "/mo" in a narrow box, "/month" with room; a custom period short ("/ 3 mo") or whole. */
export function priceSuffix(saved: string | null | undefined, short = false): string {
  if (!saved) return '';
  if (saved === 'month' || saved === 'both') return short ? '/mo' : '/month';
  if (saved === 'year') return short ? '/yr' : '/year';
  const words = billingWords(saved) ?? '';
  if (!short) return words;
  return words.replace(/^every\s+/, '/ ').replace(/\bmonths?\b/, 'mo').replace(/\byears?\b/, 'yr').replace(/\bweeks?\b/, 'wk').replace(/\bdays?\b/, 'day');
}

/** Offered monthly and yearly, at twelve times the monthly price. */
export const isBothBilling = (draft: string | undefined) => draft === 'both';

/** A price as typed ("200", "$19.50"), twelve times over, as the editor shows it ("2,400", "234"); empty when it isn't a number. */
export function yearlyPrice(typed: string | undefined): string {
  const amount = Number((typed ?? '').replace(/[$,\s]/g, ''));
  if (!typed?.trim() || !Number.isFinite(amount) || amount <= 0) return '';
  const year = Math.round(amount * 12 * 100) / 100;
  return year.toLocaleString('en-US', { minimumFractionDigits: Number.isInteger(year) ? 0 : 2, maximumFractionDigits: 2 });
}
