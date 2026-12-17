/**
 * The match: a copy of the founder invite's match sequence
 * (`founder-flow/MatchStep.tsx`), with the Creator's words. The sticker slaps
 * down as a cupid flies in from each side, they bob, and all three are flung
 * away (`founder-flow/match-reveal.ts`); then straight into the first pitch.
 * The count of pitches waiting that used to come between was taken out
 * (2026-11-29): the pitch itself says "1/N Pitches".
 *
 * It is the founder's markup and timing as well as its stylesheet
 * (2026-11-19). The stylesheet sizes the sticker and the cupids by their
 * classes inside the group, so the older markup this page kept, a bare sticker
 * with the cupids in the corners, was drawn at the pictures' own size.
 */
import { useCallback, useLayoutEffect, useRef } from 'react';
import { Navigate, useParams } from 'react-router';
import { preloadMatchArtwork } from '../founder-flow/MatchStep.js';
import { matchIntro, matchIntroBob, matchIntroExit } from '../founder-flow/match-reveal.js';
import { homePath } from './creator-home-data.js';
import { InviteGate, InviteHeader, inviteGsap, useLeave } from './InviteChrome.js';
import { invitePath, useInvite, type Invite } from './invite.js';
import { decisionFor, pitchesFor } from './pitches.js';
import '../founder-flow/match-sequence.css';

const STICKER = '/assets/match-sticker.webp';
const CUPID = '/assets/match-cupid.webp';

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
      const gsap = inviteGsap();
      if (!gsap) {
        // The group waits hidden for the motion to bring it in; here it just shows, then gives way to the pitch.
        if (intro) intro.style.visibility = 'visible';
        const timer = window.setTimeout(advance, 1500);
        dispose = () => {
          window.clearTimeout(timer);
          if (intro) intro.style.visibility = '';
        };
        return;
      }
      /*
        The founder's sticker slap (founder-flow/match-reveal.ts, 2026-11-26):
        the sticker slaps down and the screen shakes, the cupids fly in and
        bob, all three are flung away, and the first pitch comes in.
      */
      const parts = {
        host,
        sticker: host.querySelector('[data-match-sticker]'),
        left: host.querySelector('[data-cupid=left]'),
        right: host.querySelector('[data-cupid=right]'),
      };
      const ctx = gsap.context(() => {
        gsap.set(intro, { autoAlpha: 1 });
        gsap.timeline({ onComplete: advance })
          .add(matchIntro(gsap, parts), 0)
          .add(matchIntroBob(gsap, parts, 1), '+=0.05')
          .add(matchIntroExit(gsap, parts));
      }, host);
      dispose = () => ctx.revert();
    });
    return () => { cancelled = true; dispose(); };
  }, [advance]);

  return <main className="match-sequence ci-match" ref={root}>
    <InviteHeader />
    <h1 className="sr-only">Your founder matches</h1>
    {/* The sticker and its two cupids are one group, as on the founder's. */}
    <div className="match-sequence__intro" data-match-intro>
      <div className="match-sequence__group">
        <div className="match-sequence__cupid match-sequence__cupid--left" data-cupid="left"><img src={CUPID} alt="" /></div>
        <img className="match-sequence__sticker" data-match-sticker src={STICKER} alt="It's a match!" />
        <div className="match-sequence__cupid match-sequence__cupid--right" data-cupid="right"><img src={CUPID} alt="" /></div>
      </div>
    </div>
    <button type="button" className="ci-intro__next ci-match__next" onClick={advance}>See the first founder’s pitch</button>
  </main>;
}
