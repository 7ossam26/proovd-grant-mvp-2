import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { CreatorPhoto, InviteGate, inviteGsap, type GsapTimeline } from './InviteChrome.js';
import { invitePath, useInvite, type Invite } from './invite.js';

/**
 * The invitation's opening, on the sky: hello by name, then "But first we need
 * to setup", then on to the profile the Creator confirms. It plays by itself;
 * a click, Enter or Space moves it on a beat, and with reduced motion each beat
 * simply holds and changes.
 */

const SKY = '/assets/creator-invite/sky.webp';
const HOLD_HELLO = 2.1;
const HOLD_SETUP = 2.2;
/** Reduced motion: how long each beat stays before the next. */
const STILL_BEAT = 2800;

type Phase = 'hello' | 'setup' | 'out';

/** Words that rise out of their own line, one after another. */
function Words({ text }: { text: string }) {
  const words = text.split(' ');
  return <>{words.map((word, at) => <span key={at}>
    <span className="ci-w"><span className="ci-w__in" data-word>{word}</span></span>{at < words.length - 1 ? ' ' : ''}
  </span>)}</>;
}

export function IntroStep() {
  const { token = '' } = useParams();
  const { invite, unavailable } = useInvite(token);
  return <InviteGate invite={invite} unavailable={unavailable} subject="your invitation">
    {ready => <IntroScreen token={token} invite={ready} />}
  </InviteGate>;
}

function IntroScreen({ token, invite }: { token: string; invite: Invite }) {
  const navigate = useNavigate();
  const root = useRef<HTMLElement>(null);
  const timeline = useRef<GsapTimeline & { time?: () => number } | null>(null);
  const marks = useRef<Record<string, number>>({});
  const [phase, setPhase] = useState<Phase>('hello');
  const gone = useRef(false);

  const finish = useCallback(() => {
    if (gone.current) return;
    gone.current = true;
    void navigate(invitePath('you', token));
  }, [navigate, token]);

  // The sky arrives first, then the words on it.
  useLayoutEffect(() => {
    const gsap = inviteGsap();
    const sky = root.current?.querySelector('[data-sky] img');
    if (!gsap || !sky) return;
    const ctx = gsap.context(() => {
      gsap.fromTo(sky, { scale: 1.14, autoAlpha: 0 }, { scale: 1.04, autoAlpha: 1, duration: 1.3, ease: 'power2.out' });
      gsap.to(sky, { scale: 1, duration: 9, ease: 'none', delay: 1.3 });
    }, root.current!);
    return () => ctx.revert();
  }, []);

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
    const ctx = gsap.context(() => {
      gsap.set(setup, { autoAlpha: 0 });
      const tl = gsap.timeline({ onComplete: finish });
      tl.fromTo(helloWords, { yPercent: 118 }, { yPercent: 0, duration: 0.9, ease: 'power3.out', stagger: 0.055 }, 0.5)
        .fromTo(avatar, { scale: 0.3, rotate: -14, autoAlpha: 0 }, { scale: 1, rotate: 0, autoAlpha: 1, duration: 0.85, ease: 'back.out(2.2)' }, 0.58)
        .to({}, { duration: HOLD_HELLO })
        .addLabel('setup')
        .call(() => setPhase('setup'))
        .to(helloWords, { yPercent: -118, duration: 0.55, ease: 'power2.in', stagger: 0.025 })
        .to(avatar, { scale: 0.6, rotate: 8, autoAlpha: 0, duration: 0.45, ease: 'power2.in' }, '<')
        .set(hello, { autoAlpha: 0 })
        .set(setup, { autoAlpha: 1 })
        .fromTo(setupWords, { yPercent: 118 }, { yPercent: 0, duration: 0.85, ease: 'power3.out', stagger: 0.06 })
        .fromTo(note, { y: 24, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 0.7, ease: 'power2.out' }, '-=0.45')
        .to({}, { duration: HOLD_SETUP })
        .addLabel('out')
        .call(() => setPhase('out'))
        .to(setupWords, { yPercent: -118, duration: 0.5, ease: 'power2.in', stagger: 0.03 })
        .to(note, { y: -20, autoAlpha: 0, duration: 0.4, ease: 'power2.in' }, '<0.1')
        .to(sky, { autoAlpha: 0, scale: 1.08, duration: 0.75, ease: 'power2.inOut' }, '-=0.25');
      timeline.current = tl;
      const labels = (tl as unknown as { labels: Record<string, number> }).labels;
      marks.current = { ...labels };
    }, host);
    return () => { timeline.current = null; ctx.revert(); };
  }, [finish]);

  /** A click, Enter or Space: on to the next beat. */
  const advance = useCallback(() => {
    const tl = timeline.current as unknown as { time: () => number; seek: (at: string) => void } | null;
    if (!tl) {
      if (phase === 'hello') setPhase('setup'); else finish();
      return;
    }
    const now = tl.time();
    if (now < (marks.current['setup'] ?? 0)) tl.seek('setup');
    else if (now < (marks.current['out'] ?? 0)) tl.seek('out');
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
