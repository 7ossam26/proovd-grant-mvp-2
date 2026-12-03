/**
 * `/support` — Spec §27.1, §27.8, §26.7. Founder Dashboard Session B (B5).
 *
 * ── This route did not exist, and everything pointed at it ──────────────────
 * `support` was declared INSIDE the `admin` route group, so the only address it
 * ever had was `/admin/support`. Meanwhile `/support` is the `getHelp` target
 * in every Founder Flow step, in the global `ErrorBoundary`, in §20's Act
 * ranks, and in the 404 body `founder-home.ts` returns. §27.1's sixth question
 * — "how do I get help without losing context" — was answered product-wide
 * with a link to nothing.
 *
 * ── Public, and that is forced rather than chosen ───────────────────────────
 * The Founder Flow's stage-1 and stage-2 pages are behind a DRAFT TOKEN, not a
 * session (§10's claim is what creates the account), and `ErrorBoundary` wraps
 * the whole tree including routes nobody is signed in for. A `/support` behind
 * `RequireRole` would send exactly the people whose page just broke to a sign-in
 * form. So it renders inside `PublicLayout` like the rest of the site.
 *
 * ── What it does NOT do, and why ────────────────────────────────────────────
 * There is no form. §26.7's case machinery — the `PVD-…` reference, the owner,
 * §27.8's business-day deadline stored beside its calendar version — is reached
 * today by an Admin (`/admin/support`) and by a Backer holding a magic link
 * (`POST /api/link/:token/support`). There is no Founder or Creator intake
 * route on the server. Rendering an intake form over an endpoint that does not
 * exist would be the §1.4 failure this page was written to fix, one layer down;
 * building the endpoint is §26.7's work and not a chrome session's.
 *
 * What ships is the commitment that IS published: §27.8's response promise,
 * word for word from the constant the site footer renders, so the promise a
 * person reads here is the same promise the case machinery is measured against.
 *
 * ── Drawn as the 404 page is (2026-11-30) ───────────────────────────────────
 * The owner: "I want the help page to look like the 404 page". It is the
 * exception screens' own shell (`StateScreen`): the logo to go home, one
 * flocked sticker (the open envelope, from the same set as the 404's
 * television), one line, and one green button, which opens an email to
 * support. A reference a page sent along (`/support?reference=…`) goes into
 * that email's subject, so nobody has to copy it. Like the 404 page it sits
 * outside the site's header and footer, and it has no Help link of its own.
 *
 * ── Where they write it (2026-11-30) ────────────────────────────────────────
 * The owner: "add a text box for the help one make it behave like founder
 * invite inputs at the beginning just no mic". The box is the founder flow's
 * first answer box (`positioning.css`): grey edge, dark green while typing,
 * and the button grey until something is written. On a phone, tapping it opens
 * the flow's own full-screen notes sheet (`MobileAnswerEditor`), with no
 * microphone. The button opens their email app with what they wrote as the
 * message, so it reaches a person from their own address.
 */

import { useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useSearchParams } from 'react-router';
import { StateScreen } from '../../components/StateScreen.js';
import { MobileAnswerEditor } from '../../surfaces/founder-flow/MobileAnswerEditor.js';
import { usePhoneLayout } from '../../surfaces/founder-flow/usePhoneLayout.js';
import '../../surfaces/founder-flow/problem-review.css';
import { SERVICE_SLA_BLOCK, SUPPORT_EMAIL } from './site.js';

/** §27.8's published response promise, word for word: the footer renders the same constant. */
const RESPONSE_LINE = SERVICE_SLA_BLOCK[2];
/** Long enough for what happened, short enough for every mail app's address bar. */
const MESSAGE_MAX = 1500;

/** A reference the page that sent them here passed along, as written, when it looks like one. */
const referenceOf = (raw: string | null): string | null => {
  const written = raw?.trim() ?? '';
  return /^[\w.:#/-]{1,80}$/.test(written) ? written : null;
};

export function SupportPage() {
  const [params] = useSearchParams();
  const reference = referenceOf(params.get('reference'));
  const subject = reference ? `Help with ${reference}` : 'Help with Proovd';
  const [message, setMessage] = useState('');
  const phone = usePhoneLayout();
  const panel = useRef<HTMLDivElement>(null);
  const [notes, setNotes] = useState<{ origin: DOMRect; page: HTMLElement } | null>(null);
  const openNotes = () => {
    const page = panel.current?.closest<HTMLElement>('.state-screen');
    if (panel.current && page) setNotes({ origin: panel.current.getBoundingClientRect(), page });
  };
  const written = message.trim();
  const body = written + (reference ? `\n\nReference: ${reference}` : '');
  const mailto = `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;

  return (
    <StateScreen
      help={false}
      artwork={{ src: '/assets/envelope.webp', alt: 'A hand-drawn envelope with a letter in it' }}
      title={<>Need a hand&hellip;</>}
      description={<>Tell us what happened and a person will write back</>}
    >
      <div className="help-ask">
        <div className="help-ask__panel" ref={panel} data-prob-part="panel">
          <textarea
            className="help-ask__field"
            aria-label="What happened"
            placeholder={'What happened, and what were you trying to do?'}
            maxLength={MESSAGE_MAX}
            readOnly={phone}
            value={message}
            onPointerDown={(event) => { if (phone) { event.preventDefault(); openNotes(); } }}
            onFocus={() => { if (phone) openNotes(); }}
            onChange={(event) => setMessage(event.target.value)}
          />
        </div>
        {/* Grey until something is written, as the flow's Next is; then it opens their email with it. */}
        {written ? (
          <a className="state-screen__action help-ask__send" href={mailto}>
            Send to support
          </a>
        ) : (
          <button type="button" className="state-screen__action help-ask__send" disabled>
            Send to support
          </button>
        )}
      </div>
      <div className="state-screen__note">
        <p>{RESPONSE_LINE}</p>
      </div>
      {/* Drawn on the page itself: the sheet makes the screen under it inert while it is open. */}
      {notes && createPortal(
        <MobileAnswerEditor
          value={message}
          label="What happened"
          placeholder="What happened, and what were you trying to do?"
          review={notes.page}
          origin={notes.origin}
          message={null}
          onChange={(value) => setMessage(value.slice(0, MESSAGE_MAX))}
          onDone={() => setNotes(null)}
        />,
        document.body,
      )}
    </StateScreen>
  );
}
