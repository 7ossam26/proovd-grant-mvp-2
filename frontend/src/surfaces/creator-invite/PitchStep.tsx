import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Navigate, useParams } from 'react-router';
import { InviteGate, InviteHeader, inviteGsap, useLeave } from './InviteChrome.js';
import { homePath } from './creator-home-data.js';
import { invitePath, useInvite, type Invite } from './invite.js';
import { EFFORT_FILL, pitchesFor, progressAt, stagesOf, type Pitch, type PitchStage } from './pitches.js';
import './pitch.css';

/**
 * A founder's pitch, one beat at a time: who it's from, the problem, what the
 * product does, the Creator's piece of the cake, the head start the founder's
 * assets give them, and where the scripts live. A click (or Enter, Space, →)
 * moves on; ← goes back a beat. The bar along the bottom fills as it goes, and
 * the last beat hands over to the whole application.
 */

const HINTS: Partial<Record<PitchStage, readonly [click: string, tap: string]>> = {
  intro: ['Click anywhere to start', 'Tap anywhere to start'],
  problem: ['Click anywhere to continue', 'Tap anywhere to continue'],
  solution: ['Click anywhere to continue', 'Tap anywhere to continue'],
  cake: ['Click anywhere to continue', 'Tap anywhere to continue'],
  headstart: ['one last click...', 'one last tap...'],
};
/** A finger, not a mouse: the hints say "tap". */
const touchScreen = () => typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse), (max-width: 600px)').matches === true;
/** How long the heads-up stays before the application opens by itself. */
const HEADS_UP_HOLD = 3600;

export function PitchStep() {
  const { token = '', n = '1' } = useParams();
  const gate = useInvite(token);
  return <InviteGate {...gate} stage="after-account" subject="the founder’s pitch">
    {ready => <PitchSequence key={n} invite={ready} index={Math.max(0, Number(n) - 1)} />}
  </InviteGate>;
}

