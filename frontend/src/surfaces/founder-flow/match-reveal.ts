/**
 * "It's a match", with some personality (2026-11-26, the owner's pick of three
 * sketches: "Sticker slap"). The owner called the old entrance "so stiff and
 * boring" and asked for one that animates in with character, because this is a
 * highlight of the journey.
 *
 *   1. The sticker slaps down from big and tilted, overshoots, and wobbles
 *      still. The screen shakes once on impact. A cupid flies in from each
 *      side and lands with a bounce.
 *   2. They bob together while the page waits (the founder's page may still
 *      be reading its matches).
 *   3. The sticker is flung up and away and the cupids leave by their own
 *      sides. The count fades in, the creator types swing down one after
 *      another on invisible hinges (`hingeDrop`), and the line under them
 *      rises last.
 *
 * Shared by the founder's match screen and the affiliate invite's copy of it
 * (`creator-invite/MatchStep.tsx`), so the two keep the same motion.
 */

/* GSAP is the page's global script (index.html); it has no types here. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Gsap = any;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Timeline = any;

export interface MatchIntroParts {
  host: HTMLElement;
  sticker: Element | null;
  left: Element | null;
  right: Element | null;
}

export interface MatchCountParts {
  heading: Element | null;
  countEl: HTMLElement | null;
  target: number;
  items: ArrayLike<Element>;
  subtitle: Element | null;
}

const offstage = () => window.innerWidth * 0.55;

/** Step 1, about 1.2s: the slap, the shake, the cupids landing. */
export function matchIntro(gsap: Gsap, { host, sticker, left, right }: MatchIntroParts): Timeline {
  return gsap.timeline()
    .fromTo(sticker, { scale: 2.6, rotate: -22, autoAlpha: 0 }, { scale: 0.9, rotate: 3, autoAlpha: 1, duration: 0.32, ease: 'power3.in' }, 0)
    .to(sticker, { scale: 1, rotate: 0, duration: 0.7, ease: 'elastic.out(1.1,0.45)' }, 0.32)
    .to(host, { keyframes: [{ x: -7, y: 4 }, { x: 6, y: -3 }, { x: -4, y: 2 }, { x: 2, y: -1 }, { x: 0, y: 0 }], duration: 0.3, ease: 'none', clearProps: 'transform' }, 0.3)
    .fromTo(left, { x: () => -offstage(), y: -70, rotate: -35, autoAlpha: 0 }, { x: 0, y: 0, rotate: 0, autoAlpha: 1, duration: 0.75, ease: 'back.out(2)' }, 0.4)
    .fromTo(right, { x: () => offstage(), y: -70, rotate: 35, autoAlpha: 0 }, { x: 0, y: 0, rotate: 0, autoAlpha: 1, duration: 0.75, ease: 'back.out(2)' }, 0.5);
}

/** Step 2: the three bob together. `repeat: -1` keeps them bobbing until the caller kills it. */
export function matchIntroBob(gsap: Gsap, { sticker, left, right }: MatchIntroParts, repeat = -1): Timeline {
  return gsap.timeline({ repeat, yoyo: true })
    .to(left, { y: -10, rotate: -5, duration: 0.45, ease: 'sine.inOut' }, 0)
    .to(right, { y: -10, rotate: 5, duration: 0.45, ease: 'sine.inOut' }, 0.12)
    .to(sticker, { scale: 1.04, rotate: -1.5, duration: 0.45, ease: 'sine.inOut' }, 0.06);
}

/** Step 3a, about 0.55s: the sticker is flung up and away, the cupids leave by their sides. */
export function matchIntroExit(gsap: Gsap, { sticker, left, right }: MatchIntroParts): Timeline {
  return gsap.timeline()
    .to(sticker, { y: () => -window.innerHeight * 0.38, scale: 0.3, rotate: 10, autoAlpha: 0, duration: 0.5, ease: 'back.in(1.6)' }, 0)
    .to(left, { x: () => -offstage(), y: -90, rotate: -25, autoAlpha: 0, duration: 0.45, ease: 'power2.in' }, 0.05)
    .to(right, { x: () => offstage(), y: -90, rotate: 25, autoAlpha: 0, duration: 0.45, ease: 'power2.in' }, 0.05);
}

/**
 * Step 3b: the count and the creator types, exactly as the sketch the owner
 * approved (2026-11-26). The extra flair added after it (a popping, ticking
 * count, sideways sway, blur, the chain tug) was "doing too much". The heading
 * fades in with its number already there. The types swing down on their
 * hinges (`hingeDrop`), and the line under them rises half a second after the
 * last one starts.
 */
export function matchCountReveal(gsap: Gsap, { heading, countEl, target, items, subtitle }: MatchCountParts): Timeline {
  if (countEl && target > 0) countEl.textContent = String(target);
  const tl = gsap.timeline()
    .fromTo(heading, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.35, ease: 'power1.out' }, 0);
  const list = Array.from(items);
  if (list.length) tl.add(hingeDrop(gsap, list), 0.25);
  const after = list.length ? 0.25 + (list.length - 1) * HINGE_GAP + 0.5 : 0.25;
  return tl.fromTo(subtitle, { y: 10, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 0.45, ease: 'power1.out' }, after);
}

const HINGE_GAP = 0.14;

/**
 * The creator types, as the owner described it on 2026-11-26: like a crime
 * film's opening list, each line drops "like a chain with boards, but they're
 * invisible, it kind of just rotates down". This is the approved sketch's
 * motion, unchanged.
 *
 * Each line hangs from a hinge on its top edge (match-sequence.css). It starts
 * flipped up out of sight (-92 degrees), swings down past straight to 18
 * degrees, back to -9, then 4, and settles. That is 0.9s, eased as a whole with
 * the sketch's cubic-bezier(.3,.6,.4,1), which power1.out stands in for. Lines
 * start 0.14s apart.
 */
function hingeDrop(gsap: Gsap, items: Element[]): Timeline {
  return gsap.timeline().fromTo(items,
    { rotationX: -92, autoAlpha: 0 },
    {
      keyframes: {
        '45%': { rotationX: 18, autoAlpha: 1 },
        '68%': { rotationX: -9 },
        '84%': { rotationX: 4 },
        '100%': { rotationX: 0, autoAlpha: 1 },
        easeEach: 'none',
      },
      duration: 0.9,
      ease: 'power1.out',
      stagger: HINGE_GAP,
    },
    0);
}
