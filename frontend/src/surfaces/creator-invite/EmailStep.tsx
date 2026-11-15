/**
 * The Creator's email: a copy of the founder invite's email screen
 * (`founder-flow/EmailStep.tsx`), drawn by the same stylesheet, saving to the
 * Creator's invitation instead of a founder draft.
 */
import { useLayoutEffect, useRef, useState, useEffect } from 'react';
import { useParams } from 'react-router';
import { stageRelayIn } from '../../components/anim.js';
import { InviteGate, KeyboardHost, useLeave } from './InviteChrome.js';
import { invitePath, useInvite, type Invite } from './invite.js';
import '../founder-flow/email-verification.css';

const RELAY = ['head', 'field', 'cta'] as const;

// Measure desktop addresses in the real font, including its letter spacing.
function textWidth(text: string, family: string, weight: string, sizePx: number, trackingPx: number): number {
  const probe = document.createElement('span');
  probe.textContent = text;
  probe.style.cssText = 'position:fixed;left:-9999px;top:0;visibility:hidden;white-space:pre;padding:0;margin:0;border:0;';
  probe.style.fontFamily = family;
  probe.style.fontWeight = weight;
  probe.style.fontSize = sizePx + 'px';
  probe.style.letterSpacing = trackingPx + 'px';
  document.body.appendChild(probe);
  const width = probe.getBoundingClientRect().width;
  probe.remove();
  return width;
}

const looksLikeAddress = (value: string) => /.+@.+\..+/.test(value.trim());

export function EmailStep() {
  const { token = '' } = useParams();
  const { invite, unavailable } = useInvite(token);
  return <InviteGate invite={invite} unavailable={unavailable} subject="your email address">
    {ready => <VerifyScreen invite={ready} />}
  </InviteGate>;
}

function VerifyScreen({ invite }: { invite: Invite }) {
  const leave = useLeave();
  const root = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLInputElement>(null);
  const [address, setAddress] = useState(invite.profile.email);
  const [focused, setFocused] = useState(false);
  const [busy, setBusy] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);

  useLayoutEffect(() => stageRelayIn(root.current, 1, RELAY), []);

  // Desktop keeps a single-line address; mobile shows it wrapped until editing.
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
      const needed = textWidth(input.value, style.fontFamily, style.fontWeight, base, Number.parseFloat(style.letterSpacing) || 0);
      if (needed > available) input.style.fontSize = Math.max(24, Math.floor(base * available / needed)) + 'px';
    };
    const observer = new ResizeObserver(fit);
    observer.observe(input);
    window.addEventListener('resize', fit);
    fit();
    void document.fonts?.ready.then(fit);
    return () => { cancelled = true; observer.disconnect(); window.removeEventListener('resize', fit); };
  }, [address]);

  // Use the visible phone viewport so the keyboard cannot cover the action.
  useEffect(() => {
    const viewport = window.visualViewport;
    const resize = () => {
      if (window.innerWidth <= 600 && focused && viewport) root.current?.style.setProperty('--verify-viewport-height', viewport.height + 'px');
      else root.current?.style.removeProperty('--verify-viewport-height');
    };
    resize();
    viewport?.addEventListener('resize', resize);
    window.addEventListener('resize', resize);
    return () => { viewport?.removeEventListener('resize', resize); window.removeEventListener('resize', resize); };
  }, [focused]);

  const valid = looksLikeAddress(address);

  async function send() {
    if (!valid || busy) return;
    setBusy(true);
    setSendError(null);
    try {
      // The address is stored before a code goes to it.
      if (address.trim() !== invite.profile.email) await invite.save({ email: address.trim() });
      await invite.sendCode();
      leave(root.current, invitePath('code', invite.token));
    } catch (error) {
      setSendError(error instanceof Error && /not switched on/.test(error.message)
        ? error.message
        : 'We could not send your code. Please try again.');
      setBusy(false);
    }
  }

  return (
    <KeyboardHost>
    <div className="ff-verify" ref={root} data-editing={focused}>
      <div className="ff-verify__stage">
        <div className="ff-verify__col" data-kb-group>
          <h1 className="ff-verify__head" data-stage-anim="head">To save your progress verify your email:</h1>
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
                onChange={event => { setAddress(event.target.value); setSendError(null); }}
                onFocus={() => setFocused(true)}
                onBlur={() => setFocused(false)}
                onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); void send(); } }}
              />
            </div>
            <button type="button" className="ff-verify__pencil" aria-label="Edit email address" onClick={() => field.current?.focus()}>
              <svg viewBox="0 0 24 24" aria-hidden="true" fill="currentColor"><path d="M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25Zm17.71-10.2a1 1 0 0 0 0-1.41l-2.34-2.34a1 1 0 0 0-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83Z" /></svg>
            </button>
          </div>
          <div className="ff-verify__actions" data-stage-anim="cta">
            <button
              type="button"
              className="ff-verify__cta"
              aria-busy={busy}
              disabled={!valid || busy}
              onPointerDown={event => { if (focused) event.preventDefault(); }}
              onClick={() => void send()}
            >
              {busy ? (invite.testCode ? 'Continuing...' : 'Sending code...') : 'Confirm email'}
            </button>
            {sendError ? <p className="ff-verify__error" role="alert">{sendError}</p> : null}
          </div>
        </div>
      </div>
    </div>
    </KeyboardHost>
  );
}
