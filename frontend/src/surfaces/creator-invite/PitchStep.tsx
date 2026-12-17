import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type MouseEvent, type ReactNode } from 'react';
import { Navigate, useLocation, useParams } from 'react-router';
import { InviteGate, InviteHeader, inviteGsap, useLeave } from './InviteChrome.js';
import { homePath } from './creator-home-data.js';
import { invitePath, useInvite, type Invite } from './invite.js';
import { EFFORT_FILL, goalAcross, goalWords, pitchesFor, progressAt, stagesOf, type Pitch, type PitchStage } from './pitches.js';
import { ExpandImageIcon, ShowcaseImageViewer } from '../founder-flow/ShowcaseImageViewer.js';
import { ANSWER_STICKERS, ClipSticker } from '../founder-flow/ClipSticker.js';
import { ProovdReady } from './ProovdReady.js';
import { PitchPricing } from './PitchPricing.js';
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
  headstart: ['Click anywhere to continue', 'Tap anywhere to continue'],
  story: ['Click anywhere to continue', 'Tap anywhere to continue'],
  // On one screen now, and moved on like the rest (2026-12-01, the owner: "instead of this continue button make it so
  // its click anywhere to continue like the rest").
  ready: ['Click anywhere to continue', 'Tap anywhere to continue'],
  pricing: ['Click anywhere to continue', 'Tap anywhere to continue'],
  headsup: ['one last click...', 'one last tap...'],
};
/** A finger, not a mouse: the hints say "tap". */
const touchScreen = () => typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse), (max-width: 600px)').matches === true;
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
  // Back from the application, the pitch opens on its last beat: the step before the application.
  const location = useLocation();
  const [at, setAt] = useState(() => ((location.state as { beat?: string } | null)?.beat === 'last' && pitch ? stagesOf(pitch).length - 1 : 0));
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
      // The goal's number counts up to itself, after the share's.
      const target = host.querySelector<HTMLElement>('[data-pitch-tally]');
      if (target) {
        const final = Number(target.dataset.pitchTally);
        const tally = { value: 0 };
        target.textContent = '0';
        gsap.to(tally, { value: final, duration: 1.4, ease: 'power2.out', delay: 0.6, onUpdate: () => { target.textContent = Math.round(tally.value).toLocaleString('en-US'); } });
      }
      /*
       * The founder's pieces on the head start (2026-11-29, the owner: "bigger and floating and some animation gsap
       * that shit"): each pops up on its own, a beat after the one before, then floats where it landed, rising and
       * tipping on its own slow swing, so the beat never stands still. Visibly, not a breath: about 9px at full width.
       */
      const floating = Array.from(host.querySelectorAll<HTMLElement>('[data-pitch-float]'));
      const reach = Math.max(5, host.clientWidth * 0.0046);
      floating.forEach((piece, i) => {
        const side = i % 2 ? 1 : -1;
        const landed = 0.95 + i * 0.07;
        gsap.fromTo(piece, { y: reach * 3, scale: 0.72, rotate: 7 * side, autoAlpha: 0 }, { y: 0, scale: 1, rotate: 0, autoAlpha: 1, duration: 0.8, ease: 'back.out(1.9)', delay: 0.15 + i * 0.07 });
        gsap.to(piece, { y: -reach * side, rotate: 1.4 * side, duration: 2.1 + (i % 3) * 0.4, ease: 'sine.inOut', yoyo: true, repeat: -1, delay: landed });
      });
    }, host);
    return () => ctx.revert();
  }, [stage]);

  // Past the last pitch, back to the first; with none at all, the homepage says why.
  if (!pitch) return <Navigate to={pitches.length ? invitePath('pitch', invite.token, 1) : homePath(invite.token)} replace />;

  const hint = HINTS[stage]?.[touchScreen() ? 1 : 0];
  const hintLine = hint ? <p className="ci-pitch__hint" aria-hidden="true">{hint}</p> : null;
  // Proovd's own beats fill the window (2026-12-02, the owner: "make the click anywhere to continue centered"): there
  // the hint is on the stage, in the room under what the beat shows, and centred in it.
  const hintOnStage = stage === 'ready' || stage === 'pricing';
  return <main
    className="ci-page ci-pitch"
    ref={root}
    data-stage={stage}
    // A picture open full screen is drawn outside the page; what is pressed there is the viewer's.
    onClick={event => { if (root.current?.contains(event.target as Node) && !(event.target as HTMLElement).closest('a, button, audio, video')) go(1); }}
    onKeyDown={event => {
      if (!root.current?.contains(event.target as Node)) return;
      // A button or link answers its own keys: Enter on the back button goes back, Space on a play button plays.
      if ((event.target as HTMLElement).closest('a, button, audio, video')) return;
      if (event.key === 'Enter' || event.key === ' ' || event.key === 'ArrowRight') { event.preventDefault(); go(1); }
      if (event.key === 'ArrowLeft') { event.preventDefault(); go(-1); }
    }}
    tabIndex={-1}
  >
    {/* Back a beat, as ← goes (2026-12-02, the owner: "make the back button go to the step before it not outside");
        from the first beat, back to the pitches. */}
    <InviteHeader back={at > 0 ? { label: 'Back to the step before', onBack: () => go(-1) } : { label: 'Back to your pitches', onBack: backToPitches }} />
    <div className="ci-pitch__frame">
      <div className="ci-pitch__stage" ref={stageRef} key={stage} data-page-stage>
        <Beat stage={stage} invite={invite} pitch={pitch} index={index} count={pitches.length} />
        {hintOnStage && hintLine}
      </div>
      {!hintOnStage && hintLine}
    </div>
    <button type="button" className="ci-pitch__next" aria-label={last ? "Open the founder’s application" : `Show the next part of ${pitch.product}’s pitch`} onClick={() => go(1)}>
      {last ? 'Review application' : 'Continue'}
    </button>
    <div className="ci-pitch__bar" role="progressbar" aria-label={`${pitch.product}’s pitch`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progressAt(stages, at) * 100)}>
      <span style={{ width: `${progressAt(stages, at) * 100}%` }} />
    </div>
  </main>;
}

