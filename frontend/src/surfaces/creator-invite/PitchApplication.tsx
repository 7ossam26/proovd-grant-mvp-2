import { useLayoutEffect, useRef, useState } from 'react';
import { AdminRequestError } from '../../features/admin/api.js';
import { Navigate, useParams } from 'react-router';
import { stageRelayIn } from '../../components/anim.js';
import { supportMailto } from '../../features/public/states.js';
import { CalendarMark, InviteGate, inviteGsap, useLeave } from './InviteChrome.js';
import { invitePath, useInvite, type Invite } from './invite.js';
import { decisionFor, goalWords, hasFounderKit, matchOf, pitchesFor, recordDecision, type Decision, type Pitch } from './pitches.js';
import { homePath } from './creator-home-data.js';
import { ProovdReady } from './ProovdReady.js';
import { PitchPricing } from './PitchPricing.js';
import { PageRail } from '../founder/FounderHomePageRail.js';
import { EffortBar, FounderFace, FounderPieces, InterviewTile } from './PitchStep.js';
import './pitch.css';

/**
 * The founder's whole application, to scroll through, with what the Creator
 * earns, the effort, a way to talk first and the decision pinned on the right.
 * Accept or Pass goes to the Creator's homepage: an accepted campaign to
 * Active, a pass back to the pitches still waiting. Opened again later, the
 * panel shows the answer given, which can be changed. An account's answer is
 * saved to it before the page moves on, and a refusal is said here.
 */
export function PitchApplication() {
  const { token = '', n = '1' } = useParams();
  const gate = useInvite(token);
  return <InviteGate {...gate} stage="after-account" subject="the founder’s application">
    {ready => <Application key={n} invite={ready} index={Math.max(0, Number(n) - 1)} />}
  </InviteGate>;
}

