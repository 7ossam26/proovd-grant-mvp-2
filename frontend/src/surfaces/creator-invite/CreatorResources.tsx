import { Fragment, useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { SupportBookReader, type BookOrigin, type SupportBook } from '../founder-flow/SupportBookReader.js';
import '../founder-flow/support-bookshelf.css';
import { CreatorPhoto, inviteGsap } from './InviteChrome.js';
import { onScreen } from './card-reveal.js';
import { Blank, CREATOR_GUIDES, GuideWords, guidesCsv, type CreatorGuide } from './creator-guides.js';
import { slugOf } from './campaign-manage-data.js';
import { saveFile } from './zip.js';
import type { Invite } from './invite.js';
import { useScrollToHash } from './scroll-to-hash.js';
import './creator-resources.css';

/**
 * Resources: Proovd's own help for selling, the same for every campaign.
 * First, how to sell a pre-order to viewers, founder first: four beats,
 * then the questions they'll ask. Then the creator library, books like the
 * founder flow's that open in its reader. A campaign's own scripts, hooks,
 * assets and content calendar are on that campaign's page.
 */
export function CreatorResources({ invite }: { invite: Invite }) {
  const root = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => (root.current ? arrive(root.current) : undefined), []);
  // A task on Money made opens the answers for the comments (`#asks`).
  useScrollToHash();
  return <div className="ci-resources" ref={root}>
    <h1 className="sr-only">Resources</h1>
    <Sell />
    <Asks invite={invite} />
    <Library />
  </div>;
}

/* ── How to sell Proovd ─────────────────────────────────────────────────── */

/*
 * The four beats, as the owner approved them (2026-11-29). They go in the
 * order that earns trust, not by the second: the founder the Creator chose to
 * partner with, what they're building, a plain pre-order with the risk taken
 * away, then the link. Nothing the Creator says names Proovd, and nothing
 * claims more than is true for every Creator (a partnership they chose, not a
 * friendship). What they say about paying keeps to the reservation model: the
 * card saved and nothing charged today, a $3 reservation fee only if enough
 * people reserve, and the app's price only once it's built, with a chance to
 * cancel first.
 */
const BEATS: readonly { title: string; line: string; say: ReactNode; sticker: string; tall: number; tilt: string }[] = [
  {
    title: 'Introduce your partner',
    line: 'Start with the founder, not the app. Say who they are, why you said yes to working with them, and how you’re working together. Only say what’s true: if you’ve talked with them, say so; if what won you over was their pitch, say what in it did.',
    say: <>I’m partnering with <Blank>the founder</Blank> on <Blank>the app</Blank>. I said yes because <Blank>what won you over</Blank>.</>,
    sticker: '/assets/sticker-problem.webp',
    tall: 236,
    tilt: '-7deg',
  },
  {
    title: 'Show what they’re building',
    line: 'Show their demo or mockups, and say what problem it fixes, in your viewers’ words.',
    say: <>If you’ve ever <Blank>lost a night to editing</Blank>, this is for you. Here’s what it’ll do.</>,
    sticker: '/assets/founder-home/post-course-sticker.webp',
    tall: 220,
    tilt: '5deg',
  },
  {
    /*
     * What it costs, as simply as a mom would follow it (2026-11-29, the owner: "so simple a mom can understand
     * it"). Chosen by a panel of copywriters and judges, then read by non-expert readers who all got every money
     * question right on one read: nothing today, nothing at all unless the goal is reached, $3 then, and the app's
     * price once it's out unless they cancel. The number is the campaign's own goal.
     */
    title: 'Say what it costs',
    line: 'It’s the first thing viewers wonder, so tell them before they ask. Use your campaign’s goal for the number.',
    // The $3 holds their spot until the app is out, and the rest is paid once it works (2026-11-29, the owner's words).
    say: <>You pay nothing today, and nothing at all unless <Blank>300</Blank> people pre-order. Then it’s $3 to hold your spot until the app is out. Once it’s out and fully working, you pay the rest, unless you cancel.</>,
    sticker: '/assets/piggy.webp',
    tall: 168,
    tilt: '-5deg',
  },
  {
    title: 'Make it easy',
    line: 'Say where your link is and when pre-orders close. Your link is how they reserve, and how your reservations count.',
    say: <>Link’s in my bio. Pre-orders close <Blank>the close date</Blank>.</>,
    sticker: '/assets/pie-cursor.webp',
    tall: 200,
    tilt: '7deg',
  },
];