function Beat({ stage, invite, pitch, index, count }: { stage: PitchStage; invite: Invite; pitch: Pitch; index: number; count: number }) {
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
    sticker={stage}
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
    {/* What the campaign is going for (2026-11-29, the owner: "the affiliate should also know the target in the pitch"). */}
    {pitch.target && <p className="ci-pitch__goal" data-pitch-in>
      <GoalMark />
      <span>{goalAcross(pitch.target)}: <b data-pitch-tally={pitch.target.backers}>{pitch.target.backers.toLocaleString('en-US')}</b>{goalWords(pitch.target).slice(pitch.target.backers.toLocaleString('en-US').length)}</span>
    </p>}
  </div>;

  if (stage === 'headstart') return <HeadStart pitch={pitch} />;
  if (stage === 'story') return <StoryBeat pitch={pitch} />;

  /*
   * What Proovd made ready for the campaign (2026-11-30, the owner: "add the ready for you from proovd as a screen
   * in the pitch itself"): the same cards the founder's application and the campaign's own page have, and the
   * creator library. Since 2026-12-01 ("make these smaller so they all fit in one screen no scrolling") all of it on
   * one screen, the cards made compact, and a click anywhere else moves on as on every other beat.
   */
  if (stage === 'ready') return <div className="ci-pitch__ready">
    <h1 data-pitch-in>Ready for you from Proovd</h1>
    <p className="ci-pitch__ready-lead" data-pitch-in>Hooks, a social media kit and guides for {pitch.product}. Take them now, or find them on its page and in Resources once you accept.</p>
    <div data-pitch-in><ProovdReady invite={invite} pitch={pitch} compact /></div>
  </div>;

  /* What backers pay (2026-12-01): the campaign's plans, as the Founder's live preview draws them. */
  if (stage === 'pricing') return <div className="ci-pitch__pricing">
    <h1 data-pitch-in>What backers pay</h1>
    <p className="ci-pitch__ready-lead" data-pitch-in>
      {pitch.product}’s plans, as backers see them on its page.
      {pitch.commission != null && <> You earn {pitch.commission}% of every sale through your link.</>}
    </p>
    <div className="ci-pitch__pricing-plans" data-pitch-in><PitchPricing pitch={pitch} /></div>
  </div>;

  return <div className="ci-pitch__headsup">
    <h1 data-pitch-in>Quick heads up</h1>
    <p data-pitch-in>Once you accept, every script, hook and content idea for {pitch.product} is waiting in your Resources tab, ready to plug and play.</p>
  </div>;
}

