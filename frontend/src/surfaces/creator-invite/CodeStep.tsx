/**
 * Confirming the Creator's email: a copy of the founder invite's six-digit
 * screen (`founder-flow/CodeStep.tsx`), drawn by the same stylesheet. The sixth
 * digit submits; a paste fills every box.
 */
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useParams } from 'react-router';
import { EMAIL_CODE_CREATES_NO_ACCOUNT, EMAIL_CODE_LENGTH, EMAIL_CODE_REJECTION, EMAIL_CODE_RESEND_SECONDS } from '@proovd/shared';
import { stageRelayIn } from '../../components/anim.js';
import { InviteGate, KeyboardHost, useLeave } from './InviteChrome.js';
import { invitePath, useInvite, type Invite } from './invite.js';
import '../founder-flow/code-verification.css';

const SLOTS = Array.from({ length: EMAIL_CODE_LENGTH }, (_, i) => i);
const RELAY = ['head', 'boxes', 'note'] as const;
/** The beat between the last digit and the screen changing, so the sixth digit is seen to land. */
const LAST_DIGIT_BEAT = 260;

export function CodeStep() {
  const { token = '' } = useParams();
  const gate = useInvite(token);
  return <InviteGate {...gate} stage="before-account" subject="your confirmation step">
    {ready => <CodeScreen invite={ready} />}
  </InviteGate>;
}