function PitchSequence({ invite, index }: { invite: Invite; index: number }) {
  const leave = useLeave();
  const pitches = pitchesFor(invite);
  const pitch = pitches[index];
  const root = useRef<HTMLElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState(0);
  const moving = useRef(false);
  const stages = pitch ? stagesOf(pitch) : [];
  const stage = stages[at] ?? 'intro';
  const last = at === stages.length - 1;

  const openApplication = useCallback(() => {
    if (moving.current) return;
    moving.current = true;
    leave(root.current, invitePath('application', invite.token, index + 1));
  }, [index, invite.token, leave]);

  const backToPitches = () => {
    if (moving.current) return;
    moving.current = true;
    leave(root.current, homePath(invite.token, 'pitches'));
  };

  /** On a beat (or back one): the current beat lifts away, then the next settles in. */
  const go = useCallback((step: 1 | -1) => {
    if (moving.current) return;
    const target = at + step;
    if (target < 0) return;
    if (target >= stages.length) { openApplication(); return; }
    const gsap = inviteGsap();
    const parts = stageRef.current?.querySelectorAll('[data-pitch-in]');
    if (!gsap || !parts?.length) { setAt(target); return; }
    moving.current = true;
    gsap.to(parts, {
      y: -26 * step, autoAlpha: 0, duration: 0.3, ease: 'power2.in', stagger: 0.03,
      onComplete: () => { moving.current = false; setAt(target); },
    });
  }, [at, openApplication, stages.length]);

  // Each beat's own entrance.
  useLayoutEffect(() => {
    const host = stageRef.current;
    const gsap = inviteGsap();
    if (!host || !gsap) return;
    const ctx = gsap.context(() => {
      gsap.fromTo(host.querySelectorAll('[data-pitch-in]'), { y: 30, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 0.7, ease: 'power3.out', stagger: 0.09, clearProps: 'transform,opacity,visibility' });
      const pop = host.querySelectorAll('[data-pitch-pop]');
      if (pop.length) gsap.fromTo(pop, { scale: 0.4, rotate: -16, autoAlpha: 0 }, { scale: 1, rotate: 0, autoAlpha: 1, duration: 0.8, ease: 'back.out(2.2)', delay: 0.3, clearProps: 'transform,opacity,visibility' });
      const card = host.querySelector('[data-pitch-card]');
      if (card) gsap.fromTo(card, { scale: 0.94 }, { scale: 1, duration: 0.8, ease: 'power3.out', clearProps: 'transform' });
      const underline = host.querySelector('[data-pitch-underline]');
      if (underline) gsap.fromTo(underline, { clipPath: 'inset(0 100% 0 0)' }, { clipPath: 'inset(0 0% 0 0)', duration: 0.9, ease: 'power2.inOut', delay: 0.55 });
      const fill = host.querySelector('[data-pitch-fill]');
      if (fill) gsap.fromTo(fill, { scaleX: 0 }, { scaleX: 1, duration: 1.1, ease: 'power3.out', delay: 0.35 });
      const count = host.querySelector<HTMLElement>('[data-pitch-count]');
      if (count) {
        const final = Number(count.dataset.pitchCount);
        const tally = { value: 0 };
        count.textContent = '0%';
        gsap.to(tally, { value: final, duration: 1.2, ease: 'power2.out', delay: 0.25, onUpdate: () => { count.textContent = `${Math.round(tally.value)}%`; } });
      }
    }, host);
    return () => ctx.revert();
  }, [stage]);

  // The heads-up opens the application by itself.
  useEffect(() => {
    if (stage !== 'headsup') return;
    const timer = window.setTimeout(openApplication, HEADS_UP_HOLD);
    return () => window.clearTimeout(timer);
  }, [stage, openApplication]);

  // Past the last pitch, back to the first; with none at all, the homepage says why.
  if (!pitch) return <Navigate to={pitches.length ? invitePath('pitch', invite.token, 1) : homePath(invite.token)} replace />;

  const hint = HINTS[stage]?.[touchScreen() ? 1 : 0];
  return <main
    className="ci-page ci-pitch"
    ref={root}
    data-stage={stage}
    onClick={event => { if (!(event.target as HTMLElement).closest('a, button')) go(1); }}
    onKeyDown={event => {
      // A button or link answers its own keys: Enter on the back button goes back.
      if ((event.target as HTMLElement).closest('a, button')) return;
      if (event.key === 'Enter' || event.key === ' ' || event.key === 'ArrowRight') { event.preventDefault(); go(1); }
      if (event.key === 'ArrowLeft') { event.preventDefault(); go(-1); }
    }}
    tabIndex={-1}
  >
    <InviteHeader back={{ label: 'Back to your pitches', onBack: backToPitches }} />
    <div className="ci-pitch__frame">
      <div className="ci-pitch__stage" ref={stageRef} key={stage} data-page-stage>
        <Beat stage={stage} pitch={pitch} index={index} count={pitches.length} />
      </div>
      {hint && <p className="ci-pitch__hint" aria-hidden="true">{hint}</p>}
    </div>
    <button type="button" className="ci-pitch__next" onClick={() => go(1)}>
      {last ? 'Open the founder’s application' : `Show the next part of ${pitch.product}’s pitch`}
    </button>
    <div className="ci-pitch__bar" role="progressbar" aria-label={`${pitch.product}’s pitch`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progressAt(stages, at) * 100)}>
      <span style={{ width: `${progressAt(stages, at) * 100}%` }} />
    </div>
  </main>;
}

