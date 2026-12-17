/** Six-digit email confirmation, with a loopback-only development walkthrough. */
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Navigate, useParams } from 'react-router';
import {
  EMAIL_CODE_CREATES_NO_ACCOUNT,
  EMAIL_CODE_LENGTH,
  EMAIL_CODE_REJECTION,
  EMAIL_CODE_RESEND_SECONDS,
  founderFlowPath,
} from '@proovd/shared';
import { SurfaceLoading } from '../../features/public/states.js';
import { stageRelayIn } from '../../components/anim.js';
import { LinkUnavailable } from '../LinkUnavailable.js';
import { fetchClaim, requestEmailCode, verifyEmailCode, type ClaimView } from '../draft/api.js';
import { FlowPage, flowDirection, useFlowNav } from './FlowPage.js';
import { canSkipEmailForLocalTesting } from './localEmailTesting.js';
import './code-verification.css';

const SLOTS = Array.from({ length: EMAIL_CODE_LENGTH }, (_, i) => i);


const RELAY = ['head', 'boxes', 'note'] as const;

/**
 * The beat between the last digit and the screen changing.
 *
 * `this.later(() => this.step({ si: this.I('vetting') }), 260)` — the reference
 * pauses so the sixth digit is seen to land rather than vanishing under a page
 * transition. Here the verification request is already in flight during it, so
 * it costs nothing in the common case: whichever of the two finishes last is
 * what the transition waits for.
 */
const LAST_DIGIT_BEAT = 260;

export function CodeStep() {
  const { token = '' } = useParams();
  const [loaded, setLoaded] = useState<ClaimView | null>(null);
  const [unavailable, setUnavailable] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetchClaim(token)
      .then((view) => {
        if (!cancelled) setLoaded(view);
      })
      .catch(() => {
        if (!cancelled) setUnavailable(true);
      });
    return () => {
      cancelled = true;
    };
  }, [token]);

  if (unavailable) return <LinkUnavailable />;
  if (!loaded) {
    return <SurfaceLoading subject="your confirmation step" reference="Your invitation link" />;
  }
  if (loaded.founderSessionAuthorized) {
    return <Navigate to={founderFlowPath(loaded.passwordPrepared === false ? 'draft-password' : 'positioning', token)} replace />;
  }

  // No `badge`: the reference draws none on this screen. `FlowPage`'s top row
  // is hidden by `.ff[data-flow-page='code'] .ff__top { display: none }`.
  return (
    <FlowPage pageId="code" param={token}>
      <CodeScreen token={token} loaded={loaded} />
    </FlowPage>
  );
}

