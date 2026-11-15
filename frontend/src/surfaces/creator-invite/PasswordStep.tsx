/**
 * The Creator's password: a copy of the founder invite's password screen
 * (`founder-flow/DraftPasswordStep.tsx`), drawn by the same stylesheet. There is
 * no Creator account until the claim, so the password is held in memory for the
 * walk (`holdPassword`) and written nowhere.
 */
import { useLayoutEffect, useRef, useState } from 'react';
import { useParams } from 'react-router';
import { stageRelayIn } from '../../components/anim.js';
import { InviteGate, KeyboardHost, useLeave } from './InviteChrome.js';
import { usePhoneLayout } from '../founder-flow/usePhoneLayout.js';
import { holdPassword, invitePath, useInvite, type Invite } from './invite.js';
import '../founder-flow/draft-password.css';

const requirements = [
  { label: '12 Characters', met: (value: string) => value.length >= 12 },
  { label: 'Uppercase letter', met: (value: string) => /[A-Z]/.test(value) },
  { label: 'Special Character', met: (value: string) => /[^A-Za-z0-9\s]/.test(value) },
  { label: 'Lowercase letter', met: (value: string) => /[a-z]/.test(value) },
];

export function PasswordStep() {
  const { token = '' } = useParams();
  const { invite, unavailable } = useInvite(token);
  return <InviteGate invite={invite} unavailable={unavailable} subject="your password step">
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
  const strong = requirements.every(requirement => requirement.met(password));
  const ready = strong && confirmation === password && !continuing;
  const mismatch = confirmTouched && confirmation.length > 0 && confirmation !== password;
  const confirmField = useRef<HTMLInputElement>(null);
  // Phones, while a password is being typed: the keyboard covers the bottom of
  // the screen, so the requirements move up under the title, as on the
  // founder's password screen.
  const phone = usePhoneLayout();
  const [typing, setTyping] = useState(false);
  const requirementsUp = phone && typing;
  useLayoutEffect(() => stageRelayIn(root.current, 1, ['art', 'content']), []);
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
        <div className="ff-draft-pw__placeholder" data-stage-anim="art" aria-hidden="true" />
        <section className="ff-draft-pw__content" data-kb-group data-stage-anim="content" data-strong={strong || undefined} aria-labelledby="ci-password-heading">
          <h1 id="ci-password-heading">Don’t lose your progress!</h1>
          {requirementsUp
            ? requirementList('ff-draft-pw__requirements--up')
            : <p className="ff-draft-pw__intro">Set a password to access your last save point and later on your dashboard</p>}
          <form
            onFocus={() => setTyping(true)}
            onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setTyping(false); }}
            onSubmit={event => {
            event.preventDefault();
            if (!ready) return;
            setContinuing(true);
            if (!invite.sample) holdPassword(password);
            setPassword('');
            setConfirmation('');
            leave(root.current, invitePath('match', invite.token));
          }}>
            <div className="ff-draft-pw__fields">
              <div className="ff-draft-pw__field">
                <div className="ff-draft-pw__label-row">
                  <label htmlFor="ci-new-password">New Password</label>
                  <button type="button" className="ff-draft-pw__show" aria-pressed={visible} onClick={() => setVisible(!visible)}>{visible ? 'Hide password' : 'Show password'}</button>
                </div>
                <input id="ci-new-password" type={visible ? 'text' : 'password'} autoComplete="new-password" autoCapitalize="none" spellCheck={false} enterKeyHint="next" aria-describedby={strong ? undefined : 'ci-password-requirements'} value={password} onChange={event => setPassword(event.target.value)}
                  onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); confirmField.current?.focus(); } }} />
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
            <div className="ff-draft-pw__completion">
              {strong ? <button className="ff-draft-pw__continue" type="submit" disabled={!ready}>{continuing ? 'Continuing…' : 'Continue'}</button> : requirementsUp ? null : requirementList()}
            </div>
          </form>
        </section>
      </div>
    </div>
    </KeyboardHost>
  );
}
