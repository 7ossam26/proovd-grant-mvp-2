import { useLayoutEffect, useRef } from 'react';
import { motionLive } from '../../components/anim.js';
import { plan as planMotion, type Motion, type Region, type Words } from './reveal-motion.js';
import './affiliate-reveal.css';

/**
 * Phones: the screen before "Choose your affiliates", the peak of the journey. The owner, 2026-11-26, chose GSAP's
 * scrubbed bento gallery played in reverse from six references: "make them circles and make them animate in a way
 * that's smooth world class animation also no mint rings".
 *
 * It opens on the headline alone, in the middle of the screen, word by word, each rising into place from behind its
 * line (2026-11-27: "imagine sentence animates in first and animates in the middle then the circles like zoom like
 * they do but they land around it"). Then one camera pulls back towards the words and the faces come in from past
 * the screen's edges, plain round photos, as the number in the headline counts up to the count ("make the number like
 * count up animation"); then the button. Three and more orbit the words on a wide, flat ring (approved from mockups,
 * 2026-11-27): they spin in fast and stop, two knocking into their neighbours as they do, and hover; three and four,
 * bigger and uneven, keep turning slowly. One affiliate's face lands above the words with their handle and channel
 * under it, two land side by side, the top match in front, and in both the words ease down to make room as they
 * come (reveal-motion.ts). None is the headline alone. A tap anywhere speeds the entrance to its end; the button
 * pushes the camera in as the page leaves. No shadow or counter.
 *
 * With reduced motion, no motion engine, a short or sideways screen, or any failure, the group simply stands where
 * it lands, words and all.
 */

export interface RevealPerson {
  /** Their picture; null draws their monogram. */
  src: string | null;
  /** The first letter of their handle, for the monogram; empty for a plain disc. */
  initial: string;
}
/** The one affiliate's caption: their handle, then their channel and audience. */
export interface RevealLead { name: string; detail: string }

type Vars = Record<string, unknown>;
interface Tween { kill: () => void; play: () => unknown }
interface Timeline extends Tween {
  to: (target: unknown, vars: Vars, position?: number) => Timeline;
  fromTo: (target: unknown, from: Vars, to: Vars, position?: number) => Timeline;
  pause: () => unknown;
  progress: () => number;
  time: (value: number) => unknown;
  timeScale: (value: number) => unknown;
}
type Tick = () => void;
interface Engine {
  context: (build: () => void, scope?: Element) => { revert: () => void };
  timeline: (vars?: Vars) => Timeline;
  to: (target: unknown, vars: Vars) => Tween;
  fromTo: (target: unknown, from: Vars, to: Vars) => Tween;
  ticker?: { wake?: () => void; add: (tick: Tick) => unknown; remove: (tick: Tick) => unknown };
}
interface SplitTextApi { create: (target: Element, vars: Vars) => { words: Element[]; lines: Element[] } }

/** The words rise alone first; the camera starts this long after the first frame. */
const START = 0.7;

