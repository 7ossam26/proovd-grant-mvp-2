/** Email confirmation: the supplied desktop composition, reflowed for touch screens. */
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Navigate, useParams } from 'react-router';
import { founderFlowPath } from '@proovd/shared';
import { Measure, Section, StatePanel } from '../../components/index.js';
import { stageRelayIn } from '../../components/anim.js';
import { describeSaveState } from '../../lib/autosave.js';
import { useAutosave } from '../../lib/useAutosave.js';
import { LinkUnavailable } from '../LinkUnavailable.js';
import { fetchClaim, saveClaim, requestEmailCode, type ClaimPatch, type ClaimView } from '../draft/api.js';
import { FlowPage, flowDirection, useFlowNav } from './FlowPage.js';
import { canSkipEmailForLocalTesting } from './localEmailTesting.js';
import './email-verification.css';

const RELAY = ['head', 'field', 'cta'] as const;

// Measure desktop addresses in the real font, including its letter spacing.
function textWidth(
  text: string,
  family: string,
  weight: string,
  sizePx: number,
  trackingPx: number,
): number {
  const probe = document.createElement('span');
  probe.textContent = text;
  probe.style.cssText =
    'position:fixed;left:-9999px;top:0;visibility:hidden;white-space:pre;padding:0;margin:0;border:0;';
  probe.style.fontFamily = family;
  probe.style.fontWeight = weight;
  probe.style.fontSize = sizePx + 'px';
  probe.style.letterSpacing = trackingPx + 'px';
  document.body.appendChild(probe);
  const width = probe.getBoundingClientRect().width;
  probe.remove();
  return width;
}

function looksLikeAddress(value: string): boolean {
  return /.+@.+\..+/.test(value.trim());
}

export function EmailStep() {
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
        // Every failure, one surface. Branching here would reintroduce the
        // enumeration oracle the server carefully avoids (§5.5).
        if (!cancelled) setUnavailable(true);
      });
    return () => {
      cancelled = true;
    };
  }, [token]);

  if (unavailable) return <LinkUnavailable />;

  if (!loaded) {
    return (
      <Section>
        <Measure>
          <StatePanel
            state="Opening your details"
            whatHappened="We're finding the address on your invitation. Nothing has been sent."
            next="Your email address appears in a moment."
            owner="Proovd"
            nextUpdate="Within a few seconds"
            action="No action needed"
            reference="Your invitation link"
          />
        </Measure>
      </Section>
    );
  }
  if (loaded.founderSessionAuthorized) {
    return <Navigate to={founderFlowPath(loaded.passwordPrepared === false ? 'draft-password' : 'positioning', token)} replace />;
  }

  return (
    <FlowPage pageId="email" param={token}>
      <VerifyScreen token={token} loaded={loaded} />
    </FlowPage>
  );
}

/**
 * The screen keeps its existing GSAP relay while CSS owns the responsive layout.
 *
 * `relayIn` still runs on this page from `FlowPage` and still finds nothing to
 * do: every marker here is `data-stage-anim`, not `data-anim`. That is the
 * whole mechanism — there is no flag to set and no branch in `FlowPage` to keep
 * in step.
 */