function Beat({ stage, pitch, index, count }: { stage: PitchStage; pitch: Pitch; index: number; count: number }) {
  if (stage === 'intro') return <div className="ci-pitch__intro">
    <p className="ci-pitch__count" data-pitch-in>{index + 1}/{count} Pitches</p>
    <div className="ci-pitch__who">
      <span className="ci-pitch__avatar" data-pitch-pop><FounderFace pitch={pitch} /></span>
      <h1 data-pitch-in>{pitch.product}{pitch.founder && <> by <span className="ci-pitch__founder">{pitch.founder}<span className="ci-pitch__dots" data-pitch-underline aria-hidden="true" /></span></>}</h1>
    </div>
    {pitch.tagline && <p className="ci-pitch__tagline" data-pitch-in>{pitch.tagline}</p>}
  </div>;

  if (stage === 'problem' || stage === 'solution') return <Card
    heading={stage === 'problem' ? 'The Problem' : `What ${pitch.product} does`}
    sticker={stage === 'problem' ? '/assets/sticker-problem.webp' : '/assets/sticker-solution.webp'}
  >{stage === 'problem' ? pitch.problem : pitch.solution}</Card>;

  if (stage === 'cake') return <div className="ci-pitch__cake">
    <h1 data-pitch-in>Your piece of the cake...</h1>
    <div className="ci-pitch__share">
      <img src="/assets/founder-home/payout-cake-founder.webp" alt="" data-pitch-pop />
      <strong data-pitch-in data-pitch-count={pitch.commission ?? 0}>{pitch.commission}%</strong>
      <div className="ci-pitch__terms" data-pitch-in>
        <p>on each sale through your link when the product ships</p>
        {pitch.reservationBonus != null && <p className="ci-pitch__bonus">+ ${pitch.reservationBonus} on every reservation</p>}
      </div>
    </div>
  </div>;

  if (stage === 'headstart') return <div className="ci-pitch__headstart">
    <h1 data-pitch-in>You’ve got a head start</h1>
    {pitch.effort && <div className="ci-pitch__effort" data-pitch-in>
      <span>Campaign effort:</span><b>{pitch.effort}</b>
      <EffortBar effort={pitch.effort} />
    </div>}
    <p className="ci-pitch__lead" data-pitch-in>Ready made assets mean less prep for you.</p>
    <div className="ci-pitch__assets">
      {pitch.interview && <figure data-pitch-in><div className="ci-pitch__asset"><img className="ci-pitch__interview" src={pitch.interview} alt="" /></div><figcaption>Edited Founder interview</figcaption></figure>}
      {pitch.shots.length > 0 && <figure data-pitch-in><div className="ci-pitch__asset ci-pitch__asset--shots">{pitch.shots.map(shot => <img key={shot} src={shot} alt="" />)}</div><figcaption>Product shots</figcaption></figure>}
      {(pitch.logo || pitch.colors.length > 0) && <figure data-pitch-in><div className="ci-pitch__asset"><BrandKit pitch={pitch} /></div><figcaption>Brand kit</figcaption></figure>}
    </div>
  </div>;

  return <div className="ci-pitch__headsup">
    <h1 data-pitch-in>Quick heads up</h1>
    <p data-pitch-in>You can find every single script / hook / content ideas in the resources tab for a true plug and play experience</p>
  </div>;
}

function Card({ heading, sticker, children }: { heading: string; sticker: string; children: ReactNode }) {
  return <div className="ci-pitch__answer">
    <h1 data-pitch-in>{heading}</h1>
    <div className="ci-pitch__card" data-pitch-in data-pitch-card>
      <p>{children}</p>
      <img className="ci-pitch__sticker" src={sticker} alt="" data-pitch-pop />
    </div>
  </div>;
}

export function FounderFace({ pitch }: { pitch: Pitch }) {
  return pitch.founderPhoto
    ? <img src={pitch.founderPhoto} alt="" />
    : <span className="ci-pitch__initial" aria-hidden="true">{(pitch.founder ?? pitch.product).slice(0, 1).toUpperCase()}</span>;
}

export function EffortBar({ effort }: { effort: keyof typeof EFFORT_FILL }) {
  return <span className="ci-effort" role="img" aria-label={`${effort} effort`}>
    <span className="ci-effort__fill" style={{ width: `${EFFORT_FILL[effort] * 100}%` }}><span data-pitch-fill /></span>
  </span>;
}

export function BrandKit({ pitch }: { pitch: Pitch }) {
  return <div className="ci-brand">
    {pitch.logo && <span className="ci-brand__logo"><img src={pitch.logo} alt={`${pitch.product} logo`} /></span>}
    <span className="ci-brand__swatches">{pitch.colors.map(color => <span key={color} style={{ background: color }} title={color} />)}</span>
  </div>;
}
