import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useParams } from 'react-router';
import { founderDashboardPath } from '@proovd/shared';
import { motionLive } from '../../components/anim.js';
import { SurfaceLoading } from '../../features/public/states.js';
import { useSession } from '../../lib/session.js';
import { fetchMatches, fetchWorkspace } from '../founder/api.js';
import { FlowPage, useFlowNav } from './FlowPage.js';
import { PITCH_DEMO } from './referenceWalkthrough.js';
import { founderPracticePath } from '../tour/tours.js';
import { SIGNATURE_BOX, SIGNATURE_STROKES } from './signaturePaths.js';
import './campaign-ready.css';

const EMAILS = ['seif@proovd.co', 'ahmed@proovd.co', 'hoss@proovd.co'];
const SIGNATURE_FAMILY = 'Betania Patmos';
// The name is drawn from pen strokes everywhere (signaturePaths.ts); a computer sets only "CEO" in the script.
const SIGNATURE_FONT_URL = `https://fonts.googleapis.com/css2?family=Betania+Patmos&text=${encodeURIComponent('CEO')}&display=swap`;

/**
 * Where the approval email lands: the founders' note. Begin Tour then goes to
 * the affiliates Proovd set for this campaign — the parade and "Choose your
 * affiliates" — and on to the homepage's practice run; with no affiliate set
 * yet, straight to the practice run (2026-11-16). The practice run is on the
 * designed homepage, which is the pitch build's: a production Founder goes to
 * their dashboard.
 */
export function CampaignReadyStep() {
  const { campaignId = '' } = useParams();
  const { session } = useSession();
  const sample = PITCH_DEMO && campaignId === 'reference';
  const [company, setCompany] = useState<string | null>(sample ? 'Datalink' : null);
  const [loaded, setLoaded] = useState(sample);
  // The sample campaign has its six sample affiliates to choose from. A real one's are not known until the matches are
  // read (null till then): the letter does not wait for them, Begin Tour does.
  const [hasMatches, setHasMatches] = useState<boolean | null>(sample ? true : null);

  useEffect(() => {
    if (sample) return;
    let cancelled = false;
    // The letter still reads properly without the company name, so a failed read never blocks it.
    fetchWorkspace(campaignId)
      .then(({ workspace }) => { if (!cancelled) setCompany(workspace.businessName?.trim() || null); })
      .catch(() => undefined)
      .finally(() => { if (!cancelled) setLoaded(true); });
    // Nor does this one: without an answer the tour simply starts at the homepage.
    fetchMatches(campaignId)
      .then(({ matches }) => { if (!cancelled) setHasMatches(matches.some(match => match.state !== 'ended')); })
      .catch(() => { if (!cancelled) setHasMatches(false); });
    return () => { cancelled = true; };
  }, [campaignId, sample]);

  if (!loaded) return <SurfaceLoading subject="your letter" reference="Your campaign" />;
  const accountName = session.status === 'authenticated' ? session.account.name : '';
  const firstName = sample ? 'Mohab' : accountName.trim().split(/\s+/)[0] ?? '';
  return <FlowPage pageId="campaign-ready" param={campaignId}><CampaignReadyLoader firstName={firstName} company={company} hasMatches={hasMatches} /></FlowPage>;
}

/**
 * Begin Tour goes to the affiliates when there are some, else to the homepage, and so it waits for that answer: pressed
 * before it came, it goes the moment it does (2026-11-27: on a phone over Wi-Fi a campaign's matches, a few megabytes
 * of pictures, were still arriving when the button rose, and the tour went on as if there were none, past the parade
 * and the matches).
 */
function CampaignReadyLoader({ firstName, company, hasMatches }: { firstName: string; company: string | null; hasMatches: boolean | null }) {
  const { leave, leaveToPage, param } = useFlowNav();
  const [waiting, setWaiting] = useState(false);
  const gone = useRef(false);
  const begin = useCallback((matched: boolean) => {
    if (gone.current) return;
    gone.current = true;
    if (matched) leaveToPage('live');
    else leave(PITCH_DEMO ? founderPracticePath(param) : founderDashboardPath(param));
  }, [leave, leaveToPage, param]);
  useEffect(() => { if (waiting && hasMatches !== null) begin(hasMatches); }, [waiting, hasMatches, begin]);
  return <CampaignReadyScreen firstName={firstName} company={company} waiting={waiting} onBegin={() => (hasMatches === null ? setWaiting(true) : begin(hasMatches))} />;
}

