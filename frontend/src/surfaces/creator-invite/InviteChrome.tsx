import { useCallback, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Navigate, useNavigate } from 'react-router';
import { motionLive, pageExit } from '../../components/anim.js';
import { StateScreen } from '../../components/index.js';
import { SurfaceLoading, supportMailto } from '../../features/public/states.js';
import { LinkUnavailable } from '../LinkUnavailable.js';
import { keyboardLift } from '../founder-flow/keyboardLift.js';
import { TourLayer } from '../tour/TourLayer.js';
import { CREATOR_TOUR, creatorPracticePath } from '../tour/tours.js';
import { ACCOUNT_TOKEN, ensureCreatorPractice, invitePath, type Invite, type InviteGateState } from './invite.js';
import './creator-invite.css';

type Gsap = {
  context: (fn: () => void, scope?: Element) => { revert: () => void };
  timeline: (vars?: Record<string, unknown>) => GsapTimeline;
  set: (targets: unknown, vars: Record<string, unknown>) => void;
  fromTo: (targets: unknown, from: Record<string, unknown>, to: Record<string, unknown>) => unknown;
  to: (targets: unknown, vars: Record<string, unknown>) => unknown;
};
export type GsapTimeline = {
  to: (targets: unknown, vars: Record<string, unknown>, at?: number | string) => GsapTimeline;
  fromTo: (targets: unknown, from: Record<string, unknown>, to: Record<string, unknown>, at?: number | string) => GsapTimeline;
  set: (targets: unknown, vars: Record<string, unknown>, at?: number | string) => GsapTimeline;
  call: (fn: () => void, params?: unknown[], at?: number | string) => GsapTimeline;
  add: (child: unknown, at?: number | string) => GsapTimeline;
  addLabel: (label: string, at?: number | string) => GsapTimeline;
  seek: (at: number | string) => GsapTimeline;
  kill: () => void;
};

/** GSAP when motion is on; null for reduced motion or a page without the runtime. */
export const inviteGsap = (): Gsap | null => (motionLive() ? (window as unknown as { gsap?: Gsap }).gsap ?? null : null);

/** Fade the page's stage, then go: the flow's one way forward. `state` goes with it, for where to open there. */
export function useLeave() {
  const navigate = useNavigate();
  return useCallback((stage: HTMLElement | null, to: string, state?: unknown) => {
    pageExit(stage, () => { void navigate(to, state === undefined ? undefined : { state }); });
  }, [navigate]);
}

/**
 * Phones: the founder flow's keyboard behaviour for the screens copied from it
 * (email, code, password). While a field is in use the page's `[data-kb-group]`
 * sits just above the keyboard (keyboardLift.ts); the shared stylesheets key
 * that state on `.ff[data-input-active]`, which is why the host carries `.ff`.
 */
export function KeyboardHost({ children }: { children: ReactNode }) {
  const host = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => keyboardLift(host.current), []);
  return <div className="ff ci-ff" ref={host}>{children}</div>;
}

/** The wordmark and HELP; on a founder's pitch a back button takes the wordmark's place. */
export function InviteHeader({ back }: { back?: { label: string; onBack: () => void } } = {}) {
  return <header className="ci-head">
    {back
      ? <button type="button" className="ci-head__back" aria-label={back.label} onClick={back.onBack}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 12H4m7-7-7 7 7 7" /></svg>
        </button>
      : <img src="/assets/proovd-logo.svg" alt="Proovd" />}
    <a className="ci-head__help" href={supportMailto('Help with my Proovd creator invitation')}>HELP</a>
  </header>;
}

/**
 * The states every screen has before its own: still reading, a link that
 * doesn't open, and somewhere else to be. The screens before the account
 * (`stage="before-account"`) send a signed-in account on to its homepage; the
 * ones after it send an invitation that has no account yet to the password
 * step, which makes it (2026-11-16). A practice run is the homepage's alone:
 * it has no screens from before the account, and every screen it does have
 * wears the run.
 */
