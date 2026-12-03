/**
 * The Creator's password: a copy of the founder invite's password screen
 * (`founder-flow/DraftPasswordStep.tsx`), drawn by the same stylesheet. Its
 * way to show the password is the founder's too: an eye inside the field
 * (2026-11-19). The stylesheet places that button against the field's own
 * box, so the words this page kept over the field sat off the page.
 *
 * Setting it makes the account (2026-11-16): the password goes to
 * `POST /api/affiliate-invitation/:token/account` with the handle and email the
 * earlier screens saved, the invitation is used up, and the browser signs in
 * with it. The flow then carries on as the account, at
 * `/creator-invitation/me/match`, where the Founders' pitches are read from it.
 * The sample makes no account and sends the password nowhere.
 */
import { useLayoutEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router';
import { stageRelayIn } from '../../components/anim.js';
import { AdminRequestError } from '../../features/admin/api.js';
import { invalidateSession } from '../../lib/session.js';
import { signInWithPassword } from '../auth/api.js';
import { createInviteAccount } from '../creator/api.js';
import { InviteGate, KeyboardHost, useLeave } from './InviteChrome.js';
import { ACCOUNT_TOKEN, forgetAccount, invitePath, useInvite, type Invite } from './invite.js';

/** What the server said, in its own words, or what is and is not known. */
function problemOf(caught: unknown): string {
  if (caught instanceof AdminRequestError) {
    const { title, whatHappened, next } = caught.detail;
    return [whatHappened ?? title, next].filter(Boolean).join(' ');
  }
  return 'Your account was not made. Nothing was saved; try again.';
}
import '../founder-flow/draft-password.css';

const requirements = [
  { label: '12 Characters', met: (value: string) => value.length >= 12 },
  { label: 'Uppercase letter', met: (value: string) => /[A-Z]/.test(value) },
  { label: 'Special Character', met: (value: string) => /[^A-Za-z0-9\s]/.test(value) },
  { label: 'Lowercase letter', met: (value: string) => /[a-z]/.test(value) },
];

export function PasswordStep() {
  const { token = '' } = useParams();
  const gate = useInvite(token);
  return <InviteGate {...gate} stage="before-account" subject="your password step">
    {ready => <PasswordFields invite={ready} />}
  </InviteGate>;
}

function PasswordFields({ invite }: { invite: Invite }) {
  const leave = useLeave();
  const root = useRef<HTMLDivElement>(null);
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [visible, setVisible] = useState(false);
  const [confirmTouched, setConfirmTouched] = useState(false);
  const [continuing, setContinuing] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  // Made, but the sign-in after it didn't go through: the account exists, so the way on is to sign in.
  const [madeAs, setMadeAs] = useState<string | null>(null);
  const strong = requirements.every(requirement => requirement.met(password));
  const ready = strong && confirmation === password && !continuing;
  const mismatch = confirmTouched && confirmation.length > 0 && confirmation !== password;
  const confirmField = useRef<HTMLInputElement>(null);
  // As the founder's password screen, exactly (owner, 2026-11-29): nothing moves under the title while typing, the
  // entrance stops once a field is used, and a tap on the other field moves the caret without scrolling.
  const stopArrival = useRef<() => void>(() => {});
  useLayoutEffect(() => {
    stopArrival.current = stageRelayIn(root.current, 1, ['art', 'head', 'body', 'hint']);
    return () => stopArrival.current();
  }, []);

  async function makeAccount(chosen: string) {
    let email: string;
    try {
      const made = await createInviteAccount(invite.token, chosen);
      email = made.email ?? invite.profile.email;
    } catch (caught: unknown) {
      setProblem(problemOf(caught));
      setContinuing(false);
      return;
    }
    try {
      await signInWithPassword(email, chosen);
    } catch {
      setMadeAs(email);
      setContinuing(false);
      return;
    }
    // The guards read who is signed in from a cache; this account is new to it.
    invalidateSession();
    forgetAccount();
    setPassword('');
    setConfirmation('');
    leave(root.current, invitePath('match', ACCOUNT_TOKEN));
  }
  const requirementList = (className = '') => <ul className={`ff-draft-pw__requirements ${className}`.trim()} id="ci-password-requirements" aria-label="Password requirements">
    {requirements.map(requirement => <li key={requirement.label} data-met={requirement.met(password)}>
      <span className="ff-draft-pw__tick" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none"><path d="m6 12 4 5 8-10" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" /></svg></span>
      <span>{requirement.label}<span className="sr-only">{requirement.met(password) ? ' — met' : ' — not yet met'}</span></span>
    </li>)}
  </ul>;

  return (
    <KeyboardHost>
    <div className="ff-draft-pw" ref={root}>
      <div className="ff-draft-pw__layout">
        {/* The picture beside the form: desktop only (draft-password.css). */}
        <div className="ff-draft-pw__placeholder" data-stage-anim="art" aria-hidden="true" />
        <section className="ff-draft-pw__content" data-kb-group data-kb-fit data-strong={strong || undefined} aria-labelledby="ci-password-heading">
          {/* The heading and the line under it arrive as one: on phones the line has a CSS fade of its own. */}
          <div data-stage-anim="head">
            <h1 id="ci-password-heading">Don’t lose your progress!</h1>
            <p className="ff-draft-pw__intro">Set a password to access your last save point and later on your dashboard</p>
          </div>
          <form
            onFocus={() => stopArrival.current()}
            onPointerDown={event => {
              const target = event.target;
              if (target instanceof HTMLInputElement && document.activeElement !== target
                && window.matchMedia('(max-width: 600px)').matches
                && root.current?.closest('[data-input-active="true"]')) {
                event.preventDefault();
                target.focus({ preventScroll: true });
              }
            }}
            onSubmit={event => {
            event.preventDefault();
            if (!ready || madeAs) return;
            setContinuing(true);
            setProblem(null);
            if (!invite.sample) { void makeAccount(password); return; }
            setPassword('');
            setConfirmation('');
            leave(root.current, invitePath('match', invite.token));
          }}>
            <div className="ff-draft-pw__fields" data-stage-anim="body">
              <div className="ff-draft-pw__field">
                <div className="ff-draft-pw__label-row">
                  <label htmlFor="ci-new-password">New Password</label>
                </div>
                {/* The eye inside the field shows or hides both fields. */}
                <div className="ff-draft-pw__input">
                  <input id="ci-new-password" type={visible ? 'text' : 'password'} autoComplete="new-password" autoCapitalize="none" spellCheck={false} enterKeyHint="next" aria-describedby={strong ? undefined : 'ci-password-requirements'} value={password} onChange={event => setPassword(event.target.value)}
                    onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); confirmField.current?.focus({ preventScroll: true }); } }} />
                  <button type="button" className="ff-draft-pw__show" aria-pressed={visible} aria-label={visible ? 'Hide password' : 'Show password'} onClick={() => setVisible(!visible)}>
                    {visible
                      ? <svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M3 3l18 18M10.6 10.6a2 2 0 0 0 2.8 2.8M9.4 5.2A9.8 9.8 0 0 1 12 4.9c5.2 0 8.8 4.6 9.8 7.1a11.7 11.7 0 0 1-2.9 4M6.3 6.6C4.3 8 2.9 10 2.2 12c1 2.5 4.6 7.1 9.8 7.1 1.8 0 3.4-.5 4.8-1.4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
                      : <svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M2.2 12C3.2 9.5 6.8 4.9 12 4.9s8.8 4.6 9.8 7.1c-1 2.5-4.6 7.1-9.8 7.1S3.2 14.5 2.2 12Z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" /><circle cx="12" cy="12" r="3" stroke="currentColor" strokeWidth="1.8" /></svg>}
                  </button>
                </div>
              </div>
              <div className="ff-draft-pw__field">
                <div className="ff-draft-pw__label-row"><label htmlFor="ci-confirm-password">One more time</label></div>
                <input ref={confirmField} id="ci-confirm-password" type={visible ? 'text' : 'password'} autoComplete="new-password" autoCapitalize="none" spellCheck={false} enterKeyHint="done" value={confirmation} onChange={event => setConfirmation(event.target.value)} onBlur={() => setConfirmTouched(true)} aria-invalid={mismatch || undefined} aria-describedby={mismatch ? 'ci-password-mismatch' : undefined}
                  onKeyDown={event => {
                    if (event.key !== 'Enter') return;
                    event.preventDefault();
                    if (ready) event.currentTarget.form?.requestSubmit();
                    else event.currentTarget.blur();
                  }} />
                {mismatch && <p className="ff-draft-pw__error" id="ci-password-mismatch" role="alert">Those passwords do not match.</p>}
              </div>
            </div>
            {problem && <p className="ff-draft-pw__error" role="alert">{problem}</p>}
            {madeAs && <p className="ff-draft-pw__error" role="alert">
              Your account is made, but signing you in didn’t go through. <Link to={`/signin?next=${encodeURIComponent(invitePath('match', ACCOUNT_TOKEN))}`}>Sign in</Link> with {madeAs} and the password you just set.
            </p>}
            <div className="ff-draft-pw__completion" data-stage-anim="hint">
              {strong ? <button className="ff-draft-pw__continue" type="submit" disabled={!ready || !!madeAs}>{continuing ? (invite.sample ? 'Continuing…' : 'Making your account…') : 'Continue'}</button> : requirementList()}
            </div>
          </form>
        </section>
      </div>
    </div>
    </KeyboardHost>
  );
}