export function CampaignReadyScreen({ firstName, company, onBegin, waiting = false }: {
  firstName: string; company: string | null; onBegin: () => void;
  /** Begin Tour was pressed and is waiting to know where the tour starts. */
  waiting?: boolean;
}) {
  const root = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    // A phone draws "CEO" from pen strokes too, so only a computer needs the script, for that one line.
    const signatureFont = window.matchMedia?.(PHONE).matches ? Promise.resolve() : loadSignatureFont();
    return root.current ? letterEntrance(root.current, signatureFont) : undefined;
  }, []);

  return <div className="campaign-ready" ref={root} data-page-stage>
    {/* Its sky (2026-12-03): a tall one for phones held upright, clouds in its corners, as the setup welcome's. */}
    <picture>
      <source media="(max-width: 600px)" srcSet="/assets/campaign-ready-sky-phone.webp" />
      <img className="campaign-ready__sky" src="/assets/campaign-ready-sky.webp" alt="" />
    </picture>
    <div className="campaign-ready__stage">
      <article className="campaign-ready__card">
        <h1>
          <span className="campaign-ready__greeting">{firstName ? `Hi ${firstName}, I’m Seif.` : 'Hi, I’m Seif.'}</span>{' '}
          <span className="campaign-ready__aside">(You’re in btw you can totally skip this message)</span>
        </h1>
        <p className="campaign-ready__paragraph">My cofounders and I have worked on three startups together, and somehow we’re still friends.</p>
        <p className="campaign-ready__paragraph">We built Proovd because we wanted it ourselves at your stage and we put real care into every corner of it.</p>
        <p className="campaign-ready__paragraph">By now you’ve probably realized we handpicked you for one of our first campaigns, We genuinely would love to watch {company ?? 'your campaign'} grow, and we’d happily help with anything you need.</p>
        <p className="campaign-ready__paragraph">Here are our emails. Shoot us an email for help with anything, even stuff that has nothing to do with Proovd. We actually reply.</p>
        <p className="campaign-ready__emails">
          {EMAILS.map(email => <a key={email} className="campaign-ready__email" href={`mailto:${email}`}>{email}</a>)}
        </p>
        <div className="campaign-ready__signoff">
          <WrittenSignature />
          <p className="campaign-ready__role" aria-hidden="true">CEO</p>
        </div>
      </article>
      <button type="button" className="campaign-ready__begin" aria-busy={waiting || undefined} onClick={() => { if (!waiting) onBegin(); }}>Begin Tour</button>
    </div>
  </div>;
}

/**
 * The signature as the pen strokes that write it (signaturePaths.ts). Only the name is written; "CEO" appears once
 * the name is signed (2026-11-26, the owner). On a phone "CEO" is drawn beside the name (the title strokes here); a
 * computer keeps its look, "CEO" set in the script on the line under the name (.campaign-ready__role).
 */
function WrittenSignature() {
  return <svg className="campaign-ready__written" viewBox={`0 0 ${SIGNATURE_BOX.width} ${SIGNATURE_BOX.height}`} role="img" aria-label="Seif Shahin, CEO">
    {SIGNATURE_STROKES.filter(stroke => !stroke.title).map(stroke => <path key={stroke.name} className="campaign-ready__pen" d={stroke.d} strokeWidth={stroke.width} data-tap={stroke.tap ? '' : undefined} />)}
    <g className="campaign-ready__title">
      {SIGNATURE_STROKES.filter(stroke => stroke.title).map(stroke => <path key={stroke.name} d={stroke.d} strokeWidth={stroke.width} />)}
    </g>
  </svg>;
}

let signatureFontLink: Promise<unknown> | null = null;

/** Scoped to this page, so the rest of the product doesn't pay for one signature. */
function loadSignatureFont(): Promise<unknown> {
  signatureFontLink ??= new Promise(resolve => {
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = SIGNATURE_FONT_URL;
    link.onload = link.onerror = resolve;
    document.head.append(link);
  });
  return signatureFontLink.then(() => document.fonts?.load(`400 38px "${SIGNATURE_FAMILY}"`, 'CEO'));
}

type Vars = Record<string, unknown>;
interface Timeline {
  fromTo: (target: unknown, from: Vars, to: Vars, at?: number) => Timeline;
  to: (target: unknown, vars: Vars, at?: number) => Timeline;
  kill: () => void;
}
interface Gsap {
  set: (target: unknown, vars: Vars) => void;
  timeline: (vars: Vars) => Timeline;
}
const ENTRANCE_FONT_WAIT_MS = 1200;
/** The phone layout (campaign-ready.css): "CEO" is drawn beside the name there, not set under it. */
const PHONE = '(max-width: 600px), (pointer: coarse) and (max-height: 500px) and (max-width: 960px)';
/** Seconds between one block of the letter and the next. */
const STAGGER = 0.1;
// The name written by hand (signaturePaths.ts). The pen moves at a steady pace (box units a second), lifts briefly
// between strokes, and sets each dot down with a tap: "Seif Shahin" in about three quarters of a second, the pace of a
// hand that signs it every day (2026-11-26, the owner: at 2.9 seconds, then 1.3, it was too slow).
const PEN_SPEED = 6500;
const PEN_LIFT = 0.025;
const PEN_TAP = 0.04;
/** The shortest a stroke takes, so a short one (an S) is still seen being drawn. */
const PEN_MIN = 0.05;
/** How far (box units) an undrawn stroke's dash stays from the stroke, so no tip of it shows before the pen arrives. */
const PEN_CLEAR = 4;