function Application({ invite, index }: { invite: Invite; index: number }) {
  const leave = useLeave();
  const root = useRef<HTMLElement>(null);
  const pitches = pitchesFor(invite);
  const pitch = pitches[index];
  const [decision, setDecision] = useState<Decision | null>(() => (pitch ? decisionFor(invite, pitch) : null));
  const [meetingNote, setMeetingNote] = useState(false);
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  useLayoutEffect(() => stageRelayIn(root.current, 1, ['story', 'panel']), []);

  // Each section of the application settles in as it scrolls into view.
  useLayoutEffect(() => {
    const host = root.current;
    const gsap = inviteGsap();
    if (!host || !gsap || typeof IntersectionObserver === 'undefined') return;
    const sections = Array.from(host.querySelectorAll<HTMLElement>('[data-app-section]'));
    const below = sections.filter(section => section.getBoundingClientRect().top > window.innerHeight * 0.92);
    below.forEach(section => gsap.set(section, { y: 36, autoAlpha: 0 }));
    const io = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        io.unobserve(entry.target);
        gsap.to(entry.target, { y: 0, autoAlpha: 1, duration: 0.7, ease: 'power3.out', clearProps: 'transform,opacity,visibility' });
      }
    }, { root: host, rootMargin: '0px 0px -8% 0px' });
    below.forEach(section => io.observe(section));
    return () => io.disconnect();
  }, []);

  // The founder's pieces float where they sit, as they do on the pitch's head start, each on its own slow swing.
  useLayoutEffect(() => {
    const host = root.current;
    const gsap = inviteGsap();
    if (!host || !gsap) return;
    const ctx = gsap.context(() => {
      host.querySelectorAll<HTMLElement>('.ci-app-kit [data-pitch-float]').forEach((piece, i) => {
        const side = i % 2 ? 1 : -1;
        gsap.to(piece, { y: -6 * side, rotate: 1.2 * side, duration: 2.1 + (i % 3) * 0.4, ease: 'sine.inOut', yoyo: true, repeat: -1, delay: i * 0.12 });
      });
    }, host);
    return () => ctx.revert();
  }, []);

  if (!pitch) return <Navigate to={pitches.length ? invitePath('pitch', invite.token, 1) : homePath(invite.token)} replace />;

  const decide = async (next: Decision) => {
    if (saving) return;
    setSaving(true);
    setProblem(null);
    try {
      await recordDecision(invite, pitch, next);
    } catch (caught: unknown) {
      setProblem(caught instanceof AdminRequestError
        ? [caught.detail.whatHappened ?? caught.detail.title, caught.detail.next].filter(Boolean).join(' ')
        : 'Your answer wasn’t saved. Try again.');
      setSaving(false);
      return;
    }
    setDecision(next);
    leave(root.current, homePath(invite.token, next === 'accept' ? 'management' : 'pitches'));
  };
  // An account's partnership starts once the Founder accepts too; say where that stands.
  const match = invite.account ? matchOf(invite, pitch) : null;
  const founderLine = match && decision === 'accept'
    ? match.founderDecision === 'accept' ? `${pitch.founder ?? 'The founder'} accepted too: the partnership is on.` : `It starts once ${pitch.founder ?? 'the founder'} accepts too.`
    : null;
  const showMeeting = !!pitch.meetingUrl || invite.sample;
  const hasSocials = Object.values(pitch.socials).some(Boolean);
  const transcript = pitch.media?.transcript ?? null;
  const interview = Boolean(pitch.media?.audio || transcript || pitch.interview);

  return <main className="ci-page ci-app" ref={root}>
    <PageRail />
    <div className="ci-app__top">
      <button type="button" className="ci-app__back" aria-label={`Back to ${pitch.product}’s pitch`} onClick={() => leave(root.current, invitePath('pitch', invite.token, index + 1), { beat: 'last' })}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 12H4m7-7-7 7 7 7" /></svg>
      </button>
      <a className="ci-head__help" href={supportMailto('Help with a founder’s pitch on Proovd')}>HELP</a>
    </div>

    <div className="ci-app__grid">
      <article className="ci-app__story" data-stage-anim="story" aria-labelledby="ci-app-heading">
        <h1 id="ci-app-heading">Meet your potential partner...</h1>

        {pitch.founder && <section className="ci-app__founder" data-app-section>
          <span className="ci-app__avatar"><FounderFace pitch={pitch} /></span>
          <div><p className="ci-app__name">{pitch.founder}</p><p className="ci-app__product">{pitch.product}</p></div>
        </section>}

        {pitch.problem && <Section heading="The problem">{pitch.problem}</Section>}
        {pitch.solution && <Section heading={`How ${pitch.product} solves it`}>{pitch.solution}</Section>}
        {pitch.story && <Section heading={`${pitch.founder ?? pitch.product}’s Story`}>{pitch.story}</Section>}
        {pitch.competition && <Section heading="Competition">{pitch.competition}</Section>}

        {/* The founder's materials, set out as the pitch's head start and story set them (2026-11-30). */}
        {hasFounderKit(pitch) && <section className="ci-app__section ci-app-kit" data-app-section aria-labelledby="ci-app-kit-heading">
          <h2 id="ci-app-kit-heading">From {pitch.founder ?? pitch.product}</h2>
          <FounderPieces pitch={pitch} />
          {interview && <div className="ci-app-kit__interview">
            <div className="ci-pitch__assets"><InterviewTile pitch={pitch} /></div>
            {transcript && <div className="ci-kit__transcript">
              <p className="ci-kit__transcript-title">What {pitch.founder ?? 'they'} said</p>
              <p>{transcript}</p>
            </div>}
          </div>}
        </section>}

        {/* Proovd's own, as the campaign's page in Management and Resources show it (2026-11-30). */}
        <section className="ci-app__section ci-app__ready" data-app-section aria-labelledby="ci-app-ready-heading">
          <h2 id="ci-app-ready-heading">Ready for you from Proovd</h2>
          <ProovdReady invite={invite} pitch={pitch} />
        </section>

        {/* What backers pay, as the pitch's own beat showed it (2026-12-01). */}
        {pitch.plans?.length ? <section className="ci-app__section ci-app__pricing" data-app-section aria-labelledby="ci-app-pricing-heading">
          <h2 id="ci-app-pricing-heading">What backers pay</h2>
          <PitchPricing pitch={pitch} />
        </section> : null}

        {/* Every place the Founder gave on the Socials step, and their community (2026-11-30: X and the website were left off). */}
        {hasSocials && <div className="ci-app__socials" data-app-section>
          {pitch.socials.website && <a href={pitch.socials.website} target="_blank" rel="noreferrer" aria-label={`${pitch.product}’s website`}><img src="/assets/social-website.svg" alt="" /></a>}
          {pitch.socials.instagram && <a href={pitch.socials.instagram} target="_blank" rel="noreferrer" aria-label={`${pitch.product} on Instagram`}><img src="/assets/social-instagram.svg" alt="" /></a>}
          {pitch.socials.x && <a className="ci-app__mark" href={pitch.socials.x} target="_blank" rel="noreferrer" aria-label={`${pitch.product} on X`}><img src="/assets/community/x.svg" alt="" /></a>}
          {pitch.socials.tiktok && <a href={pitch.socials.tiktok} target="_blank" rel="noreferrer" aria-label={`${pitch.product} on TikTok`}><TikTokMark /></a>}
          {pitch.socials.youtube && <a className="ci-app__mark" href={pitch.socials.youtube} target="_blank" rel="noreferrer" aria-label={`${pitch.product} on YouTube`}><img src="/assets/community/youtube.svg" alt="" /></a>}
          {pitch.socials.discord && <a className="ci-app__discord" href={pitch.socials.discord} target="_blank" rel="noreferrer"><DiscordMark />Join the Discord</a>}
        </div>}
      </article>

      <aside className="ci-app__panel" data-stage-anim="panel" aria-label="Your decision">
        {pitch.commission != null && <h2 className="ci-app__earn">Earn {pitch.commission}% Per Sale</h2>}
        {pitch.reservationBonus != null && <p>Plus ${pitch.reservationBonus} per reservation.</p>}
        {/* No pill, led by the target book's target sticker, as the pitch's target line is (owner, 2026-12-03). */}
        {pitch.target && <p className="ci-app__goal"><img className="ci-app__goal-mark" src="/assets/target-sticker.webp" alt="" aria-hidden="true" /><span>The target</span>{goalWords(pitch.target)}</p>}
        {pitch.effort && <div className="ci-app__effort">
          <p>Campaign effort:</p>
          <div><b>{pitch.effort}</b><EffortBar effort={pitch.effort} /></div>
        </div>}
        {showMeeting && <div className="ci-app__talk">
          <p>Want to talk first?</p>
          <div className="ci-app__meeting">
            <CalendarMark className="ci-app__calendar" />
            {pitch.meetingUrl
              ? <a className="ci-app__schedule" href={pitch.meetingUrl} target="_blank" rel="noreferrer">Schedule Meeting</a>
              : <button type="button" className="ci-app__schedule" aria-expanded={meetingNote} onClick={() => setMeetingNote(!meetingNote)}>Schedule Meeting</button>}
          </div>
          {meetingNote && <p className="ci-app__aside" role="status">This is a sample walkthrough. Here, {pitch.founder ?? 'the founder'}’s calendar opens so you can pick a time.</p>}
        </div>}
        <p className="ci-app__ask">Work with this founder?</p>
        {decision
          ? <div className={`ci-app__decided is-${decision}`} role="status">
              <p>{decision === 'accept' ? `You accepted ${pitch.product}’s pitch.` : `You passed on ${pitch.product}’s pitch.`}</p>
              {founderLine && <p className="ci-app__founder-line">{founderLine}</p>}
              <button type="button" onClick={() => setDecision(null)}>Change my answer</button>
            </div>
          : <>
              <button type="button" className="ci-app__accept" disabled={saving} onClick={() => void decide('accept')}>Accept<span className="sr-only"> {pitch.product}’s pitch</span></button>
              <button type="button" className="ci-app__pass" disabled={saving} onClick={() => void decide('pass')}>Pass<span className="sr-only"> on {pitch.product}’s pitch</span></button>
              {problem && <p className="ci-app__problem" role="alert">{problem}</p>}
            </>}
      </aside>
    </div>
  </main>;
}

