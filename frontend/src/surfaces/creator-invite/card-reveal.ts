import { inviteGsap } from './InviteChrome.js';

/*
 * How Management's cards arrive: the ones on screen as the page opens rise
 * and tip flat onto it one after another, left to right and down, the way
 * Money made's card arrives, everything inside moving with its card, with a
 * beat of their own as they land. Cards further down are simply there: never
 * hidden waiting to be scrolled to.
 */

type Vars = Record<string, unknown>;
export interface RevealTimeline {
  fromTo: (target: unknown, from: Vars, to: Vars, at?: number) => RevealTimeline;
  delay: (seconds: number) => RevealTimeline;
  play: () => RevealTimeline;
  kill: () => void;
}
interface Gsap {
  timeline: (vars?: Vars) => RevealTimeline;
  set: (target: unknown, vars: Vars) => void;
}
const liveGsap = () => (inviteGsap() ? (window as unknown as { gsap: Gsap }).gsap : null);

/** What the arrival changes, on the card and on anything its beat moves (marked `data-land`). */
const SETTLED = 'transform,transformOrigin,opacity,visibility,clipPath';

export interface LandingBeat {
  /** The card's own beat, added to its arrival; the card has landed at about half a second. */
  land: (arrival: RevealTimeline, card: HTMLElement) => void;
  /** Puts back anything the beat changed that clearing styles doesn't, if it's cut short. */
  settle?: (card: HTMLElement) => void;
}

/** Whether any of an element is in the window. */
export const onScreen = (element: Element) => {
  const box = element.getBoundingClientRect();
  return box.bottom > 0 && box.top < window.innerHeight && box.height > 0;
};

/** Brings in the cards under `list` matching `selector` that are on screen now. Returns what undoes it. */
export function revealCards(list: HTMLElement, selector: string, beat?: LandingBeat): () => void {
  const gsap = liveGsap();
  const cards = Array.from(list.querySelectorAll<HTMLElement>(selector)).filter(onScreen);
  if (!gsap || !cards.length) return () => undefined;
  const settled = (card: HTMLElement) => {
    gsap.set([card, ...Array.from(card.querySelectorAll('[data-land]'))], { clearProps: SETTLED });
    beat?.settle?.(card);
  };
  const arrivals = cards.map((card, order) => {
    const arrival = gsap.timeline({ paused: true, onComplete: () => settled(card) }).fromTo(
      card,
      { autoAlpha: 0, y: 80, rotateX: 28, scale: 0.94, transformPerspective: 1600, transformOrigin: '50% 100%' },
      { autoAlpha: 1, y: 0, rotateX: 0, scale: 1, duration: 1.3, ease: 'expo.out' },
      0,
    );
    beat?.land(arrival, card);
    return arrival.delay(order * 0.13).play();
  });

  return () => {
    arrivals.forEach(arrival => arrival.kill());
    cards.forEach(settled);
  };
}
