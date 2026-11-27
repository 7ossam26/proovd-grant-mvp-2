import { Fragment, useLayoutEffect, useRef } from 'react';
import { motionLive } from '../../components/anim.js';
import { monogram, type RevealPerson } from './AffiliateReveal.js';
import { BESIDE, FACE, MOST, SPACE, SPLIT_FACE, SPLIT_GAP, WORDS_FROM, model, roomFor, sentenceAt } from './sentence-loop.js';
import './affiliate-sentence.css';

/**
 * Computers: the screen before "Choose your affiliates" (approved from mockups, 2026-11-27). The headline, big and
 * bold, stands in the middle of the page with its button close under it, and the affiliates' faces show in the spaces
 * between its words: on a loop a space opens, the words sliding apart, a face pops into it, holds and goes, and the
 * words come back together with a soft wobble, one affiliate after another, from three affiliates sometimes two or
 * three side by side (sentence-loop.ts). It opens with the headline rising word by word, its number counting up, and
 * its spaces already full of faces, which pop out one by one before the loop takes over; one to three instead part
 * the headline's two lines and stand big between them. A face without a picture is its monogram, never a stock face.
 *
 * With reduced motion, or no motion engine, the opening stands still: the headline, its button, and the faces in it.
 */

/** The most faces the loop goes round, each decoded ahead. */
const MOST_FACES = 60;

const clamp = (v: number) => Math.max(0, Math.min(1, v));
const expo = (u: number) => (u >= 1 ? 1 : 1 - 2 ** (-10 * u));