/**
 * Delivered, then written, then signed: the card lands like paper set on a desk, each block of the letter rises into
 * place after the one before, in reading order, and the name is signed by a pen, stroke by stroke, before "CEO"
 * appears and Begin Tour rises (2026-11-26, the owner: the phone's, on a computer too; it replaced a typewriter and a
 * signature wiped in from the left). Nothing loops. Every element is visible by default, so without GSAP or with
 * reduced motion the finished letter is simply there.
 */
function letterEntrance(root: HTMLElement, signatureFont: Promise<unknown>): () => void {
  const gsap = (window as unknown as { gsap?: Gsap }).gsap;
  if (!gsap || !motionLive()) return () => undefined;

  const all = (name: string) => Array.from(root.querySelectorAll(`.campaign-ready__${name}`));
  const sky = all('sky');
  const card = all('card');
  // In reading order: the greeting, its aside, each paragraph, each email.
  const blocks = [...all('greeting'), ...all('aside'), ...all('paragraph'), ...all('email')];
  // "CEO": drawn beside the name on a phone (the signature's title strokes), the script line under it on a computer.
  const title = window.matchMedia?.(PHONE).matches ? all('title') : all('role');
  const begin = all('begin');
  const staged = [...card, ...blocks, ...title, ...begin];
  // Each stroke of the name starts undrawn. Its one dash sits wholly before the stroke's start, PEN_CLEAR short of it,
  // and the gap runs past its end: a dash ending right on the start draws a round dot there in Safari (2026-11-26).
  const pens = Array.from(root.querySelectorAll<SVGPathElement>('.campaign-ready__pen'));
  const penLengths = pens.map(pen => (typeof pen.getTotalLength === 'function' ? pen.getTotalLength() : 0) + 1);

  gsap.set(staged, { autoAlpha: 0 });
  gsap.set(sky, { scale: 1.1 });
  gsap.set(card, { '--stroke': 0 });
  pens.forEach((pen, i) => {
    const length = penLengths[i] ?? 0;
    gsap.set(pen, { strokeDasharray: `${length} ${length + 2 * PEN_CLEAR}`, strokeDashoffset: length + PEN_CLEAR });
  });

  let cancelled = false;
  let timeline: Timeline | null = null;
  const settle = () => gsap.set([...staged, ...sky, ...pens], { clearProps: 'all' });

  const decoded = (sky[0] as HTMLImageElement).decode?.().catch(() => undefined);
  void Promise.race([
    Promise.all([decoded, signatureFont, document.fonts?.ready]),
    new Promise(resolve => window.setTimeout(resolve, ENTRANCE_FONT_WAIT_MS)),
  ]).then(() => {
    if (cancelled) return;
    const distance = Math.min(window.innerHeight * 0.14, 120);
    const tl = gsap.timeline({ defaults: { ease: 'power3.out' }, onComplete: settle });
    timeline = tl;
    tl.fromTo(sky, { scale: 1.1 }, { scale: 1, duration: 2.6, ease: 'power2.out' }, 0)
      .to(card, { autoAlpha: 1, duration: 0.3, ease: 'none' }, 0.1)
      .fromTo(card,
        { y: distance, rotation: -2.2, scale: 0.965, transformOrigin: '50% 100%' },
        { y: 0, rotation: 0, scale: 1, duration: 1, ease: 'back.out(1.3)' }, 0.1)
      .fromTo(card, { '--stroke': 0 }, { '--stroke': 1, duration: 0.55, ease: 'power2.out' }, 0.5)
      // One unbroken cascade as the card settles: each block fades up a few pixels, a tenth of a second apart.
      .fromTo(blocks, { y: 12 }, { autoAlpha: 1, y: 0, duration: 0.7, stagger: STAGGER }, 0.55);

    // The pen starts as the last lines settle and writes the name; then "CEO" fades in and Begin Tour rises.
    let t = 0.55 + STAGGER * (blocks.length - 1) + 0.2;
    pens.forEach((pen, i) => {
      const tap = pen.hasAttribute('data-tap');
      const duration = tap ? PEN_TAP : Math.max(PEN_MIN, (penLengths[i] ?? 0) / PEN_SPEED);
      if (i > 0) t += PEN_LIFT;
      tl.to(pen, { strokeDashoffset: 0, duration, ease: tap ? 'power1.out' : 'sine.inOut' }, t);
      t += duration;
    });
    tl.fromTo(title, { y: 6 }, { autoAlpha: 1, y: 0, duration: 0.35 }, t + 0.05)
      .fromTo(begin, { y: 36, scale: 0.96 }, { autoAlpha: 1, y: 0, scale: 1, duration: 0.65, ease: 'back.out(1.7)' }, t + 0.1);
  });

  return () => {
    cancelled = true;
    timeline?.kill();
    settle();
  };
}
