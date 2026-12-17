import { useLayoutEffect, useRef, type CSSProperties } from 'react';
import { Copy, liveGsap, type Timeline } from './FounderHomeScreens.js';
import { PROGRESS_BARS, litBars, type MoneyProgress, type ProgressState } from './founder-home-data.js';
import { useHomeKit } from './home-kit.js';

/*
 * Money Raised's second screen, Progress: one blue card saying how the campaign
 * is doing against its goal, with a row of bars that light up to the share
 * raised. Positions are reference pixels from the card's own top-left corner.
 */

/** The bars' two colours, from the design. */
const LIT = '#defafc';
const UNLIT = '#2b82ce';
/** The card's height in reference pixels with its bars, and without them once an overperforming row has played. */
const CARD_HEIGHT = { bars: 842, done: 696 };

/** How tall the card ends up, in reference pixels, which places what comes after it. */
export function progressCardHeight(state: ProgressState): number {
  return state === 'over' ? CARD_HEIGHT.done : CARD_HEIGHT.bars;
}

/** The headline sits a little differently when there's bad news, as the design sets it. */
const PANEL_TEXT: Record<ProgressState, { titleBase: number; titleSize: number; noteBase: number }> = {
  over: { titleBase: 143.5, titleSize: 84.3, noteBase: 211.5 },
  'on-track': { titleBase: 143.5, titleSize: 84.3, noteBase: 211.5 },
  under: { titleBase: 140.5, titleSize: 81.6, noteBase: 232.5 },
};

export function ProgressCard({ state }: { state: ProgressState }) {
  const { progress: progressByState, progressLabel, dailyLabel } = useHomeKit().money;
  const progress = progressByState[state];
  const lit = litBars(progress.raised);
  const text = PANEL_TEXT[state];
  const panel = useRef<HTMLDivElement>(null);

  // A headline wider than its panel (a Creator's, about all their campaigns) is set just small enough to fit.
  useLayoutEffect(() => {
    const box = panel.current;
    const title = box?.querySelector<HTMLElement>('.home-progress__title');
    if (!box || !title) return;
    let live = true;
    const fit = () => {
      if (!live) return;
      title.style.removeProperty('--fit');
      const range = document.createRange();
      if (typeof range.getBoundingClientRect !== 'function') return;
      range.selectNodeContents(title);
      // Both measured on screen, so the card's own scale during its entrance cancels out.
      const width = range.getBoundingClientRect().width;
      const room = box.getBoundingClientRect().width * 0.92;
      if (width > room) title.style.setProperty('--fit', String(room / width));
    };
    fit();
    void document.fonts?.ready.then(fit);
    return () => { live = false; };
  }, [progress.title]);

  return <div
    className={`home-progress home-progress--${state}`}
    role="group"
    aria-label={`${progress.title} ${progress.note}. ${progressLabel} ${progress.raised}% of the target, averaging $${progress.dailyIncome} a day.`}
  >
    <div className="home-progress__panel" ref={panel}>
      <Copy center base={text.titleBase} size={text.titleSize} weight={600} className="home-progress__title">{progress.title}</Copy>
      <Copy center base={text.noteBase} size={35} weight={600} className="home-progress__note">{progress.note}</Copy>
    </div>
    <Copy x={57.5} base={465.5} size={45.3} weight={600} className="home-progress__label">{progressLabel}</Copy>
    <Copy x={57} base={603.8} size={134} weight={700} className="home-progress__pct" countTo={progress.raised}>{`${progress.raised}%`}</Copy>
    <Copy base={487.5} size={37} weight={400} className="home-progress__avg">{dailyLabel}</Copy>
    <Copy base={614.5} size={101.5} weight={500} className="home-progress__amount" countTo={progress.dailyIncome}>{`$${progress.dailyIncome}`}</Copy>
    <div className="home-progress__bars" aria-hidden="true">
      {Array.from({ length: PROGRESS_BARS }, (_, index) => <span
        key={index}
        className={`home-progress__bar${index < lit ? ' is-lit' : ''}`}
        style={{ '--i': index } as CSSProperties}
      />)}
    </div>
  </div>;
}

/* Timings, in seconds: quick, each part handing on to the next. */
const BARS_IN_AT = 0.36;
const BARS_IN_EACH = 0.006;
const FILL_AT = 0.72;
const FILL_EACH = 0.016;
const OUT_PAUSE = 0.16;