export function CodeScreen({ token, loaded, pilot }: { token: string; loaded?: ClaimView; pilot?: {email:string;error:string;verify:(code:string)=>Promise<boolean>;resend:()=>Promise<boolean>} }) {
  const { leave } = useFlowNav();
  const root = useRef<HTMLDivElement>(null);
  const boxes = useRef<Array<HTMLInputElement | null>>([]);
  const stopArrival = useRef<() => void>(() => {});
  const submitLock = useRef(false);
  const localTesting = !pilot && (loaded?.localEmailTesting === true || canSkipEmailForLocalTesting({
    dev: import.meta.env.DEV,
    mode: import.meta.env.MODE,
    hostname: window.location.hostname,
  }));

  const [digits, setDigits] = useState<string[]>(() => SLOTS.map(() => ''));
  const [busy, setBusy] = useState(false);
  const [rejected, setRejected] = useState(false);
  // 0 until the control is used, which is the reference's own initial state.
  const [resendIn, setResendIn] = useState(0);
  const [resent, setResent] = useState(false);
  const [resending, setResending] = useState(false);
  // State updates render asynchronously; the ref closes the double-click gap
  // synchronously, before a second event can start another request.
  const resendLock = useRef(false);

  const address = pilot?.email ?? loaded?.profile.fields.email.value ?? 'your email address';
  const already = loaded?.profile.emailOwnership === 'code_verified';

  // Captured on the first render: `FlowPage` resets the pending direction in
  // its own layout effect, and a later re-render would read forward.
  const direction = useRef<1 | -1 | null>(null);
  if (direction.current === null) direction.current = flowDirection();

  useLayoutEffect(() => {
    stopArrival.current = stageRelayIn(root.current, direction.current ?? 1, RELAY);
    return () => stopArrival.current();
    // Mount only: re-running it would stage the page a second time.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (resendIn <= 0) return;
    const timer = window.setTimeout(() => setResendIn((n) => n - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [resendIn]);

  const submit = useCallback(
    async (code: string) => {
      if (submitLock.current || !/^\d{6}$/.test(code)) return;
      submitLock.current = true;
      setBusy(true);
      setRejected(false);
      // The reference's 260ms beat, run alongside the request rather than
      // after it: whichever finishes last is what the transition waits for.
      const beat = new Promise((resolve) => window.setTimeout(resolve, LAST_DIGIT_BEAT));
      try {
        if (pilot) {
          if (!await pilot.verify(code)) throw new Error("Verification failed");
          return;
        }
        if (localTesting) {
          // A local UI walkthrough only: no verified-email or session writes.
          if (code !== '000000') throw new Error('Incorrect local testing code');
        } else {
          await verifyEmailCode(token, code);
        }
        await beat;
        // The redesigned flow places password setup directly after the code.
        leave(founderFlowPath('draft-password', token), 1);
      } catch {
        // One sentence for every failure mode, because the server gives one
        // answer for every failure mode. Nothing here inspects the body.
        await beat;
        setRejected(true);
        setDigits(SLOTS.map(() => ''));
        boxes.current[0]?.focus({ preventScroll: true });
      } finally {
        submitLock.current = false;
        setBusy(false);
      }
    },
    [localTesting, leave, token, pilot],
  );

  function place(index: number, value: string) {
    if (submitLock.current) return;
    const next = [...digits];
    next[index] = value;
    setDigits(next);
    if (value && index < EMAIL_CODE_LENGTH - 1) boxes.current[index + 1]?.focus({ preventScroll: true });
    /*
     * The sixth digit advances, which is the reference's whole submit path.
     *
     * The check is over the SLOTS, not over the joined value: `'418306'
     * .includes('')` is TRUE, because every string contains the empty string,
     * so the obvious guard looked right and never fired once.
     */
    if (next.every((digit) => digit !== '')) void submit(next.join(''));
  }

  function placeCode(value: string) {
    if (submitLock.current) return;
    const pasted = value.replace(/\D/g, '').slice(0, EMAIL_CODE_LENGTH);
    if (!pasted) return;
    setDigits(SLOTS.map((slot) => pasted[slot] ?? ''));
    boxes.current[Math.min(pasted.length, EMAIL_CODE_LENGTH) - 1]?.focus({ preventScroll: true });
    if (pasted.length === EMAIL_CODE_LENGTH) void submit(pasted);
  }

  async function resend() {
    if (resendIn > 0 || resendLock.current || submitLock.current) return;
    resendLock.current = true;
    setResending(true);
    try {
      if (pilot) {
        if (!await pilot.resend()) throw new Error("Resend failed");
      } else if (!localTesting) await requestEmailCode(token);
      // Production cooldown starts after the provider accepts the request.
      setResent(true);
      setResendIn(EMAIL_CODE_RESEND_SECONDS);
      setDigits(SLOTS.map(() => ''));
      setRejected(false);
      boxes.current[0]?.focus({ preventScroll: true });
    } catch {
      // Keep the current digits/code path intact and make Resend usable again.
      setResent(false);
    } finally {
      resendLock.current = false;
      setResending(false);
    }
  }

  const code = digits.join('');
  const counting = resendIn > 0;

  return (
    <div className="ff-otp" ref={root}>
      <div className="ff-otp__stage">
        <div className="ff-otp__col" data-kb-group>
          <h1 className="ff-otp__head" data-stage-anim="head">
            {localTesting ? 'Enter the six digit code for testing' : 'Enter the six digit code we just sent you'}
          </h1>

          <fieldset className="ff-otp__boxes" data-stage-anim="boxes" aria-busy={busy}>
            <legend className="sr-only">{localTesting ? 'Six-digit test code' : 'The six-digit code we emailed you'}</legend>
            {/* The one sentence that keeps this screen from reading as a
                sign-in, as the group's description. See the header. */}
            <p className="sr-only" id="ff-otp-scope">
              {EMAIL_CODE_CREATES_NO_ACCOUNT}
            </p>
            {SLOTS.map((index) => (
              <label key={index} className="ff-otp__slot" data-stage-each>
                <span className="sr-only">
                  Digit {index + 1} of {EMAIL_CODE_LENGTH}
                </span>
                <input
                  ref={(node) => {
                    boxes.current[index] = node;
                  }}
                  className="ff-otp__box"
                  type="text"
                  inputMode="numeric"
                  autoComplete={index === 0 ? 'one-time-code' : 'off'}
                  maxLength={EMAIL_CODE_LENGTH}
                  enterKeyHint={index === EMAIL_CODE_LENGTH - 1 ? 'done' : 'next'}
                  readOnly={busy}
                  aria-invalid={rejected || undefined}
                  aria-describedby="ff-otp-scope"
                  value={digits[index] ?? ''}
                  onChange={(event) => {
                    const value = event.target.value.replace(/\D/g, '');
                    if (value.length === EMAIL_CODE_LENGTH) placeCode(value);
                    else place(index, value.slice(-1));
                  }}
                  onFocus={(event) => {
                    stopArrival.current();
                    event.currentTarget.select();
                  }}
                  onKeyDown={(event) => {
                    if (busy) return;
                    if (event.key === 'Enter') {
                      // The reference's own `enterAdvance()`: this screen's
                      // `ctaState` is `{ show: true }`, so Enter advances.
                      // With fewer than six digits there is nothing to send.
                      event.preventDefault();
                      void submit(code);
                      return;
                    }
                    if (event.key === 'Backspace' && !digits[index] && index > 0) {
                      event.preventDefault();
                      const next = [...digits];
                      next[index - 1] = '';
                      setDigits(next);
                      boxes.current[index - 1]?.focus({ preventScroll: true });
                    }
                    if (event.key === 'ArrowLeft' && index > 0) {
                      event.preventDefault();
                      boxes.current[index - 1]?.focus({ preventScroll: true });
                    }
                    if (event.key === 'ArrowRight' && index < EMAIL_CODE_LENGTH - 1) {
                      event.preventDefault();
                      boxes.current[index + 1]?.focus({ preventScroll: true });
                    }
                  }}
                  onPaste={(event) => {
                    const pasted = event.clipboardData
                      .getData('text')
                      .replace(/\D/g, '')
                      .slice(0, EMAIL_CODE_LENGTH);
                    if (!pasted) return;
                    event.preventDefault();
                    placeCode(pasted);
                  }}
                />
              </label>
            ))}
          </fieldset>

          <p className="ff-otp__note" data-stage-anim="note">
            {/* The reference's own sentence, verbatim — including the full stop
                inside the bold address, the lower-case `didn’t`, and its curly
                apostrophe. */}
            <span className="ff-otp__destination">{localTesting ? 'Testing with ' : 'Code sent to '}<strong>{address}.</strong></span>{' '}
            <span className="ff-otp__retry">didn&rsquo;t get a code?{' '}
            <button
              type="button"
              className="ff-otp__resend"
              data-counting={counting ? '1' : undefined}
              // The reference's `pointer-events:none` while counting. Disabled
              // rather than unclickable, so the state is announced and not just
              // unreachable.
              disabled={counting || resending || busy}
              onClick={() => void resend()}
            >
              {counting ? `resend again in ${resendIn}s` : 'resend'}
            </button>
            </span>
          </p>

          {/* Two states the reference does not model. Both sit under the note,
              in the note's own type, so nothing about the composition it does
              draw is changed by either being absent. */}
          {rejected || pilot?.error ? (
            <p className="ff-otp__alert" role="alert">
              {pilot?.error || EMAIL_CODE_REJECTION}
            </p>
          ) : null}
          {!rejected && !pilot?.error && (resent || localTesting) ? (
            <p className="ff-otp__alert is-quiet" role="status">
              {localTesting ? 'Use 000000 to continue testing.' : 'A new code is on its way.'}
            </p>
          ) : null}
          {already ? (
            <p className="ff-otp__alert is-quiet" role="status">
              This address is already confirmed. You can carry on.
            </p>
          ) : null}

          {/* Visually hidden until focused — see the header. */}
          <button
            type="button"
            className="ff-otp__confirm"
            disabled={busy || code.length !== EMAIL_CODE_LENGTH}
            onClick={() => void submit(code)}
          >
            Confirm your email
          </button>
        </div>
      </div>
    </div>
  );
}