function Sell() {
  return <section className="ci-sell" aria-labelledby="ci-sell-title">
    <h2 className="ci-sell__title" id="ci-sell-title">
      {/* The guide is the affiliate's, so it names what they are selling (2026-11-29, the owner); what they say to viewers still doesn't. */}
      <Words text="How to sell a" /> <Lettered>Proovd campaign</Lettered> <Words text="to your viewers" />
    </h2>
    <p className="ci-sell__lead">Your viewers trust you. Open with the founder you chose to partner with, then show them the pre-order is as safe as it is.</p>
    <ol className="ci-beats" aria-label="Four beats, about thirty seconds">
      {BEATS.map((beat, index) => <li key={beat.title} className="ci-beat" style={{ '--tall': beat.tall, '--tilt': beat.tilt } as CSSProperties}>
        <span className="ci-beat__sticker" aria-hidden="true"><img src={beat.sticker} alt="" /></span>
        <span className="ci-beat__time">Step {index + 1}</span>
        <h3>{beat.title}</h3>
        <p>{beat.line}</p>
        <figure className="ci-say">
          <figcaption>Say it like this</figcaption>
          <blockquote>“{beat.say}”</blockquote>
        </figure>
      </li>)}
    </ol>
  </section>;
}

/** Words that rise into place from behind their own edge, as the invitation's do. */
function Words({ text }: { text: string }) {
  return <>{text.split(' ').map((word, index) => <Fragment key={index}>
    {index > 0 && ' '}
    <span className="ci-word"><span className="ci-word__in">{word}</span></span>
  </Fragment>)}</>;
}

/** A word lettered like the invitation's Accept Invite: a mint outline under a pale fill, with its sheen. */
function Lettered({ children }: { children: string }) {
  return <span className="ci-lettered" data-lettered>
    <span className="ci-lettered__stroke" aria-hidden="true">{children}</span>
    <span className="ci-lettered__fill">{children}</span>
    <span className="ci-lettered__shine" aria-hidden="true">{children}</span>
  </span>;
}

/* ── What they'll ask ───────────────────────────────────────────────────── */

/*
 * The answers, as the owner approved them (2026-11-29): the reservation model
 * in the Creator's own words, never naming Proovd, and the founder as the
 * partner the Creator chose. A blank is for the founder's name.
 */
const ASKS: readonly { face: string; who: string; when: string; likes: number; ask: string; answer: ReactNode }[] = [
  {
    face: '/assets/creator-matches/avatar-1.png',
    who: '@jules.makes',
    when: '2h',
    likes: 214,
    ask: 'wait do i pay now??',
    answer: 'Nope, your card’s just saved. If it hits its goal it’s a $3 reservation fee, and the rest only once the app is built. If it doesn’t hit its goal, you pay nothing.',
  },
  {
    face: '/assets/creator-matches/avatar-2.png',
    who: '@samir.plays',
    when: '1h',
    likes: 96,
    ask: 'is this legit?',
    answer: <>Yep. I chose to partner with <Blank>the founder</Blank> on this. It’s a pre-order: you get updates while it’s built, and the full price is only charged once it does what was promised.</>,
  },
  {
    face: '/assets/founder-home/creator-hoops.webp',
    who: '@nina.outside',
    when: '48m',
    likes: 61,
    ask: 'can i change my mind later?',
    answer: 'Yes. Cancel before pre-orders close and you pay nothing. After that you can still cancel any time before the full charge, and you’ll get a heads-up first. The $3 fee just isn’t refunded.',
  },
  {
    face: '/assets/creator-matches/avatar-6.png',
    who: '@okaykai',
    when: '12m',
    likes: 38,
    ask: 'what if they never build it',
    answer: <>Then you’re never charged for it. <Blank>The founder</Blank> has 90 days, and it’s checked against what they promised before anyone pays the rest.</>,
  },
];

