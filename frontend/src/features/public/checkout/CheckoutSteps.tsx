/**
 * The Backer pre-order checkout's steps — Spec §19, Appendix A.3/A.4, B.2, §33.5.
 *
 * The §19 flow, as three steps and a done screen: who the backer is, their
 * answers to the checkout form, then the exact reward subtotal / sales tax /
 * total authorized with `US$0 charged today`, the campaign-specific consent
 * read before any card, the three separate unchecked consents (§28.4), the
 * Stripe-hosted card field, and the `Authorize pre-order` action that creates
 * the reservation only after SetupIntent success. On success it becomes the
 * B.2 "Pre-order saved — you were not charged" state.
 *
 * ── Only the steps (2026-11-20) ─────────────────────────────────────────────
 * This file knows nothing of what the steps are shown in. It draws them with
 * plain elements and its own class names (`co-…`), and `CheckoutPage.tsx` is
 * the page round them: the top bar, the progress line, the Founder's brand and
 * the stylesheet. Nothing of Proovd's own design system is used here, because
 * the checkout is the next page of the Founder's site and must not look like
 * Proovd; so nothing of Proovd's motion is bound to it either.
 *
 * ── The checkout form ───────────────────────────────────────────────────────
 * The owner wrote it. It opens with their line ("Help [founder] out with
 * building [company] the way you want it"), asks who the backer is (name,
 * email, and a phone number only if they like), then four questions and one
 * last box for anything they want to ask the Founder. The questions come from
 * the server, as this campaign asks them (`shared/checkout/checkout-form.ts`),
 * so the checkout never words one itself.
 *
 * A step does not let the next one open until it is filled in, and says what
 * is missing in words under the field. So no total is asked for, and nothing
 * is sent towards a card, before the form is complete; the server checks the
 * same form again before it saves one.
 *
 * ── A preview ───────────────────────────────────────────────────────────────
 * A Founder walks the same steps from their own page before the campaign is
 * live (`preview`). The questions are theirs and are checked the same way, but
 * it is given no way to ask for a total, save a card or place a pre-order: the
 * last step says that backers pay there once the campaign is live, and every
 * step says "Preview" at its top.
 *
 * Every surface here leads with the not-charged fact and never implies a
 * completed purchase (§30). Card data never touches this DOM — Stripe's fields
 * are hosted iframes (§28.3); when Stripe is not yet configured the card step
 * refuses loudly and offers no field.
 */

import { useEffect, useId, useRef, useState, type InputHTMLAttributes, type ReactNode } from 'react';
import {
  BACKER_NAME_MAX,
  CHECKOUT_ANSWER_FIELDS,
  CHECKOUT_NOTE_MAX,
  CHECKOUT_OTHER_MAX,
  CHECKOUT_WANT_MAX,
  checkCheckoutInput,
  readBackerContact,
  type BackerContactField,
  type CheckoutAnswerErrors,
  type CheckoutAnswerField,
  type CheckoutAnswersInput,
  type CheckoutChoice,
  type CheckoutFormView,
} from '@proovd/shared';
import {
  fetchCheckoutForm as defaultFetchForm,
  fetchQuote as defaultFetchQuote,
  submitPreorder as defaultSubmit,
  type Quote,
  type PreorderError,
  type PreorderSuccess,
} from './api.js';
import { mountCardElement, stripeConfigured, type StripeCard } from './stripe.js';

/** The lead line, verbatim, everywhere in this phase (§19, B.2). */
export const PREORDER_SAVED_LEAD = 'Pre-order saved — you were not charged';

/** Where the payment step would be, in a Founder's preview. */
export const PREVIEW_PAYMENT_LINE = 'This is a preview. Backers pay here once your campaign is live.';

export interface CheckoutReward {
  sku: string;
  title: string;
  priceCents: bigint;
  delivery: string;
}

type CreatePaymentMethod = (
  billing: Record<string, unknown>,
) => Promise<{ ok: true; paymentMethodId: string } | { ok: false; message: string }>;

