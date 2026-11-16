import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useParams } from 'react-router';
import { founderDashboardPath } from '@proovd/shared';
import { motionLive } from '../../components/anim.js';
import { SurfaceLoading } from '../../features/public/states.js';
import { useSession } from '../../lib/session.js';
import { fetchMatches, fetchWorkspace } from '../founder/api.js';
import { FlowPage, useFlowNav } from './FlowPage.js';
import { PITCH_DEMO } from './referenceWalkthrough.js';
import { founderPracticePath } from '../tour/tours.js';
import './campaign-ready.css';

const EMAILS = ['seif@proovd.co', 'ahmed@proovd.co', 'hoss@proovd.co'];
const SIGNATURE_FAMILY = 'Betania Patmos';
const SIGNATURE_FONT_URL = `https://fonts.googleapis.com/css2?family=Betania+Patmos&text=${encodeURIComponent('Seif ShahinCEO')}&display=swap`;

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
  // The sample campaign has its six sample affiliates to choose from.
  const [hasMatches, setHasMatches] = useState(sample);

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
      .catch(() => undefined);
    return () => { cancelled = true; };
  }, [campaignId, sample]);

  if (!loaded) return <SurfaceLoading subject="your letter" reference="Your campaign" />;
  const accountName = session.status === 'authenticated' ? session.account.name : '';
  const firstName = sample ? 'Mohab' : accountName.trim().split(/\s+/)[0] ?? '';
  return <FlowPage pageId="campaign-ready" param={campaignId}><CampaignReadyLoader firstName={firstName} company={company} hasMatches={hasMatches} /></FlowPage>;
}

function CampaignReadyLoader({ firstName, company, hasMatches }: { firstName: string; company: string | null; hasMatches: boolean }) {
  const { leave, leaveToPage, param } = useFlowNav();
  return <CampaignReadyScreen firstName={firstName} company={company} onBegin={() => (hasMatches ? leaveToPage('live') : leave(PITCH_DEMO ? founderPracticePath(param) : founderDashboardPath(param)))} />;
}

export function CampaignReadyScreen({ firstName, company, onBegin }: {
  firstName: string; company: string | null; onBegin: () => void;
}) {
  const root = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const signatureFont = loadSignatureFont();
    return root.current ? letterEntrance(root.current, signatureFont) : undefined;
  }, []);

  return <div className="campaign-ready" ref={root} data-page-stage>
    <img className="campaign-ready__sky" src="/assets/campaign-ready-sky.webp" alt="" />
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
          <p className="campaign-ready__signature">Seif Shahin</p>
          <p className="campaign-ready__role">CEO</p>
        </div>
      </article>
      <button type="button" className="campaign-ready__begin" onClick={onBegin}>Begin Tour</button>
    </div>
  </div>;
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
  return signatureFontLink.then(() => document.fonts?.load(`400 38px "${SIGNATURE_FAMILY}"`, 'Seif Shahin'));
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
type SplitTextCtor = new (target: Element[], vars: Vars) => { lines: Element[]; revert: () => void };

const ENTRANCE_FONT_WAIT_MS = 1200;
/** Seconds per character: the whole letter types in about two seconds. */
const TYPE_CHAR = 0.003;
const CHAR_CLASS = 'campaign-ready__ch';
const CARET_CLASS = 'campaign-ready__ch--caret';
// The signature writes itself: "Seif", a beat while the pen lifts, then "Shahin".
const SIGNATURE_HIDDEN = 'inset(-30% 100% -40% -5%)';
const SIGNATURE_FIRST_NAME = 'inset(-30% 67% -40% -5%)';
const SIGNATURE_WRITTEN = 'inset(-30% -5% -40% -5%)';

/**
 * Delivered, then typed, then signed: the card lands like paper set on a desk,
 * the letter types itself out quickly behind a mint caret, paragraph by
 * paragraph (2026-11-16), and the signature is written last.
 * Nothing loops. Every element is visible by default, so without GSAP or with
 * reduced motion the finished letter is simply there.
 */
