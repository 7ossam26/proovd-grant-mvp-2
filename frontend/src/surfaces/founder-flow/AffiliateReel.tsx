import { useLayoutEffect, useMemo, useRef } from 'react';
import { motionLive } from '../../components/anim.js';
import './affiliate-reel.css';

/**
 * The screen before "Choose your affiliates" (owner, 2026-11-19): the
 * affiliates' own pictures as a wheel beside the headline and its button, the
 * two together in the middle of the page, on Proovd's own white.
 *
 * ── The wheel ──────────────────────────────────────────────────────────────
 * The pictures stand one over another, about two thirds of the window high, the one
 * in the middle large and the rest smaller the further they are from it. Every
 * so often the wheel moves up by one: the picture under the middle grows into
 * it while the one that was there shrinks away, each pushing the others along
 * (GSAP). A picture is cut to its frame, and is drawn larger within it the
 * smaller the frame gets, so it is never squeezed. With few affiliates their
 * pictures come round again to fill the height. At the top and the foot the
 * page's white is laid over the wheel, so the pictures have somewhere to
 * disappear into.
 *
 * With reduced motion, or no motion engine, the wheel stands still on its
 * first picture.
 */

export interface ReelImage { src: string; alt?: string }

/** Pictures drawn either side of the middle one; past these the wheel is off the window. */
const EACH_SIDE = 3;
/** How sharply a frame shrinks away from the middle. */
const FALL = 0.45;
/** Seconds: the move from one picture to the next, and the rest between moves. */
const MOVE = 1.5;
const REST = 1.15;

const mod = (value: number, by: number) => ((value % by) + by) % by;
/** How large a frame is at this many places from the middle: one in the middle, falling away. */
const size = (places: number) => (FALL / (FALL + places * places)) ** 0.75;

type Vars = Record<string, unknown>;
interface Engine {
  to: (target: unknown, vars: Vars) => { kill: () => void };
  fromTo: (target: unknown, from: Vars, to: Vars) => { kill: () => void };
}
const engine = (): Engine | null => (motionLive() ? (window as unknown as { gsap: Engine }).gsap : null);

export function AffiliateReel({ lines, images, ctaLabel, onCtaClick }: {
  lines: readonly string[];
  images: readonly ReelImage[];
  ctaLabel: string;
  onCtaClick: () => void;
}) {
  const stage = useRef<HTMLElement>(null);
  const column = useRef<HTMLDivElement>(null);
  const pictures = images.length ? images : [{ src: '/assets/avatar.webp', alt: '' }];
  // Enough frames to fill the wheel either side of the middle, in a whole number of rounds of the pictures.
  const frames = useMemo(() => {
    const count = pictures.length * Math.ceil((EACH_SIDE * 2 + 2) / pictures.length);
    return Array.from({ length: count }, (_, at) => pictures[at % pictures.length]!);
    // The pictures are the same while their addresses are.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pictures.map(picture => picture.src).join('\n')]);

  useLayoutEffect(() => {
    const root = stage.current;
    const box = column.current;
    if (!root || !box) return;
    const items = Array.from(box.querySelectorAll<HTMLElement>('.affiliate-reel__frame'));
    const inner = items.map(item => item.querySelector<HTMLElement>('img'));
    const total = items.length;
    const at = { place: 0 };

    /** Every frame's size and place for where the wheel stands: the middle one centred, the rest stacked from it. */
    const lay = () => {
      const height = box.clientHeight;
      const width = box.clientWidth;
      if (!height || !width) return;
      const tall = Math.min(height * 0.46, width * 1.08);
      const wide = Math.min(width, tall * 0.94);
      const gap = Math.max(5, height * 0.01);
      const middle = Math.round(at.place);
      const heightOf = (slot: number) => tall * size(slot - at.place);
      // The frame nearest the middle is placed first, so that it slides through the middle as the wheel moves.
      const centre = height / 2 + (middle - at.place) * (tall * size(0.5) + gap);
      const centres = new Map<number, number>([[middle, centre]]);
      for (let step = 1; step <= EACH_SIDE + 1; step++) {
        centres.set(middle + step, centres.get(middle + step - 1)! + heightOf(middle + step - 1) / 2 + gap + heightOf(middle + step) / 2);
        centres.set(middle - step, centres.get(middle - step + 1)! - heightOf(middle - step + 1) / 2 - gap - heightOf(middle - step) / 2);
      }
      const drawn = new Set<number>();
      for (const [slot, y] of centres) {
        const index = mod(slot, total);
        if (drawn.has(index)) continue;
        drawn.add(index);
        const places = Math.abs(slot - at.place);
        const scale = size(places);
        const h = tall * scale;
        const w = wide * (0.62 + 0.38 * Math.sqrt(FALL / (FALL + places * places)));
        const item = items[index]!;
        item.style.width = `${w}px`;
        item.style.height = `${h}px`;
        item.style.borderRadius = `${Math.min(height * 0.024, h * 0.32)}px`;
        item.style.transform = `translate3d(-50%, ${y - h / 2}px, 0)`;
        item.style.opacity = String(Math.max(0, Math.min(1, EACH_SIDE + 0.6 - places)));
        // The picture is drawn larger in a smaller frame, so it fills it without being squeezed.
        const picture = inner[index];
        if (picture) picture.style.transform = `scale(${1 + (1 - scale) * 0.4})`;
      }
      items.forEach((item, index) => { if (!drawn.has(index)) item.style.opacity = '0'; });
    };

    lay();
    const again = () => lay();
    window.addEventListener('resize', again);

    const gsap = engine();
    const moving: { kill: () => void }[] = [];
    let over = false;
    if (gsap) {
      // It arrives: the wheel up from under, the words and the button after it.
      moving.push(gsap.fromTo(box, { yPercent: 7, autoAlpha: 0 }, { yPercent: 0, autoAlpha: 1, duration: 1.2, ease: 'expo.out', clearProps: 'transform,opacity,visibility' }));
      moving.push(gsap.fromTo(root.querySelectorAll('.affiliate-reel__line, .affiliate-reel__cta'), { y: 26, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 0.9, ease: 'expo.out', stagger: 0.09, delay: 0.25, clearProps: 'transform,opacity,visibility' }));
      // Up by one, a rest, and again: each move pushes every frame to its next size and place.
      let latest: { kill: () => void } | null = null;
      const move = () => {
        if (over) return;
        latest = gsap.to(at, { place: Math.round(at.place) + 1, duration: MOVE, ease: 'expo.inOut', delay: REST, onUpdate: lay, onComplete: move });
      };
      if (total > 1) move();
      moving.push({ kill: () => latest?.kill() });
    }
    return () => {
      over = true;
      window.removeEventListener('resize', again);
      moving.forEach(tween => tween.kill());
    };
    // Laid out again for another set of pictures.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [frames]);

  return <section className="affiliate-reel" ref={stage} data-page-stage aria-label="Your affiliates">
    <div className="affiliate-reel__column" ref={column} aria-hidden="true">
      {frames.map((picture, index) => <div className="affiliate-reel__frame" key={index}>
        <img src={picture.src} alt="" draggable="false" />
      </div>)}
    </div>
    <div className="affiliate-reel__words">
      <h1 className="affiliate-reel__title">
        {lines.map(line => <span className="affiliate-reel__line" key={line}>{line} </span>)}
      </h1>
      <button type="button" className="affiliate-reel__cta" onClick={onCtaClick}>{ctaLabel}</button>
    </div>
  </section>;
}