/** The same worked examples and answers in the compact pitch reader. */
export function SellingGuide() {
  return <>
    <details><summary>How to introduce a Proovd campaign</summary>
      {BEATS.map(beat => <section key={beat.title}><h3>{beat.title}</h3><p>{beat.line}</p><blockquote>{beat.say}</blockquote></section>)}
    </details>
    <details><summary>Answers for your comments</summary>
      <dl>{ASKS.map(item => <div key={item.ask}><dt>{item.ask}</dt><dd>{item.answer}</dd></div>)}</dl>
    </details>
  </>;
}

function Asks({ invite }: { invite: Invite }) {
  const handle = invite.profile.handle || invite.profile.firstName || 'You';
  return <section className="ci-asks" aria-labelledby="ci-asks-title" id="asks">
    <div className="ci-resources__head">
      <h2 className="ci-resources__title" id="ci-asks-title">What they’ll ask in the comments</h2>
      <p className="ci-resources__lead">Have the answers ready. Pin the one you get most.</p>
    </div>
    <ul className="ci-asks__list">
      {ASKS.map(item => <li key={item.who} className="ci-ask">
        <div className="ci-ask__comment">
          <img className="ci-ask__face" src={item.face} alt="" />
          <div className="ci-ask__words">
            <p className="ci-ask__who">{item.who} <span>{item.when}</span></p>
            <p className="ci-ask__text">{item.ask}</p>
          </div>
          <span className="ci-ask__likes" aria-hidden="true"><HeartIcon />{item.likes}</span>
        </div>
        <div className="ci-ask__reply">
          <CreatorPhoto invite={invite} className="ci-ask__face" />
          <div className="ci-ask__words">
            <p className="ci-ask__who">{handle} <span className="ci-ask__badge">Creator</span></p>
            <p className="ci-ask__text">{item.answer}</p>
          </div>
        </div>
      </li>)}
    </ul>
    <p className="ci-asks__note">Not sure? Send them to the pre-order page. The $3 fee, when the rest is charged, and the close date are all there before anyone reserves.</p>
  </section>;
}

function HeartIcon() {
  return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20.3s-7.6-4.6-7.6-10.3A4.3 4.3 0 0 1 12 7.5a4.3 4.3 0 0 1 7.6 2.5c0 5.7-7.6 10.3-7.6 10.3Z" /></svg>;
}

/* ── The creator library ────────────────────────────────────────────────── */

/** Says "Downloaded" for a moment after a download, by which one it was. */
function useSaved() {
  const [saved, setSaved] = useState<string | null>(null);
  useEffect(() => {
    if (!saved) return undefined;
    const timer = window.setTimeout(() => setSaved(null), 2000);
    return () => window.clearTimeout(timer);
  }, [saved]);
  const download = (key: string, guides: readonly CreatorGuide[], name: string) => {
    // With a byte order mark, so a spreadsheet opens the curly quotes and arrows as written.
    saveFile(name, new Blob(['﻿', guidesCsv(guides)], { type: 'text/csv;charset=utf-8' }));
    setSaved(key);
  };
  return { saved, download };
}

function Library() {
  const { saved, download } = useSaved();
  return <section className="ci-library" aria-labelledby="ci-library-title">
    <div className="ci-resources__head">
      <h2 className="ci-resources__title" id="ci-library-title">The creator library</h2>
      <p className="ci-resources__lead">Guides for every campaign you run. Each campaign’s own scripts and hooks are on its page in Management.</p>
      <button type="button" className="ci-library__all" onClick={() => download('all', CREATOR_GUIDES, 'proovd-creator-guides.csv')}>
        {saved === 'all' ? <CheckIcon /> : <DownloadIcon />}{saved === 'all' ? 'Downloaded' : 'Download all as CSV'}
      </button>
    </div>
    <GuideShelf />
  </section>;
}