function Section({ heading, children }: { heading: string; children: string }) {
  return <section className="ci-app__section" data-app-section><h2>{heading}</h2><p>{children}</p></section>;
}

function TikTokMark() {
  return <svg viewBox="0 0 48 48" aria-hidden="true">
    <path d="M33.5 6c.8 4.4 3.6 7.4 8 8v6.2a14.6 14.6 0 0 1-8-2.4v12.6A12.2 12.2 0 1 1 21.3 18.2v6.4a6 6 0 1 0 5.8 6V6h6.4Z" fill="#25f4ee" transform="translate(-1.6 -1.2)" />
    <path d="M33.5 6c.8 4.4 3.6 7.4 8 8v6.2a14.6 14.6 0 0 1-8-2.4v12.6A12.2 12.2 0 1 1 21.3 18.2v6.4a6 6 0 1 0 5.8 6V6h6.4Z" fill="#fe2c55" transform="translate(1.6 1.2)" />
    <path d="M33.5 6c.8 4.4 3.6 7.4 8 8v6.2a14.6 14.6 0 0 1-8-2.4v12.6A12.2 12.2 0 1 1 21.3 18.2v6.4a6 6 0 1 0 5.8 6V6h6.4Z" fill="#111" />
  </svg>;
}

function DiscordMark() {
  return <svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M19.3 5.3A16.6 16.6 0 0 0 15.2 4l-.5 1a15.3 15.3 0 0 0-5.4 0L8.8 4a16.5 16.5 0 0 0-4.1 1.3C2.1 9.2 1.4 13 1.7 16.7a16.7 16.7 0 0 0 5 2.5l1.1-1.7c-.6-.2-1.2-.5-1.7-.9l.4-.3a11.9 11.9 0 0 0 11 0l.4.3c-.5.4-1.1.7-1.7.9l1.1 1.7a16.6 16.6 0 0 0 5-2.5c.4-4.3-.6-8-2.9-11.4ZM8.7 14.5c-1 0-1.8-.9-1.8-2s.8-2 1.8-2 1.8.9 1.8 2-.8 2-1.8 2Zm6.6 0c-1 0-1.8-.9-1.8-2s.8-2 1.8-2 1.8.9 1.8 2-.8 2-1.8 2Z" /></svg>;
}
