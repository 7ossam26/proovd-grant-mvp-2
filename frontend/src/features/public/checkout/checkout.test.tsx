/**
 * Phase 15 — the Backer pre-order checkout surface.
 *
 * Acceptance: §33.5.2 (the checkout shows subtotal + tax = total, US$0 today,
 * trigger, delivery, seller, descriptor, cancel, and sharing), §33.5.3 (the two
 * optional consents are separate and unchecked), and §33.5.12 (the success state
 * leads with "you were not charged" and matches the authorized total).
 *
 * And the checkout form the owner wrote (2026-11-20): its line, who the backer
 * is, the four questions as each kind of campaign words them, the last box,
 * what is asked for and what is not, and that nothing goes towards a total or
 * a card until it is filled in.
 *
 * The network and Stripe are injected as test seams, so the surface's content
 * and flow are what is under test — not a real charge (§34).
 *
 * These are the steps on their own (`CheckoutSteps`), with nothing round them:
 * the page they are shown in is `checkout-page.test.tsx`'s. And a Founder's
 * preview of them, which walks the same form and can reach no total and no card.
 */

import { afterEach, describe, it, expect, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { buildCheckoutForm, type CheckoutFormFacts } from '@proovd/shared';
import { CheckoutSteps, PREVIEW_PAYMENT_LINE, type CheckoutDraft, type CheckoutStep, type CheckoutStepsProps } from './CheckoutSteps.js';
import type { Quote, PreorderRequest, PreorderSuccess, SubmitResult } from './api.js';

afterEach(() => vi.unstubAllGlobals());

const QUOTE: Quote = {
  campaignTitle: 'The Focus Timer',
  founderLegalName: 'Dana Rivera',
  rewardSku: 'TIER-1',
  rewardTitle: 'Founding backer',
  rewardSubtotal: '25.00',
  salesTax: '2.00',
  totalAuthorized: '27.00',
  chargedToday: '0.00',
  chargeRule: 'Charged on the close date (March 3, 2026, 5:00 PM UTC).',
  chargeTimeUtc: 'March 3, 2026, 5:00 PM UTC',
  delivery: 'December 2026',
  statementDescriptor: 'PROOVD FOCUS TIMER',
  consentAppendix: 'A.4',
  consentText: 'You are placing a founding-member pre-order.\n\nYour card will NOT be charged today.',
  marketingLabel: 'I allow Dana Rivera to contact me for marketing, research, surveys.',
  sharingDisclosure:
    'Your email and purchase details are shared with the Founder immediately after you reserve.',
  cancellationPath: 'Cancel free any time before the charge date from your backer page.',
  capacity: null,
};

const SUCCESS: PreorderSuccess = {
  reservationId: 'res-1',
  campaignTitle: 'The Focus Timer',
  founderLegalName: 'Dana Rivera',
  rewardTitle: 'Founding backer',
  rewardSubtotal: '25.00',
  salesTax: '2.00',
  totalAuthorized: '27.00',
  chargedToday: '0.00',
  chargeRule: 'Charged on the close date.',
  chargeTimeUtc: 'March 3, 2026, 5:00 PM UTC',
  delivery: 'December 2026',
  statementDescriptor: 'PROOVD FOCUS TIMER',
  magicLinkUrl: 'http://localhost:3000/backer/rawtoken123',
  suspectedDuplicate: false,
};

/** A Product campaign with everything Admin can set for the form. */
const FACTS: CheckoutFormFacts = {
  model: 'product',
  product: 'Focus Timer',
  company: 'Rivera Labs',
  founder: 'Dana',
  settings: {
    job: 'stay on one task',
    alternatives: ['Pomodoro apps', 'A kitchen timer'],
    segments: ['Freelancer', 'Student'],
  },
};

const REWARD = { sku: 'TIER-1', title: 'Founding backer', priceCents: 2_500n, delivery: 'December 2026' };

const Q1 = 'What do you mostly use today to stay on one task?';
const Q2_PRODUCT = 'If you couldn’t get Focus Timer, how would you feel?';
const Q2_IDEA = 'If Focus Timer never gets built, how would you feel?';
const Q3 = 'In a sentence, what do you want Focus Timer to help you do?';
const Q4 = 'Which best describes you?';
const LAST = 'Any questions for Dana? What would you like to see?';

/** The steps as a backer gets them: never a preview. */
type RealSteps = Extract<CheckoutStepsProps, { preview?: false }>;

function renderForm(facts: CheckoutFormFacts = FACTS, overrides: Partial<RealSteps> = {}) {
  const fetchFormFn = vi.fn(async () => ({ ok: true as const, form: buildCheckoutForm(facts) }));
  const fetchQuoteFn = vi.fn(async () => ({ ok: true as const, quote: QUOTE }));
  const submitFn = vi.fn(async (_campaignId: string, _input: PreorderRequest): Promise<SubmitResult> => ({ ok: true, success: SUCCESS }));
  const createPaymentMethodFn = vi.fn(async () => ({ ok: true as const, paymentMethodId: 'pm_test' }));
  const view = render(
    <CheckoutSteps
      campaignId="c1"
      reward={REWARD}
      model={facts.model}
      fetchFormFn={fetchFormFn}
      fetchQuoteFn={fetchQuoteFn}
      submitFn={submitFn}
      createPaymentMethodFn={createPaymentMethodFn}
      {...overrides}
    />,
  );
  return { fetchFormFn, fetchQuoteFn, submitFn, createPaymentMethodFn, unmount: view.unmount };
}

type User = ReturnType<typeof userEvent.setup>;

/** A question's answers, as their rows read. */
const answersOf = (group: HTMLElement) => within(group).getAllByRole('radio').map((radio) => radio.closest('label')!.textContent);

/** Step 1, filled in: who the backer is and where they are billed. */
async function fillYou(user: User) {
  await user.type(await screen.findByLabelText('Name'), 'Sam Okafor');
  await user.type(screen.getByLabelText('Email'), 'backer@example.com');
  await user.type(screen.getByLabelText('Billing postal code'), '10001');
  await user.type(screen.getByLabelText('State (2-letter)'), 'NY');
  // Asked on Step 1 of an Idea campaign and in a preview (2026-11-29).
  const age = screen.queryByRole('checkbox', { name: 'I’m 18 or older and my billing address is in the US.' });
  if (age) await user.click(age);
  await user.click(screen.getByRole('button', { name: 'Continue' }));
}

/** Step 2, filled in, for a campaign with Admin's lists set. */
async function fillAnswers(user: User) {
  await user.click(screen.getByRole('radio', { name: 'A kitchen timer' }));
  await user.click(screen.getByRole('radio', { name: 'Very disappointed — I need this' }));
  await user.type(screen.getByLabelText(Q3), 'Finish one thing before I start the next.');
  await user.click(screen.getByRole('radio', { name: 'Freelancer' }));
}

async function fillDetailsAndCalculate(user: User) {
  await fillYou(user);
  await fillAnswers(user);
  await user.click(screen.getByRole('button', { name: 'Calculate total' }));
}

describe('§33.5.2 — the checkout shows every required fact', () => {
  it('renders subtotal + tax = total, US$0 today, seller, descriptor, delivery, cancel, sharing', async () => {
    const user = userEvent.setup();
    renderForm();
    await fillDetailsAndCalculate(user);

    /*
      Scoped to the itemised list, which is where §33.5.2's contract actually
      lives: "subtotal + tax = total" is a statement about the breakdown, not
      about the page containing the string somewhere. Session C's restyle adds
      the reference's summary card and its `US$0 today → US$27.00` pair, so the
      total legitimately appears more than once — asserting it HERE is narrower
      than the page-wide query it replaces, not looser.
    */
    await screen.findByText('US$25.00');
    const amounts = document.querySelector('.co-amounts') as HTMLElement;
    expect(amounts).not.toBeNull();
    const itemised = within(amounts);
    expect(itemised.getByText('US$25.00')).toBeInTheDocument();
    expect(itemised.getByText('US$2.00')).toBeInTheDocument();
    expect(itemised.getByText('US$27.00')).toBeInTheDocument();
    // US$0 charged today — §30's most important fact on this surface. It is the
    // itemised list's first row, on a line of its own.
    expect(itemised.getByText('US$0.00')).toBeInTheDocument();
    expect(amounts.firstElementChild).toHaveTextContent('Charged todayUS$0.00');
    expect(screen.getByText(/Seller: Dana Rivera/)).toBeInTheDocument();
    expect(screen.getByText(/Charged on the close date/)).toBeInTheDocument();
    expect(screen.getByText(/Delivery: December 2026/)).toBeInTheDocument();
    expect(screen.getByText(/Expected statement: PROOVD FOCUS TIMER/)).toBeInTheDocument();
    expect(screen.getByText(QUOTE.cancellationPath)).toBeInTheDocument();
    expect(screen.getByText(QUOTE.sharingDisclosure)).toBeInTheDocument();
    // The consent read before any card, with its not-charged line.
    expect(screen.getByText(/Your card will NOT be charged today/)).toBeInTheDocument();
    expect(screen.getByText('Step 3 of 3')).toBeInTheDocument();
  });
});

describe('§33.5.3 — the optional consents are separate and unchecked', () => {
  it('shows three distinct controls, all unchecked, with the two optional ones separate', async () => {
    const user = userEvent.setup();
    renderForm();
    await fillDetailsAndCalculate(user);
    await screen.findAllByText('US$27.00');

    const switches = screen.getAllByRole('switch');
    expect(switches).toHaveLength(3);
    // All unchecked by default (§28.4).
    for (const s of switches) expect(s).not.toBeChecked();
    // The two that are theirs to leave off say so, beside their own words.
    expect(switches[0]).not.toHaveAccessibleDescription();
    expect(switches[1]).toHaveAccessibleDescription('Optional');
    expect(switches[2]).toHaveAccessibleDescription('Optional');

    // The two optional consents are distinct, purpose-specific controls.
    expect(screen.getByText(/I allow Dana Rivera to contact me/)).toBeInTheDocument();
    expect(screen.getByText(/monthly newsletter/)).toBeInTheDocument();
    expect(screen.getByText(/at least 18 years old/)).toBeInTheDocument();
  });
});

describe('§33.5.12 — the success state leads with not-charged and matches the total', () => {
  it('reaches the B.2 success state after authorizing', async () => {
    const user = userEvent.setup();
    const { submitFn } = renderForm();
    await fillDetailsAndCalculate(user);
    await screen.findAllByText('US$27.00');

    // Confirm 18+, then authorize.
    const [ageSwitch] = screen.getAllByRole('switch');
    await user.click(ageSwitch!);
    await user.click(screen.getByRole('button', { name: 'Authorize pre-order' }));

    expect(await screen.findByText('Pre-order saved — you were not charged.')).toBeInTheDocument();
    expect(screen.getByText('US$0 charged today')).toBeInTheDocument();
    expect((await screen.findAllByText('US$27.00')).length).toBeGreaterThan(0);
    expect(submitFn).toHaveBeenCalledOnce();
    // The success action links to the Backer magic-link page.
    expect(screen.getByRole('link', { name: /Review or cancel/ })).toHaveAttribute(
      'href',
      '/backer/rawtoken123',
    );
  });

  it('does not submit until 18+ is confirmed', async () => {
    const user = userEvent.setup();
    const { submitFn } = renderForm();
    await fillDetailsAndCalculate(user);
    await screen.findAllByText('US$27.00');

    await user.click(screen.getByRole('button', { name: 'Authorize pre-order' }));
    expect(submitFn).not.toHaveBeenCalled();
    expect(screen.getByRole('alert')).toHaveTextContent(/18/);
  });
});


/* ── The remade review step and saved page (Idea campaigns, 2026-11-29) ───── */

const IDEA_FACTS: CheckoutFormFacts = { ...FACTS, model: 'idea' };

const CHARGES: NonNullable<Quote['chargeLater']> = {
  version: '2.1',
  label: 'I understand these two charges.',
  rows: [
    {
      key: 'hold',
      amount: '$3',
      condition: 'only if 200 people pre-order by Tue, Mar 3, 12:00 PM EST.',
      detail: ['Charged when pre-orders close.', 'It’s a fee to hold your spot, and isn’t refundable.', 'Fewer than 200, or you cancel before then?', 'You pay nothing.'],
    },
    {
      key: 'rest',
      amount: '$27',
      condition: 'only when The Focus Timer is out and working, unless you cancel.',
      detail: ['The price of your plan.', 'We’ll email you first.', 'No release date yet.'],
    },
  ],
  text: 'I understand these two charges.',
};

const IDEA_QUOTE: Quote = {
  ...QUOTE,
  consentAppendix: 'A.3',
  sharingDisclosure: 'Dana Rivera gets your email and pre-order details right away, to give you access and help you. It’s not for marketing.',
  orderThreshold: 200,
  holdAmount: '3.00',
  restAmount: '27.00',
  closeAt: '2026-03-03T17:00:00.000Z',
  closeLocal: 'Tue, Mar 3, 12:00 PM EST',
  closeLocalLong: 'Tue, Mar 3, 2026, 12:00 PM EST',
  closeUtc: 'Mar 3, 2026, 5:00 PM UTC',
  releaseMonth: null,
  chargeLater: CHARGES,
  terms: {
    version: '2.1',
    title: 'Pre-order terms',
    actionLabel: 'Pre-order — $0 today',
    paragraphs: [
      { heading: null, text: 'You’re pre-ordering The Focus Timer’s Founding backer plan from Dana Rivera for $27.00 (plan $25.00 + sales tax $2.00).' },
      { heading: 'Today.', text: 'Nothing is charged. Stripe saves your card for the charges below.' },
    ],
    hash: 'terms-hash-1',
  },
};

const IDEA_SUCCESS: PreorderSuccess = {
  ...SUCCESS,
  holdAmount: '3.00',
  restAmount: '27.00',
  closeLocal: 'Tue, Mar 3, 12:00 PM EST',
  closeLocalLong: 'Tue, Mar 3, 2026, 12:00 PM EST',
  closeUtc: 'Mar 3, 2026, 5:00 PM UTC',
  releaseMonth: null,
  orderThreshold: 200,
  chargeLater: CHARGES,
};

function renderIdea(overrides: Partial<RealSteps> = {}) {
  const submitFn = vi.fn(async (_campaignId: string, _input: PreorderRequest): Promise<SubmitResult> => ({ ok: true, success: IDEA_SUCCESS }));
  const view = renderForm(IDEA_FACTS, {
    fetchQuoteFn: vi.fn(async () => ({ ok: true as const, quote: IDEA_QUOTE })),
    submitFn,
    ...overrides,
  });
  return { ...view, submitFn };
}

describe('the remade review step (2026-11-29, the owner: “walls of text and 4 check marks”)', () => {
  it('puts the money first: nothing today, the two charges, one tick, the card and one button, with the terms one tap away', async () => {
    const user = userEvent.setup();
    renderIdea();
    await fillDetailsAndCalculate(user);

    expect(await screen.findByRole('heading', { name: 'Nothing today.' })).toBeInTheDocument();
    expect(screen.getByText('Your card is saved, not charged.')).toBeInTheDocument();
    expect(screen.getByText('Sold by Dana Rivera')).toBeInTheDocument();
    const sum = document.querySelector<HTMLElement>('.co-sum')!;
    expect(within(sum).getByText('$25.00')).toBeInTheDocument();
    expect(within(sum).getByText('$2.00')).toBeInTheDocument();
    expect(within(sum).getByText('$27.00')).toBeInTheDocument();
    expect(screen.getByText('only if 200 people pre-order by Tue, Mar 3, 12:00 PM EST.')).toBeInTheDocument();
    expect(screen.getByText('only when The Focus Timer is out and working, unless you cancel.')).toBeInTheDocument();
    // One tick, and no switches: its name carries both charges.
    const ticks = screen.getAllByRole('checkbox');
    expect(ticks).toHaveLength(1);
    expect(ticks[0]).not.toBeChecked();
    expect(ticks[0]!).toHaveAccessibleName(expect.stringContaining('I understand these two charges.'));
    expect(ticks[0]!).toHaveAccessibleName(expect.stringContaining('$3'));
    expect(screen.queryByRole('switch')).toBeNull();
    // Every fact comes before the card.
    const promise = document.querySelector('.co-promise')!;
    const pay = document.querySelector('.co-pay')!;
    expect(promise.compareDocumentPosition(pay) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getByText(IDEA_QUOTE.sharingDisclosure).compareDocumentPosition(pay) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    // No wall of legal text on the page: it is one tap away.
    expect(screen.queryByText(/The full consent you are authorizing/)).toBeNull();
    await user.click(screen.getByRole('button', { name: 'pre-order terms' }));
    const sheet = await screen.findByRole('dialog', { name: 'Pre-order terms' });
    expect(within(sheet).getByText('Nothing is charged. Stripe saves your card for the charges below.')).toBeInTheDocument();
    await user.click(within(sheet).getByRole('button', { name: 'Close pre-order terms' }));
    expect(screen.queryByRole('dialog', { name: 'Pre-order terms' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Back to your answers' })).toBeInTheDocument();
  });

  it('refuses without the tick, says so beside the button, and sends the terms it showed', async () => {
    const user = userEvent.setup();
    const { submitFn } = renderIdea();
    await fillDetailsAndCalculate(user);
    const button = await screen.findByRole('button', { name: 'Pre-order — $0 today' });
    await user.click(button);
    expect(submitFn).not.toHaveBeenCalled();
    expect(screen.getByRole('alert')).toHaveTextContent('Tick the box to pre-order.');
    expect(screen.getByRole('checkbox')).toHaveFocus();

    await user.click(screen.getByRole('checkbox'));
    expect(screen.queryByRole('alert')).toBeNull();
    await user.click(button);
    expect(submitFn).toHaveBeenCalledOnce();
    const sent = submitFn.mock.calls[0]![1];
    expect(sent).toMatchObject({ chargeLaterAck: true, termsVersion: '2.1', termsHash: 'terms-hash-1', ageConfirmed: true, operationalSharingAck: true });
    // The optional asks are on the saved page now: nothing about them is sent from here.
    expect('founderMarketingConsent' in sent).toBe(false);
    expect('newsletterConsent' in sent).toBe(false);
  });

  it('asks the 18+ tick on Step 1, and goes on only with it', async () => {
    const user = userEvent.setup();
    renderIdea();
    await user.type(await screen.findByLabelText('Name'), 'Sam Okafor');
    await user.type(screen.getByLabelText('Email'), 'backer@example.com');
    await user.type(screen.getByLabelText('Billing postal code'), '10001');
    await user.click(screen.getByRole('button', { name: 'Continue' }));
    expect(screen.getByText('Step 1 of 3')).toBeInTheDocument();
    const age = screen.getByRole('checkbox', { name: 'I’m 18 or older and my billing address is in the US.' });
    expect(age).toHaveAccessibleDescription('Tick the box to go on. Pre-orders are for people 18 or older with a US billing address.');
    expect(age).toHaveFocus();
    await user.click(age);
    await user.click(screen.getByRole('button', { name: 'Continue' }));
    expect(screen.getByText('Step 2 of 3')).toBeInTheDocument();
  });

  it('saves to a short page: not charged, the three lines, the way to check or cancel, and the optional asks', async () => {
    const user = userEvent.setup();
    const network = vi.fn(async () => new Response(JSON.stringify({ consent: 'founder_marketing', value: true }), { status: 200, headers: { 'content-type': 'application/json' } }));
    vi.stubGlobal('fetch', network);
    renderIdea();
    await fillDetailsAndCalculate(user);
    await user.click(await screen.findByRole('checkbox'));
    await user.click(screen.getByRole('button', { name: 'Pre-order — $0 today' }));

    const headline = await screen.findByRole('heading', { name: /Pre-order saved\s—\syou were not charged\./ });
    expect(headline).toHaveFocus();
    expect(screen.getByText(/a link to check or cancel/)).toHaveTextContent('We emailed backer@example.com a link to check or cancel.');
    expect(screen.getByText(/today\. Your card is saved\./)).toBeInTheDocument();
    expect(screen.getByText('for your plan, only when The Focus Timer is out and working, unless you cancel.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Review or cancel pre-order' })).toHaveAttribute('href', '/backer/rawtoken123');
    // No table of the record and no second way back in the body: Details holds the record.
    expect(document.querySelector('.co-rows')).toBeNull();
    expect(screen.queryByRole('button', { name: /^Back to/ })).toBeNull();

    // Each optional ask is its own, nothing chosen until tapped, and it can be undone.
    await user.click(screen.getByRole('button', { name: 'Yes, keep me posted' }));
    expect(network).toHaveBeenCalledOnce();
    const [url, init] = network.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('/api/link/rawtoken123/reservations/res-1/optional-consents');
    expect(init.method).toBe('PUT');
    expect(JSON.parse(String(init.body))).toMatchObject({ consent: 'founder_marketing', value: true });
    expect(screen.getByRole('button', { name: 'Yes, email me monthly' })).toBeInTheDocument();
    await user.click(await screen.findByRole('button', { name: 'Undo' }));
    expect(JSON.parse(String((network.mock.calls[1] as unknown as [string, RequestInit])[1].body))).toMatchObject({ consent: 'founder_marketing', value: false });
    expect(await screen.findByRole('button', { name: 'Yes, keep me posted' })).toBeInTheDocument();
  });
});

describe('the checkout form — who the backer is (2026-11-20)', () => {
  it('opens with the owner’s line, the not-charged fact, and a name, an email and a number that is theirs to leave out', async () => {
    renderForm();
    expect(await screen.findByText('Help Dana out with building Rivera Labs the way you want it')).toBeInTheDocument();
    expect(screen.getByText('Step 1 of 3')).toBeInTheDocument();
    expect(screen.getByText('US$0 is charged today')).toBeInTheDocument();
    expect(screen.getByLabelText('Name')).toHaveAttribute('autocomplete', 'name');
    expect(screen.getByLabelText('Email')).toHaveAttribute('type', 'email');
    // The number says it is optional in words, beside its own field.
    expect(screen.getByLabelText('Phone number')).toHaveAccessibleDescription('Optional');
    // None of the questions is on this step.
    expect(screen.queryByRole('radio')).toBeNull();
  });

  it('asks for the name, the email and the billing postal code in words beside each, and for nothing else', async () => {
    const user = userEvent.setup();
    const { fetchQuoteFn } = renderForm();
    await user.click(await screen.findByRole('button', { name: 'Continue' }));

    expect(screen.getByLabelText('Name')).toHaveAccessibleDescription('Enter your name.');
    expect(screen.getByLabelText('Name')).toBeInvalid();
    expect(screen.getByLabelText('Email')).toHaveAccessibleDescription('Enter your email address.');
    expect(screen.getByLabelText('Billing postal code')).toHaveAccessibleDescription(/Enter your billing postal code\./);
    // The number was left out, and that is not a mistake.
    expect(screen.getByLabelText('Phone number')).not.toBeInvalid();
    expect(screen.getByLabelText('State (2-letter)')).not.toBeInvalid();
    // Focus is on the first thing missing, and the step has not moved.
    expect(screen.getByLabelText('Name')).toHaveFocus();
    expect(screen.getByText('Step 1 of 3')).toBeInTheDocument();
    expect(fetchQuoteFn).not.toHaveBeenCalled();

    // What was missing stops being said as it is answered.
    await user.type(screen.getByLabelText('Name'), 'Sam');
    expect(screen.getByLabelText('Name')).not.toBeInvalid();
  });

  it('refuses an email that is not one, and a number that is not one when a number is given', async () => {
    const user = userEvent.setup();
    renderForm();
    await user.type(await screen.findByLabelText('Name'), 'Sam Okafor');
    await user.type(screen.getByLabelText('Email'), 'sam at example');
    await user.type(screen.getByLabelText('Phone number'), '12');
    await user.type(screen.getByLabelText('Billing postal code'), '10001');
    await user.click(screen.getByRole('button', { name: 'Continue' }));

    expect(screen.getByLabelText('Email')).toHaveAccessibleDescription('Enter an email address like name@example.com.');
    expect(screen.getByLabelText('Phone number')).toHaveAccessibleDescription(/Enter a phone number with its area code, or leave this empty\./);
    expect(screen.getByText('Step 1 of 3')).toBeInTheDocument();
  });

  it('says so when the form cannot be read, and reads it again when asked', async () => {
    const user = userEvent.setup();
    const fetchFormFn = vi
      .fn<() => Promise<{ ok: false } | { ok: true; form: ReturnType<typeof buildCheckoutForm> }>>()
      .mockResolvedValueOnce({ ok: false })
      .mockResolvedValue({ ok: true, form: buildCheckoutForm(FACTS) });
    renderForm(FACTS, { fetchFormFn });

    expect(await screen.findByRole('alert')).toHaveTextContent('The form couldn’t open. Nothing was saved and you were not charged.');
    expect(screen.queryByLabelText('Name')).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByLabelText('Name')).toBeInTheDocument();
    expect(fetchFormFn).toHaveBeenCalledTimes(2);
  });
});

describe('the checkout form — the four questions (2026-11-20)', () => {
  it('asks each as a group named by its question, in the owner’s words, with the campaign’s own lists', async () => {
    const user = userEvent.setup();
    renderForm();
    await fillYou(user);
    expect(screen.getByText('Step 2 of 3')).toBeInTheDocument();

    const first = screen.getByRole('group', { name: Q1 });
    expect(within(first).getByRole('radiogroup', { name: Q1 })).toBeInTheDocument();
    expect(answersOf(first)).toEqual([
      'Pomodoro apps',
      'A kitchen timer',
      'A workaround (spreadsheet, notes, something I made)',
      'Nothing — I just live with it',
      'Other',
      'Focus Timer — I already use it',
    ]);

    const second = screen.getByRole('group', { name: Q2_PRODUCT });
    expect(answersOf(second)).toEqual([
      'Very disappointed — I need this',
      'Somewhat disappointed — it’d be nice to have',
      'Not really — I’m mainly backing it to show support',
    ]);

    // Question 3 is a box with its helper line under it and nothing written inside.
    const sentence = screen.getByLabelText(Q3);
    expect(sentence.tagName).toBe('TEXTAREA');
    expect(sentence).not.toHaveAttribute('placeholder');
    expect(sentence).toHaveAccessibleDescription('A sentence is perfect. The more specific, the more useful.');
    expect(sentence.nextElementSibling).toHaveTextContent('A sentence is perfect. The more specific, the more useful.');

    const fourth = screen.getByRole('group', { name: Q4 });
    expect(answersOf(fourth)).toEqual(['Freelancer', 'Student', 'Other']);

    // The last box is theirs to leave empty.
    expect(screen.getByLabelText(LAST)).toHaveAccessibleDescription('Optional');
    // Nothing is chosen for anybody.
    for (const radio of screen.getAllByRole('radio')) expect(radio).not.toBeChecked();
  });

  it('words question 2 for an Idea campaign, which never offers “I already use it”', async () => {
    const user = userEvent.setup();
    renderForm({ ...FACTS, model: 'idea' });
    await fillYou(user);

    expect(screen.getByRole('group', { name: Q2_IDEA })).toBeInTheDocument();
    expect(screen.queryByRole('group', { name: Q2_PRODUCT })).toBeNull();
    expect(screen.queryByRole('radio', { name: /I already use it/ })).toBeNull();
    expect(within(screen.getByRole('group', { name: Q1 })).getAllByRole('radio')).toHaveLength(5);
  });

  it('shows a line to write on only once Other is chosen, and asks for it then', async () => {
    const user = userEvent.setup();
    const { fetchQuoteFn } = renderForm();
    await fillYou(user);
    await fillAnswers(user);
    expect(screen.queryByLabelText('What do you use today?')).toBeNull();
    expect(screen.queryByLabelText('What best describes you?')).toBeNull();

    await user.click(within(screen.getByRole('group', { name: Q1 })).getByRole('radio', { name: 'Other' }));
    await user.click(within(screen.getByRole('group', { name: Q4 })).getByRole('radio', { name: 'Other' }));
    const uses = screen.getByLabelText('What do you use today?');
    const describes = screen.getByLabelText('What best describes you?');

    await user.click(screen.getByRole('button', { name: 'Calculate total' }));
    expect(uses).toHaveAccessibleDescription('Say what you use today.');
    expect(describes).toHaveAccessibleDescription('Say what best describes you.');
    expect(uses).toHaveFocus();
    expect(fetchQuoteFn).not.toHaveBeenCalled();

    await user.type(uses, 'A wall calendar');
    await user.type(describes, 'Night-shift nurse');
    await user.click(screen.getByRole('button', { name: 'Calculate total' }));
    await screen.findAllByText('US$27.00');
    expect(fetchQuoteFn).toHaveBeenCalledOnce();

    // Choosing something else takes the line away again.
    await user.click(screen.getByRole('button', { name: 'Back' }));
    await user.click(screen.getByRole('radio', { name: 'Pomodoro apps' }));
    expect(screen.queryByLabelText('What do you use today?')).toBeNull();
  });

  it('asks nothing of a total or a card until the four questions are answered, and says which are missing', async () => {
    const user = userEvent.setup();
    const { fetchQuoteFn, submitFn, createPaymentMethodFn } = renderForm();
    await fillYou(user);
    await user.click(screen.getByRole('button', { name: 'Calculate total' }));

    expect(within(screen.getByRole('group', { name: Q1 })).getByRole('alert')).toHaveTextContent('Choose what you mostly use today.');
    expect(within(screen.getByRole('group', { name: Q2_PRODUCT })).getByRole('alert')).toHaveTextContent('Choose how you would feel.');
    expect(screen.getByLabelText(Q3)).toHaveAccessibleDescription(/Write a sentence about what you want it to help you do\./);
    expect(within(screen.getByRole('group', { name: Q4 })).getByRole('alert')).toHaveTextContent('Choose what best describes you.');
    // The group that is missing its answer says so to a screen reader too.
    expect(screen.getByRole('group', { name: Q1 })).toHaveAccessibleDescription('Choose what you mostly use today.');
    // The last box is not asked for.
    expect(screen.getByLabelText(LAST)).not.toBeInvalid();
    // Focus is on the first question's first answer.
    expect(screen.getByRole('radio', { name: 'Pomodoro apps' })).toHaveFocus();

    expect(screen.getByText('Step 2 of 3')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Authorize pre-order' })).toBeNull();
    expect(fetchQuoteFn).not.toHaveBeenCalled();
    expect(createPaymentMethodFn).not.toHaveBeenCalled();
    expect(submitFn).not.toHaveBeenCalled();

    // Answering one stops that one being said, and still does not let the rest through.
    await user.click(screen.getByRole('radio', { name: 'Nothing — I just live with it' }));
    expect(within(screen.getByRole('group', { name: Q1 })).queryByRole('alert')).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Calculate total' }));
    expect(fetchQuoteFn).not.toHaveBeenCalled();
  });

  it('can be answered from the keyboard alone', async () => {
    const user = userEvent.setup();
    const { fetchQuoteFn } = renderForm();
    await fillYou(user);

    // Arrows move through a question's answers and choose as they go; Tab moves on to the next question.
    screen.getByRole('radio', { name: 'Pomodoro apps' }).focus();
    await user.keyboard('{ArrowDown}');
    expect(screen.getByRole('radio', { name: 'A kitchen timer' })).toBeChecked();
    expect(screen.getByRole('radio', { name: 'A kitchen timer' })).toHaveFocus();
    await user.tab();
    expect(screen.getByRole('radio', { name: 'Very disappointed — I need this' })).toHaveFocus();
    await user.keyboard(' ');
    expect(screen.getByRole('radio', { name: 'Very disappointed — I need this' })).toBeChecked();
    await user.tab();
    expect(screen.getByLabelText(Q3)).toHaveFocus();
    await user.keyboard('Stay on one thing.');
    await user.tab();
    await user.keyboard(' ');
    expect(screen.getByRole('radio', { name: 'Freelancer' })).toBeChecked();
    await user.tab();
    expect(screen.getByLabelText(LAST)).toHaveFocus();
    await user.tab();
    expect(screen.getByRole('button', { name: 'Calculate total' })).toHaveFocus();
    await user.keyboard('{Enter}');
    await screen.findAllByText('US$27.00');
    expect(fetchQuoteFn).toHaveBeenCalledOnce();
  });

  it('sends who the backer is and what they answered with the pre-order, and no number when none was given', async () => {
    const user = userEvent.setup();
    const { submitFn } = renderForm();
    await fillYou(user);
    await user.click(within(screen.getByRole('group', { name: Q1 })).getByRole('radio', { name: 'Other' }));
    await user.type(screen.getByLabelText('What do you use today?'), 'A wall calendar');
    await user.click(screen.getByRole('radio', { name: 'Somewhat disappointed — it’d be nice to have' }));
    await user.type(screen.getByLabelText(Q3), 'Finish one thing before I start the next.');
    await user.click(screen.getByRole('radio', { name: 'Student' }));
    await user.type(screen.getByLabelText(LAST), 'Will it work offline?');
    await user.click(screen.getByRole('button', { name: 'Calculate total' }));
    await screen.findAllByText('US$27.00');
    await user.click(screen.getAllByRole('switch')[0]!);
    await user.click(screen.getByRole('button', { name: 'Authorize pre-order' }));
    await screen.findByText('Pre-order saved — you were not charged.');

    const sent = submitFn.mock.calls[0]![1];
    expect(sent.contact).toEqual({ name: 'Sam Okafor', email: 'backer@example.com' });
    expect(sent.form).toEqual({
      uses: 'other',
      usesOther: 'A wall calendar',
      feeling: 'somewhat',
      want: 'Finish one thing before I start the next.',
      describes: 'segment:Student',
      describesOther: '',
      note: 'Will it work offline?',
    });
    // The two older questions are gone from what is sent.
    expect(sent).not.toHaveProperty('survey');
  });

  it('goes back to the question the server refused, with its words beside it', async () => {
    const user = userEvent.setup();
    const submitFn = vi.fn(async (): Promise<SubmitResult> => ({
      ok: false,
      error: { code: 'form_invalid', message: 'Choose what best describes you.', field: 'form.describes' },
    }));
    renderForm(FACTS, { submitFn });
    await fillDetailsAndCalculate(user);
    await screen.findAllByText('US$27.00');
    await user.click(screen.getAllByRole('switch')[0]!);
    await user.click(screen.getByRole('button', { name: 'Authorize pre-order' }));

    expect(await screen.findByText('Step 2 of 3')).toBeInTheDocument();
    expect(within(screen.getByRole('group', { name: Q4 })).getByRole('alert')).toHaveTextContent('Choose what best describes you.');
    // What they had already answered is still there.
    expect(screen.getByLabelText(Q3)).toHaveValue('Finish one thing before I start the next.');
  });
});

describe('the checkout form — before Admin has set anything (2026-11-20)', () => {
  it('still asks all four questions, and offers no alternative and no kind of person nobody chose', async () => {
    const user = userEvent.setup();
    const { fetchQuoteFn, submitFn } = renderForm({ ...FACTS, settings: null });
    await fillYou(user);

    // Question 1 names no job and no alternative: only the answers true of any product.
    const first = screen.getByRole('group', { name: 'What do you mostly use today for this?' });
    expect(answersOf(first)).toEqual([
      'A workaround (spreadsheet, notes, something I made)',
      'Nothing — I just live with it',
      'Other',
      'Focus Timer — I already use it',
    ]);
    expect(screen.getByRole('group', { name: Q2_PRODUCT })).toBeInTheDocument();
    expect(screen.getByLabelText(Q3)).toBeInTheDocument();

    // Question 4 offers nobody, so it is a line the backer writes.
    expect(screen.queryByRole('group', { name: Q4 })).toBeNull();
    const describes = screen.getByLabelText(Q4);
    expect(describes.tagName).toBe('INPUT');

    await user.click(screen.getByRole('radio', { name: 'Nothing — I just live with it' }));
    await user.click(screen.getByRole('radio', { name: 'Not really — I’m mainly backing it to show support' }));
    await user.type(screen.getByLabelText(Q3), 'Keep me on one task.');
    await user.click(screen.getByRole('button', { name: 'Calculate total' }));
    expect(describes).toHaveAccessibleDescription(/Say what best describes you\./);
    expect(fetchQuoteFn).not.toHaveBeenCalled();

    await user.type(describes, 'Product designer');
    await user.click(screen.getByRole('button', { name: 'Calculate total' }));
    await screen.findAllByText('US$27.00');
    await user.click(screen.getAllByRole('switch')[0]!);
    await user.click(screen.getByRole('button', { name: 'Authorize pre-order' }));
    await screen.findByText('Pre-order saved — you were not charged.');
    expect(submitFn.mock.calls[0]![1].form).toMatchObject({ uses: 'nothing', feeling: 'support', describes: '', describesOther: 'Product designer' });
  });
});

describe('what frames the steps is told where they are, and what is typed is kept for the visit', () => {
  it('says each step as it opens, and offers the way back to the page once the pre-order is saved', async () => {
    const user = userEvent.setup();
    const steps: CheckoutStep[] = [];
    const onLeave = vi.fn();
    renderForm(FACTS, { onStep: (step) => steps.push(step), onLeave, product: 'Focus Timer' });
    await fillDetailsAndCalculate(user);
    await screen.findAllByText('US$27.00');
    await user.click(screen.getAllByRole('switch')[0]!);
    await user.click(screen.getByRole('button', { name: 'Authorize pre-order' }));
    // The saved state is where focus lands, so it is the next thing read.
    expect(await screen.findByText('Pre-order saved — you were not charged.')).toHaveFocus();
    expect([...new Set(steps)]).toEqual(['you', 'questions', 'review', 'done']);

    // One button, back to the page; reviewing or canceling the pre-order is the line under it.
    await user.click(screen.getByRole('button', { name: 'Back to Focus Timer' }));
    expect(onLeave).toHaveBeenCalledOnce();
    expect(screen.getByRole('link', { name: 'Review or cancel pre-order' })).toHaveAttribute('href', '/backer/rawtoken123');
  });

  it('finds what was typed again after the checkout was left and opened once more, and forgets it once saved', async () => {
    const user = userEvent.setup();
    const draft: CheckoutDraft = {};
    const first = renderForm(FACTS, { draft });
    await fillYou(user);
    await user.click(screen.getByRole('radio', { name: 'A kitchen timer' }));
    await user.type(screen.getByLabelText(Q3), 'Finish one thing.');
    first.unmount();

    // Opened again: the same person, with nothing to type twice.
    renderForm(FACTS, { draft });
    expect(await screen.findByLabelText('Name')).toHaveValue('Sam Okafor');
    expect(screen.getByLabelText('Email')).toHaveValue('backer@example.com');
    expect(screen.getByLabelText('Billing postal code')).toHaveValue('10001');
    await user.click(screen.getByRole('button', { name: 'Continue' }));
    expect(screen.getByRole('radio', { name: 'A kitchen timer' })).toBeChecked();
    expect(screen.getByLabelText(Q3)).toHaveValue('Finish one thing.');
    // The draft holds what was typed and nothing else: no consent, nothing of a card.
    expect(Object.keys(draft).sort()).toEqual(['answers', 'email', 'name', 'phone', 'postalCode', 'stateCode']);

    await user.click(screen.getByRole('radio', { name: 'Very disappointed — I need this' }));
    await user.click(screen.getByRole('radio', { name: 'Freelancer' }));
    await user.click(screen.getByRole('button', { name: 'Calculate total' }));
    await screen.findAllByText('US$27.00');
    await user.click(screen.getAllByRole('switch')[0]!);
    await user.click(screen.getByRole('button', { name: 'Authorize pre-order' }));
    await screen.findByText('Pre-order saved — you were not charged.');
    expect(draft).toEqual({});
  });
});

describe('a Founder’s preview of the steps (2026-11-20)', () => {
  function renderPreview(facts: CheckoutFormFacts = FACTS) {
    const fetchFormFn = vi.fn(async () => ({ ok: true as const, form: buildCheckoutForm(facts) }));
    const onLeave = vi.fn();
    // Anything the preview sent anywhere would go through here.
    const network = vi.fn(async () => new Response('{}', { status: 500 }));
    vi.stubGlobal('fetch', network);
    render(<CheckoutSteps preview campaignId="c1" reward={REWARD} fetchFormFn={fetchFormFn} onLeave={onLeave} product="Focus Timer" />);
    return { fetchFormFn, onLeave, network };
  }

  it('walks the same form with the same questions, and says it is a preview at the top of each step', async () => {
    const user = userEvent.setup();
    renderPreview();
    expect(await screen.findByText('Preview · Step 1 of 3')).toBeInTheDocument();
    expect(screen.getByText('Help Dana out with building Rivera Labs the way you want it')).toBeInTheDocument();

    // What is asked for is asked for here too.
    await user.click(screen.getByRole('button', { name: 'Continue' }));
    expect(screen.getByLabelText('Name')).toHaveAccessibleDescription('Enter your name.');
    await fillYou(user);

    expect(screen.getByText('Preview · Step 2 of 3')).toBeInTheDocument();
    expect(screen.getByRole('group', { name: Q1 })).toBeInTheDocument();
    expect(screen.getByRole('group', { name: Q2_PRODUCT })).toBeInTheDocument();
    expect(screen.getByLabelText(Q3)).toBeInTheDocument();
    expect(screen.getByRole('group', { name: Q4 })).toBeInTheDocument();
    // Nothing is calculated in a preview, so the button does not say it is.
    expect(screen.queryByRole('button', { name: 'Calculate total' })).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Continue' }));
    expect(within(screen.getByRole('group', { name: Q1 })).getByRole('alert')).toHaveTextContent('Choose what you mostly use today.');
    expect(screen.getByText('Preview · Step 2 of 3')).toBeInTheDocument();
  });

  it('saves nothing, asks for no total, and has no card: the last step says backers pay there once the campaign is live', async () => {
    const user = userEvent.setup();
    const { onLeave, network, fetchFormFn } = renderPreview();
    await fillYou(user);
    await fillAnswers(user);
    await user.click(screen.getByRole('button', { name: 'Continue' }));

    expect(screen.getByText('Preview · Step 3 of 3')).toBeInTheDocument();
    expect(screen.getByText(PREVIEW_PAYMENT_LINE)).toBeInTheDocument();
    expect(PREVIEW_PAYMENT_LINE).toBe('This is a preview. Backers pay here once your campaign is live.');
    // No total, no consent to tick, no card field and nothing to authorize.
    expect(document.querySelector('.co-amounts')).toBeNull();
    expect(screen.queryByRole('switch')).toBeNull();
    expect(screen.queryByRole('checkbox')).toBeNull();
    expect(document.querySelector('.co-promise, .co-sum')).toBeNull();
    expect(document.querySelector('.co-card')).toBeNull();
    expect(screen.queryByText(/Card/)).toBeNull();
    expect(screen.queryByRole('button', { name: 'Authorize pre-order' })).toBeNull();
    // The form was read once, and nothing else went anywhere.
    expect(fetchFormFn).toHaveBeenCalledOnce();
    expect(network).not.toHaveBeenCalled();

    // Back to the questions, or back to the page.
    await user.click(screen.getByRole('button', { name: 'Back to your answers' }));
    expect(screen.getByText('Preview · Step 2 of 3')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Continue' }));
    await user.click(screen.getByRole('button', { name: 'Back to Focus Timer' }));
    expect(onLeave).toHaveBeenCalledOnce();
    expect(network).not.toHaveBeenCalled();
  });
});