/**
 * The guides on a shelf, covers out. One lifts as it's pointed at; pressed,
 * it flies off the shelf into the founder flow's reader and opens, and flies
 * back when it's closed. On a phone it opens as one page. Each downloads as a
 * CSV from under it. Resources has it under the library's title; a founder's
 * pitch and application have it in what Proovd made ready (2026-11-30). The
 * reader is drawn on the page itself, so a frame it sits in can't hold it.
 */
export function GuideShelf() {
  const shelf = useRef<HTMLUListElement>(null);
  const [reading, setReading] = useState<{ guide: CreatorGuide; book: SupportBook; origin: BookOrigin } | null>(null);
  const close = useCallback(() => setReading(null), []);
  const readingId = reading?.guide.id;
  const returnTarget = useCallback(() => shelf.current?.querySelector<HTMLElement>(`[data-guide="${readingId}"]`) ?? null, [readingId]);
  const { saved, download } = useSaved();
  const open = (guide: CreatorGuide, trigger: HTMLElement) => {
    const box = trigger.getBoundingClientRect();
    setReading({
      guide,
      book: { page: guide.id, file: guide.id, title: guide.title, color: guide.color },
      origin: { x: box.x + box.width / 2, y: box.y + box.height / 2, height: box.height, spine: false },
    });
  };
  return <>
    <ul className="ci-shelf" ref={shelf}>
      {CREATOR_GUIDES.map(guide => <li key={guide.id} className="ci-book" data-reading={readingId === guide.id || undefined}>
        <div className="ci-book__face">
          <div className="ci-book__lift"><GuideCover guide={guide} /></div>
          <button type="button" className="ci-book__open" data-guide={guide.id} aria-label={`Open ${guide.title}`} onClick={event => open(guide, event.currentTarget)} />
        </div>
        <button
          type="button"
          className="ci-book__csv"
          aria-label={saved === guide.id ? `${guide.title} downloaded` : `Download ${guide.title} as CSV`}
          onClick={() => download(guide.id, [guide], `proovd-${slugOf(guide.title)}.csv`)}
        >
          {saved === guide.id ? <CheckIcon /> : <DownloadIcon />}<span aria-hidden="true">{saved === guide.id ? 'Downloaded' : <><span className="ci-book__csv-verb">Download </span>CSV</>}</span>
        </button>
      </li>)}
    </ul>
    <Tones />
    {reading && createPortal(<SupportBookReader
      className="ci-guide-reader"
      book={reading.book}
      origin={reading.origin}
      param=""
      onClose={close}
      returnTarget={returnTarget}
      returnSpine={false}
      face={<GuideCover guide={reading.guide} />}
      pages={{ left: <GuideWords blocks={reading.guide.left} />, right: <GuideWords blocks={reading.guide.right} /> }}
      singlePageMedia="(max-width: 900px), (pointer:coarse) and (max-height:500px) and (max-width:960px)"
    />, document.body)}
  </>;
}

function DownloadIcon() {
  return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v11M7 10.5l5 5 5-5M5 20h14" /></svg>;
}
function CheckIcon() {
  return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5" /></svg>;
}

/** A guide's cover, drawn as the founder flow's support books are, at whatever size it's given. */
function GuideCover({ guide }: { guide: CreatorGuide }) {
  const { sticker } = guide;
  return <div className="ci-cover" style={{ '--cover': guide.color } as CSSProperties} aria-hidden="true">
    <div className="ci-cover__words">
      <span className="ci-cover__author">Seif Shahin</span>
      <span className="ci-cover__title">{guide.title}</span>
      <span className="ci-cover__kind">Proovd Creator Guide</span>
    </div>
    <img
      className="ci-cover__sticker"
      src={sticker.src}
      alt=""
      style={{ left: sticker.left, bottom: sticker.bottom, width: sticker.width, rotate: sticker.turn, filter: `url(#ci-tone-${guide.id})` }}
    />
  </div>;
}

/**
 * Each cover's sticker in that cover's colour, as on the founder flow's books:
 * the flocked green made grey, its drawing turned the cover's colour and the
 * sticker itself kept white.
 */