/** The steps before the done screen, in order: who you are, your answers, the total and the card. */
export const CHECKOUT_STEPS = ['you', 'questions', 'review'] as const;
export type CheckoutStep = (typeof CHECKOUT_STEPS)[number] | 'done';

/**
 * What a backer has typed, kept by whatever shows the steps for as long as the
 * campaign page stays open, so leaving the checkout and coming back loses
 * nothing. In memory only, never in the browser's storage; it holds no consent
 * and nothing of a card, and it is emptied once a pre-order is saved.
 */
export interface CheckoutDraft {
  name?: string;
  email?: string;
  phone?: string;
  postalCode?: string;
  stateCode?: string;
  answers?: Required<CheckoutAnswersInput>;
}

interface StepsCommon {
  campaignId: string;
  reward: CheckoutReward;
  draft?: CheckoutDraft;
  /** Told which step is showing, so what frames the steps can draw its progress. */
  onStep?: (step: CheckoutStep) => void;
  /** The way back to the campaign page, with the product's name for its words: the last button of the last step. */
  onLeave?: () => void;
  product?: string;
  /** Test seam; the real read by default. */
  fetchFormFn?: typeof defaultFetchForm;
}

interface RealSteps extends StepsCommon {
  preview?: false;
  model: 'idea' | 'product';
  /** Test seams — default to the real network + Stripe card. */
  fetchQuoteFn?: typeof defaultFetchQuote;
  submitFn?: typeof defaultSubmit;
  createPaymentMethodFn?: CreatePaymentMethod;
}

/** A preview has no way to reach a total, a card or a pre-order: there is nothing to give it for them. */
interface PreviewSteps extends StepsCommon {
  preview: true;
}

export type CheckoutStepsProps = RealSteps | PreviewSteps;

type FormRead = { status: 'loading' } | { status: 'ready'; form: CheckoutFormView } | { status: 'failed' };

type WhoField = BackerContactField | 'postalCode';

const NO_ANSWERS: Required<CheckoutAnswersInput> = {
  uses: '',
  usesOther: '',
  feeling: '',
  want: '',
  describes: '',
  describesOther: '',
  note: '',
};

/* ── The parts the steps are made of ───────────────────────────────────────── */

/**
 * One line to fill in: its label above, "Optional" quietly beside the label
 * where it is, a helper line and what is wrong with it in words under the box.
 * The label is the input's name; the rest is its description.
 */
