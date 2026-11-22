/**
 * The one sign-in address — Spec §5.1, §5.2, §5.3, §5.5, §28.2, DNA §5.1.
 *
 * Until now the product had no front door. Sign-in existed twice, each time
 * embedded as a fallback inside a surface you had to already know the URL of:
 * `/admin` renders one when `/api/admin/me` refuses, and `/creator/campaigns`
 * renders another when its own read 401s. A Founder had neither — which meant
 * a Founder who claimed their account and closed the tab was locked out of a
 * product that had issued them an account.
 *
 * ── One address for every role, and it never asks which one you are ─────────
 * The obvious design is two doors ("Founder sign-in" / "Creator sign-in") and
 * it is the wrong one twice over. It puts a question in front of a person that
 * the server is about to answer anyway, and — the part that matters — a door
 * that behaves differently per role is an account-role oracle: type an address
 * into the Founder door and the refusal tells you whether it is a Creator's.
 * §5.5's non-enumeration rule is written about tokens, and the reasoning is
 * the same one. So: one form, one refusal, and `/api/account/me` decides the
 * destination once a session actually exists.
 *
 * ── The refusal never varies by cause ──────────────────────────────────────
 * A wrong password and an address with no account produce the identical
 * sentence. That is `AdminSignIn`'s rule, and it is not Admin's alone — the
 * Founder and Creator rosters are exactly as enumerable and exactly as
 * private. The decision lives in `refusal.ts` and is imported by both doors,
 * because two copies of it is how one of them acquires a helpful branch.
 *
 * ── One step, since 2026-08-10 ─────────────────────────────────────────────
 * There was a second step: for an account with a registered factor, Better
 * Auth answered the password with `twoFactorRedirect` and this surface asked
 * for a code. The Admin second factor was removed by product direction (see
 * `backend/src/auth/auth.ts`), no role has one, and the branch went with it.
 * The role still decides the DESTINATION, and the server still decides the
 * role — signing in here makes nobody an Admin.
 *
 * ── Already signed in ──────────────────────────────────────────────────────
 * This surface is wrapped in `RedirectIfAuthenticated` (see `routes.tsx`), so
 * somebody who already has a session never reaches the form. Asking a person
 * to re-enter a password they have already proved is not a security control;
 * it is a question with no consequence, and it trains people to type
 * credentials at any form that asks.
 *
 * ── What is deliberately absent ────────────────────────────────────────────
 * No "create an account" link, anywhere. §5.1 seeds Admins, §5.2 admits
 * Founders by private invitation, and §5.3 is explicit that Creators have no
 * open public signup — `disableSignUp: true` closes the HTTP route, and a link
 * offering what the server refuses is §1.4's failure with a cursor in it.
 *
 * No "Continue with Google" either, although §5.2 grants Founders Google
 * sign-in. The button is safe only once social sign-up is provably closed the
 * way `disableSignUp` closes the email one; without that, one click by an
 * uninvited visitor mints a Founder account, which is precisely what §33.2.1
 * exists to prevent. It is a real gap, recorded rather than papered over.
 */

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type AnimationEvent,
  type FormEvent,
  type ReactNode,
} from 'react';
import { Link as RouterLink, useLocation, useNavigate } from 'react-router';
import {
  Button,
  Measure,
  Section,
  StatePanel,
} from '../../components/index.js';
import { supportMailto } from '../../features/public/states.js';
import {
  AccountRequestError,
  fetchAccount,
  requestPasswordReset,
  resetPassword,
  roleHome,
  signInWithPassword,
} from './api.js';
import { CREDENTIAL_REFUSAL, refusalFor } from './refusal.js';
import { returnTo } from '../../lib/routeGuards.js';
import { invalidateSession } from '../../lib/session.js';
import { lastPlace } from '../../lib/lastPlace.js';
import { authPageIn } from '../../components/anim.js';

export { CREDENTIAL_REFUSAL };

/**
 * One account page's content. Its entrance plays once, when it mounts: the
 * pieces marked `data-auth-anim` read in from the title down, and HELP lands
 * last (`authPageIn`). The marks are the order; this is the one place it runs.
 */
function AuthSection({ labelledBy, children }: { labelledBy: string; children: ReactNode }) {
  const ref = useRef<HTMLElement>(null);
  useLayoutEffect(() => authPageIn(ref.current), []);
  return (
    <section className="signin" data-kb-group aria-labelledby={labelledBy} ref={ref}>
      {children}
    </section>
  );
}