/*
 * The head start (2026-11-29). The founder's brand and product, each piece out
 * on the page on its own, bigger, and floating (the owner: "don't put
 * everything in cards bigger and floating and some animation gsap"): the logo
 * on the page's own white, so a black one shows (the dark tile hid it); the
 * colours as the founder flow's saved colour tiles, large; the voice words in
 * their pale chips; then every product shot and video whole. What a piece is
 * is the real thing and works where it sits: a picture opens full screen and
 * downloads, a video plays in place. A click anywhere else still moves on.
 */
type Visual = NonNullable<Pitch['media']>['visuals'][number];

function HeadStart({ pitch }: { pitch: Pitch }) {
  return <div className="ci-pitch__headstart ci-kit-page">
    <h1 data-pitch-in>You’ve got a head start</h1>
    <p className="ci-kit-page__lead" data-pitch-in>
      {pitch.effort && <>Campaign effort: <b>{pitch.effort}</b> · </>}
      Everything {pitch.founder ?? 'the founder'} made for {pitch.product}, ready for you to post with.
    </p>
    <FounderPieces pitch={pitch} />
  </div>;
}

/**
 * The founder's pieces as the head start sets them out: the logo, the colours and the brand voice, each on its own
 * and floating, then every product shot and video whole. The founder's application lays them out the same way
 * (2026-11-30, the owner: "make the from braden be laid out like the content is in the pitch").
 */
export function FounderPieces({ pitch }: { pitch: Pitch }) {
  const visuals = visualsOf(pitch);
  const slug = pitch.product.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'product';
  const videos = visuals.filter(visual => visual.kind === 'video').length;
  const shotsWord = videos === 0 ? 'Product shots' : videos === visuals.length ? (videos === 1 ? 'Product video' : 'Product videos') : 'Product shots and videos';
  return <>
    {(pitch.logo || pitch.colors.length > 0 || pitch.tones.length > 0) && <div className="ci-kit-page__brand">
      {pitch.logo && <figure data-pitch-in>
        <div className="ci-kit__logo"><span className="ci-kit__piece" data-pitch-float><Picture src={pitch.logo} label={`${pitch.product} logo`} file={`${slug}-logo${extensionOf(pitch.logo)}`} /></span></div>
        <figcaption>Logo</figcaption>
      </figure>}
      {pitch.colors.length > 0 && <figure data-pitch-in>
        <div className="ci-kit__colours" role="img" aria-label={`${pitch.product}’s colours: ${pitch.colors.join(', ')}`}>
          {pitch.colors.slice(0, 6).map((color, i) => <span key={i} className="ci-kit__colour" aria-hidden="true" data-pitch-float><span style={{ background: color }} /><small>{color.startsWith('#') ? color.toUpperCase() : 'Gradient'}</small></span>)}
        </div>
        <figcaption>Colours</figcaption>
      </figure>}
      {pitch.tones.length > 0 && <figure data-pitch-in>
        <div className="ci-kit__voice">{pitch.tones.map(tone => <p key={tone.label} style={{ background: tone.color }} data-pitch-float>{tone.label}</p>)}</div>
        <figcaption>Brand voice</figcaption>
      </figure>}
    </div>}
    {visuals.length > 0 && <figure className="ci-kit-page__shots" data-pitch-in>
      <div className="ci-kit__strip">
        {visuals.map((visual, i) => <span className="ci-kit__piece" key={visual.src} data-pitch-float>
          {visual.kind === 'video'
            ? <><ShotVideo visual={visual} /><span className="ci-kit__tools"><Download src={visual.src} label={visual.label} file={`${slug}-video-${i + 1}${extensionOf(visual.src)}`} /></span></>
            : <Picture src={visual.src} label={visual.label} file={`${slug}-shot-${i + 1}${extensionOf(visual.src)}`} />}
        </span>)}
      </div>
      <figcaption>{shotsWord}</figcaption>
    </figure>}
  </>;
}