function CodeScreen({ invite }: { invite: Invite }) {
  const leave = useLeave();
  const root = useRef<HTMLDivElement>(null);
  const boxes = useRef<Array<HTMLInputElement | null>>([]);
  const submitLock = useRef(false);
  const [digits, setDigits] = useState<string[]>(() => SLOTS.map(() => ''));
  const [busy, setBusy] = useState(false);
  const [rejected, setRejected] = useState(false);
  const [resendIn, setResendIn] = useState(0);
  const [resent, setResent] = useState(false);
  const [resending, setResending] = useState(false);
  const resendLock = useRef(false);
  const address = invite.profile.email || 'your email address';

  // As the founder's screen: the entrance stops the moment a box is used, and focus moves without scrolling, so
  // the page holds still under a phone's keyboard as each digit lands (owner, 2026-11-29: it jumped every digit).
  const stopArrival = useRef<() => void>(() => {});
  useLayoutEffect(() => {
    stopArrival.current = stageRelayIn(root.current, 1, RELAY);
    return () => stopArrival.current();
  }, []);

  useEffect(() => {
    if (resendIn <= 0) return;
    const timer = window.setTimeout(() => setResendIn(n => n - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [resendIn]);

  const submit = useCallback(async (code: string) => {
    if (submitLock.current || !/^\d{6}$/.test(code)) return;
    submitLock.current = true;
    setBusy(true);
    setRejected(false);
    const beat = new Promise(resolve => window.setTimeout(resolve, LAST_DIGIT_BEAT));
    try {
      await invite.verifyCode(code);
      await beat;
      leave(root.current, invitePath('password', invite.token));
    } catch {
      await beat;
      setRejected(true);
      setDigits(SLOTS.map(() => ''));
      boxes.current[0]?.focus({ preventScroll: true });
    } finally {
      submitLock.current = false;
      setBusy(false);
    }
  }, [invite, leave]);

  function place(index: number, value: string) {
    if (submitLock.current) return;
    const next = [...digits];
    next[index] = value;
    setDigits(next);
    if (value && index < EMAIL_CODE_LENGTH - 1) boxes.current[index + 1]?.focus({ preventScroll: true });
    // Over the slots, not the joined value: every string contains the empty string.
    if (next.every(digit => digit !== '')) void submit(next.join(''));
  }

  function placeCode(value: string) {
    if (submitLock.current) return;
    const pasted = value.replace(/\D/g, '').slice(0, EMAIL_CODE_LENGTH);
    if (!pasted) return;
    setDigits(SLOTS.map(slot => pasted[slot] ?? ''));
    boxes.current[Math.min(pasted.length, EMAIL_CODE_LENGTH) - 1]?.focus({ preventScroll: true });
    if (pasted.length === EMAIL_CODE_LENGTH) void submit(pasted);
  }

  async function resend() {
    if (resendIn > 0 || resendLock.current || submitLock.current) return;
    resendLock.current = true;
    setResending(true);
    try {
      await invite.sendCode();
      setResent(true);
      setResendIn(EMAIL_CODE_RESEND_SECONDS);
      setDigits(SLOTS.map(() => ''));
      setRejected(false);
      boxes.current[0]?.focus({ preventScroll: true });
    } catch {
      setResent(false);
    } finally {
      resendLock.current = false;
      setResending(false);
    }
  }

  const code = digits.join('');
  const counting = resendIn > 0;

  return (
    <KeyboardHost>
    <div className="ff-otp" ref={root}>
      <div className="ff-otp__stage">
        <div className="ff-otp__col" data-kb-group>
          <h1 className="ff-otp__head" data-stage-anim="head">{invite.testCode ? 'Enter the six digit code for testing' : 'Enter the six digit code we just sent you'}</h1>
          <fieldset className="ff-otp__boxes" data-stage-anim="boxes" aria-busy={busy}>
            <legend className="sr-only">{invite.testCode ? 'Six-digit test code' : 'The six-digit code we emailed you'}</legend>
            <p className="sr-only" id="ci-otp-scope">{EMAIL_CODE_CREATES_NO_ACCOUNT}</p>
            {SLOTS.map(index => (
              <label key={index} className="ff-otp__slot" data-stage-each>
                <span className="sr-only">Digit {index + 1} of {EMAIL_CODE_LENGTH}</span>
                <input
                  ref={node => { boxes.current[index] = node; }}
                  className="ff-otp__box"
                  type="text"
                  inputMode="numeric"
                  autoComplete={index === 0 ? 'one-time-code' : 'off'}
                  maxLength={EMAIL_CODE_LENGTH}
                  enterKeyHint={index === EMAIL_CODE_LENGTH - 1 ? 'done' : 'next'}
                  readOnly={busy}
                  aria-invalid={rejected || undefined}
                  aria-describedby="ci-otp-scope"
                  value={digits[index] ?? ''}
                  onChange={event => {
                    const value = event.target.value.replace(/\D/g, '');
                    if (value.length === EMAIL_CODE_LENGTH) placeCode(value);
                    else place(index, value.slice(-1));
                  }}
                  onFocus={event => { stopArrival.current(); event.currentTarget.select(); }}
                  onKeyDown={event => {
                    if (busy) return;
                    if (event.key === 'Enter') { event.preventDefault(); void submit(code); return; }
                    if (event.key === 'Backspace' && !digits[index] && index > 0) {
                      event.preventDefault();
                      const next = [...digits];
                      next[index - 1] = '';
                      setDigits(next);
                      boxes.current[index - 1]?.focus({ preventScroll: true });
                    }
                    if (event.key === 'ArrowLeft' && index > 0) { event.preventDefault(); boxes.current[index - 1]?.focus({ preventScroll: true }); }
                    if (event.key === 'ArrowRight' && index < EMAIL_CODE_LENGTH - 1) { event.preventDefault(); boxes.current[index + 1]?.focus({ preventScroll: true }); }
                  }}
                  onPaste={event => {
                    const pasted = event.clipboardData.getData('text').replace(/\D/g, '').slice(0, EMAIL_CODE_LENGTH);
                    if (!pasted) return;
                    event.preventDefault();
                    placeCode(pasted);
                  }}
                />
              </label>
            ))}
          </fieldset>
          <p className="ff-otp__note" data-stage-anim="note">
            <span className="ff-otp__destination">{invite.testCode ? 'Testing with ' : 'Code sent to '}<strong>{address}.</strong></span>{' '}
            <span className="ff-otp__retry">didn&rsquo;t get a code?{' '}
              <button type="button" className="ff-otp__resend" data-counting={counting ? '1' : undefined} disabled={counting || resending || busy} onClick={() => void resend()}>
                {counting ? `resend again in ${resendIn}s` : 'resend'}
              </button>
            </span>
          </p>
          {rejected ? <p className="ff-otp__alert" role="alert">{EMAIL_CODE_REJECTION}</p> : null}
          {!rejected && (resent || invite.testCode) ? (
            <p className="ff-otp__alert is-quiet" role="status">{invite.testCode ? 'Use 000000 to continue testing.' : 'A new code is on its way.'}</p>
          ) : null}
          <button type="button" className="ff-otp__confirm" disabled={busy || code.length !== EMAIL_CODE_LENGTH} onClick={() => void submit(code)}>
            Confirm your email
          </button>
        </div>
      </div>
    </div>
    </KeyboardHost>
  );
}
