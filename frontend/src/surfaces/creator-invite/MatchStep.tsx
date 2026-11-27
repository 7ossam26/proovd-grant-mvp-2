/**
 * The match: a copy of the founder invite's match sequence
 * (`founder-flow/MatchStep.tsx`), with the Creator's words. The sticker slaps
 * down as a cupid flies in from each side, they bob, and all three are flung
 * away (`founder-flow/match-reveal.ts`); then the founder pitches waiting for
 * them, counted up, and on to the first.
 *
 * It is the founder's markup and timing as well as its stylesheet
 * (2026-11-19). The stylesheet sizes the sticker and the cupids by their
 * classes inside the group, so the older markup this page kept, a bare sticker
 * with the cupids in the corners, was drawn at the pictures' own size.
 */
import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import { Navigate, useParams } from 'react-router';
import { preloadMatchArtwork } from '../founder-flow/MatchStep.js';
import { matchCountReveal, matchIntro, matchIntroBob, matchIntroExit } from '../founder-flow/match-reveal.js';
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
      const intro = host.querySelector<HTMLElement>('[data-match-intro]');
      const result = host.querySelector('[data-match-result]');
      const gsap = inviteGsap();
      if (!gsap) {
        // The group waits hidden for the motion to bring it in; here it just shows, then gives way to the count.
        if (intro) intro.style.visibility = 'visible';
        const first = window.setTimeout(() => {
          if (intro) intro.style.visibility = '';
          setPhase('result');
        }, 1500);
        const last = window.setTimeout(advance, 4000);
        dispose = () => {
          window.clearTimeout(first);
          window.clearTimeout(last);
          if (intro) intro.style.visibility = '';
        };
        return;
      }
      /*
        The founder's sticker slap (founder-flow/match-reveal.ts, 2026-11-26):
        the sticker slaps down and the screen shakes, the cupids fly in and
        bob, all three are flung away, then the count pops in and ticks up,
        the line under it rises, a short hold, and it lifts away.
      */
      const parts = {
        host,
        sticker: host.querySelector('[data-match-sticker]'),
        left: host.querySelector('[data-cupid=left]'),
        right: host.querySelector('[data-cupid=right]'),
      };
      const countEl = host.querySelector<HTMLElement>('[data-match-count]');
      const target = Number(countEl?.textContent ?? '0');
      const ctx = gsap.context(() => {
        gsap.set(result, { autoAlpha: 0 });
        gsap.set(intro, { autoAlpha: 1 });
        gsap.timeline({ onComplete: advance })
          .add(matchIntro(gsap, parts), 0)
          .add(matchIntroBob(gsap, parts, 1), '+=0.05')
          .add(matchIntroExit(gsap, parts))
          .call(() => setPhase('result'), [], '<0.3')
          .set(result, { autoAlpha: 1 }, '<')
          .add(matchCountReveal(gsap, {
            heading: host.querySelector('.match-sequence__copy h1'),
            countEl,
            target,
            items: [],
            subtitle: host.querySelector('.match-sequence__subtitle'),
          }), '<')
          .to(result, { y: -40, autoAlpha: 0, duration: 0.45, ease: 'power2.in' }, '+=1.5');
      }, host);
      dispose = () => ctx.revert();
    });
    return () => { cancelled = true; dispose(); };
  }, [advance]);

  const count = invite.pitches;
  return <main className="match-sequence ci-match" ref={root} data-phase={phase} onClick={event => { if (phase === 'result' && !(event.target as HTMLElement).closest('a')) advance(); }}>
    <InviteHeader />
    {/* The sticker and its two cupids are one group, as on the founder's. */}
    <div className="match-sequence__intro" data-match-intro>
      <div className="match-sequence__group">
        <div className="match-sequence__cupid match-sequence__cupid--left" data-cupid="left"><img src={CUPID} alt="" /></div>
        <img className="match-sequence__sticker" data-match-sticker src={STICKER} alt="It's a match!" />
        <div className="match-sequence__cupid match-sequence__cupid--right" data-cupid="right"><img src={CUPID} alt="" /></div>
      </div>
    </div>
    <section className="match-sequence__result" data-match-result aria-labelledby="ci-match-heading">
      <div className="match-sequence__copy">
        <h1 id="ci-match-heading"><span data-match-count>{count}</span> Founder {count === 1 ? 'pitch' : 'pitches'} waiting...</h1>
        <p className="match-sequence__subtitle">{count === 1 ? 'This pitch aligns' : 'These pitches align'} with your style of content and audience</p>
      </div>
    </section>
    <button type="button" className="ci-intro__next ci-match__next" onClick={advance}>See the first founder’s pitch</button>
  </main>;
}