/* ── The form furniture, in the Founder flow's language ─────────────────────
   The same field the Founder sets their password in (`DraftPasswordStep`): a
   quiet label row, a tall soft-edged box, and one full-width mint action. */

interface DescribedInput {
  id: string;
  'aria-describedby'?: string;
  'aria-invalid'?: true;
}

interface AuthFieldProps {
  id: string;
  label: string;
  hint?: string;
  error?: string | null;
  /** Inside the box, at its right edge — the show-password eye. */
  trailing?: ReactNode;
  children: (input: DescribedInput) => ReactNode;
}

export function AuthField({ id, label, hint, error, trailing, children }: AuthFieldProps) {
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const describedBy = [hint ? hintId : null, error ? errorId : null].filter(Boolean).join(' ');
  return (
    <div className="signin__field" data-auth-anim="field">
      <div className="signin__label-row">
        <label htmlFor={id}>{label}</label>
      </div>
      <div className={`signin__control${trailing ? ' signin__control--trailing' : ''}`}>
        {children({
          id,
          ...(describedBy ? { 'aria-describedby': describedBy } : {}),
          ...(error ? { 'aria-invalid': true as const } : {}),
        })}
        {trailing}
      </div>
      {hint ? <p className="signin__hint" id={hintId}>{hint}</p> : null}
      {error ? <p className="signin__error" id={errorId} role="alert">{error}</p> : null}
    </div>
  );
}

/**
 * The eye at the right of a password box. Its name says what pressing it does
 * ("Show password" / "Hide password"), and `aria-pressed` says which state it
 * is in, since the icon alone tells a screen reader nothing.
 */
function ShowPassword({ visible, onToggle }: { visible: boolean; onToggle: () => void }) {
  return (
    <button
      type="button"
      className="signin__show"
      aria-label={visible ? 'Hide password' : 'Show password'}
      aria-pressed={visible}
      onClick={onToggle}
    >
      <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
        <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z" />
        <circle cx="12" cy="12" r="3" />
        {visible ? <path d="M3 3l18 18" /> : null}
      </svg>
    </button>
  );
}

type Step =
  | { kind: 'credentials' }
  /** A session exists; `/api/account/me` decides where it belongs. */
  | { kind: 'resolving' }
  /** Signed in, but the destination could not be read. Never a dead end. */
  | { kind: 'stranded'; title: string; whatHappened: string; next: string };

