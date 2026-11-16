/**
 * The match: a copy of the founder invite's match sequence
 * (`founder-flow/MatchStep.tsx`), its sticker and cupids, with the Creator's
 * words. The sticker rises, holds, and leaves; then the founder pitches waiting
 * for them, with the cupids coming up from the corners, and on to the first.
 */
import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import { Navigate, useParams } from 'react-router';
import { preloadMatchArtwork } from '../founder-flow/MatchStep.js';
import { homePath } from './creator-home-data.js';
import { InviteGate, InviteHeader, inviteGsap, useLeave } from './InviteChrome.js';
import { invitePath, useInvite, type Invite } from './invite.js';
import { decisionFor, pitchesFor } from './pitches.js';
import '../founder-flow/match-sequence.css';

const STICKER = '/assets/match-sticker.png';
const CUPID = '/assets/match-cupid.png';

export function MatchStep() {
  const { token = '' } = useParams();
  const gate = useInvite(token);
  return <InviteGate {...gate} stage="after-account" subject="your matches">
    {ready => (ready.account && ready.pitches === 0 ? <Navigate to={homePath(ready.token)} replace /> : <MatchScreen invite={ready} />)}
  </InviteGate>;
}

function MatchScreen({ invite }: { invite: Invite }) {
  const root = useRef<HTMLElement>(null);
  const leave = useLeave();
  const [phase, setPhase] = useState<'intro' | 'result'>('intro');
  const gone = useRef(false);
  const advance = useCallback(() => {
    if (gone.current) return;
    gone.current = true;
    // The first pitch still waiting for an answer.
    const first = pitchesFor(invite).findIndex(pitch => !decisionFor(invite, pitch));
    leave(null, invitePath('pitch', invite.token, first + 1 || 1));
  }, [invite, leave]);

  useLayoutEffect(() => {
    let cancelled = false;
    let dispose = () => {};
    void preloadMatchArtwork().then(() => {
      if (cancelled || !root.current) return;
      const host = root.current;
      const intro = host.querySelector('[data-match-intro]');
      const result = host.querySelector('[data-match-result]');
      const gsap = inviteGsap();
      if (!gsap) {
        const first = window.setTimeout(() => setPhase('result'), 2000);
        const last = window.setTimeout(advance, 6000);
        dispose = () => { window.clearTimeout(first); window.clearTimeout(last); };
        return;
      }
      const ctx = gsap.context(() => {
        gsap.set(result, { autoAlpha: 0 });
        gsap.timeline({ onComplete: advance })
          .fromTo(intro, { y: 100, autoAlpha: 0, scale: 0.94 }, { y: 0, autoAlpha: 1, scale: 1, duration: 0.85, ease: 'power3.out' })
          .to(intro, { y: -35, duration: 1.35, ease: 'none' })
          .to(intro, { y: () => -window.innerHeight, autoAlpha: 0, duration: 0.85, ease: 'power2.in' })
          .call(() => setPhase('result'))
          .fromTo(result, { y: 100, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 0.8, ease: 'power3.out' }, '-=0.15')
          .fromTo(host.querySelectorAll('[data-cupid]'), { y: 140, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 0.85, stagger: 0.1, ease: 'power3.out' }, '<')
          .to(result, { y: () => -window.innerHeight, autoAlpha: 0, duration: 0.9, ease: 'power2.inOut' }, '+=3');
      }, host);
      dispose = () => ctx.revert();
    });
    return () => { cancelled = true; dispose(); };
  }, [advance]);

  const count = invite.pitches;
  return <main className="match-sequence ci-match" ref={root} data-phase={phase} onClick={event => { if (phase === 'result' && !(event.target as HTMLElement).closest('a')) advance(); }}>
    <InviteHeader />
    <div className="match-sequence__intro" data-match-intro><img src={STICKER} alt="It's a match!" /></div>
    <section className="match-sequence__result" data-match-result aria-labelledby="ci-match-heading">
      <div className="match-sequence__copy">
        <h1 id="ci-match-heading">{count} Founder {count === 1 ? 'pitch' : 'pitches'} waiting...</h1>
        <p className="match-sequence__subtitle">{count === 1 ? 'This pitch aligns' : 'These pitches align'} with your style of content and audience</p>
      </div>
      <div className="match-sequence__cupid match-sequence__cupid--left" data-cupid><img src={CUPID} alt="" /></div>
      <div className="match-sequence__cupid match-sequence__cupid--right" data-cupid><img src={CUPID} alt="" /></div>
    </section>
    <button type="button" className="ci-intro__next ci-match__next" onClick={advance}>See the first founder’s pitch</button>
  </main>;
}