export function InviteGate({ invite, unavailable, redirect, problem, stage, subject, children }: InviteGateState & {
  stage: 'before-account' | 'after-account';
  subject: string;
  children: (invite: Invite) => ReactNode;
}) {
  if (redirect) return <Navigate to={redirect} replace />;
  if (problem) return <StateScreen title={problem.title} description={problem.description} action={{ href: '/support', label: 'Get help' }} helpHref="/support" />;
  if (unavailable) return <LinkUnavailable />;
  if (!invite) return <SurfaceLoading subject={subject} reference="Your invitation link" />;
  if (invite.practice) {
    if (stage === 'before-account') return <Navigate to={creatorPracticePath()} replace />;
    return <PracticeRun practice={invite.practice}>{() => children(invite)}</PracticeRun>;
  }
  if (stage === 'before-account' && invite.account) return <Navigate to={`/creator-invitation/${ACCOUNT_TOKEN}/home`} replace />;
  if (stage === 'after-account' && !invite.sample && !invite.account) return <Navigate to={invitePath('password', invite.token)} replace />;
  return <>{children(invite)}</>;
}

/**
 * A screen of the homepage's practice run (2026-11-16): the screen itself, on
 * sample data, with the run's bar and its one hint over it (`surfaces/tour`).
 * Skipping or finishing goes to the homepage the run was started from.
 */
function PracticeRun({ practice, children }: { practice: NonNullable<Invite['practice']>; children: () => ReactNode }) {
  const navigate = useNavigate();
  const [ready, setReady] = useState(false);
  // Before the screen mounts and reads what a run has kept: one opened cold starts clean.
  useLayoutEffect(() => {
    ensureCreatorPractice();
    setReady(true);
  }, []);
  if (!ready) return null;
  return <>
    {children()}
    <TourLayer plan={CREATOR_TOUR} who={practice.who} onLeave={() => void navigate(practice.home, { replace: true })} />
  </>;
}

/** A creator's photo, or their initial on a tile when there is none on file. */
export function CreatorPhoto({ invite, className }: { invite: Invite; className?: string }) {
  const { photo, firstName, handle } = invite.profile;
  const initial = (firstName || handle.replace(/^@/, '') || '?').slice(0, 1).toUpperCase();
  return <span className={`ci-photo${className ? ` ${className}` : ''}`}>
    {photo ? <img src={photo} alt="" /> : <span className="ci-photo__initial" aria-hidden="true">{initial}</span>}
  </span>;
}

/** The platform's mark, beside its name. */
/** The blue calendar sticker beside Schedule Meeting: on a founder's application, and on a campaign's own page. */
export function CalendarMark({ className }: { className: string }) {
  return <img className={className} src="/assets/creator-invite/calendar.webp" alt="" />;
}

export function PlatformIcon({ platform }: { platform: string | null }) {
  if (platform === 'youtube') return <svg className="ci-icon" viewBox="0 0 28 20" aria-hidden="true"><rect width="28" height="20" rx="5" fill="#ff0000" /><path d="M11 5.6v8.8l7.6-4.4z" fill="#fff" /></svg>;
  if (platform === 'tiktok') return <svg className="ci-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M16.6 3c.4 2.2 1.8 3.7 4 4v3.1a7.3 7.3 0 0 1-4-1.2v6.3A6.1 6.1 0 1 1 10.5 9v3.2a3 3 0 1 0 2.9 3V3h3.2Z" fill="#111" /></svg>;
  if (platform === 'x') return <svg className="ci-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M17.8 3h3.1l-6.8 7.8L22 21h-6.2l-4.9-6.4L5.3 21H2.2l7.3-8.3L2 3h6.4l4.4 5.8zm-1.1 16.2h1.7L7.4 4.7H5.6z" fill="#111" /></svg>;
  if (platform === 'instagram') return <svg className="ci-icon" viewBox="0 0 24 24" aria-hidden="true"><defs><linearGradient id="ci-ig" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stopColor="#f9b13a" /><stop offset=".5" stopColor="#e1306c" /><stop offset="1" stopColor="#7b3fe4" /></linearGradient></defs><rect x="2" y="2" width="20" height="20" rx="6" fill="url(#ci-ig)" /><circle cx="12" cy="12" r="4.3" fill="none" stroke="#fff" strokeWidth="2" /><circle cx="17.4" cy="6.6" r="1.3" fill="#fff" /></svg>;
  // A podcast is Spotify's mark on the affiliate's side (2026-11-29, the owner), as the Founder's side already draws it (ChannelLogo).
  if (platform === 'podcast') return <img className="ci-icon" src="/assets/social-spotify.svg" alt="" />;
  // A channel with no logo of its own shows no mark at all (owner, 2026-11-29: no stand-in check mark).
  return null;
}