export function SignIn() {
  const navigate = useNavigate();
  const location = useLocation();
  const [step, setStep] = useState<Step>({ kind: 'credentials' });
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [visible, setVisible] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const passwordField = useRef<HTMLInputElement>(null);
  /**
   * Chrome filled the fields from a saved login. It keeps those values from
   * the page until the person interacts, so `email` and `password` above stay
   * empty and the button would sit disabled beside a visibly filled form.
   * `sign-in.css` starts a 1ms `signin-autofill` animation on an autofilled
   * field; hearing it is how the page knows the form is in fact ready.
   */
  const [autofilled, setAutofilled] = useState(false);
  const noticeAutofill = (event: AnimationEvent<HTMLInputElement>) => {
    if (event.animationName === 'signin-autofill') setAutofilled(true);
  };

  /**
   * The server says where this person belongs. Deliberately after the session
   * exists rather than from anything typed into the form.
   */
  const land = useCallback(async (quiet = false) => {
    // Straight after the password, the form stays up with its button reading
    // "Signing in…" until the page opens: no screen in between.
    if (!quiet) setStep({ kind: 'resolving' });
    try {
      // The cached identity predates this sign-in. Clearing it first is what
      // stops the destination rendering against a stale "anonymous".
      invalidateSession();
      const account = await fetchAccount();
      // §3.1: the role is read to choose a route and is never rendered.
      //
      // `next` wins when it is a same-site path — that is how a guard bounce
      // returns somebody to where they were going. It is NOT trusted to be
      // reachable: if it belongs to another role, that route's own guard
      // refuses, which is the correct place for the decision.
      //
      // With no `next`, it is the page this account was last on in this
      // browser, and only then the role's own front door.
      navigate(
        returnTo(location.search, lastPlace(account.email) ?? roleHome[account.role]),
        { replace: true },
      );
    } catch (caught) {
      const detail = caught instanceof AccountRequestError ? caught.detail : null;
      setStep({
        kind: 'stranded',
        title: 'You are signed in, but Proovd could not open your account',
        whatHappened:
          detail?.whatHappened ??
          'Your sign-in was accepted. The request that decides which part of Proovd to open did not come back.',
        next:
          detail?.next ??
          'Reload this page. Your session is still valid, so you will not be asked for your password again.',
      });
    }
  }, [navigate, location.search]);

  async function submitCredentials(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    // No duplicate submit while one is in flight. The button is disabled too;
    // this is the half that survives a keyboard repeat.
    if (busy) return;
    // An autofilled value never reached state (see `autofilled`); by the time
    // somebody presses Sign in, Chrome has handed it to the fields, so read
    // what is actually in them.
    const form = event.currentTarget;
    const inField = (name: string) =>
      (form.elements.namedItem(name) as HTMLInputElement | null)?.value ?? '';
    const sentEmail = (email || inField('email')).trim();
    const sentPassword = password || inField('password');
    if (!sentEmail || !sentPassword) {
      setError('Enter your email address and password.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await signInWithPassword(sentEmail, sentPassword);
      // Drop the credential as soon as it has been sent rather than holding it
      // in component state through the next round trip.
      setPassword('');
      await land(true);
    } catch (caught) {
      setError(refusalFor(caught));
    } finally {
      setBusy(false);
    }
  }

  if (step.kind === 'resolving') {
    return (
      <Section>
        <Measure>
          <StatePanel
            state="Opening your account"
            whatHappened="You are signed in. Proovd is reading which part of the product your account belongs to."
            next="The right page opens as soon as that comes back."
            owner="Proovd"
            nextUpdate="Within a few seconds"
            action="No action needed"
            reference="Sign in"
          />
        </Measure>
      </Section>
    );
  }

  if (step.kind === 'stranded') {
    return (
      <Section>
        <Measure>
          <StatePanel
            state={step.title}
            whatHappened={step.whatHappened}
            next={step.next}
            owner="Proovd"
            nextUpdate="When you reload"
            action={
              <Button tier="primary" onClick={() => void land()}>
                Open my account
              </Button>
            }
            reference="Sign in"
            getHelp={{ href: supportMailto('Signed in but cannot reach my account') }}
            ring
          />
        </Measure>
      </Section>
    );
  }

  return (
    <AuthSection labelledBy="signin-heading">
      <h1 id="signin-heading" data-auth-anim="head">
        Sign in to{' '}
        <img className="signin__title-logo" src="/assets/proovd-logo.svg" alt="Proovd" />
      </h1>
      <p className="signin__intro" data-auth-anim="intro">
        Use the email and password you set up during your invitation.
      </p>

      <form className="signin__form" onSubmit={submitCredentials} noValidate>
        <AuthField id="signin-email" label="Email address">
          {(described) => (
            <input
              {...described}
              type="email"
              name="email"
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              inputMode="email"
              enterKeyHint="next"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              onAnimationStart={noticeAutofill}
              // The keyboard's key says "next", so it goes to the password.
              onKeyDown={(e) => {
                if (e.key !== 'Enter') return;
                e.preventDefault();
                passwordField.current?.focus();
              }}
            />
          )}
        </AuthField>
        <AuthField
          id="signin-password"
          label="Password"
          error={error}
          trailing={<ShowPassword visible={visible} onToggle={() => setVisible(!visible)} />}
        >
          {(described) => (
            <input
              {...described}
              ref={passwordField}
              type={visible ? 'text' : 'password'}
              name="password"
              autoComplete="current-password"
              autoCapitalize="none"
              spellCheck={false}
              enterKeyHint="go"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              onAnimationStart={noticeAutofill}
            />
          )}
        </AuthField>

        <button
          className="signin__submit"
          type="submit"
          data-auth-anim="cta"
          disabled={busy || (!autofilled && (!email || !password))}
        >
          {busy ? 'Signing in…' : 'Sign in'}
        </button>
      </form>

      <div className="signin__aside">
        <p data-auth-anim="link">
          <RouterLink className="signin__link" to="/reset-password">
            Reset your password
          </RouterLink>
        </p>
        {/* §5: there is no public signup for any role, so this says where
            an account comes from instead of offering one. */}
        <p className="signin__note" data-auth-anim="note">
          Proovd is invite-only for founders and creators. Can’t find your
          invite?{' '}
          <a className="signin__link" href={supportMailto('I cannot find my Proovd invitation link')}>
            Email support
          </a>{' '}
          and we’ll reply within one business day.
        </p>
      </div>
    </AuthSection>
  );
}

/* ── §5.5's reset, on the same shell ──────────────────────────────────────── */

/**
 * One frozen acknowledgement for every outcome — a real address, an unknown
 * one, a malformed one, and a provider that refused. §5.5's rule, and the same
 * sentence shape `MAGIC_LINK_REISSUE_ACK` uses for the magic-link reissue: a
 * reply that varies is an account-existence oracle, and the one thing a sign-in
 * page must never publish is who has an account.
 */
export const RESET_ACKNOWLEDGEMENT =
  'If that email address has a Proovd account, a reset link is on its way to it. Open the link in that email to choose a new password.';

const RESET_LINK_REFUSAL =
  'That reset link cannot be used. Reset links expire and can only be used once — ask for a new one.';
// Matches the configured Better Auth defaults; the server also validates these.
const RESET_PASSWORD_MIN_LENGTH = 8;
const RESET_PASSWORD_MAX_LENGTH = 128;
type ResetError = { kind: 'password' | 'confirmation' | 'link' | 'request'; message: string };

export function ResetPassword() {
  const navigate = useNavigate();
  const location = useLocation();
  const parameters = new URLSearchParams(location.search);
  const invalidCallback = parameters.get('error') === 'INVALID_TOKEN';
  const token = invalidCallback ? null : parameters.get('token') || null;
  const [email, setEmail] = useState('');
  const [asked, setAsked] = useState(false);
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [visible, setVisible] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<ResetError | null>(null);
  const [busy, setBusy] = useState(false);
  const requestSequence = useRef(0);

  // The router owns the emailed query, including an invalid-token callback.
  // Moving to another link clears only transient form state, never stores a token.
  useEffect(() => {
    requestSequence.current += 1;
    setPassword('');
    setConfirmation('');
    setDone(false);
    setAsked(false);
    setBusy(false);
    setError(invalidCallback ? { kind: 'link', message: RESET_LINK_REFUSAL } : null);
  }, [location.search]);

  async function ask(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    const sequence = ++requestSequence.current;
    setBusy(true);
    // The outcome is never inspected: whether an account was found is exactly
    // the fact this route must not leak, and a branch on it here is how the
    // leak gets reintroduced. `requestPasswordReset` resolves either way.
    await requestPasswordReset(email.trim());
    if (sequence === requestSequence.current) {
      setAsked(true);
      setError(null);
      setBusy(false);
    }
  }

  async function set(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    if (password.length < RESET_PASSWORD_MIN_LENGTH || password.length > RESET_PASSWORD_MAX_LENGTH) {
      setError({ kind: 'password', message: 'Use a password between 8 and 128 characters.' });
      return;
    }
    if (password !== confirmation) {
      setError({ kind: 'confirmation', message: 'The two passwords do not match. Type the same one in both boxes.' });
      return;
    }
    const sequence = ++requestSequence.current;
    setBusy(true);
    setError(null);
    try {
      await resetPassword(token ?? '', password);
      if (sequence === requestSequence.current) {
        setDone(true);
        setPassword('');
        setConfirmation('');
      }
    } catch (caught) {
      if (sequence !== requestSequence.current) return;
      const detail = caught instanceof AccountRequestError ? caught.detail : null;
      if (detail?.error === 'PASSWORD_TOO_SHORT' || detail?.error === 'PASSWORD_TOO_LONG') {
        setError({ kind: 'password', message: 'Use a password between 8 and 128 characters.' });
      } else if (detail?.error === 'INVALID_TOKEN') {
        // Never distinguish an expired, used, revoked, or nonexistent token.
        setError({ kind: 'link', message: RESET_LINK_REFUSAL });
      } else {
        setError({
          kind: 'request',
          message: 'We could not confirm the password change. Try again. If this keeps happening, request a new reset link.',
        });
      }
    } finally {
      if (sequence === requestSequence.current) setBusy(false);
    }
  }

  if (done) {
    return (
      <Section>
        <Measure>
          <StatePanel
            state="Your password is set"
            whatHappened="The reset link was accepted and your new password is saved."
            next="Sign in with your email address and the password you just chose."
            owner="You"
            nextUpdate="Now"
            action={
              <Button tier="primary" onClick={() => navigate('/signin')}>
                Sign in to Proovd
              </Button>
            }
            reference="Password reset"
          />
        </Measure>
      </Section>
    );
  }

  if (token === null) {
    return (
      <AuthSection labelledBy="reset-heading">
        <h1 id="reset-heading" data-auth-anim="head">Reset your password</h1>
        <p className="signin__intro" data-auth-anim="intro">
          Enter the email address on your Proovd account and we will send a link
          to set a new password.
        </p>

        {asked ? (
          <div className="signin__panel">
            <StatePanel
              state="Check your email"
              whatHappened={RESET_ACKNOWLEDGEMENT}
              next="Open the link in that email to choose a new password."
              owner="You"
              nextUpdate="Within a few minutes"
              action={
                <Button tier="secondary" onClick={() => navigate('/signin')}>
                  Back to sign in
                </Button>
              }
              reference="Password reset"
              getHelp={{ href: supportMailto('I did not receive my password reset email') }}
            />
          </div>
        ) : (
          <form className="signin__form" onSubmit={ask} noValidate>
            {error?.kind === 'link' ? (
              <p className="signin__error signin__error--lead" role="alert">{error.message}</p>
            ) : null}
            <AuthField id="reset-email" label="Email address">
              {(described) => (
                <input
                  {...described}
                  type="email"
                  name="email"
                  autoComplete="username"
                  autoCapitalize="none"
                  spellCheck={false}
                  inputMode="email"
                  enterKeyHint="send"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              )}
            </AuthField>
            <button className="signin__submit" type="submit" data-auth-anim="cta" disabled={busy || !email}>
              {busy ? 'Sending the link…' : 'Send me a reset link'}
            </button>
          </form>
        )}

        <div className="signin__aside">
          <p data-auth-anim="link">
            <RouterLink className="signin__link" to="/signin">Back to sign in</RouterLink>
          </p>
        </div>
      </AuthSection>
    );
  }

  return (
    <AuthSection labelledBy="choose-heading">
      <h1 id="choose-heading" data-auth-anim="head">Choose a new password</h1>
      <p className="signin__intro" data-auth-anim="intro">
        This link is for one password change. Once you set it, the link stops
        working.
      </p>

      <form className="signin__form" onSubmit={set} noValidate>
        {error?.kind === 'link' || error?.kind === 'request' ? (
          <p className="signin__error signin__error--lead" role="alert">{error.message}</p>
        ) : null}
        <AuthField
          id="reset-new-password"
          label="New password"
          hint="Use between 8 and 128 characters."
          error={error?.kind === 'password' ? error.message : null}
          trailing={<ShowPassword visible={visible} onToggle={() => setVisible(!visible)} />}
        >
          {(described) => (
            <input
              {...described}
              type={visible ? 'text' : 'password'}
              name="new-password"
              autoComplete="new-password"
              autoCapitalize="none"
              spellCheck={false}
              enterKeyHint="next"
              required
              minLength={RESET_PASSWORD_MIN_LENGTH}
              maxLength={RESET_PASSWORD_MAX_LENGTH}
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                setError(null);
              }}
            />
          )}
        </AuthField>
        <AuthField
          id="reset-confirm-password"
          label="New password again"
          error={error?.kind === 'confirmation' ? error.message : null}
        >
          {(described) => (
            <input
              {...described}
              type={visible ? 'text' : 'password'}
              name="confirm-password"
              autoComplete="new-password"
              autoCapitalize="none"
              spellCheck={false}
              enterKeyHint="done"
              required
              maxLength={RESET_PASSWORD_MAX_LENGTH}
              value={confirmation}
              onChange={(e) => {
                setConfirmation(e.target.value);
                setError(null);
              }}
            />
          )}
        </AuthField>
        <button className="signin__submit" type="submit" data-auth-anim="cta" disabled={busy || !password || !confirmation}>
          {busy ? 'Saving your password…' : 'Save my new password'}
        </button>
      </form>

      <div className="signin__aside">
        <p data-auth-anim="link">
          <RouterLink className="signin__link" to="/reset-password">Request a new reset link</RouterLink>
        </p>
        <p data-auth-anim="link">
          <RouterLink className="signin__link" to="/signin">Back to sign in</RouterLink>
        </p>
      </div>
    </AuthSection>
  );
}
