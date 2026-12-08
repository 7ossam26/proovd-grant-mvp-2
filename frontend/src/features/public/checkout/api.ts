/**
 * The Backer pre-order API — Spec §19, Phase 15.
 *
 * Two calls: `quote` computes the exact amounts for a reward + billing address
 * (real Stripe Tax on the server), and `submit` runs the full §19 flow and, only
 * on SetupIntent success, creates the reservation. Card data never passes
 * through here — the browser tokenizes it with Stripe.js and this sends only a
 * PaymentMethod id (§28.3).
 *
 * A third (2026-11-20): `form` reads the checkout form as this campaign asks
 * it, which the checkout shows before either of the others is called.
 */

import type { CheckoutAnswersInput, CheckoutFormView } from '@proovd/shared';

export interface QuoteRequest {
  rewardSku: string;
  billing: { country: string; postalCode: string; state?: string; city?: string; line1?: string };
  /** The backer's own time zone (IANA), so the close time is said in it (2026-11-29). */
  timeZone?: string;
}

/**
 * The two charges still to come on an Idea campaign (2026-11-29, the checkout remake): a $3 fee if the goal is reached,
 * then the plan's full price once the app is out and working (the $3 is on top of it since version 2.1). Worded by
 * the server, which keeps what was shown with the pre-order.
 */
export interface ChargeLater {
  version: '2.1';
  /** "I understand these two charges." */
  label: string;
  rows: Array<{ key: 'hold' | 'rest'; amount: string; condition: string; detail: string[] }>;
  /** What is kept with the pre-order when the box is ticked. */
  text: string;
}

/** The full pre-order terms, one tap away from the button (version 2.1). */
export interface PreorderTerms {
  version: '2.1';
  title: string;
  actionLabel: string;
  paragraphs: Array<{ heading: string | null; text: string }>;
  hash: string;
}

export interface Quote {
  campaignTitle: string;
  founderLegalName: string;
  rewardSku: string;
  rewardTitle: string;
  rewardSubtotal: string;
  salesTax: string;
  totalAuthorized: string;
  chargedToday: string;
  chargeRule: string;
  chargeTimeUtc: string;
  delivery: string;
  statementDescriptor: string;
  consentAppendix: 'A.3' | 'A.4';
  consentText: string;
  marketingLabel: string;
  sharingDisclosure: string;
  cancellationPath: string;
  capacity: { capCents: string; reservedSubtotalCents: string } | null;
  /** The campaign's goal, in pre-orders. */
  orderThreshold?: number | null;
  /** A local test server's pre-order: a test card, and nothing at Stripe. */
  simulated?: boolean;
  /* ── The two-charge page (Idea campaigns; null on a Product one) ── */
  holdAmount?: string | null;
  restAmount?: string | null;
  closeAt?: string;
  closeLocal?: string;
  closeLocalLong?: string;
  closeUtc?: string;
  releaseMonth?: string | null;
  chargeLater?: ChargeLater | null;
  terms?: PreorderTerms | null;
}

export interface PreorderRequest {
  rewardSku: string;
  /** Who the backer is. The phone number is theirs to leave out. */
  contact: { name: string; email: string; phone?: string };
  billing: { country: string; postalCode: string; state?: string; city?: string; line1?: string };
  ageConfirmed: boolean;
  /** Their answers to the checkout form's questions. */
  form: CheckoutAnswersInput;
  operationalSharingAck: boolean;
  /** They ticked "I understand these two charges." (`Quote.chargeLater`). */
  chargeLaterAck?: boolean;
  /** The terms they were shown, so the server keeps those and refuses if they changed. */
  termsVersion?: '2.1';
  termsHash?: string;
  timeZone?: string;
  /** Asked on the saved page instead now; omitted is no (2026-11-29). */
  founderMarketingConsent?: boolean;
  newsletterConsent?: boolean;
  paymentMethodId: string;
  requestId?: string;
}

export interface PreorderSuccess {
  reservationId: string;
  campaignTitle: string;
  founderLegalName: string;
  rewardTitle: string;
  rewardSubtotal: string;
  salesTax: string;
  totalAuthorized: string;
  chargedToday: string;
  chargeRule: string;
  chargeTimeUtc: string;
  delivery: string;
  statementDescriptor: string;
  magicLinkUrl: string;
  suspectedDuplicate: boolean;
  /* ── The two-charge page (Idea campaigns) ── */
  holdAmount?: string | null;
  restAmount?: string | null;
  closeAt?: string;
  closeLocal?: string;
  closeLocalLong?: string;
  closeUtc?: string;
  releaseMonth?: string | null;
  orderThreshold?: number | null;
  chargeLater?: ChargeLater | null;
}

export interface PreorderError {
  code: string;
  message: string;
  next?: string;
  field?: string;
  clientSecret?: string | null;
}

export type QuoteResult = { ok: true; quote: Quote } | { ok: false; error: PreorderError };
export type SubmitResult = { ok: true; success: PreorderSuccess } | { ok: false; error: PreorderError };

export type FormResult = { ok: true; form: CheckoutFormView } | { ok: false };

/** The checkout form as this campaign asks it. Public: it holds nothing of any backer's. */
export async function fetchCheckoutForm(campaignId: string): Promise<FormResult> {
  const res = await fetch(`/api/campaign/${encodeURIComponent(campaignId)}/checkout/form`, {
    headers: { accept: 'application/json' },
  });
  if (!res.ok) return { ok: false };
  return { ok: true, form: ((await res.json()) as { form: CheckoutFormView }).form };
}

export async function fetchQuote(campaignId: string, input: QuoteRequest): Promise<QuoteResult> {
  const res = await fetch(`/api/campaign/${campaignId}/checkout/quote`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify(input),
  });
  if (res.ok) return { ok: true, quote: (await res.json()) as Quote };
  return { ok: false, error: await readError(res) };
}

export async function submitPreorder(
  campaignId: string,
  input: PreorderRequest,
): Promise<SubmitResult> {
  const res = await fetch(`/api/campaign/${campaignId}/preorder`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify(input),
  });
  if (res.ok) return { ok: true, success: (await res.json()) as PreorderSuccess };
  return { ok: false, error: await readError(res) };
}

/** Which of the two optional asks on the saved page. */
export type OptionalConsent = 'founder_marketing' | 'newsletter';

/**
 * Says yes (or takes it back) to one of the optional asks on the saved page (2026-11-29): behind the backer's own
 * magic link, for their own pre-order. Each is its own, and nothing is chosen until it is tapped.
 */
export async function saveOptionalConsent(
  token: string,
  reservationId: string,
  input: { consent: OptionalConsent; value: boolean; shownText: string },
): Promise<{ ok: true } | { ok: false }> {
  try {
    const res = await fetch(`/api/link/${encodeURIComponent(token)}/reservations/${encodeURIComponent(reservationId)}/optional-consents`, {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(input),
    });
    return res.ok ? { ok: true } : { ok: false };
  } catch {
    return { ok: false };
  }
}

async function readError(res: Response): Promise<PreorderError> {
  try {
    const body = (await res.json()) as { error?: PreorderError };
    if (body.error) return body.error;
  } catch {
    // fall through to a generic error
  }
  return { code: 'error', message: 'Something went wrong. You were not charged.' };
}