/**
 * The card's arrival, paused until the card is reached. It rises with its
 * white panel popping into place, the bars spring up one after another from
 * the left, then a light runs along them to the share raised, each bar
 * hopping as it lights and the percent counting with it. An overperforming
 * row lights all the way along, and then its bars drop away and the card
 * draws up to its height without them.
 */
export function buildProgressReveal(card: HTMLElement, state: ProgressState, progress: MoneyProgress): Timeline | null {
  const gsap = liveGsap();
  if (!gsap) return null;
  const all = (selector: string) => Array.from(card.querySelectorAll<HTMLElement>(selector));
  const bars = all('.home-progress__bar');
  const lit = bars.slice(0, litBars(progress.raised));
  const fillTime = lit.length * FILL_EACH + 0.16;
  const timeline = gsap.timeline({ paused: true, defaults: { ease: 'expo.out' } });

  const countUp = (node: HTMLElement | undefined, at: number, duration: number, ease: string, write: (value: number) => string) => {
    if (!node) return;
    const to = Number(node.dataset.to);
    const state = { value: 0 };
    node.textContent = write(0);
    timeline.fromTo(state, { value: 0 }, { value: to, duration, ease, onUpdate: () => { node.textContent = write(state.value); } }, at);
  };

  timeline
    .fromTo(card, { autoAlpha: 0, y: 70, scale: 0.965 }, { autoAlpha: 1, y: 0, scale: 1, duration: 0.8 }, 0)
    .fromTo(all('.home-progress__panel'), { autoAlpha: 0, scale: 0.9 }, { autoAlpha: 1, scale: 1, duration: 0.65, ease: 'back.out(1.5)' }, 0.1)
    .fromTo(all('.home-progress__title, .home-progress__note'), { autoAlpha: 0, y: 26 }, { autoAlpha: 1, y: 0, duration: 0.6, stagger: 0.08 }, 0.18)
    .fromTo(all('.home-progress__label, .home-progress__pct'), { autoAlpha: 0, y: 22 }, { autoAlpha: 1, y: 0, duration: 0.6, stagger: 0.06 }, 0.3)
    .fromTo(all('.home-progress__avg, .home-progress__amount'), { autoAlpha: 0, x: 26 }, { autoAlpha: 1, x: 0, duration: 0.6, stagger: 0.06 }, 0.34)
    // Up they spring, left to right, a touch past full height and back.
    .fromTo(bars, { scaleY: 0 }, { scaleY: 1, duration: 0.45, ease: 'back.out(2.4)', stagger: BARS_IN_EACH }, BARS_IN_AT)
    // The light runs along, each bar hopping as it catches it.
    .fromTo(lit, { backgroundColor: UNLIT }, { backgroundColor: LIT, duration: 0.16, ease: 'power1.out', stagger: FILL_EACH }, FILL_AT)
    .fromTo(lit, { y: 0 }, { y: -10, duration: 0.11, ease: 'power2.out', yoyo: true, repeat: 1, stagger: FILL_EACH }, FILL_AT);

  countUp(all('.home-progress__pct')[0], FILL_AT, fillTime, 'power1.out', value => `${Math.round(value)}%`);
  countUp(all('.home-progress__amount')[0], 0.4, 1, 'power3.out', value => `$${Math.round(value)}`);

  const last = lit[lit.length - 1];
  if (state === 'over') {
    // Past the goal: the whole row has lit, so the bars drop away and the card draws up without them.
    const out = FILL_AT + fillTime + OUT_PAUSE;
    timeline
      .fromTo(card, { '--card-h': CARD_HEIGHT.bars }, { '--card-h': CARD_HEIGHT.done, duration: 0.6, ease: 'power3.inOut', immediateRender: true }, out + 0.2)
      .to(bars, { scaleY: 0, y: 12, duration: 0.3, ease: 'power3.in', stagger: 0.004 }, out);
  } else if (last) {
    // The bar the light stops on gives a little wobble, where the campaign has got to.
    timeline.fromTo(last, { scaleY: 1.16 }, { scaleY: 1, duration: 0.7, ease: 'elastic.out(1, 0.38)' }, FILL_AT + fillTime - 0.04);
  }
  return timeline;
}
