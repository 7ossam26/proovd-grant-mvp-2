import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { CreatorPhoto, InviteGate, inviteGsap, type GsapTimeline } from './InviteChrome.js';
import { invitePath, useInvite, type Invite } from './invite.js';

/**
 * The invitation's opening, on the sky: hello by name, then "But first we need
 * to setup", then on to the profile the Creator confirms. It plays by itself;
 * a click, Enter or Space moves it on a beat, and with reduced motion each beat
 * simply holds and changes.
 *
 * About 6 seconds end to end (2026-11-19; it was nearly 10, which the user
 * found "way too long" and not smooth). What keeps it smooth:
 *  · nothing moves until the sky's picture, the Creator's photo and the font
 *    are there, so none of them arrives halfway through a line rising;
 *  · the sky drifts at one steady pace from start to finish, with no change
 *    of speed partway;
 *  · one line gives way to the next with no dead beat between them;
 *  · moving on by hand runs the line quickly to where it would have got to,
 *    rather than jumping there.
 */

const SKY = '/assets/payment-welcome/sky.webp';
/** How long each line stands, once all of it is in, before it gives way. */
const HOLD_HELLO = 1.1;
const HOLD_SETUP = 1.5;
/** How far the sky drifts in, and for how long: longer than the opening, so it never comes to rest in view. */
const DRIFT = { from: 1.08, to: 1, seconds: 9 };
/** How long the words wait for the pictures and the font before starting without them. */
const READY_WAIT_MS = 900;
/** Moving on by hand: how long the line takes to run to where it was going. */
const SKIP_S = 0.22;
/** Reduced motion: how long each beat stays before the next. */
const STILL_BEAT = 2000;

type Phase = 'hello' | 'setup' | 'out';
/** The timeline, with what moving on by hand needs of it. */
type Playhead = GsapTimeline & {
  play: () => void;
  time: () => number;
  labels: Record<string, number>;
  tweenTo: (at: string, vars: Record<string, unknown>) => unknown;
};

/** Words that rise out of their own line, one after another. */
function Words({ text }: { text: string }) {
  const words = text.split(' ');
  return <>{words.map((word, at) => <span key={at}>
    <span className="ci-w"><span className="ci-w__in" data-word>{word}</span></span>{at < words.length - 1 ? ' ' : ''}
  </span>)}</>;
}

export function IntroStep() {
  const { token = '' } = useParams();
  const gate = useInvite(token);
  return <InviteGate {...gate} stage="before-account" subject="your invitation">
    {ready => <IntroScreen token={token} invite={ready} />}
  </InviteGate>;
}