export function VerifyScreen({ token, loaded, pilot }: { token: string; loaded?: ClaimView; pilot?: {email:string;error:string;send:(email:string)=>Promise<void>} }) {
  const { leave } = useFlowNav();
  const root = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLInputElement>(null);
  const stopArrival = useRef<() => void>(() => {});

  // Read once, during the first render: `FlowPage` resets the module value in
  // its own layout effect, and a later re-render would read the reset.
  const direction = useRef<1 | -1 | null>(null);
  if (direction.current === null) direction.current = flowDirection();

  const [address, setAddress] = useState(pilot?.email ?? loaded?.profile.fields.email.value ?? '');
  // Phones: while the address is being edited, keyboardLift.ts (FlowPage)
  // seats the group (`data-kb-group`) just above the keyboard.
  const [focused, setFocused] = useState(false);
  const [busy, setBusy] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const localTesting = !pilot && (loaded?.localEmailTesting === true || canSkipEmailForLocalTesting({
    dev: import.meta.env.DEV,
    mode: import.meta.env.MODE,
    hostname: window.location.hostname,
  }));

  const autosave = useAutosave<ClaimPatch>(
    useCallback((patch: ClaimPatch) => saveClaim(token, patch), [token]),
  );

  useLayoutEffect(() => {
    stopArrival.current = stageRelayIn(root.current, direction.current ?? 1, RELAY);
    return () => stopArrival.current();
  }, []);

  // Desktop keeps a single-line address. Mobile shows the full address wrapped
  // until editing, when the native email input takes over without shrinking it.
  useLayoutEffect(() => {
    const input = field.current;
    if (!input) return;
    let cancelled = false;
    const fit = () => {
      if (cancelled) return;
      input.style.fontSize = '';
      if (window.innerWidth <= 600) return;
      const style = getComputedStyle(input);
      const base = Number.parseFloat(style.fontSize);
      const available = input.clientWidth - 4;
      if (!Number.isFinite(base) || available <= 0 || !input.value) return;
      const needed = textWidth(input.value, style.fontFamily, style.fontWeight,
        base, Number.parseFloat(style.letterSpacing) || 0);
      if (needed > available) input.style.fontSize = Math.max(24, Math.floor(base * available / needed)) + 'px';
    };
    const observer = new ResizeObserver(fit);
    observer.observe(input);
    window.addEventListener('resize', fit);
    fit();
    void document.fonts?.ready.then(fit);
    return () => {
      cancelled = true;
      observer.disconnect();
      window.removeEventListener('resize', fit);
    };
  }, [address]);

  const status = describeSaveState(autosave.state);
  const valid = looksLikeAddress(address);

  function change(next: string) {
    setAddress(next);
    setSendError(null);
    if (!pilot) autosave.queue({ email: next });
  }

  async function send() {
    if (!valid || busy) return;
    setBusy(true);
    setSendError(null);
    try {
      // The address has to be stored before the code is minted — the code's
      // hash binds it, so a code sent against a half-saved address would not
      // verify against the saved one.
      if (pilot) return await pilot.send(address);
      await autosave.flush();
      // Local walkthroughs use 000000 on the next screen without sending mail.
      if (!localTesting) await requestEmailCode(token);
      leave(founderFlowPath('code', token), 1);
    } catch {
      setSendError(localTesting
        ? 'We could not save your email. Please try again.'
        : 'We could not send your code. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="ff-verify" ref={root} data-editing={focused}>
      <div className="ff-verify__stage">
        <div className="ff-verify__col" data-kb-group>
          <h1 className="ff-verify__head" data-stage-anim="head">
            To save your progress verify your email:
          </h1>

          <div className="ff-verify__field" data-stage-anim="field">
            <div className="ff-verify__address" data-editing={focused}>
              <span className="ff-verify__display" aria-hidden="true">
                {address.includes('@') ? <>{address.slice(0, address.indexOf('@') + 1)}<wbr />{address.slice(address.indexOf('@') + 1)}</> : address || 'Your email address'}
              </span>
              <input
                ref={field}
                className="ff-verify__input"
                type="email"
                inputMode="email"
                autoComplete="email"
                autoCapitalize="none"
                autoCorrect="off"
                enterKeyHint="done"
                spellCheck={false}
                aria-label="Your email address"
                value={address}
                data-focus={focused ? 'on' : undefined}
                onChange={(event) => change(event.target.value)}
                onFocus={() => { stopArrival.current(); setFocused(true); }}
                onBlur={() => setFocused(false)}
                onKeyDown={(event) => {
                  // Enter advances only where the page's single control is a
                  // one-line input, and this is that case. The reference binds
                  // no key at all; this costs the composition nothing and is the
                  // one thing a keyboard user would otherwise have to hunt for.
                  if (event.key === 'Enter') {
                    event.preventDefault();
                    void send();
                  }
                }}
              />
            </div>
            <button
              type="button"
              className="ff-verify__pencil"
              aria-label="Edit email address"
              onClick={() => field.current?.focus({ preventScroll: true })}
            >
              <svg viewBox="0 0 24 24" aria-hidden="true" fill="currentColor">
                <path d="M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25Zm17.71-10.2a1 1 0 0 0 0-1.41l-2.34-2.34a1 1 0 0 0-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83Z" />
              </svg>
            </button>
          </div>

          <div className="ff-verify__actions" data-stage-anim="cta">
            <button
              type="button"
              className="ff-verify__cta"
              aria-busy={busy}
              disabled={!valid || busy}
              onPointerDown={(event) => {
                // Keep the keyboard layout stable until this tap is handled.
                if (focused) event.preventDefault();
              }}
              onClick={() => void send()}
            >
              {busy ? (localTesting ? 'Continuing...' : 'Sending code...') : 'Confirm email'}
            </button>
            {pilot && <a className="pilot-privacy" href="/api/pilot/privacy" target="_blank" rel="noreferrer noopener">Privacy Notice</a>}
            {sendError || pilot?.error ? <p className="ff-verify__error" role="alert">{sendError || pilot?.error}</p> : null}

            {/* Failed saves remain visible and announced. */}
            <p
              className="ff-verify__status"
              role="status"
              aria-live="polite"
              data-state={autosave.state.status}
            >
              {pilot ? null : status}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
