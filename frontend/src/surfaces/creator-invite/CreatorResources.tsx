import { Fragment, useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { SupportBookReader, type BookOrigin, type SupportBook } from '../founder-flow/SupportBookReader.js';
import '../founder-flow/support-bookshelf.css';
import { CreatorPhoto, inviteGsap, type GsapTimeline } from './InviteChrome.js';
import { onScreen } from './card-reveal.js';
import { Blank, CREATOR_GUIDES, GuideWords, guidesCsv, type CreatorGuide } from './creator-guides.js';
import { slugOf } from './campaign-manage-data.js';
import { saveFile } from './zip.js';
import type { Invite } from './invite.js';
import { useScrollToHash } from './scroll-to-hash.js';
import './creator-resources.css';
import { CheckMark } from '../../components/CheckMark.js';

/**
 * Resources: Proovd's own help for selling, the same for every campaign.
 * First, how to sell a pre-order to viewers, founder first: four beats,
 * then the questions they'll ask. Then the creator library, books like the
 * founder flow's that open in its reader. A campaign's own scripts, hooks,
 * assets and content calendar are on that campaign's page.
 */
export function CreatorResources({ invite }: { invite: Invite }) {
  const root = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const page = root.current;
    if (!page) return undefined;
    const intro = arrive(page);
    const rest = unfold(page);
    return () => { intro?.(); rest?.(); };
  }, []);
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
    sticker: '/assets/beat-partner.webp',
    tall: 190,
    tilt: '-7deg',
  },
  {
    title: 'Show what they’re building',
    line: 'Show their demo or mockups, and say what problem it fixes, in your viewers’ words.',
    say: <>If you’ve ever <Blank>lost a night to editing</Blank>, this is for you. Here’s what it’ll do.</>,
    sticker: '/assets/beat-building.webp',
    tall: 190,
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
    // The $3 holds their spot until the app is out, and the plan is paid once it works (2026-11-29, the owner's words).
    // Since 2026-12-04 the $3 is a fee on top of the plan, not part of it, so "you pay the rest" became "for your plan".
    say: <>You pay nothing today, and nothing at all unless <Blank>300</Blank> people pre-order. Then it’s $3 to hold your spot until the app is out. Once it’s out and fully working, you pay for your plan, unless you cancel.</>,
    sticker: '/assets/beat-costs.webp',
    tall: 186,
    tilt: '-5deg',
  },
  {
    title: 'Make it easy',
    line: 'Say where your link is and when pre-orders close. Your link is how they reserve, and how your reservations count.',
    say: <>Link’s in my bio. Pre-orders close <Blank>the close date</Blank>.</>,
    sticker: '/assets/beat-easy.webp',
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
    answer: 'Nope, your card’s just saved. If it hits its goal it’s a $3 reservation fee, and your plan only once the app is built. If it doesn’t hit its goal, you pay nothing.',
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
    <p className="ci-asks__note">Not sure? Send them to the pre-order page. The $3 fee, when the plan is charged, and the close date are all there before anyone reserves.</p>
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
 * CSV from under it, its button saying just Download. Resources has it under the library's title; a founder's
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
          {/* Just "Download" under each book (owner, 2026-12-03); what it gives is still a CSV, as a screen reader hears. */}
          {saved === guide.id ? <CheckIcon /> : <DownloadIcon />}<span aria-hidden="true">{saved === guide.id ? 'Downloaded' : 'Download'}</span>
        </button>
      </li>)}
    </ul>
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
  return <CheckMark />;
}

/**
 * A guide's cover, drawn as the founder flow's support books are, at whatever size it's given. Its stickers are black
 * and white, laid on with plus-lighter (owner, 2026-12-03): their black adds nothing, so the drawing is the cover's own
 * colour, and their white stays white (creator-resources.css).
 */
function GuideCover({ guide }: { guide: CreatorGuide }) {
  return <div className="ci-cover" style={{ '--cover': guide.color } as CSSProperties} aria-hidden="true">
    <div className="ci-cover__words">
      <span className="ci-cover__author">Seif Shahin</span>
      <span className="ci-cover__title">{guide.title}</span>
      <span className="ci-cover__kind">Proovd Creator Guide</span>
    </div>
    {guide.stickers.map((sticker, index) => <img
      key={index}
      className="ci-cover__sticker"
      src={sticker.src}
      alt=""
      style={{ left: sticker.left, bottom: sticker.bottom, width: sticker.width, rotate: sticker.turn }}
    />)}
  </div>;
}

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

/**
 * The rest of the page comes in as it comes into view, once each (2026-12-03, the owner: "animate everything on this
 * page in smooth and in a way that has personality but is not tacky"), each part in a way of its own: a step's card
 * rises and its sticker lands on it, as the ones at the top do; a section's title and the line under it rise; a
 * question arrives as a thread does, the viewer's comment from the left, its heart popping, then the Creator's reply
 * from the right a beat later; the library's books drop onto their shelf one after another, rocking as they land, and
 * their Downloads come up under them. What is on screen as the page opens comes in just after the title.
 */
