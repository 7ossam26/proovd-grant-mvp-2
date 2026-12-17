import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router';
import { founderFlowPath } from '@proovd/shared';
import { stageRelayIn } from '../../components/anim.js';
import { SurfaceLoading } from '../../features/public/states.js';
import { LinkUnavailable } from '../LinkUnavailable.js';
import { DraftRequestError, fetchClaim, saveDraftPassword } from '../draft/api.js';
import { FlowPage, flowDirection, useFlowNav } from './FlowPage.js';
import './draft-password.css';

const requirements = [
  { label: '12 Characters', met: (value: string) => value.length >= 12 },
  { label: 'Uppercase letter', met: (value: string) => /[A-Z]/.test(value) },
  { label: 'Special Character', met: (value: string) => /[^A-Za-z0-9\s]/.test(value) },
  { label: 'Lowercase letter', met: (value: string) => /[a-z]/.test(value) },
];

/** Credentials go only to the explicit password endpoint, never autosave/storage. */
export function DraftPasswordStep() {
  const { token = '' } = useParams();
  const [access, setAccess] = useState<'loading' | 'ready' | 'unavailable'>('loading');
  useEffect(() => {
    let cancelled = false;
    fetchClaim(token).then(() => { if (!cancelled) setAccess('ready'); })
      .catch(() => { if (!cancelled) setAccess('unavailable'); });
    return () => { cancelled = true; };
  }, [token]);
  if (access === 'unavailable') return <LinkUnavailable />;
  if (access === 'loading') return <SurfaceLoading subject="your password step" reference="Your invitation link" />;
  return <FlowPage pageId="draft-password" param={token}><PasswordFields /></FlowPage>;
}