function TextField({
  label,
  optional,
  hint,
  error,
  ...input
}: {
  label: string;
  optional?: boolean;
  hint?: string;
  error: string | undefined;
} & InputHTMLAttributes<HTMLInputElement>) {
  const id = useId();
  const described = [optional ? `${id}-optional` : null, hint ? `${id}-hint` : null, error ? `${id}-error` : null].filter(Boolean).join(' ');
  return (
    <div className="co-field" data-invalid={error ? 'true' : undefined}>
      <div className="co-field__top">
        <label className="co-label" htmlFor={id}>
          {label}
        </label>
        {optional ? (
          <span className="co-optional" id={`${id}-optional`}>
            Optional
          </span>
        ) : null}
      </div>
      <input className="co-input" id={id} aria-describedby={described || undefined} aria-invalid={error ? true : undefined} {...input} />
      {hint ? (
        <p className="co-hint" id={`${id}-hint`}>
          {hint}
        </p>
      ) : null}
      {error ? (
        <p className="co-error" id={`${id}-error`} role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}

/** A box for more than a line: the same label, helper line under the box, and error. */
function TextBox({
  label,
  optional,
  hint,
  error,
  rows,
  maxLength,
  value,
  onChange,
}: {
  label: string;
  optional?: boolean;
  hint?: string;
  error: string | undefined;
  rows: number;
  maxLength: number;
  value: string;
  onChange: (value: string) => void;
}) {
  const id = useId();
  const described = [optional ? `${id}-optional` : null, hint ? `${id}-hint` : null, error ? `${id}-error` : null].filter(Boolean).join(' ');
  return (
    <div className="co-field" data-invalid={error ? 'true' : undefined}>
      <div className="co-field__top">
        <label className="co-label" htmlFor={id}>
          {label}
        </label>
        {optional ? (
          <span className="co-optional" id={`${id}-optional`}>
            Optional
          </span>
        ) : null}
      </div>
      {/* Nothing is written inside the box: the owner asked for no example answer. */}
      <textarea
        className="co-input co-input--box"
        id={id}
        rows={rows}
        maxLength={maxLength}
        value={value}
        aria-describedby={described || undefined}
        aria-invalid={error ? true : undefined}
        onChange={(e) => onChange(e.target.value)}
      />
      {hint ? (
        <p className="co-hint" id={`${id}-hint`}>
          {hint}
        </p>
      ) : null}
      {error ? (
        <p className="co-error" id={`${id}-error`} role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}

/**
 * One of the form's pick-one questions: a group named by the question itself,
 * its answers as radios (the browser's own, so the arrow keys and Tab work as
 * they do everywhere), and what is missing said under them. Whatever an answer
 * goes on to ask for (the line beside Other) sits inside the same group.
 */
function ChoiceQuestion({
  question,
  choices,
  value,
  onChange,
  error,
  children,
}: {
  question: string;
  choices: readonly CheckoutChoice[];
  value: string;
  onChange: (value: string) => void;
  error: string | undefined;
  children?: ReactNode;
}) {
  const id = useId();
  return (
    <fieldset className="co-question" data-invalid={error ? 'true' : undefined} aria-describedby={error ? `${id}-error` : undefined}>
      <legend className="co-question__title">{question}</legend>
      <div className="co-options" role="radiogroup" aria-label={question}>
        {choices.map((choice) => (
          <label key={choice.id} className="co-option">
            <input
              className="co-option__input"
              type="radio"
              name={id}
              value={choice.id}
              checked={value === choice.id}
              onChange={() => onChange(choice.id)}
            />
            <span className="co-option__row">
              <span className="co-option__mark" aria-hidden="true" />
              <span className="co-option__text">{choice.label}</span>
            </span>
          </label>
        ))}
      </div>
      {error ? (
        <p className="co-error" id={`${id}-error`} role="alert">
          {error}
        </p>
      ) : null}
      {children}
    </fieldset>
  );
}

/**
 * One of the consents: a switch (the browser's own checkbox, said as a
 * switch), its words beside it, and "Optional" where it is. Off until pressed.
 */
function Switch({ label, optional, checked, onChange }: { label: string; optional?: boolean; checked: boolean; onChange: (checked: boolean) => void }) {
  const id = useId();
  return (
    <label className="co-switch">
      <span className="co-switch__words">
        <span id={`${id}-label`}>{label}</span>
        {optional ? (
          <span className="co-optional" id={`${id}-optional`}>
            Optional
          </span>
        ) : null}
      </span>
      <input
        className="co-switch__input"
        type="checkbox"
        role="switch"
        checked={checked}
        aria-labelledby={`${id}-label`}
        aria-describedby={optional ? `${id}-optional` : undefined}
        onChange={(e) => onChange(e.target.checked)}
      />
      <span className="co-switch__track" aria-hidden="true" />
    </label>
  );
}

/* ── The steps ─────────────────────────────────────────────────────────────── */

export function CheckoutSteps(props: CheckoutStepsProps) {
  const fetchForm = props.fetchFormFn ?? defaultFetchForm;
  const preview = props.preview === true;
  const draft = props.draft;

  const [step, setStep] = useState<CheckoutStep>('you');
  const [formRead, setFormRead] = useState<FormRead>({ status: 'loading' });
  const [formAttempt, setFormAttempt] = useState(0);

  // Who the backer is, and where they are billed: what was typed before, where there is some.
  const [name, setName] = useState(draft?.name ?? '');
  const [email, setEmail] = useState(draft?.email ?? '');
  const [phone, setPhone] = useState(draft?.phone ?? '');
  const [postalCode, setPostalCode] = useState(draft?.postalCode ?? '');
  const [stateCode, setStateCode] = useState(draft?.stateCode ?? '');
  const [whoErrors, setWhoErrors] = useState<Partial<Record<WhoField, string>>>({});

  // Their answers: each pick-one by its choice's id, and the lines they wrote.
  const [answers, setAnswers] = useState<Required<CheckoutAnswersInput>>(draft?.answers ?? NO_ANSWERS);
  const [answerErrors, setAnswerErrors] = useState<CheckoutAnswerErrors>({});

  const [ageOk, setAgeOk] = useState(false);
  const [marketing, setMarketing] = useState(false);
  const [newsletter, setNewsletter] = useState(false);
  const [quote, setQuote] = useState<Quote | null>(null);
  const [success, setSuccess] = useState<PreorderSuccess | null>(null);
  const [error, setError] = useState<PreorderError | null>(null);
  const [busy, setBusy] = useState(false);

  const root = useRef<HTMLDivElement>(null);
  const stepLine = useRef<HTMLParagraphElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const cardHandle = useRef<StripeCard | null>(null);
  const [cardReady, setCardReady] = useState(false);
  /** Counts the times a step was refused, so focus goes to what is missing each time. */
  const [refused, setRefused] = useState(0);

  const injectedCard = !props.preview && props.createPaymentMethodFn !== undefined;
  const cardLabel = useId();

  // The form as this campaign asks it, read as the checkout opens.
  useEffect(() => {
    let cancelled = false;
    setFormRead({ status: 'loading' });
    void fetchForm(props.campaignId).then(
      (result) => {
        if (!cancelled) setFormRead(result.ok ? { status: 'ready', form: result.form } : { status: 'failed' });
      },
      () => {
        if (!cancelled) setFormRead({ status: 'failed' });
      },
    );
    return () => {
      cancelled = true;
    };
  }, [fetchForm, props.campaignId, formAttempt]);

  // Mount the Stripe card field once the review step is shown. Card data lives
  // in Stripe's iframe, never here (§28.3). Skipped in tests that inject a
  // payment-method function instead, and never mounted in a preview.
  useEffect(() => {
    if (step !== 'review' || preview || injectedCard) return;
    let cancelled = false;
    void (async () => {
      if (!cardRef.current) return;
      const handle = await mountCardElement(cardRef.current);
      if (cancelled) return;
      cardHandle.current = handle;
      setCardReady(Boolean(handle));
    })();
    return () => {
      cancelled = true;
      cardHandle.current?.element.unmount();
    };
  }, [step, preview, injectedCard]);

  // What is typed is kept for the visit, so the checkout can be left and come back to.
  useEffect(() => {
    if (draft) Object.assign(draft, { name, email, phone, postalCode, stateCode, answers });
  }, [draft, name, email, phone, postalCode, stateCode, answers]);

  // A refused step puts focus on the first thing missing, so a keyboard or a
  // screen reader lands where the words are.
  useEffect(() => {
    if (!refused) return;
    root.current?.querySelector<HTMLElement>('[aria-invalid="true"], [data-invalid="true"] input[type="radio"]')?.focus();
  }, [refused]);

  // A new step starts at its top: the button that opened it is gone, and the
  // step's own line is what a screen reader should read next.
  const shownStep = useRef(step);
  const onStep = useRef(props.onStep);
  onStep.current = props.onStep;
  useEffect(() => {
    onStep.current?.(step);
    if (shownStep.current === step) return;
    shownStep.current = step;
    stepLine.current?.focus();
  }, [step]);

  const billing = { country: 'US', postalCode: postalCode.trim(), ...(stateCode.trim() ? { state: stateCode.trim() } : {}) };

  const answer = (field: CheckoutAnswerField, value: string) => {
    setAnswers((current) => ({ ...current, [field]: value }));
    // What was missing is no longer said once it is being answered.
    setAnswerErrors((current) => {
      if (!current[field]) return current;
      const { [field]: _answered, ...rest } = current;
      return rest;
    });
  };
  const who = (field: WhoField, set: (value: string) => void) => (value: string) => {
    set(value);
    setWhoErrors((current) => {
      if (!current[field]) return current;
      const { [field]: _answered, ...rest } = current;
      return rest;
    });
  };

  function continueToQuestions() {
    setError(null);
    const contact = readBackerContact({ name, email, phone });
    const errors: Partial<Record<WhoField, string>> = contact.ok ? {} : { ...contact.errors };
    if (!postalCode.trim()) errors.postalCode = 'Enter your billing postal code.';
    setWhoErrors(errors);
    if (Object.keys(errors).length > 0) {
      setRefused((count) => count + 1);
      return;
    }
    setStep('questions');
  }

  async function continueToReview(form: CheckoutFormView) {
    setError(null);
    const errors = checkCheckoutInput(form, answers);
    setAnswerErrors(errors);
    if (Object.keys(errors).length > 0) {
      setRefused((count) => count + 1);
      return;
    }
    // A preview asks for no total: there is nobody to charge.
    if (props.preview) {
      setStep('review');
      return;
    }
    setBusy(true);
    const result = await (props.fetchQuoteFn ?? defaultFetchQuote)(props.campaignId, { rewardSku: props.reward.sku, billing });
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setQuote(result.quote);
    setStep('review');
  }

  async function authorize() {
    if (props.preview) return;
    setError(null);
    if (!ageOk) {
      setError({ code: 'age', message: 'Please confirm you are 18+ and billing in the US.', field: 'ageConfirmed' });
      return;
    }
    const createPm = props.createPaymentMethodFn ?? (async (b) => {
      if (!cardHandle.current) return { ok: false as const, message: 'The card field is not available yet.' };
      return cardHandle.current.createPaymentMethod(b);
    });

    setBusy(true);
    const pm = await createPm({ email: email.trim(), address: { postal_code: postalCode, country: 'US' } });
    if (!pm.ok) {
      setBusy(false);
      setError({ code: 'card', message: pm.message, field: 'card' });
      return;
    }
    const result = await (props.submitFn ?? defaultSubmit)(props.campaignId, {
      rewardSku: props.reward.sku,
      contact: { name: name.trim(), email: email.trim(), ...(phone.trim() ? { phone: phone.trim() } : {}) },
      billing,
      ageConfirmed: ageOk,
      form: answers,
      operationalSharingAck: true,
      founderMarketingConsent: marketing,
      newsletterConsent: newsletter,
      paymentMethodId: pm.paymentMethodId,
    });
    setBusy(false);
    if (!result.ok) {
      refusedByServer(result.error);
      return;
    }
    // The pre-order is saved: nothing typed needs keeping any longer.
    if (draft) for (const key of Object.keys(draft) as Array<keyof CheckoutDraft>) delete draft[key];
    setSuccess(result.success);
    setStep('done');
  }

  /**
   * A refusal from the server. One about the form (a list Admin changed while
   * it was open, say) goes back to the step it belongs to and is said under
   * its field; anything else is said at the top of the step the backer is on.
   */
  function refusedByServer(refusal: PreorderError) {
    const [part, field] = (refusal.field ?? '').split('.');
    if (part === 'contact' && (field === 'name' || field === 'email' || field === 'phone')) {
      setWhoErrors({ [field]: refusal.message });
      setStep('you');
      setRefused((count) => count + 1);
    } else if (part === 'form' && (CHECKOUT_ANSWER_FIELDS as readonly string[]).includes(field ?? '')) {
      setAnswerErrors({ [field as CheckoutAnswerField]: refusal.message });
      setStep('questions');
      setRefused((count) => count + 1);
    } else setError(refusal);
  }

  if (step === 'done' && success) {
    return <DoneState success={success} {...(props.onLeave ? { onLeave: props.onLeave } : {})} {...(props.product ? { product: props.product } : {})} />;
  }

  if (formRead.status !== 'ready') {
    return (
      <div className="co-steps">
        {formRead.status === 'loading' ? (
          <p className="co-lead" role="status">
            Opening the form…
          </p>
        ) : (
          <>
            <p className="co-alert" role="alert">
              The form couldn’t open. Nothing was saved and you were not charged.
            </p>
            <div className="co-actions">
              <button type="button" className="co-button" onClick={() => setFormAttempt((count) => count + 1)}>
                Try again
              </button>
            </div>
          </>
        )}
      </div>
    );
  }
  const form = formRead.form;
  const stepNumber = CHECKOUT_STEPS.indexOf(step as (typeof CHECKOUT_STEPS)[number]) + 1;
  const cardUnavailable = !injectedCard && (!stripeConfigured() || !cardReady);

  return (
    <div className="co-steps" ref={root}>
      {/* Keyed by step, so each one arrives as a new page of its own (the stylesheet's short rise). */}
      <div className="co-step" key={step}>
        {/* The step in words, which is what a screen reader reads, and where focus goes when a step opens. */}
        <p className="co-stepline" ref={stepLine} tabIndex={-1}>
          {preview ? 'Preview · ' : ''}Step {stepNumber} of {CHECKOUT_STEPS.length}
        </p>

        {error ? (
          <p className="co-alert" role="alert">
            {error.message}
            {error.next ? ` ${error.next}` : ''}
          </p>
        ) : null}

        {step === 'you' ? (
          <>
            <h2 className="co-headline">{form.intro}</h2>
            <p className="co-lead">
              You are reserving <strong>{props.reward.title}</strong>. Your card is saved today and{' '}
              <strong>US$0 is charged today</strong>.
            </p>

            <fieldset className="co-group">
              <legend className="co-sr">About you</legend>
              <TextField label="Name" autoComplete="name" maxLength={BACKER_NAME_MAX} value={name} error={whoErrors.name} onChange={(e) => who('name', setName)(e.target.value)} />
              <TextField label="Email" type="email" autoComplete="email" value={email} error={whoErrors.email} onChange={(e) => who('email', setEmail)(e.target.value)} />
              <TextField label="Phone number" optional type="tel" autoComplete="tel" value={phone} error={whoErrors.phone} onChange={(e) => who('phone', setPhone)(e.target.value)} />
              <div className="co-pair">
                <TextField
                  label="Billing postal code"
                  hint="US billing only."
                  autoComplete="postal-code"
                  value={postalCode}
                  error={whoErrors.postalCode}
                  onChange={(e) => who('postalCode', setPostalCode)(e.target.value)}
                />
                <TextField label="State (2-letter)" autoComplete="address-level1" maxLength={2} value={stateCode} error={undefined} onChange={(e) => setStateCode(e.target.value)} />
              </div>
            </fieldset>

            <div className="co-actions co-actions--stick">
              <button type="button" className="co-button" onClick={continueToQuestions}>
                Continue
              </button>
            </div>
          </>
        ) : null}

        {step === 'questions' ? (
          <>
            <ChoiceQuestion
              question={form.uses.question}
              choices={form.uses.choices}
              value={answers.uses}
              onChange={(value) => answer('uses', value)}
              error={answerErrors.uses}
            >
              {answers.uses === 'other' ? (
                <TextField
                  label="What do you use today?"
                  maxLength={CHECKOUT_OTHER_MAX}
                  value={answers.usesOther}
                  error={answerErrors.usesOther}
                  onChange={(e) => answer('usesOther', e.target.value)}
                />
              ) : null}
            </ChoiceQuestion>

            <ChoiceQuestion
              question={form.feeling.question}
              choices={form.feeling.choices}
              value={answers.feeling}
              onChange={(value) => answer('feeling', value)}
              error={answerErrors.feeling}
            />

            <div className="co-question co-question--field">
              <TextBox
                label={form.want.question}
                hint={form.want.hint}
                rows={2}
                maxLength={CHECKOUT_WANT_MAX}
                value={answers.want}
                error={answerErrors.want}
                onChange={(value) => answer('want', value)}
              />
            </div>

            {form.describes.choices.length > 0 ? (
              <ChoiceQuestion
                question={form.describes.question}
                choices={form.describes.choices}
                value={answers.describes}
                onChange={(value) => answer('describes', value)}
                error={answerErrors.describes}
              >
                {answers.describes === 'other' ? (
                  <TextField
                    label="What best describes you?"
                    maxLength={CHECKOUT_OTHER_MAX}
                    value={answers.describesOther}
                    error={answerErrors.describesOther}
                    onChange={(e) => answer('describesOther', e.target.value)}
                  />
                ) : null}
              </ChoiceQuestion>
            ) : (
              // No kinds of people are set for this campaign yet, so the backer says it in their own words.
              <div className="co-question co-question--field">
                <TextField
                  label={form.describes.question}
                  hint="Your role or situation, in a few words."
                  maxLength={CHECKOUT_OTHER_MAX}
                  value={answers.describesOther}
                  error={answerErrors.describesOther}
                  onChange={(e) => answer('describesOther', e.target.value)}
                />
              </div>
            )}

            <div className="co-question co-question--field">
              <TextBox
                label={form.note.question}
                optional
                rows={3}
                maxLength={CHECKOUT_NOTE_MAX}
                value={answers.note}
                error={answerErrors.note}
                onChange={(value) => answer('note', value)}
              />
            </div>

            <div className="co-actions co-actions--stick">
              <button type="button" className="co-button" onClick={() => void continueToReview(form)} disabled={busy}>
                {preview ? 'Continue' : busy ? 'Calculating…' : 'Calculate total'}
              </button>
            </div>
            <button type="button" className="co-link" onClick={() => setStep('you')} disabled={busy}>
              Back
            </button>
          </>
        ) : null}

        {step === 'review' && props.preview ? (
          <>
            <p className="co-lead">{PREVIEW_PAYMENT_LINE}</p>
            {props.onLeave ? (
              <div className="co-actions">
                <button type="button" className="co-button" onClick={props.onLeave}>
                  Back to {props.product ?? 'the page'}
                </button>
              </div>
            ) : null}
            <button type="button" className="co-link" onClick={() => setStep('questions')}>
              Back
            </button>
          </>
        ) : null}

        {step === 'review' && !props.preview && quote ? (
          <>
            <h2 className="co-headline co-headline--step">Review your preorder</h2>
            {/*
              What they are preordering and the amounts, as quiet rows. Nothing
              here computes an amount: every figure is the §19 quote's. What is
              charged today comes first, on a line of its own.
            */}
            <dl className="co-rows co-amounts">
              <div className="co-rows__today">
                <dt>Charged today</dt>
                <dd>US${quote.chargedToday}</dd>
              </div>
              <div>
                <dt>Reward</dt>
                <dd>
                  {quote.rewardTitle}
                  <small>{props.reward.delivery}</small>
                </dd>
              </div>
              <div>
                <dt>Reward subtotal</dt>
                <dd>US${quote.rewardSubtotal}</dd>
              </div>
              <div>
                <dt>Sales tax</dt>
                <dd>US${quote.salesTax}</dd>
              </div>
              <div className="co-rows__total">
                <dt>
                  Total authorized
                  <small>{props.model === 'idea' ? 'If the threshold is met' : 'When it closes'}</small>
                </dt>
                <dd>US${quote.totalAuthorized}</dd>
              </div>
            </dl>
            <p className="co-note">Cancel free any time before the charge date, and nothing is charged if you do.</p>

            <ul className="co-facts">
              <li>Seller: {quote.founderLegalName}</li>
              <li>{quote.chargeRule}</li>
              <li>Charge time: {quote.chargeTimeUtc}</li>
              <li>Delivery: {quote.delivery}</li>
              <li>Expected statement: {quote.statementDescriptor}</li>
              <li>{quote.cancellationPath}</li>
            </ul>

            <details className="co-consent" open>
              <summary>The full consent you are authorizing (Appendix {quote.consentAppendix})</summary>
              <p className="co-consent__body">{quote.consentText}</p>
            </details>

            <p className="co-sharing">{quote.sharingDisclosure}</p>

            <div className="co-switches">
              <Switch
                label="I confirm that I am at least 18 years old and that my billing location is in the United States."
                checked={ageOk}
                onChange={setAgeOk}
              />
              <Switch label={quote.marketingLabel} optional checked={marketing} onChange={setMarketing} />
              <Switch label="Send me Proovd's monthly newsletter about new campaigns." optional checked={newsletter} onChange={setNewsletter} />
            </div>

            {injectedCard ? (
              <p className="co-note">Card entry is handled by Stripe.</p>
            ) : stripeConfigured() ? (
              <div className="co-field">
                <span className="co-label" id={cardLabel}>
                  Card details
                </span>
                <div ref={cardRef} className="co-card" role="group" aria-labelledby={cardLabel} />
              </div>
            ) : (
              <p className="co-note" role="note">
                Card entry isn&rsquo;t available on this deployment yet. Everything above is real; the
                secure card field turns on once Stripe is configured. You were not charged.
              </p>
            )}

            <div className="co-actions">
              <button type="button" className="co-button" onClick={() => void authorize()} disabled={busy || cardUnavailable}>
                {busy ? 'Authorizing…' : 'Authorize pre-order'}
              </button>
            </div>
            <button type="button" className="co-link" onClick={() => setStep('questions')} disabled={busy}>
              Back
            </button>
          </>
        ) : null}
      </div>
    </div>
  );
}

/**
 * Appendix B.2 — the pre-order saved. It leads with the not-charged fact, says
 * the total that was authorized and what happens next, and keeps the record's
 * own lines under them. Its button goes back to the campaign page; the way to
 * review or cancel the pre-order is the link under it.
 */
export function DoneState({ success, onLeave, product }: { success: PreorderSuccess; onLeave?: () => void; product?: string }) {
  const magicToken = success.magicLinkUrl.split('/backer/')[1] ?? '';
  const backerPage = magicToken ? `/backer/${magicToken}` : success.magicLinkUrl;
  // The button that was pressed is gone: what a screen reader reads next is that the pre-order is saved.
  const headline = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    headline.current?.focus();
  }, []);
  return (
    <div className="co-steps">
      <div className="co-step co-step--done">
        <h2 className="co-headline" ref={headline} tabIndex={-1}>
          {PREORDER_SAVED_LEAD}.
        </h2>
        <p className="co-lead">
          <strong>US$0 charged today</strong>. <strong>US${success.totalAuthorized}</strong> is authorized for {success.rewardTitle}. {success.chargeRule}
        </p>
        <p className="co-lead">We emailed your secure backer link. You can cancel free any time before the charge date.</p>
        {/*
          The reference's `Founding user #248` is deliberately NOT rendered.

          17b's `campaign_backer_numbers` is minted on a Backer's first COMMENT,
          not at pre-order (`campaign/comments.ts` is the only writer), so there
          is no number here to show, and inventing a display number instead would
          be a fabricated position in a queue (§30). The reserved reward and the
          amounts below are what a person actually needs from this state.
        */}
        <dl className="co-rows co-amounts">
          <div>
            <dt>Reserved</dt>
            <dd>{success.rewardTitle}</dd>
          </div>
          <div>
            <dt>Seller</dt>
            <dd>{success.founderLegalName}</dd>
          </div>
          <div>
            <dt>Reward subtotal</dt>
            <dd>US${success.rewardSubtotal}</dd>
          </div>
          <div>
            <dt>Sales tax</dt>
            <dd>US${success.salesTax}</dd>
          </div>
          <div className="co-rows__total">
            <dt>Total authorized</dt>
            <dd>US${success.totalAuthorized}</dd>
          </div>
          <div>
            <dt>Charge time</dt>
            <dd>{success.chargeTimeUtc}</dd>
          </div>
          <div>
            <dt>Delivery</dt>
            <dd>{success.delivery}</dd>
          </div>
          <div>
            <dt>Expected statement</dt>
            <dd>{success.statementDescriptor}</dd>
          </div>
        </dl>
        {onLeave ? (
          <>
            <div className="co-actions">
              <button type="button" className="co-button" onClick={onLeave}>
                Back to {product ?? 'the page'}
              </button>
            </div>
            <a className="co-link" href={backerPage}>
              Review or cancel pre-order
            </a>
          </>
        ) : (
          <div className="co-actions">
            <a className="co-button" href={backerPage}>
              Review or cancel pre-order
            </a>
          </div>
        )}
      </div>
    </div>
  );
}