function Tones() {
  return <svg className="ci-tones" aria-hidden="true" focusable="false">
    <defs>{CREATOR_GUIDES.map(guide => {
      const [r, g, b] = [1, 3, 5].map(at => (parseInt(guide.color.slice(at, at + 2), 16) / 255).toFixed(3));
      return <filter key={guide.id} id={`ci-tone-${guide.id}`} colorInterpolationFilters="sRGB">
        <feColorMatrix type="matrix" values=".2126 .7152 .0722 0 0 .2126 .7152 .0722 0 0 .2126 .7152 .0722 0 0 0 0 0 1 0" />
        <feComponentTransfer>
          <feFuncR type="linear" slope={TONE_SLOPE} intercept={TONE_INTERCEPT} />
          <feFuncG type="linear" slope={TONE_SLOPE} intercept={TONE_INTERCEPT} />
          <feFuncB type="linear" slope={TONE_SLOPE} intercept={TONE_INTERCEPT} />
        </feComponentTransfer>
        <feComponentTransfer>
          <feFuncR type="table" tableValues={`${r} 1`} />
          <feFuncG type="table" tableValues={`${g} 1`} />
          <feFuncB type="table" tableValues={`${b} 1`} />
        </feComponentTransfer>
      </filter>;
    })}</defs>
  </svg>;
}
/* Grey up to the drawing's lightest green is the cover's colour; from there to the sticker's white it fades to white. */
const TONE_FROM = 0.8;
const TONE_TO = 0.95;
const TONE_SLOPE = 1 / (TONE_TO - TONE_FROM);
const TONE_INTERCEPT = -TONE_FROM / (TONE_TO - TONE_FROM);

/* ── Arriving ───────────────────────────────────────────────────────────── */

/**
 * The page arrives in the invitation's motion language: the title's words
 * rise from behind their own edge, Proovd slaps on like a sticker, and the
 * beats on screen come up one after another, each sticker landing on its
 * card. Nothing below the screen waits to be shown.
 */
function arrive(page: HTMLElement): (() => void) | undefined {
  const gsap = inviteGsap();
  if (!gsap) return undefined;
  const title = page.querySelector('.ci-sell__title');
  const titleShown = Boolean(title && onScreen(title));
  const words = titleShown ? Array.from(page.querySelectorAll('.ci-sell__title .ci-word__in')) : [];
  const lettered = titleShown ? page.querySelector('[data-lettered]') : null;
  const lead = [page.querySelector('.ci-sell__lead')].find(item => item && onScreen(item)) ?? null;
  const beats = Array.from(page.querySelectorAll<HTMLElement>('.ci-beat')).filter(onScreen);
  const stickers = beats.map(beat => beat.querySelector('.ci-beat__sticker')).filter(Boolean);
  const moved = [...words, lettered, lead, ...beats, ...stickers].filter(Boolean);
  const finish = () => gsap.set(moved, { clearProps: 'transform,opacity,visibility' });
  const intro = gsap.timeline({ defaults: { ease: 'expo.out' }, onComplete: finish });
  if (words.length) intro.fromTo(words, { yPercent: 105 }, { yPercent: 0, duration: 0.9, stagger: 0.045 }, 0);
  if (lettered) intro.fromTo(lettered, { scale: 1.45, rotation: -9, autoAlpha: 0 }, { scale: 1, rotation: 0, autoAlpha: 1, duration: 0.6, ease: 'back.out(1.7)' }, 0.2);
  if (lead) intro.fromTo(lead, { y: 26, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 0.8 }, 0.3);
  if (beats.length) intro.fromTo(beats, { y: 70, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 0.9, stagger: 0.07 }, 0.36);
  if (stickers.length) intro.fromTo(stickers, { scale: 1.5, rotation: -14, autoAlpha: 0 }, { scale: 1, rotation: 0, autoAlpha: 1, duration: 0.55, ease: 'back.out(1.8)', stagger: 0.07 }, 0.52);
  return () => { intro.kill(); finish(); };
}