function IntroScreen({ token, invite }: { token: string; invite: Invite }) {
  const navigate = useNavigate();
  const root = useRef<HTMLElement>(null);
  const timeline = useRef<Playhead | null>(null);
  // Starts it, if it is still waiting on a picture: a press then is a press to get on with it.
  const begin = useRef<() => void>(() => undefined);
  const [phase, setPhase] = useState<Phase>('hello');
  const gone = useRef(false);

  const finish = useCallback(() => {
    if (gone.current) return;
    gone.current = true;
    void navigate(invitePath('you', token));
  }, [navigate, token]);

  useLayoutEffect(() => {
    if (!root.current) return;
    const host = root.current;
    const gsap = inviteGsap();
    if (!gsap) {
      // Still: each beat holds, then changes.
      const first = window.setTimeout(() => setPhase('setup'), STILL_BEAT);
      const last = window.setTimeout(finish, STILL_BEAT * 2);
      return () => { window.clearTimeout(first); window.clearTimeout(last); };
    }
    const hello = host.querySelector('[data-hello]');
    const helloWords = host.querySelectorAll('[data-hello] [data-word]');
    const avatar = host.querySelector('[data-avatar]');
    const setup = host.querySelector('[data-setup]');
    const setupWords = host.querySelectorAll('[data-setup] [data-word]');
    const note = host.querySelector('[data-setup-note]');
    const sky = host.querySelector('[data-sky]');
    const picture = host.querySelector('[data-sky] img');
    let alive = true;
    let begun = false;
    let drift: { play: () => void } | null = null;
    const ctx = gsap.context(() => {
      // Out of sight from the first frame, each until its turn.
      gsap.set([picture, avatar, setup], { autoAlpha: 0 });
      gsap.set(host.querySelectorAll('[data-word]'), { yPercent: 118 });
      // One steady drift under the whole of it, apart from the timeline so moving on by hand never jolts it.
      drift = gsap.fromTo(picture, { scale: DRIFT.from }, { scale: DRIFT.to, duration: DRIFT.seconds, ease: 'none', paused: true }) as { play: () => void };
      const tl = gsap.timeline({ paused: true, onComplete: finish }) as Playhead;
      // The sky comes up, and hello rises on it while it does.
      tl.to(picture, { autoAlpha: 1, duration: 0.5, ease: 'power1.out' }, 0)
        .to(helloWords, { yPercent: 0, duration: 0.7, ease: 'power4.out', stagger: 0.028 }, 0.2)
        .fromTo(avatar, { scale: 0.72 }, { scale: 1, autoAlpha: 1, duration: 0.6, ease: 'back.out(1.5)' }, 0.26)
        .to({}, { duration: HOLD_HELLO })
        .addLabel('setup')
        .call(() => setPhase('setup'))
        // Hello lifts away, and the next line is already rising as the last of it goes.
        .to(avatar, { scale: 0.8, autoAlpha: 0, duration: 0.3, ease: 'power2.in' })
        .to(helloWords, { yPercent: -118, duration: 0.42, ease: 'power3.in', stagger: 0.012 }, '<')
        .set(hello, { autoAlpha: 0 })
        .set(setup, { autoAlpha: 1 }, '<-0.12')
        .to(setupWords, { yPercent: 0, duration: 0.7, ease: 'power4.out', stagger: 0.04 }, '<')
        .fromTo(note, { y: 16, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 0.55, ease: 'power3.out' }, '<0.22')
        .to({}, { duration: HOLD_SETUP })
        .addLabel('out')
        .call(() => setPhase('out'))
        .to(setupWords, { yPercent: -118, duration: 0.42, ease: 'power3.in', stagger: 0.015 })
        .to(note, { y: -12, autoAlpha: 0, duration: 0.32, ease: 'power2.in' }, '<')
        .to(sky, { autoAlpha: 0, duration: 0.5, ease: 'power2.inOut' }, '<0.12');
      timeline.current = tl;
    }, host);

    begin.current = () => {
      if (!alive || begun) return;
      begun = true;
      drift?.play();
      timeline.current?.play();
    };
    // It starts once what it shows is there to be seen, or after a short wait without it.
    const pictures = Array.from(host.querySelectorAll<HTMLImageElement>('[data-sky] img, [data-avatar] img'));
    void Promise.all([
      ...pictures.map(image => (typeof image.decode === 'function' ? image.decode().catch(() => undefined) : Promise.resolve())),
      document.fonts?.ready ?? Promise.resolve(),
    ]).then(() => begin.current());
    const waited = window.setTimeout(() => begin.current(), READY_WAIT_MS);

    return () => {
      alive = false;
      window.clearTimeout(waited);
      begin.current = () => undefined;
      timeline.current = null;
      ctx.revert();
    };
  }, [finish]);

  /** A click, Enter or Space: on to the next beat. */
  const advance = useCallback(() => {
    const tl = timeline.current;
    if (!tl) {
      if (phase === 'hello') setPhase('setup'); else finish();
      return;
    }
    begin.current();
    const now = tl.time();
    const next = now < (tl.labels['setup'] ?? 0) ? 'setup' : now < (tl.labels['out'] ?? 0) ? 'out' : null;
    // Run on to where the line gives way, quickly, and carry on from there.
    if (next) tl.tweenTo(next, { duration: SKIP_S, ease: 'power1.inOut', onComplete: () => tl.play() });
  }, [finish, phase]);

  return <main
    className="ci-intro"
    ref={root}
    data-phase={phase}
    data-still={inviteGsap() ? undefined : true}
    onClick={advance}
    onKeyDown={event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); advance(); } }}
  >
    <div className="ci-intro__sky" data-sky><img src={SKY} alt="" /></div>
    <>
      <h1 className="ci-intro__hello" data-hello>
        <Words text="Hi" />{' '}
        <span className="ci-intro__avatar" data-avatar><CreatorPhoto invite={invite} /></span>
        <Words text={`${invite.profile.firstName}, we’re excited to have you on as a creator...`} />
      </h1>
      <section className="ci-intro__setup" data-setup aria-labelledby="ci-setup-heading">
        <h2 id="ci-setup-heading"><Words text="But first we need to setup" /></h2>
        <p data-setup-note>we prefilled your account you just need to confirm it!</p>
      </section>
      <button type="button" className="ci-intro__next" onClick={event => { event.stopPropagation(); advance(); }}>Skip to the next part</button>
    </>
  </main>;
}