function unfold(page: HTMLElement): (() => void) | undefined {
  const gsap = inviteGsap();
  if (!gsap || typeof IntersectionObserver === 'undefined') return undefined;
  type Scene = { hidden: Element[]; moved: Element[]; play: (timeline: GsapTimeline) => void };
  const scenes = new Map<Element, Scene>();
  const all = (root: ParentNode, selector: string) => Array.from(root.querySelectorAll(selector));
  const present = (...items: (Element | null)[]) => items.filter((item): item is Element => item !== null);

  for (const beat of all(page, '.ci-beat')) {
    // The ones on screen now arrive with the title (`arrive`).
    if (onScreen(beat)) continue;
    const sticker = beat.querySelector('.ci-beat__sticker');
    scenes.set(beat, { hidden: [beat], moved: present(beat, sticker), play: timeline => {
      timeline.fromTo(beat, { y: 70, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 0.9, ease: 'expo.out' }, 0);
      if (sticker) timeline.fromTo(sticker, { scale: 1.5, rotation: -14, autoAlpha: 0 }, { scale: 1, rotation: 0, autoAlpha: 1, duration: 0.55, ease: 'back.out(1.8)' }, 0.16);
    } });
  }
  for (const head of all(page, '.ci-resources__head')) {
    const parts = Array.from(head.children);
    scenes.set(head, { hidden: parts, moved: parts, play: timeline => {
      timeline.fromTo(parts, { y: 28, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 0.8, ease: 'expo.out', stagger: 0.08 }, 0);
    } });
  }
  for (const ask of all(page, '.ci-ask')) {
    const comment = ask.querySelector('.ci-ask__comment');
    const heart = ask.querySelector('.ci-ask__likes');
    const reply = ask.querySelector('.ci-ask__reply');
    scenes.set(ask, { hidden: [ask], moved: present(ask, comment, heart, reply), play: timeline => {
      timeline.fromTo(ask, { y: 46, scale: 0.97, autoAlpha: 0 }, { y: 0, scale: 1, autoAlpha: 1, duration: 0.9, ease: 'expo.out' }, 0);
      if (comment) timeline.fromTo(comment, { x: -26, autoAlpha: 0 }, { x: 0, autoAlpha: 1, duration: 0.7, ease: 'expo.out' }, 0.12);
      if (heart) timeline.fromTo(heart, { scale: 0.4, autoAlpha: 0 }, { scale: 1, autoAlpha: 1, duration: 0.6, ease: 'back.out(3)' }, 0.42);
      if (reply) timeline.fromTo(reply, { x: 26, autoAlpha: 0 }, { x: 0, autoAlpha: 1, duration: 0.75, ease: 'expo.out' }, 0.55);
    } });
  }
  const note = page.querySelector('.ci-asks__note');
  if (note) scenes.set(note, { hidden: [note], moved: [note], play: timeline => {
    timeline.fromTo(note, { y: 18, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 0.7, ease: 'expo.out' }, 0);
  } });
  for (const shelf of all(page, '.ci-shelf')) {
    const books = all(shelf, '.ci-book__lift');
    const downloads = all(shelf, '.ci-book__csv');
    const moved = [...books, ...downloads];
    scenes.set(shelf, { hidden: moved, moved, play: timeline => {
      books.forEach((book, index) => timeline.fromTo(
        book,
        { y: -64, rotation: index % 2 ? 5 : -5, transformOrigin: '50% 100%', autoAlpha: 0 },
        { y: 0, rotation: 0, autoAlpha: 1, duration: 0.85, ease: 'back.out(1.5)' },
        index * 0.09,
      ));
      timeline.fromTo(downloads, { y: 10, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 0.5, ease: 'power3.out', stagger: 0.06 }, 0.45);
    } });
  }
  if (!scenes.size) return undefined;

  const everything = [...new Set([...scenes.values()].flatMap(scene => [...scene.hidden, ...scene.moved]))];
  gsap.set([...scenes.values()].flatMap(scene => scene.hidden), { autoAlpha: 0 });
  const running: GsapTimeline[] = [];
  let first = true;
  const observer = new IntersectionObserver(entries => {
    // Several coming into view together follow one another; the first lot waits for the title.
    let order = 0;
    for (const entry of entries) {
      const scene = entry.isIntersecting ? scenes.get(entry.target) : undefined;
      if (!scene) continue;
      observer.unobserve(entry.target);
      scenes.delete(entry.target);
      const timeline = gsap.timeline({ delay: (first ? 0.35 : 0) + order * 0.1, onComplete: () => gsap.set(scene.moved, { clearProps: 'transform,transformOrigin,opacity,visibility' }) });
      scene.play(timeline);
      running.push(timeline);
      order += 1;
    }
    first = false;
  }, { threshold: 0.12, rootMargin: '0px 0px -5% 0px' });
  for (const target of scenes.keys()) observer.observe(target);
  return () => {
    observer.disconnect();
    running.forEach(timeline => timeline.kill());
    gsap.set(everything, { clearProps: 'transform,transformOrigin,opacity,visibility' });
  };
}