/** The goal line's mark: the target sticker from the goal book's cover (owner, 2026-12-03). */
function GoalMark() {
  return <img className="ci-pitch__goal-mark" src="/assets/target-sticker.webp" alt="" aria-hidden="true" />;
}

/** Every picture and video the founder gave, in their order: the page's own, else the shots. */
function visualsOf(pitch: Pitch): Visual[] {
  return pitch.media?.visuals ?? pitch.shots.map((src, i) => ({ src, kind: 'image', label: `${pitch.product} product shot ${i + 1}`, caption: null }));
}
/** A file's own ending, for its download's name: `.png`, `.mp4`; none when the address doesn't say. */
const extensionOf = (src: string) => /\.(png|jpe?g|webp|gif|svg|mp4|mov|webm)(?=[?#]|$)/i.exec(src)?.[0].toLowerCase() ?? '';

/**
 * One of the founder's pictures, whole, which opens full screen in the viewer the founder side opens an
 * affiliate's pictures in (founder-flow/ShowcaseImageViewer), and downloads (2026-11-29, the owner: "any pics I
 * wanna be able to click to expand or download them").
 */
function Picture({ src, label, file }: { src: string; label: string; file: string }) {
  const [open, setOpen] = useState(false);
  const expand = useRef<HTMLButtonElement>(null);
  const image = useRef<HTMLImageElement>(null);
  return <>
    <button type="button" className="ci-kit__open" aria-label={`View ${label} full screen`} aria-haspopup="dialog" onClick={() => setOpen(true)}>
      <img ref={image} src={src} alt="" />
    </button>
    <span className="ci-kit__tools">
      <button type="button" ref={expand} className="ci-kit__tool" aria-label={`Expand ${label}`} aria-haspopup="dialog" onClick={() => setOpen(true)}><ExpandImageIcon /></button>
      <Download src={src} label={label} file={file} />
    </span>
    {open && <ShowcaseImageViewer src={src} title={label} showTitle description="" origin={image.current} trigger={expand} onClose={() => setOpen(false)} />}
  </>;
}

function Download({ src, label, file }: { src: string; label: string; file: string }) {
  return <a className="ci-kit__tool" href={src} download={file} aria-label={`Download ${label}`}>
    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v11M7 10.5l5 5 5-5M5 20h14" /></svg>
  </a>;
}

/** The founder's story in the dark-green frame, beside their interview and what they said in it. */
function StoryBeat({ pitch }: { pitch: Pitch }) {
  const transcript = pitch.media?.transcript ?? null;
  const interview = Boolean(pitch.media?.audio || transcript || pitch.interview);
  return <div className="ci-pitch__headstart ci-kit-page ci-kit-page--story">
    <h1 data-pitch-in>{pitch.founder ? `${pitch.founder}’s story` : `The story behind ${pitch.product}`}</h1>
    <div className="ci-kit-page__story">
      {pitch.story && <div className="ci-kit-page__said"><WordsFrame>{pitch.story}</WordsFrame></div>}
      {interview && <div className="ci-kit-page__interview">
        <div className="ci-pitch__assets ci-kit-page__tile"><InterviewTile pitch={pitch} /></div>
        {transcript && <div className="ci-kit__transcript" data-pitch-in>
          <p className="ci-kit__transcript-title">What {pitch.founder ?? 'they'} said</p>
          <p>{transcript}</p>
        </div>}
      </div>}
    </div>
  </div>;
}

const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;
/** The transcript's opening, for a tile with no picture to show. */
const opening = (text: string) => {
  const first = text.match(/^[\s\S]*?[.?!](?=\s|$)/)?.[0] ?? text;
  return first.length > 90 ? `${first.slice(0, 88).trimEnd()}…` : first;
};
/** A press the button answers with a little spring. */
const springPress = (event: MouseEvent<HTMLElement>) => {
  inviteGsap()?.fromTo(event.currentTarget, { scale: 0.84 }, { scale: 1, duration: 0.55, ease: 'back.out(3)', clearProps: 'transform' });
};

function PlayMark({ playing }: { playing: boolean }) {
  return <svg viewBox="0 0 24 24" aria-hidden="true">
    {playing
      ? <><rect x="6.5" y="5.5" width="3.8" height="13" rx="1.2" /><rect x="13.7" y="5.5" width="3.8" height="13" rx="1.2" /></>
      : <path d="M8.5 6.2v11.6c0 .8.9 1.3 1.6.9l9.2-5.8c.6-.4.6-1.3 0-1.7l-9.2-5.8c-.7-.5-1.6 0-1.6.8z" />}
  </svg>;
}

/** The founder's interview: their picture, and the recording playing from a bar joined under it. */
export function InterviewTile({ pitch }: { pitch: Pitch }) {
  const audio = pitch.media?.audio ?? null;
  const transcript = pitch.media?.transcript ?? null;
  const who = pitch.founder ?? pitch.product;
  const player = useRef<HTMLAudioElement>(null);
  const fill = useRef<HTMLSpanElement>(null);
  const time = useRef<HTMLSpanElement>(null);
  const [playing, setPlaying] = useState(false);
  const transcriptId = useId();
  const show = useCallback(() => {
    const el = player.current;
    if (!el) return;
    const length = Number.isFinite(el.duration) ? el.duration : 0;
    if (fill.current) fill.current.style.transform = `scaleX(${length ? el.currentTime / length : 0})`;
    if (time.current) time.current.textContent = length ? clock(el.currentTime > 0 ? el.currentTime : length) : '';
  }, []);
  useEffect(() => {
    if (!playing) return;
    let frame = requestAnimationFrame(function tick() { show(); frame = requestAnimationFrame(tick); });
    return () => cancelAnimationFrame(frame);
  }, [playing, show]);
  const toggle = (event: MouseEvent<HTMLButtonElement>) => {
    springPress(event);
    const el = player.current;
    if (!el) return;
    if (el.paused) void el.play().catch(() => setPlaying(false));
    else el.pause();
  };
  return <figure data-pitch-in>
    <div className={`ci-pitch__asset ci-kit__interview${audio ? ' has-audio' : ''}`}>
      <div className="ci-kit__face">
        {pitch.interview ? <img src={pitch.interview} alt="" />
          : pitch.founderPhoto ? <span className="ci-pitch__avatar"><img src={pitch.founderPhoto} alt="" /></span>
          : transcript ? <p className="ci-kit__quote">“{opening(transcript)}”</p>
          : <span className="ci-pitch__avatar"><FounderFace pitch={pitch} /></span>}
      </div>
      {audio && <div className="ci-kit__player">
        <button type="button" className="ci-kit__play" aria-label={`${playing ? 'Pause' : 'Play'} ${who}’s interview`} aria-describedby={transcript ? transcriptId : undefined} onClick={toggle}>
          <PlayMark playing={playing} />
        </button>
        <span className="ci-kit__track" aria-hidden="true"><span ref={fill} /></span>
        <span className="ci-kit__time" ref={time} aria-hidden="true" />
        <audio ref={player} src={audio.src} preload="metadata" onLoadedMetadata={show} onPlay={() => setPlaying(true)} onPause={() => { setPlaying(false); show(); }} onEnded={event => { event.currentTarget.currentTime = 0; show(); }} />
        {transcript && <span id={transcriptId} className="ci-kit__said">{transcript}</span>}
      </div>}
    </div>
    <figcaption>Founder interview</figcaption>
  </figure>;
}

function ShotVideo({ visual }: { visual: Visual }) {
  const video = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);
  return <>
    <video ref={video} src={visual.src} muted playsInline loop preload="metadata" aria-label={visual.label} onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} />
    <button type="button" className="ci-kit__play ci-kit__play--over" aria-label={`${playing ? 'Pause' : 'Play'} ${visual.label}`} data-playing={playing || undefined} onClick={event => {
      springPress(event);
      const el = video.current;
      if (!el) return;
      if (el.paused) void el.play().catch(() => setPlaying(false));
      else el.pause();
    }}><PlayMark playing={playing} /></button>
  </>;
}