/** The most faces drawn: thirty, or nineteen on a phone with little memory (only Chromium says how much). */
const mostFaces = () => (((navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 8) < 4 ? 19 : 30);

/** A person without a picture: their initial, dark green on pale green, never a stock face. */
const MONOGRAMS = new Map<string, string>();
export function monogram(initial: string): string {
  const letter = initial.replace(/^@/, '').slice(0, 1).toUpperCase();
  const known = MONOGRAMS.get(letter);
  if (known) return known;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 512;
  const pen = canvas.getContext('2d');
  if (!pen) return '';
  pen.fillStyle = '#e9efeb';
  pen.fillRect(0, 0, 512, 512);
  if (letter) {
    pen.fillStyle = '#013f17';
    pen.font = "700 215px Satoshi, ui-sans-serif, system-ui, sans-serif";
    pen.textAlign = 'center';
    pen.textBaseline = 'alphabetic';
    // Satoshi's capitals are 0.731 em tall, so this baseline centres the letter.
    pen.fillText(letter, 256, 256 + 0.3655 * 215);
  }
  const url = canvas.toDataURL('image/png');
  MONOGRAMS.set(letter, url);
  return url;
}

const wait = (ms: number) => new Promise<void>(done => { window.setTimeout(done, ms); });
const decoded = (img: HTMLImageElement) => (typeof img.decode === 'function' ? img.decode() : Promise.resolve());

/**
 * Before the first frame: the fonts, and every face decoded, or its monogram where it has no picture or the picture
 * fails; at most 1.2 s, then it goes on regardless. Says which faces are monograms.
 */
async function settle(faces: readonly HTMLImageElement[], people: readonly RevealPerson[], restLayer: HTMLImageElement | null): Promise<boolean[]> {
  const fonts = (document as { fonts?: FontFaceSet }).fonts;
  const fontsReady: Promise<unknown> = fonts
    ? Promise.all([fonts.ready, fonts.load('700 215px Satoshi').catch(() => [])]).catch(() => undefined)
    : Promise.resolve();
  const lettered = faces.map(() => false);
  const ready = faces.map(async (img, i) => {
    const person = people[i];
    if (person?.src) {
      try {
        await decoded(img);
        if (img.naturalWidth > 0) {
          if (i === 0 && restLayer) await decoded(restLayer).catch(() => undefined);
          return;
        }
      } catch { /* drawn as their monogram instead */ }
    }
    await fontsReady;
    lettered[i] = true;
    img.src = monogram(person?.initial ?? '');
    if (i === 0 && restLayer) restLayer.src = img.src;
    await decoded(img).catch(() => undefined);
  });
  await Promise.race([Promise.all([fontsReady, ...ready]), wait(1200)]);
  return lettered;
}

const smooth = (x: number) => x * x * (3 - 2 * x);

interface Layer { el: HTMLElement; i: number; box: number; on: boolean; gone: boolean; op: number }

/**
 * The scene for the planned motion: sizes every face once and returns the frame writer. Satellites are laid out
 * at twice their resting size and rest at exactly half; the top match opens on a layer its full opening size and
 * hands over, by opacity alone, to a rest layer at twice its resting size, so no face is ever drawn larger than it was
 * laid out. The rest layer is shown, at opacity 0, from the first frame, so its picture is drawn before the move
 * starts. Each frame writes only transforms, and at most one opacity; `e` pushes the scene in about the top match.
 */
function scene(faces: readonly HTMLImageElement[], restLayer: HTMLImageElement | null, motion: Motion, Dstart: number, W: number, H: number) {
  const { rest } = motion;
  // Where every face is this frame: written in place, so a frame allocates nothing.
  const px = new Float64Array(rest.length), py = new Float64Array(rest.length), pr = new Float64Array(rest.length);
  const layer = (el: HTMLElement, i: number, box: number): Layer => ({ el, i, box, on: false, gone: false, op: 0 });
  const sats = rest.slice(1).map((c, k) => layer(faces[k + 1]!, k + 1, 2 * c.d));
  const A = layer(faces[0]!, 0, Dstart);
  const R = Dstart > 2 * rest[0]!.d + 0.5 && restLayer ? layer(restLayer, 0, 2 * rest[0]!.d) : null;
  if (restLayer) restLayer.hidden = !R;
  const layers = [...sats, A, ...(R ? [R] : [])];
  for (const f of layers) {
    f.el.style.width = f.el.style.height = `${f.box}px`;
    f.el.style.visibility = 'hidden';
  }
  if (R) R.el.style.opacity = '0';
  return (t: number, e = 1) => {
    motion.at(t, px, py, pr);
    if (R) {
      // The rest layer fades in over the top match's last stretch (zoom 2 to 1.75); the opening layer then drops.
      const s = motion.zoom(t), b = smooth(Math.min(1, Math.max(0, (2 - s) / 0.25)));
      if (Math.abs(b - R.op) > 0.002 || (b !== R.op && (b === 0 || b === 1))) { R.op = b; R.el.style.opacity = String(b); }
      A.gone = b === 1;
    }
    const hx = px[0]!, hy = py[0]!;
    for (const f of layers) {
      const X = hx + e * (px[f.i]! - hx), Y = hy + e * (py[f.i]! - hy), D = e * 2 * pr[f.i]!;
      const on = !f.gone && X + D / 2 > 0 && X - D / 2 < W && Y + D / 2 > 0 && Y - D / 2 < H;
      if (on) f.el.style.transform = `translate3d(${(X - f.box / 2).toFixed(3)}px,${(Y - f.box / 2).toFixed(3)}px,0) scale(${(D / f.box).toFixed(5)})`;
      if (on !== f.on) { f.on = on; f.el.style.visibility = on ? 'visible' : 'hidden'; }
    }
  };
}

/** The words' own box, their lines rather than the headline's full width, from `origin`'s corner. */
function wordsBox(h1: HTMLElement, origin: DOMRect): Words {
  const range = document.createRange();
  range.selectNodeContents(h1);
  const lines = typeof range.getClientRects === 'function' ? Array.from(range.getClientRects()).filter(r => r.width > 0 && r.height > 0) : [];
  const all = lines.length ? lines : [h1.getBoundingClientRect()];
  const x0 = Math.min(...all.map(r => r.left)), x1 = Math.max(...all.map(r => r.right));
  const y0 = Math.min(...all.map(r => r.top)), y1 = Math.max(...all.map(r => r.bottom));
  return { cx: (x0 + x1) / 2 - origin.left, cy: (y0 + y1) / 2 - origin.top, hw: (x1 - x0) / 2, hh: (y1 - y0) / 2 };
}

/** The headline, with the count in it held in its own box, so it can count up. */
function headline(title: string, count: number) {
  const number = String(count), at = count > 1 ? title.indexOf(number) : -1;
  if (at < 0) return title;
  return <>{title.slice(0, at)}<span className="affiliate-reveal__count">{number}</span>{title.slice(at + number.length)}</>;
}

export function AffiliateReveal({ count, people, lead, title, ctaLabel, onCtaClick, replayKey, startStill = false }: {
  /** How many affiliates Proovd set for this campaign: none, one, or any number. */
  count: number;
  /** Them, best match first. */
  people: readonly RevealPerson[];
  /** The one affiliate's caption, when there is exactly one. */
  lead: RevealLead | null;
  title: string;
  ctaLabel: string;
  onCtaClick: () => void;
  /** Whose reveal this is: it plays a little quicker the second time in a session. */
  replayKey: string;
  /** Already seen on this visit (the phone was turned sideways and back): the still frame, no replay. */
  startStill?: boolean;
}) {
  const root = useRef<HTMLElement>(null);
  const push = useRef<(() => void) | null>(null);
  const onCta = useRef(onCtaClick);
  onCta.current = onCtaClick;
  // One tap leaves: a second inside the exit fade would go to the matches twice.
  const left = useRef(false);
  const drawn = count > 0 ? people.slice(0, Math.min(count, mostFaces())) : [];
  const captioned = count === 1 && drawn.length === 1 && !!lead?.name;

  useLayoutEffect(() => {
    const section = root.current;
    const cameraEl = section?.querySelector<HTMLElement>('.affiliate-reveal__camera');
    const stage = section?.querySelector<HTMLElement>('.affiliate-reveal__stage');
    const h1 = section?.querySelector<HTMLElement>('.affiliate-reveal__title');
    const cta = section?.querySelector<HTMLElement>('.affiliate-reveal__cta');
    if (!section || !cameraEl || !stage || !h1 || !cta) return;
    const caption = section.querySelector<HTMLElement>('.affiliate-reveal__caption');
    const faces = Array.from(section.querySelectorAll<HTMLImageElement>('img[data-rank]:not([data-layer])'));
    const restLayer = section.querySelector<HTMLImageElement>('img[data-layer="rest"]');
    // Not `data-reveal`: that is the motion runtime's own hook, and it would fade the whole screen in itself.
    const reveal = (state: 'pending' | 'play' | 'rest') => { section.dataset.phase = state; };

    let alive = true;
    let ctx: { revert: () => void } | null = null;
    let later: Tween[] = [];
    let sizes = '';
    let resizeTimer = 0, startTimer = 0;
    let stopLife: (() => void) | null = null;
    const sizesNow = () => `${section.clientWidth}x${section.clientHeight}x${h1.offsetWidth}x${h1.offsetHeight}`;

    const teardown = () => {
      push.current = null;
      stopLife?.();
      stopLife = null;
      window.clearTimeout(startTimer);
      later.forEach(tween => tween.kill());
      later = [];
      ctx?.revert();
      ctx = null;
    };

    /** Where the words stand, and the group planned round them in the room above the button (none when nobody). */
    const measure = () => {
      const W = section.clientWidth, H = section.clientHeight;
      h1.style.transform = '';
      const number = h1.querySelector<HTMLElement>('.affiliate-reveal__count');
      if (number) { number.textContent = String(count); number.style.width = ''; }
      const box = section.getBoundingClientRect(), room = stage.getBoundingClientRect();
      const side = parseFloat(getComputedStyle(section).paddingLeft) || 0;
      // From just under the bar, where faces start to dissolve, to the bottom of the room above the button.
      const region: Region = { x0: side, y0: room.top - box.top + 12, x1: W - side, y1: room.bottom - box.top };
      const tall = caption ? (caption.querySelector('.affiliate-reveal__detail') ? 56 : 34) : 0;
      const planned = faces.length && region.x1 - region.x0 >= 160 && region.y1 - region.y0 >= 160
        ? planMotion({ N: faces.length, region, words: wordsBox(h1, box), caption: tall, most: faces.length, dpr: window.devicePixelRatio || 1, start: START })
        : null;
      const motion = planned?.rest.length ? planned : null;
      faces.forEach((img, i) => { img.hidden = !motion || i >= motion.rest.length; });
      if (caption) {
        caption.hidden = !motion;
        if (motion) caption.style.top = `${motion.rest[0]!.y + motion.rest[0]!.d / 2 + 12}px`;
      }
      sizes = sizesNow();
      return { W, H, motion };
    };

    /** The words where they come to rest: for one or two, moved down out of the faces' way. */
    const place = (motion: Motion, t: number) => {
      const y = motion.dropAt(t);
      h1.style.transform = y ? `translate3d(0,${y.toFixed(2)}px,0)` : '';
    };

    /** The group standing where it lands, words and all. */
    const still = () => {
      const { W, H, motion } = measure();
      if (motion) {
        const calm = motion.quiet();
        scene(faces, restLayer, calm, 2 * calm.rest[0]!.d, W, H)(calm.alive);
        place(calm, calm.alive);
      }
      reveal('rest');
    };

    const play = (gsap: Engine) => {
      const { W, H, motion } = measure();
      // Sideways: the still frame.
      if (W > H) { still(); return; }
      const SplitText = (window as unknown as { SplitText?: SplitTextApi }).SplitText;
      const key = `proovd:reveal:${replayKey}`;
      let again = false;
      try { again = sessionStorage.getItem(key) === '1'; sessionStorage.setItem(key, '1'); } catch { /* storage refused: first time, always */ }
      again = again && !!motion;

      let timeline: Timeline | null = null;
      let render: ((t: number, e?: number) => void) | null = null;
      const clock = { t: 0 };
      ctx = gsap.context(() => {
        const split = SplitText?.create(h1, { type: 'lines,words', mask: 'lines', linesClass: 'affiliate-reveal__line', wordsClass: 'affiliate-reveal__word' }) ?? null;
        const tl = gsap.timeline({ paused: true });
        // First the words, alone in the middle, word by word, each rising into place from behind its line on one
        // long, soft ease; the number with them, in its place among them (the split leaves it whole, outside any word).
        const counter = h1.querySelector<HTMLElement>('.affiliate-reveal__count');
        const risers = split?.words.length
          ? Array.from(h1.querySelectorAll<HTMLElement>('.affiliate-reveal__word, .affiliate-reveal__count')).filter(el => el === counter ? !el.closest('.affiliate-reveal__word') : true)
          : [];
        if (risers.length) tl.fromTo(risers, { yPercent: 110, opacity: 0 }, { yPercent: 0, opacity: 1, duration: 0.95, ease: 'expo.out', stagger: 0.045 }, 0.15);
        else tl.fromTo(h1, { autoAlpha: 0, y: 14 }, { autoAlpha: 1, y: 0, duration: 0.8, ease: 'expo.out' }, 0.15);
        // No faces: the button follows the words.
        let tLand = 0.7;
        if (motion) {
          const draw = scene(faces, restLayer, motion, motion.from * motion.rest[0]!.d, W, H);
          render = draw;
          tLand = motion.land;
          // Then the camera, the faces coming in round the words; one affiliate's words make room as it comes.
          // The entrance, then the life: the clock runs to where the float is fully in, and a ticker carries it on.
          tl.to(clock, {
            t: motion.alive, duration: motion.alive, ease: 'none', onUpdate: () => { draw(clock.t); if (motion.drop) place(motion, clock.t); },
            onComplete: () => {
              const ticker = gsap.ticker;
              if (!ticker || !alive) return;
              const from = performance.now();
              const live = () => { clock.t = motion.alive + (performance.now() - from) / 1000; draw(clock.t); };
              ticker.add(live);
              stopLife = () => ticker.remove(live);
            },
          }, 0);
          draw(0);
          tl.fromTo(cameraEl, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.22, ease: 'power1.out' }, motion.start);
        }
        // The number counts up from nothing as it rises into place, slowing as the faces land
        // (2026-11-27: "the number starts counting too late and it glitches and overlaps the other words"). Its box
        // is held at the widest number it shows on the way, so no number spills into the words beside it and the
        // line never shifts as the digits change; at the count, it eases in to the final number's own width.
        if (counter && count > 1) {
          const width = () => counter.getBoundingClientRect().width, final = width();
          let widest = final;
          for (let v = 0; v < Math.min(count, 200); v++) { counter.textContent = String(v); widest = Math.max(widest, width()); }
          counter.style.width = `${widest}px`;
          counter.textContent = '0';
          const from = 0.15 + 0.045 * Math.max(0, risers.indexOf(counter)) + 0.05;
          const span = Math.min(1.4, Math.max(0.9, (motion ? motion.land : 1.2) - from));
          const tally = { v: 0 };
          let shown = 0;
          tl.to(tally, {
            v: count, duration: span, ease: 'power2.out',
            onUpdate: () => { const v = Math.round(tally.v); if (v !== shown) { shown = v; counter.textContent = String(v); } },
          }, from);
          if (widest > final + 0.5) tl.to(counter, { width: final, duration: 0.35, ease: 'power2.inOut' }, from + span);
        }
        // As they land: the one affiliate's caption, and the button.
        if (caption && motion) tl.fromTo(caption, { autoAlpha: 0, y: 8 }, { autoAlpha: 1, y: 0, duration: 0.6, ease: 'expo.out' }, tLand - 0.1);
        tl.fromTo(cta, { autoAlpha: 0, y: 16 }, { autoAlpha: 1, y: 0, duration: 0.7, ease: 'expo.out' }, tLand - 0.15);
        if (again) { tl.time(0.1); tl.timeScale(1.35); }
        timeline = tl;
      }, section);
      const tl = timeline as Timeline | null;
      if (!tl) { still(); return; }
      // The split lines' masks make the headline's own box a little taller without moving anything: that is the
      // size to watch from now on, not a resize.
      sizes = sizesNow();
      if (import.meta.env.DEV) (window as unknown as { __reveal?: Timeline }).__reveal = tl;

      // A tap anywhere but the button speeds the entrance to its end, once.
      let hurried = false;
      const hurry = (event: PointerEvent) => {
        if (hurried || tl.progress() >= 1 || (event.target as Element | null)?.closest?.('.affiliate-reveal__cta')) return;
        hurried = true;
        later.push(gsap.to(tl, { timeScale: 3, duration: 0.2, ease: 'power1.in' }));
      };
      section.addEventListener('pointerdown', hurry);
      later.push({ kill: () => section.removeEventListener('pointerdown', hurry), play: () => undefined });

      // Leaving: the camera pushes in on the top match as the page fades.
      push.current = () => {
        push.current = null;
        if (!render) return;
        stopLife?.();
        stopLife = null;
        const draw = render, at = clock.t, e = { v: 1 };
        tl.pause();
        later.push(gsap.to(e, { v: 1.15, duration: 0.17, ease: 'power2.in', onUpdate: () => draw(at, e.v) }));
      };

      reveal('play');
      let started = false;
      const start = () => {
        if (started || !alive) return;
        started = true;
        gsap.ticker?.wake?.();
        tl.play();
      };
      // The clock starts on the frame after the setup frame. That frame draws every face for the first time, the
      // heaviest of the whole move, unseen at opacity 0; started any earlier, its time would be taken out of the
      // words' rise. The timer is only for a browser that gives the page no frames at all.
      let framed = false;
      requestAnimationFrame(() => { framed = true; requestAnimationFrame(start); });
      startTimer = window.setTimeout(() => { if (!framed) start(); }, 120);
    };

    reveal('pending');
    // Not laid out (a hidden page): nothing to measure, so the words simply stand.
    if (!section.clientWidth) { reveal('rest'); return; }
    const gsap = motionLive() ? (window as unknown as { gsap?: Engine }).gsap ?? null : null;
    void settle(faces, drawn, restLayer)
      .catch(() => faces.map(() => true))
      .then(() => {
        if (!alive) return;
        try {
          if (gsap && !startStill) play(gsap); else still();
        } catch {
          teardown();
          try { still(); } catch { reveal('rest'); }
        }
      });

    // A new size (turned sideways, or the headline reflowed when a slow font arrived): the still frame, no replay.
    const resized = () => {
      window.clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(() => {
        if (!alive || !sizes || sizesNow() === sizes) return;
        teardown();
        try { still(); } catch { reveal('rest'); }
      }, 150);
    };
    const watcher = typeof ResizeObserver === 'function' ? new ResizeObserver(resized) : null;
    watcher?.observe(section);
    watcher?.observe(h1);
    if (!watcher) window.addEventListener('resize', resized);
    return () => {
      alive = false;
      window.clearTimeout(resizeTimer);
      watcher?.disconnect();
      window.removeEventListener('resize', resized);
      teardown();
    };
    // Played again only for other people, or another count; `startStill` is read as it was when it mounted.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [people, count, lead, replayKey]);

  // Three and more orbit the words (three and four on three short lines, so their bigger faces pass beside them);
  // two overlap.
  const shape = drawn.length >= 3 ? ` affiliate-reveal--ring${drawn.length <= 4 ? ' affiliate-reveal--few' : ''}` : drawn.length === 2 ? ' affiliate-reveal--pair' : drawn.length ? '' : ' affiliate-reveal--empty';
  return <section ref={root} className={`affiliate-reveal${shape}`} data-page-stage data-phase="pending" aria-label="Your affiliates">
    <div className="affiliate-reveal__camera" aria-hidden="true">
      {drawn.map((person, i) => <img key={i} data-rank={i} src={person.src ?? undefined} alt="" decoding="async" draggable={false} />)}
      {drawn[0] ? <img data-rank={0} data-layer="rest" src={drawn[0].src ?? undefined} alt="" decoding="async" draggable={false} /> : null}
    </div>
    <div className="affiliate-reveal__veil" aria-hidden="true" />
    {captioned ? <p className="affiliate-reveal__caption">
      <span className="affiliate-reveal__handle">{lead!.name}</span>
      {lead!.detail ? <span className="affiliate-reveal__detail">{lead!.detail}</span> : null}
    </p> : null}
    <div className="affiliate-reveal__stage">
      <h1 className="affiliate-reveal__title" aria-label={title}>{headline(title, count)}</h1>
    </div>
    <button type="button" className="affiliate-reveal__cta" onClick={() => {
      if (left.current) return;
      left.current = true;
      push.current?.();
      onCta.current();
    }}>{ctaLabel}</button>
  </section>;
}