export function AffiliateSentence({ count, people, lines, ctaLabel, onCtaClick }: {
  /** How many affiliates Proovd set for this campaign: none, one, or any number. */
  count: number;
  /** Them, best match first. */
  people: readonly RevealPerson[];
  /** The headline's two lines. */
  lines: readonly string[];
  ctaLabel: string;
  onCtaClick: () => void;
}) {
  const root = useRef<HTMLElement>(null);
  const onCta = useRef(onCtaClick);
  onCta.current = onCtaClick;
  // One tap leaves: a second inside the page's exit would go to the matches twice.
  const left = useRef(false);
  const drawn = count > 0 ? people.slice(0, Math.min(count, MOST_FACES)) : [];
  const split = drawn.length >= 1 && drawn.length <= 3;
  const number = count > 1 ? String(count) : '';

  useLayoutEffect(() => {
    const section = root.current;
    const cta = section?.querySelector<HTMLElement>('.affiliate-sentence__cta');
    if (!section || !cta) return;
    const words = Array.from(section.querySelectorAll<HTMLElement>('.affiliate-sentence__word'));
    const spaces = Array.from(section.querySelectorAll<HTMLElement>('.affiliate-sentence__space'));
    const spaceFaces = spaces.map(space => Array.from(space.querySelectorAll<HTMLImageElement>('img')));
    const parting = section.querySelector<HTMLElement>('.affiliate-sentence__split');
    const partingFaces = parting ? Array.from(parting.querySelectorAll<HTMLImageElement>('img')) : [];
    const counter = section.querySelector<HTMLElement>('.affiliate-sentence__count');

    // Every face's picture, or its monogram where it has none or the picture fails; decoded ahead.
    const sources = drawn.map(person => person.src || monogram(person.initial));
    sources.forEach(src => { if (!src) return; const picture = new Image(); picture.src = src; void picture.decode?.().catch(() => undefined); });
    const fail = (event: Event) => {
      const img = event.currentTarget as HTMLImageElement, who = Number(img.dataset.who);
      const instead = monogram(drawn[who]?.initial ?? '');
      if (!Number.isInteger(who) || sources[who] === instead) return;
      sources[who] = instead;
      img.src = instead;
    };
    const all = [...spaceFaces.flat(), ...partingFaces];
    all.forEach(img => img.addEventListener('error', fail));
    partingFaces.forEach((img, j) => { img.dataset.who = String(j); if (sources[j]) img.src = sources[j]; });

    const m = model(drawn.length, spaces.length);
    const live = motionLive();
    const shown = spaceFaces.map(faces => faces.map(() => -1));
    const held = spaces.map(() => 1);

    // The number counts up from nothing as the words rise. Its box is held at the widest number it shows on the way,
    // so no number spills into the words beside it and the line never shifts as the digits change; at the count, it
    // eases in to the final number's own width.
    let finalWidth = 0, counted = !counter || !live;
    if (counter && live) {
      const width = () => counter.getBoundingClientRect().width;
      finalWidth = width();
      let widest = finalWidth;
      for (let v = 0; v < Math.min(count, 200); v++) { counter.textContent = String(v); widest = Math.max(widest, width()); }
      counter.textContent = '0';
      counter.style.width = `${widest}px`;
    }

    // Written every frame until they have arrived, however late a frame comes (a page in the background gets none).
    let wordsIn = false, ctaIn = false;
    const draw = (t: number) => {
      // The headline, word by word, each rising into place from behind its line.
      if (!wordsIn) {
        let all = true;
        words.forEach((word, i) => {
          const q = live ? expo(clamp((t - WORDS_FROM - 0.05 * i) / 0.95)) : 1;
          if (q < 1) all = false;
          word.style.transform = q < 1 ? `translateY(${((1 - q) * 110).toFixed(2)}%)` : '';
          word.style.opacity = q < 1 ? q.toFixed(3) : '';
        });
        wordsIn = all;
      }
      if (!counted && counter) {
        const p = clamp((t - 0.35) / 1.1);
        counter.textContent = String(Math.round(count * (1 - (1 - p) ** 2)));
        if (p >= 1) { counted = true; counter.style.transition = 'width .35s ease'; counter.style.width = `${finalWidth}px`; }
      }
      if (!ctaIn) {
        const k = live ? expo(clamp((t - 1.3) / 0.7)) : 1;
        cta.style.opacity = k < 1 ? k.toFixed(3) : '';
        cta.style.transform = k < 1 ? `translateY(${((1 - k) * 16).toFixed(2)}px)` : '';
        ctaIn = k >= 1;
      }

      const now = sentenceAt(m, t, !live);
      now.spaces.forEach((state, i) => {
        if (state.k) held[i] = state.k;
        const k2 = state.k || held[i]!;
        spaceFaces[i]!.forEach((img, j) => {
          if (j < state.k) {
            const who = (state.f + j) % Math.max(1, drawn.length);
            if (who !== shown[i]![j]) { shown[i]![j] = who; img.dataset.who = String(who); if (sources[who]) img.src = sources[who]!; }
          }
          img.style.left = `calc(50% + ${((j - (k2 - 1) / 2) * (FACE + BESIDE)).toFixed(4)}em)`;
          img.style.transform = `scale(${j < state.k ? Math.max(0, state.faces[j]!).toFixed(4) : 0})`;
        });
        spaces[i]!.style.width = `${Math.max(SPACE - 6 / 64, SPACE + (roomFor(k2) - SPACE) * state.open).toFixed(4)}em`;
      });
      if (parting && now.split) {
        parting.style.height = `${Math.max(0, now.split.room).toFixed(4)}em`;
        parting.style.marginTop = `${Math.min(0, now.split.room).toFixed(4)}em`;
        partingFaces.forEach((img, j) => { img.style.transform = `scale(${Math.max(0, now.split!.faces[j]!).toFixed(4)})`; });
      }
    };

    // Development builds: draw any moment from the console, to check it.
    if (import.meta.env.DEV) (window as unknown as { __sentence?: (t: number) => void }).__sentence = draw;
    // Not laid out (a hidden page) or no motion: the opening, standing still.
    if (!live || !section.clientWidth) { draw(0); return () => all.forEach(img => img.removeEventListener('error', fail)); }
    const start = performance.now();
    let frame = 0;
    const tick = () => { draw((performance.now() - start) / 1000); frame = requestAnimationFrame(tick); };
    draw(0);
    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      all.forEach(img => img.removeEventListener('error', fail));
    };
    // Played again only for other people, or another count.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [people, count]);

  return <section ref={root} className="affiliate-sentence" data-page-stage aria-label="Your affiliates">
    <div className="affiliate-sentence__block">
      <h1 className="affiliate-sentence__title" aria-label={lines.join(' ')}>
        {lines.map((line, li) => <Fragment key={li}>
          <span className="affiliate-sentence__line" aria-hidden="true">
            {line.split(' ').map((word, wi) => <Fragment key={wi}>
              {wi > 0 ? <span className="affiliate-sentence__space">
                {Array.from({ length: MOST }, (_, j) => <img key={j} alt="" draggable={false} decoding="async" />)}
              </span> : null}
              <span className="affiliate-sentence__mask">
                <span className="affiliate-sentence__word">{word === number ? <span className="affiliate-sentence__count">{word}</span> : word}</span>
              </span>
            </Fragment>)}
          </span>
          {li === 0 && split ? <span className="affiliate-sentence__split" aria-hidden="true" style={{ gap: `${SPLIT_GAP}em` }}>
            {drawn.map((_, j) => <img key={j} alt="" draggable={false} decoding="async" style={{ width: `${SPLIT_FACE[drawn.length]}em`, height: `${SPLIT_FACE[drawn.length]}em` }} />)}
          </span> : null}
        </Fragment>)}
      </h1>
      <button type="button" className="affiliate-sentence__cta" onClick={() => {
        if (left.current) return;
        left.current = true;
        onCta.current();
      }}>{ctaLabel}</button>
    </div>
  </section>;
}