function letterEntrance(root: HTMLElement, signatureFont: Promise<unknown>): () => void {
  const gsap = (window as unknown as { gsap?: Gsap }).gsap;
  if (!gsap || !motionLive()) return () => undefined;

  const all = (name: string) => Array.from(root.querySelectorAll(`.campaign-ready__${name}`));
  const sky = all('sky');
  const card = all('card');
  const greeting = all('greeting');
  const aside = all('aside');
  const paragraphs = all('paragraph');
  const emails = all('email');
  const signature = all('signature');
  const role = all('role');
  const begin = all('begin');
  const staged = [...card, ...greeting, ...aside, ...paragraphs, ...emails, ...role, ...begin];

  gsap.set(staged, { autoAlpha: 0 });
  gsap.set(sky, { scale: 1.1 });
  gsap.set(card, { '--stroke': 0 });
  gsap.set(signature, { clipPath: SIGNATURE_HIDDEN });

  let cancelled = false;
  let timeline: Timeline | null = null;
  let split: { lines: Element[]; revert: () => void } | null = null;
  let caretAt: Element | null = null;
  const caret = (el: Element | null) => {
    caretAt?.classList.remove(CARET_CLASS);
    caretAt = el;
    el?.classList.add(CARET_CLASS);
  };
  const settle = () => {
    caret(null);
    split?.revert();
    split = null;
    gsap.set([...staged, ...sky, ...signature], { clearProps: 'all' });
  };

  const decoded = (sky[0] as HTMLImageElement).decode?.().catch(() => undefined);
  void Promise.race([
    Promise.all([decoded, signatureFont, document.fonts?.ready]),
    new Promise(resolve => window.setTimeout(resolve, ENTRANCE_FONT_WAIT_MS)),
  ]).then(() => {
    if (cancelled) return;
    const SplitText = (window as unknown as { SplitText?: SplitTextCtor }).SplitText;
    // Typed in reading order: the greeting, its aside, each paragraph, each email.
    const typed = [...greeting, ...aside, ...paragraphs, ...emails];
    split = SplitText ? new SplitText(typed, { type: 'words,chars', charsClass: CHAR_CLASS }) : null;
    const runs = split ? typed.map(el => Array.from(el.querySelectorAll<HTMLElement>('.' + CHAR_CLASS))) : [];
    if (split) {
      runs.flat().forEach(ch => { ch.style.visibility = 'hidden'; });
      gsap.set(typed, { autoAlpha: 1 });
    }
    const distance = Math.min(window.innerHeight * 0.14, 120);

    const tl = gsap.timeline({ defaults: { ease: 'power3.out' }, onComplete: settle });
    timeline = tl;
    tl.fromTo(sky, { scale: 1.1 }, { scale: 1, duration: 2.6, ease: 'power2.out' }, 0)
      .to(card, { autoAlpha: 1, duration: 0.3, ease: 'none' }, 0.1)
      .fromTo(card,
        { y: distance, rotation: -2.2, scale: 0.965, transformOrigin: '50% 100%' },
        { y: 0, rotation: 0, scale: 1, duration: 1, ease: 'back.out(1.3)' }, 0.1)
      .fromTo(card, { '--stroke': 0 }, { '--stroke': 1, duration: 0.55, ease: 'power2.out' }, 0.5);

    // The typewriter: one run per block, a short beat between blocks (a
    // slightly longer one before the aside and the emails), each character
    // shown as the run passes it and the caret on the last one shown.
    let at = 0.62;
    if (split) {
      runs.forEach((chars, index) => {
        const el = typed[index];
        if (index > 0) at += el && (aside.includes(el) || el === emails[0]) ? 0.16 : emails.includes(el as Element) ? 0.04 : 0.09;
        const state = { n: 0 };
        let shown = 0;
        const duration = Math.max(0.1, chars.length * TYPE_CHAR);
        tl.to(state, {
          n: chars.length, duration, ease: 'none',
          onUpdate: () => {
            const upTo = Math.min(chars.length, Math.ceil(state.n));
            for (; shown < upTo; shown++) chars[shown]!.style.visibility = 'visible';
            if (upTo) caret(chars[upTo - 1] ?? null);
          },
        }, at);
        at += duration;
      });
      tl.to({}, { duration: 0.01, onComplete: () => caret(null) }, at + 0.12);
    } else {
      tl.fromTo([...greeting, ...aside], { y: 14 }, { autoAlpha: 1, y: 0, duration: 0.5, stagger: 0.3 }, 0.62)
        .fromTo(paragraphs, { y: 16 }, { autoAlpha: 1, y: 0, duration: 0.55, stagger: 0.12 }, 1.05)
        .fromTo(emails, { y: 10 }, { autoAlpha: 1, y: 0, duration: 0.42, stagger: 0.07 }, 1.85);
      at = 2.05;
    }

    tl.to(signature, {
        keyframes: [
          { clipPath: SIGNATURE_FIRST_NAME, duration: 0.34, ease: 'power1.inOut' },
          { clipPath: SIGNATURE_FIRST_NAME, duration: 0.09 },
          { clipPath: SIGNATURE_WRITTEN, duration: 0.5, ease: 'power1.inOut' },
        ],
      }, at + 0.1)
      .fromTo(role, { y: 5 }, { autoAlpha: 1, y: 0, duration: 0.35 }, at + 0.87)
      .fromTo(begin, { y: 36, scale: 0.96 }, { autoAlpha: 1, y: 0, scale: 1, duration: 0.65, ease: 'back.out(1.7)' }, at + 0.97);
  });

  return () => {
    cancelled = true;
    timeline?.kill();
    settle();
  };
}