/**
 * The problem, or what the product does, in the dark-green frame. A long one
 * (2026-11-29) works like the founder flow's answer card: the frame grows a
 * little taller, then the words scroll inside it with the same thin handle
 * and a fade where more is below. The sticker has the frame's corner to
 * itself, under the words, so they never run beneath it. On a desktop the
 * heading, frame and hint stay centred as one group while the frame grows
 * (`--card-grow` on the frame).
 */
function Card({ heading, sticker, children }: { heading: string; sticker: keyof typeof ANSWER_STICKERS; children: ReactNode }) {
  return <div className="ci-pitch__answer">
    <h1 data-pitch-in>{heading}</h1>
    <WordsFrame sticker={sticker}>{children}</WordsFrame>
  </div>;
}

/**
 * The dark-green frame with its white sheet, its words growing it a little and then scrolling: the problem's, the
 * solution's, the founder's story. The problem's and the solution's carry the founder flow's moving stickers
 * (2026-12-03), which play once as they pop in.
 */
function WordsFrame({ sticker, children }: { sticker?: keyof typeof ANSWER_STICKERS; children: ReactNode }) {
  const words = useRef<HTMLDivElement>(null);
  const rail = useRef<HTMLSpanElement>(null);
  const thumb = useRef<HTMLSpanElement>(null);
  const [moreBelow, setMoreBelow] = useState(false);
  const measure = useCallback(() => {
    const el = words.current;
    if (!el) return;
    const room = el.scrollHeight - el.clientHeight;
    setMoreBelow(room - el.scrollTop > 1);
    if (rail.current && thumb.current) {
      rail.current.hidden = room <= 1;
      const travel = Math.max(0, rail.current.clientHeight - thumb.current.offsetHeight - 4);
      thumb.current.style.transform = `translateY(${room > 0 ? Math.min(1, Math.max(0, el.scrollTop / room)) * travel : 0}px)`;
    }
    const card = el.closest<HTMLElement>('[data-pitch-card]');
    const frame = el.closest<HTMLElement>('.ci-pitch__frame');
    if (card && frame) {
      const base = parseFloat(getComputedStyle(card).minHeight) || card.offsetHeight;
      frame.style.setProperty('--card-grow', `${Math.max(0, card.offsetHeight - base)}px`);
    }
  }, []);
  useLayoutEffect(() => {
    const el = words.current;
    measure();
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null;
    if (el) observer?.observe(el);
    if (el?.firstElementChild) observer?.observe(el.firstElementChild);
    document.fonts?.addEventListener?.('loadingdone', measure);
    const frame = el?.closest<HTMLElement>('.ci-pitch__frame');
    return () => {
      observer?.disconnect();
      document.fonts?.removeEventListener?.('loadingdone', measure);
      frame?.style.removeProperty('--card-grow');
    };
  }, [measure]);
  return <div className={`ci-pitch__card${sticker ? '' : ' is-plain'}`} data-pitch-in data-pitch-card data-more-below={moreBelow || undefined}>
    <div className="ci-pitch__words" ref={words} onScroll={measure}><p>{children}</p></div>
    <span className="ci-pitch__rail" ref={rail} aria-hidden="true" hidden><span ref={thumb} /></span>
    {sticker && <span className="ci-pitch__sticker" data-pitch-pop>
      <ClipSticker key={sticker} className="ci-pitch__sticker-clip" {...ANSWER_STICKERS[sticker]} />
    </span>}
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