export function PasswordFields({pilot}: {pilot?:{save:(password:string)=>Promise<void>;error:string;restart:()=>void}}) {
  const { leave, param } = useFlowNav();
  const root = useRef<HTMLDivElement>(null);
  const direction = useRef(flowDirection());
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [visible, setVisible] = useState(false);
  const [confirmTouched, setConfirmTouched] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [continuing, setContinuing] = useState(false);
  const [needsSignIn, setNeedsSignIn] = useState(false);
  const strong = requirements.every(requirement => requirement.met(password));
  const ready = strong && confirmation === password && !continuing;
  const mismatch = confirmTouched && confirmation.length > 0 && confirmation !== password;
  const confirmField = useRef<HTMLInputElement>(null);
  const stopArrival = useRef<() => void>(() => {});
  useLayoutEffect(() => {
    stopArrival.current = stageRelayIn(root.current, direction.current, ['art', 'head', 'body', 'hint']);
    return () => stopArrival.current();
  }, []);
  const requirementList = (className = '') => <ul className={`ff-draft-pw__requirements ${className}`.trim()} id="draft-password-requirements" aria-label="Password requirements">
    {requirements.map(requirement => <li key={requirement.label} data-met={requirement.met(password)}>
      <span className="ff-draft-pw__tick" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none"><path d="m6 12 4 5 8-10" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" /></svg></span>
      <span>{requirement.label}<span className="sr-only">{requirement.met(password) ? ' — met' : ' — not yet met'}</span></span>
    </li>)}
  </ul>;

  return (
    <div className="ff-draft-pw" ref={root}>
      <div className="ff-draft-pw__layout">
        {/* The picture beside the form: desktop only (draft-password.css). */}
        <div className="ff-draft-pw__placeholder" data-stage-anim="art" aria-hidden="true" />
        <section className="ff-draft-pw__content" data-kb-group data-kb-fit data-strong={strong || undefined} aria-labelledby="draft-password-heading">
          {/* The heading and the line under it arrive as one: on phones the line has a CSS fade of its own. */}
          <div data-stage-anim="head">
            <h1 id="draft-password-heading">Don’t lose your progress!</h1>
            <p className="ff-draft-pw__intro">Set a password to access your last save point and later on your dashboard</p>
          </div>
          <form
            onPointerDown={event => {
              const target = event.target;
              if (target instanceof HTMLInputElement && document.activeElement !== target
                && window.matchMedia('(max-width: 600px)').matches
                && root.current?.closest('[data-input-active="true"]')) {
                event.preventDefault();
                target.focus({ preventScroll: true });
              }
            }}
            onSubmit={async event => {
            event.preventDefault();
            if (!ready) return;
            setContinuing(true);
            setSubmitError(null);
            setNeedsSignIn(false);
            try {
              if (pilot) return await pilot.save(password);
              await saveDraftPassword(param, password);
              setPassword('');
              setConfirmation('');
              leave(founderFlowPath('positioning', param), 1);
            } catch (error) {
              const detail = error instanceof DraftRequestError ? error.detail : null;
              setNeedsSignIn(detail?.error === 'sign_in_required');
              setSubmitError(detail
                ? [detail.title, detail.whatHappened, detail.next].filter(Boolean).join(' ')
                : 'Your password could not be saved. Please try again.');
              setContinuing(false);
            }
          }}>
          <div className="ff-draft-pw__fields" data-stage-anim="body">
            <div className="ff-draft-pw__field">
              <div className="ff-draft-pw__label-row">
                <label htmlFor="draft-new-password">New Password</label>
              </div>
              {/* The eye inside the field shows or hides both fields, as the
                  text toggle above it used to. */}
              <div className="ff-draft-pw__input">
                {/* The keyboard's key says "next" and goes to the second field. */}
                <input id="draft-new-password" type={visible ? 'text' : 'password'} autoComplete="new-password" autoCapitalize="none" spellCheck={false} enterKeyHint="next" aria-describedby={strong ? undefined : 'draft-password-requirements'} value={password} onChange={event => setPassword(event.target.value)}
                  onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); confirmField.current?.focus({ preventScroll: true }); } }} />
                <button type="button" className="ff-draft-pw__show" aria-pressed={visible} aria-label={visible ? 'Hide password' : 'Show password'} onClick={() => setVisible(!visible)}>
                  {visible
                    ? <svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M3 3l18 18M10.6 10.6a2 2 0 0 0 2.8 2.8M9.4 5.2A9.8 9.8 0 0 1 12 4.9c5.2 0 8.8 4.6 9.8 7.1a11.7 11.7 0 0 1-2.9 4M6.3 6.6C4.3 8 2.9 10 2.2 12c1 2.5 4.6 7.1 9.8 7.1 1.8 0 3.4-.5 4.8-1.4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
                    : <svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M2.2 12C3.2 9.5 6.8 4.9 12 4.9s8.8 4.6 9.8 7.1c-1 2.5-4.6 7.1-9.8 7.1S3.2 14.5 2.2 12Z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" /><circle cx="12" cy="12" r="3" stroke="currentColor" strokeWidth="1.8" /></svg>}
                </button>
              </div>
            </div>
            <div className="ff-draft-pw__field">
              <div className="ff-draft-pw__label-row"><label htmlFor="draft-confirm-password">One more time</label></div>
              {/* "done" continues when the two match and the password is strong; otherwise it closes the keyboard. */}
              <input ref={confirmField} id="draft-confirm-password" type={visible ? 'text' : 'password'} autoComplete="new-password" autoCapitalize="none" spellCheck={false} enterKeyHint="done" value={confirmation} onChange={event => setConfirmation(event.target.value)} onBlur={() => setConfirmTouched(true)} aria-invalid={mismatch || undefined} aria-describedby={mismatch ? 'draft-password-mismatch' : undefined}
                onKeyDown={event => {
                  if (event.key !== 'Enter') return;
                  event.preventDefault();
                  if (ready) event.currentTarget.form?.requestSubmit();
                  else event.currentTarget.blur();
                }} />
              {mismatch && <p className="ff-draft-pw__error" id="draft-password-mismatch" role="alert">Those passwords do not match.</p>}
            </div>
          </div>
          <div className="ff-draft-pw__completion" data-stage-anim="hint">
          {strong ? <button className="ff-draft-pw__continue" type="submit" disabled={!ready}>{continuing ? 'Continuing…' : 'Continue'}</button> : requirementList()}
          </div>
          {(submitError || pilot?.error) && <p className="ff-draft-pw__error" role="alert">{submitError || pilot?.error}
            {pilot && <> <button type="button" onClick={pilot.restart}>Check verification</button></>}</p>}
          {needsSignIn && <p><Link to={`/signin?next=${encodeURIComponent(founderFlowPath('draft-password', param))}`}>Sign in</Link> · <Link to="/reset-password">Reset your password</Link></p>}
          </form>
        </section>
      </div>
    </div>
  );
}
