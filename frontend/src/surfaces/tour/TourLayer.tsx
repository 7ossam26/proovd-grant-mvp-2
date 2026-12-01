/**
 * What a practice run looks like on screen (2026-11-16).
 *
 * Built from the dashboards' own parts, so it reads as part of them (tour.css
 * says which part each piece is):
 *
 *  · the bar — a dock tab risen from the foot of the window, as the section
 *    picker is: it says this is a practice run on sample data, names the one
 *    task, shows how far along it is, and is where Skip lives, on every screen;
 *  · the hint — one at a time: a sentence on a card in the same mint as the
 *    dashed ring round the thing to press, joined to it by a solid light blue
 *    arrow (#4eacff). It sits an arrow's length off what it points at and takes
 *    no clicks: the person presses the real control;
 *  · the cards — the founders' letter: a card in a mint ring with the mint
 *    button under it, to open the run and to say what was learned when it ends.
 *
 * How it moves (2026-11-18), all of it with GSAP as the dashboards' own motion
 * is: it follows what it points at every frame, so it goes with a menu as it
 * opens and with the page as it scrolls. A finished hint fades where it stood;
 * after a beat that lets the page answer the press, the next one rises in, its
 * arrow draws itself to the thing (by a way in that crosses nothing else, so it
 * plainly points at that thing), and the thing's dashed ring sends out one
 * ripple, so the eye goes straight there. No bounce anywhere, and nothing moves
 * on a loop: each piece arrives once and then holds still.
 */

import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { motionLive } from '../../components/anim.js';
import {
  endPractice,
  hintFor,
  markPracticeSeen,
  practiceSeen,
  practiceState,
  practiceStatus,
  setPracticeStatus,
  startPractice,
  usePractice,
  type PracticeStatus,
  type TourPlan,
  type TourSide,
  type TourFacts,
  type TourStep,
} from './tour.js';
import './tour.css';

interface Box { left: number; top: number; width: number; height: number }
/** Where a hint the bar says itself (`inBar`) is: nowhere on the page, since nothing is laid over it. */
const NOWHERE: Box = { left: 0, top: 0, width: 0, height: 0 };
interface Point { x: number; y: number }

/** Room kept clear at the foot of the window for the bar, where the bar itself can't be measured. */
const BAR_ROOM = 112;
/** How far above the bar a hint stops. */
const OFF_THE_BAR = 8;
/** How far off the bar a card said from it sits. */
const DOCK_GAP = 12;
/**
 * How long what a whisper is about has been out of sight before the whisper goes to the bar: not for a flicker,
 * and sooner than a hint with nothing to point at is taken down (BLINK_MS), so it moves there without going.
 */
const DOCK_AFTER_MS = 140;
const EDGE = 16;
const RING = 7;
/** How close a hint sits to an area it keeps clear of: the arrow has its length inside the area. */
const SNUG = 8;
/** At and under this width the dashboards are one column, and there is no room beside an area for a hint. */
const NARROW = 900;
/** How long what a hint points at may be missing before the bar says where to find it. */
const AWAY_AFTER_MS = 700;
/** How long a smooth scroll to what a hint points at is given before it is done again, at once. */
const BRING_AGAIN_MS = 1200;
/*
 * Pace (2026-11-18): brisk. A pressed hint goes at once; the next one comes
 * after a short beat; everything that moves is done in well under half a second.
 */
/** The beat between the last step and the closing card, so what the last press did is seen first. */
const OUTRO_AFTER_MS = 900;
/** A whisper lets the page it is on come in first, and stays a few seconds. */
const WHISPER_AFTER_MS = 1100;
const WHISPER_HOLD_MS = 5500;
/** How often one that is being pointed at is looked at again, before it goes. */
const WHISPER_OVER_MS = 600;
/** How long the finished card holds its full size before moving on can shrink it, and how far the pointer must move. */
const DONE_HOLD_MS = 1000;
const MOVED_ON_PX = 60;
/**
 * How long the demo's bar has to itself before the page comes in behind it (FounderHome's `enterAfter`): its own
 * entrance (about 0.7s), then a beat with nothing else on the page, so it is the first thing read (2026-11-30, the
 * owner: "its the only thing for a beat so the user registers it first then animate in the rest").
 */
export const BAR_HEAD_START_S = 1.5;
/** The first hint, where nothing says the page has landed (a run opened by a card): once the bar is up. */
const FIRST_HINT_MS = 600;
/** The first hint, once the page has said it has landed (the plan's `waitFor`): straight after. */
const LANDED_HINT_MS = 120;
/** Once a step is done, how long the page shows what the press did before the next hint comes, unless the step says. */
const NEXT_HINT_MS = 350;
/** The same step saying its next press (a first choice made, a menu opened). */
const NEW_WORDS_MS = 150;
/**
 * How long after a menu has folded away the hint that pointed into it comes back, on whatever it points at next.
 * The menu is given its whole fold first: the outline was arriving before it had finished (2026-11-18).
 */
const BACK_AFTER_MS = 420;
/** What a hint points at can blink out (a menu closing, a tab dropping to change its label): its hint holds still that long. */
const BLINK_MS = 300;
/** How long the ring and the hint glide when what they point at changes under them. */
const GLIDE_MS = 330;
const GLIDE_S = 0.3;

/*
 * The motion is GSAP's (2026-11-18), as the dashboards' own is: the vendored
 * runtime's global, and only while motion is on (`motionLive`: the runtime has
 * loaded and nobody has asked for less motion). Without it everything simply
 * stands in its place.
 */
type Vars = Record<string, unknown>;
interface Timeline { fromTo: (target: unknown, from: Vars, to: Vars, at?: number) => Timeline; play: () => Timeline }
interface Gsap {
  to: (target: unknown, vars: Vars) => unknown;
  fromTo: (target: unknown, from: Vars, to: Vars) => unknown;
  set: (target: unknown, vars: Vars) => unknown;
  killTweensOf: (target: unknown, props?: string) => void;
  timeline: (vars?: Vars) => Timeline;
}
const liveGsap = () => (motionLive() ? (window as unknown as { gsap: Gsap }).gsap : null);
/** expo.out, the curve the dashboard's own tabs and menus settle on: quick away, long and soft to land, no bounce. */
const EASE = 'expo.out';
/**
 * A hint comes in and goes out softly (2026-12-01, the owner: "animate the tips in and out smooth cause rn they just
 * appear"): an even curve over a little over half a second in, and a third of one out.
 */
const SOFT = 'power3.out';
const HINT_IN_S = 0.6;
const HINT_OUT_S = 0.34;

/** The dashboards' unit (tour.css, --p): from the window's size on a desktop, half a pixel on a phone. */
const unit = () => (window.innerWidth <= NARROW ? 0.5 : 2.5 * Math.min(window.innerWidth / 5000, window.innerHeight / 3097.5));

/**
 * Rises up out of the foot of the window, as the dashboard's tabs rise into
 * their row; from part of the way down when it only dips to change what it says.
 * A bar centred on a desktop is held centred while it moves, then given back to
 * its stylesheet.
 */
function riseFromFoot(node: HTMLElement, { from = 105, delay = 0 }: { from?: number; delay?: number } = {}): void {
  const g = liveGsap();
  if (!g) return;
  const centred = window.innerWidth > NARROW;
  g.fromTo(node, { xPercent: centred ? -50 : 0, x: 0, yPercent: from }, { yPercent: 0, duration: 0.55, delay, ease: EASE, clearProps: 'transform' });
}

/**
 * The bar's arrival (2026-11-18): first, and on its own for BAR_HEAD_START_S
 * before the page comes in behind it. It rises out of the foot of the window
 * and settles with the slightest give; then what it says follows it in, a beat
 * apart: the small words and the task, the steps drawn out one after another,
 * the way out last. A little character, and nothing that keeps moving once it
 * has landed.
 */
const barsEntered = new WeakSet<HTMLElement>();
function enterBar(node: HTMLElement): void {
  const g = liveGsap();
  // Once per bar, however many times React attaches it (development runs every ref twice).
  if (!g || barsEntered.has(node)) return;
  barsEntered.add(node);
  const centred = window.innerWidth > NARROW;
  // Hung from the top of the window (a demo's, on a wide one), it is let down from there, and its words come down after it.
  const hung = node.classList.contains('is-top');
  const words = node.querySelectorAll('.tour-bar__words > b, .tour-bar__line');
  const steps = node.querySelectorAll('.tour-bar__steps li');
  const skip = node.querySelectorAll('.tour-bar__skip');
  /* Held until the page has painted twice (2026-12-01, the owner: the bar "should move down from above"). It mounts
     with the whole dashboard, and the frames that mount takes used to eat most of its drop: by the first one drawn it
     was nearly in place. Now the whole drop is seen, from a little higher. */
  const tl = g.timeline({ paused: true, defaults: { ease: 'power3.out' } });
  requestAnimationFrame(() => requestAnimationFrame(() => tl.play()));
  tl
    .fromTo(node, { xPercent: centred ? -50 : 0, x: 0, yPercent: hung ? -135 : 110 }, { yPercent: 0, duration: 0.7, ease: 'back.out(1.25)', clearProps: 'transform' }, 0)
    .fromTo(words, { autoAlpha: 0, y: hung ? -10 : 10 }, { autoAlpha: 1, y: 0, duration: 0.4, stagger: 0.06, clearProps: 'transform,opacity,visibility' }, 0.14)
    .fromTo(steps, { scaleX: 0, transformOrigin: '0% 50%' }, { scaleX: 1, duration: 0.35, stagger: 0.045, clearProps: 'transform' }, 0.2)
    .fromTo(skip, { autoAlpha: 0, x: 8 }, { autoAlpha: 1, x: 0, duration: 0.3, clearProps: 'transform,opacity,visibility' }, 0.32);
}

const centre = (box: Box): Point => ({ x: box.left + box.width / 2, y: box.top + box.height / 2 });

/** The run's bar, when it is laid out at the foot of the window: nothing behind it can be seen or pressed. */
function barBox(): DOMRect | null {
  const bar = document.querySelector('.tour-bar')?.getBoundingClientRect();
  return bar && bar.height > 0 && bar.top > window.innerHeight / 2 ? bar : null;
}
const barTop = (): number | null => barBox()?.top ?? null;
/**
 * The same bar hung from the top of the window (a demo's, on a wide one; tour.css, `.is-top`): where it rests,
 * whatever is moving it just now. Across from its box, down from its layout, which a transform does not change.
 */
function barHead(): { left: number; right: number; top: number; bottom: number } | null {
  const node = document.querySelector<HTMLElement>('.tour-bar.is-top');
  const rect = node?.getBoundingClientRect();
  if (!node || !rect || rect.height <= 0) return null;
  return { left: rect.left, right: rect.right, top: node.offsetTop, bottom: node.offsetTop + node.offsetHeight };
}
const clamp = (value: number, low: number, high: number) => Math.max(low, Math.min(high, value));
const same = (a: Box | null, b: Box | null) =>
  a === b || (!!a && !!b && Math.abs(a.left - b.left) < 0.5 && Math.abs(a.top - b.top) < 0.5 && Math.abs(a.width - b.width) < 0.5 && Math.abs(a.height - b.height) < 0.5);

/**
 * Which way the arrow comes in to what it points at: by the side facing the
 * hint, or down onto its top or up into its bottom, for when something else
 * stands between the two (the next menu along, the post beside it).
 */
export type ArrowEntry = 'facing' | 'top' | 'bottom';
const ENTRIES: readonly ArrowEntry[] = ['facing', 'top', 'bottom'];
/** How far off the ring the arrow's tip stops: close enough that it plainly lands on that ring and no other. */
const TIP = 4;

type Edge = 'left' | 'right' | 'top' | 'bottom';
const OUTWARD: Record<Edge, Point> = { left: { x: -1, y: 0 }, right: { x: 1, y: 0 }, top: { x: 0, y: -1 }, bottom: { x: 0, y: 1 } };

/** The side of one box that faces another: across whichever way the two stand further apart. */
function edgeFacing(from: Box, to: Box): Edge {
  const a = centre(from);
  const b = centre(to);
  const apartAcross = Math.abs(b.x - a.x) - (from.width + to.width) / 2;
  const apartDown = Math.abs(b.y - a.y) - (from.height + to.height) / 2;
  if (apartAcross >= apartDown) return b.x > a.x ? 'right' : 'left';
  return b.y > a.y ? 'bottom' : 'top';
}

/**
 * A point on one side of a box, `out` past it: as level with `toward` as that
 * side allows (kept off its rounded corners), so two boxes side by side are
 * joined by a straight line where they can be.
 */
function onEdge(box: Box, edge: Edge, toward: Point, out: number): Point {
  if (edge === 'left' || edge === 'right') {
    const inset = Math.min(16, box.height / 2);
    const y = clamp(toward.y, box.top + inset, box.top + box.height - inset);
    return { x: edge === 'left' ? box.left - out : box.left + box.width + out, y };
  }
  const inset = Math.min(24, box.width / 2);
  const x = clamp(toward.x, box.left + inset, box.left + box.width - inset);
  return { x, y: edge === 'top' ? box.top - out : box.top + box.height + out };
}

/** How long the arrow's head is: the line runs dead straight for at least that, so the head sits square on it. */
const HEAD = 12;

interface Arrow { line: string; head: string; from: Point; pull: Point; push: Point; neck: Point; to: Point }

/**
 * The arrow from the hint to what it points at, and its head: one smooth line
 * that leaves the hint's edge square to it and comes in square to the thing's.
 * Side by side and level, that is a straight line; offset, an even S; over or
 * under something in the way (`top`, `bottom`), an arch from the hint's top
 * down onto the thing's, or a dip from bottom to bottom. Its last stretch, under
 * the head, is always straight, so the line runs through the head's middle.
 */
export function arrowBetween(hint: Box, target: Box, entry: ArrowEntry = 'facing'): Arrow | null {
  const into: Edge = entry === 'facing' ? edgeFacing(target, hint) : entry;
  const outOf: Edge = entry === 'facing' ? edgeFacing(hint, target) : entry;
  const from = onEdge(hint, outOf, centre(target), 6);
  // Beside it, level with where the line leaves the hint; over or under it, onto the middle.
  const to = onEdge(target, into, entry === 'facing' ? from : centre(target), RING + TIP);
  const length = Math.hypot(to.x - from.x, to.y - from.y);
  // Too close to draw an arrow between: the ring alone says which thing is meant.
  if (length < 28) return null;
  // Square into the thing's side; the curve ends a head's length out, and a straight stretch goes on to the tip.
  const toward = { x: -OUTWARD[into].x, y: -OUTWARD[into].y };
  const neck = { x: to.x - toward.x * (HEAD + 2), y: to.y - toward.y * (HEAD + 2) };
  const span = Math.hypot(neck.x - from.x, neck.y - from.y);
  // Over or under, only as high or as low as clears what is between, so the arch stays low and even.
  const reach = entry === 'facing' ? clamp(span * 0.42, 14, 150) : clamp(span * 0.32, 40, 110);
  const pull = { x: from.x + OUTWARD[outOf].x * reach, y: from.y + OUTWARD[outOf].y * reach };
  const push = { x: neck.x + OUTWARD[into].x * reach, y: neck.y + OUTWARD[into].y * reach };
  const angle = Math.atan2(toward.y, toward.x);
  const wing = (turn: number) => `${(to.x + Math.cos(angle + Math.PI + turn) * HEAD).toFixed(1)} ${(to.y + Math.sin(angle + Math.PI + turn) * HEAD).toFixed(1)}`;
  const at = (point: Point) => `${point.x.toFixed(1)} ${point.y.toFixed(1)}`;
  return {
    line: `M${at(from)}C${at(pull)} ${at(push)} ${at(neck)}L${at(to)}`,
    head: `M${wing(-0.55)}L${at(to)}L${wing(0.55)}`,
    from, pull, push, neck, to,
  };
}

/**
 * Whether an arrow's line runs across something the person could take it to
 * mean instead: another control, another post, the bar. Read from what is under
 * points along the line; the run's own layer takes no clicks, so it is never what
 * is found there.
 */
function crossesSomethingElse(arrow: Arrow, targets: readonly HTMLElement[]): boolean {
  if (typeof document.elementFromPoint !== 'function') return false;
  const { from: a, pull: b, push: c, neck: d } = arrow;
  for (let step = 2; step <= 8; step += 1) {
    const t = step / 10;
    const u = 1 - t;
    const x = u ** 3 * a.x + 3 * u ** 2 * t * b.x + 3 * u * t ** 2 * c.x + t ** 3 * d.x;
    const y = u ** 3 * a.y + 3 * u ** 2 * t * b.y + 3 * u * t ** 2 * c.y + t ** 3 * d.y;
    const under = document.elementFromPoint(x, y);
    // What it points at, all of it (the two posts together), is never in its own way.
    if (!under || targets.some(target => target === under || target.contains(under) || under.contains(target))) continue;
    if (under.closest('button, a[href], input, select, textarea, [role="button"], [role="tab"], [role^="menuitem"], .home-post, .tour-bar')) return true;
  }
  return false;
}

/** The way in whose line crosses nothing else; by the facing side when every way does. */
function clearEntry(hint: Box, target: Box, elements: readonly HTMLElement[]): ArrowEntry {
  return ENTRIES.find(entry => {
    const arrow = arrowBetween(hint, target, entry);
    return arrow && !crossesSomethingElse(arrow, elements);
  }) ?? 'facing';
}

export type HintSide = 'right' | 'left' | 'below' | 'above';

/**
 * Where the hint sits: beside what it points at, on the side with room, never
 * over it where that can be helped, and never under the bar.
 */
export function placeHint(
  target: Box,
  card: { width: number; height: number },
  /**
   * The window, and how far down a hint may reach: the top of the bar, which is taller on a phone. With the bar
   * hung from the top of the window instead, `ceiling` is how far up a hint may reach: the bar's lower edge.
   */
  view: { width: number; height: number; floor?: number; ceiling?: number },
  prefer?: TourSide,
  /** How far off it sits; by default, far enough for the arrow between them. */
  gap: number = clamp(view.width * 0.06, 56, 96),
  /** The side it is on now: it stays there while it fits, so a hint that follows a moving thing does not hop about. */
  keep?: HintSide,
  /** The side to try before any other, where it fits (a step's `placeFirst`). */
  first?: HintSide,
): { left: number; top: number; side: HintSide } {
  const middle = centre(target);
  const floor = view.floor ?? view.height - BAR_ROOM;
  const ceiling = view.ceiling ?? EDGE;
  // A spot may slide along the edge it sits on to stay on screen: only the way off the target has to fit.
  const slideX = (left: number) => clamp(left, EDGE, Math.max(EDGE, view.width - EDGE - card.width));
  const slideY = (top: number) => clamp(top, ceiling, Math.max(ceiling, floor - card.height));
  const spots = {
    right: { left: target.left + target.width + gap, top: slideY(middle.y - card.height / 2) },
    left: { left: target.left - gap - card.width, top: slideY(middle.y - card.height / 2) },
    below: { left: slideX(middle.x - card.width / 2), top: target.top + target.height + gap },
    above: { left: slideX(middle.x - card.width / 2), top: target.top - gap - card.height },
  };
  const fits = {
    right: spots.right.left + card.width <= view.width - EDGE,
    left: spots.left.left >= EDGE,
    below: spots.below.top + card.height <= floor,
    above: spots.above.top >= ceiling,
  };
  // Beside it first, on the side with more of the window; then under or over, under where it is a tie.
  const rightFirst = prefer === 'right' || (prefer !== 'left' && middle.x < view.width / 2);
  const across = rightFirst ? (['right', 'left'] as const) : (['left', 'right'] as const);
  const under = prefer === 'below' || (prefer !== 'above' && middle.y <= view.height / 2);
  const down = under ? (['below', 'above'] as const) : (['above', 'below'] as const);
  const order = [across[0], down[0], across[1], down[1]];
  // With no side that fits (a small screen, a tall target), under or over it, whichever has more room: never beside, which would land on it.
  const roomier = floor - (target.top + target.height) >= target.top - (view.ceiling ?? 0) ? 'below' : 'above';
  const side = (keep && fits[keep] ? keep : undefined) ?? (first && fits[first] ? first : undefined) ?? order.find(name => fits[name]) ?? roomier;
  return { left: slideX(spots[side].left), top: slideY(spots[side].top), side };
}

/**
 * The box round what an area holds: its children's, not its own. So a hint that
 * keeps clear of a card may still sit on the card's padding, off everything in it.
 * A menu floating open from the area (fixed to the window) is left out, so the
 * hint stays where it is while the menu opens.
 */
function contentBox(area: HTMLElement | null | undefined): Box | null {
  if (!area) return null;
  const inside = Array.from(area.children)
    .filter(child => window.getComputedStyle(child).position !== 'fixed')
    .map(child => child.getBoundingClientRect())
    .filter(rect => rect.width > 1 && rect.height > 1);
  const rects = inside.length > 0 ? inside : [area.getBoundingClientRect()];
  const left = Math.min(...rects.map(rect => rect.left));
  const top = Math.min(...rects.map(rect => rect.top));
  const width = Math.max(...rects.map(rect => rect.right)) - left;
  const height = Math.max(...rects.map(rect => rect.bottom)) - top;
  return width > 0 && height > 0 ? { left, top, width, height } : null;
}

/**
 * Pinned to the window (a dock tab, a header's button): scrolling cannot bring it any nearer. Whatever sits
 * inside something that scrolls is not, even where that scroller is itself fixed to the window, as the
 * Founder's homepage is.
 */
function pinned(element: HTMLElement): boolean {
  for (let node: HTMLElement | null = element; node && node !== document.body; node = node.parentElement) {
    const style = window.getComputedStyle(node);
    if (node !== element && /(auto|scroll)/.test(style.overflowY) && node.scrollHeight > node.clientHeight + 1) return false;
    if (style.position === 'fixed' || style.position === 'sticky') return true;
  }
  return false;
}

/** The box round several boxes: what a ring round all of them goes round. */
function around(rects: readonly DOMRect[]): DOMRect {
  const left = Math.min(...rects.map(rect => rect.left));
  const top = Math.min(...rects.map(rect => rect.top));
  const right = Math.max(...rects.map(rect => rect.right));
  const bottom = Math.max(...rects.map(rect => rect.bottom));
  return new DOMRect(left, top, right - left, bottom - top);
}

/** Where the bar is, kept up with as it moves and changes size, for a card that sits on it. */
function useBarBox(on: boolean): Box | null {
  const [box, setBox] = useState<Box | null>(null);
  useEffect(() => {
    if (!on) { setBox(null); return; }
    const measure = () => {
      const rect = barBox();
      const next = rect && rect.width > 0 ? { left: rect.left, top: rect.top, width: rect.width, height: rect.height } : null;
      setBox(current => (same(current, next) ? current : next));
    };
    measure();
    // Every frame, and on a timer for a tab that isn't painting, as a hint keeps up with what it points at.
    let frame = 0;
    const onFrame = () => {
      measure();
      frame = window.requestAnimationFrame(onFrame);
    };
    if (typeof window.requestAnimationFrame === 'function') frame = window.requestAnimationFrame(onFrame);
    const timer = window.setInterval(measure, 200);
    window.addEventListener('resize', measure);
    return () => {
      if (frame) window.cancelAnimationFrame(frame);
      window.clearInterval(timer);
      window.removeEventListener('resize', measure);
    };
  }, [on]);
  return box;
}

interface Found {
  box: Box | null; element: HTMLElement | null; elements: readonly HTMLElement[];
  /** What it would point at is in a menu that is folding away (`data-closing`): nothing is pointed at meanwhile. */
  folding: boolean;
}

/**
 * What the current hint points at: the first of its targets on screen, and
 * where it is. `together` takes that many of what the target finds as one (the
 * first two posts): the box round all of them, the first standing for them.
 */
function useTarget(selectors: readonly string[], together = 1, bring = true): Found {
  const [found, setFound] = useState<Found>({ box: null, element: null, elements: [], folding: false });
  const broughtIntoView = useRef<{ element: HTMLElement; at: number; tries: number } | null>(null);
  const key = selectors.join('\n');

  useEffect(() => {
    const list = key ? key.split('\n') : [];
    const measure = () => {
      let elements: HTMLElement[] = [];
      let folding = false;
      for (const selector of list) {
        let matches: HTMLElement[] = [];
        try { matches = Array.from(document.querySelectorAll<HTMLElement>(selector)); } catch { matches = []; }
        // Nothing in a menu that is folding away (`data-closing`): the hint goes on to what is next, not along with it.
        const laidOut = matches.filter(match => match.getClientRects().length > 0);
        if (laidOut.some(match => match.closest('[data-closing]'))) folding = true;
        const shown = laidOut.filter(match => !match.closest('[data-closing]')).slice(0, Math.max(1, together));
        if (shown.length > 0) { elements = shown; break; }
      }
      const element = elements[0] ?? null;
      let box: Box | null = null;
      if (element) {
        const rect = elements.length > 1 ? around(elements.map(node => node.getBoundingClientRect())) : element.getBoundingClientRect();
        // Behind the bar is not on screen: nobody can see it, or press it, there. Beside the bar (the
        // dashboard's own dock tab, at the foot of the window too) is, and so is under it once it has moved up.
        const bar = barBox();
        // Hung from the top of the window, the bar hides what ends behind it, as at the foot it hides what begins behind it.
        const head = barHead();
        const behindBar = (!!bar && rect.left < bar.right && rect.right > bar.left && rect.top >= bar.top && rect.top < bar.bottom)
          || (!!head && rect.left < head.right && rect.right > head.left && rect.bottom > head.top && rect.bottom <= head.bottom);
        // A thing thinner than the margin, against the window's edge, is on screen all the same: the page's own scroll
        // bar is a few pixels wide at the right edge, and its tips point at it (2026-12-01).
        const edge = Math.min(8, rect.width);
        const onScreen = rect.width > 0 && rect.height > 0 && rect.bottom > 8 && rect.right > edge && rect.top < window.innerHeight - 8 && rect.left < window.innerWidth - edge && !behindBar;
        if (onScreen) box = { left: rect.left, top: rect.top, width: rect.width, height: rect.height };
        // Something pinned that is out of sight for a moment (the dock tab, dropping to change its label) comes back by itself.
        else if (bring && !pinned(element)) {
          // Further down the page: bring it up, and point at it when it arrives.
          const now = Date.now();
          const last = broughtIntoView.current;
          if (!last || last.element !== element) {
            broughtIntoView.current = { element, at: now, tries: 1 };
            const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
            element.scrollIntoView?.({ block: 'center', inline: 'nearest', behavior: still ? 'auto' : 'smooth' });
          } else if (last.tries < 2 && now - last.at > BRING_AGAIN_MS) {
            // A smooth scroll that never got there (cut short, or a tab that isn't painting): once more, straight there.
            broughtIntoView.current = { element, at: now, tries: 2 };
            element.scrollIntoView?.({ block: 'center', inline: 'nearest', behavior: 'auto' });
          }
        }
      }
      setFound(current => (current.element === element && current.folding === folding && same(current.box, box) && current.elements.length === elements.length && current.elements.every((node, index) => node === elements[index])
        ? current
        : { box, element, elements, folding }));
    };
    measure();
    // Every frame: the page moves under the hint in ways no one event reports (entrances, menus that grow
    // from a pill), and the ring goes with it smoothly rather than in steps. A timer as well, so it keeps
    // up in a tab that isn't painting, where frames don't come.
    let frame = 0;
    const onFrame = () => {
      measure();
      frame = window.requestAnimationFrame(onFrame);
    };
    if (typeof window.requestAnimationFrame === 'function') frame = window.requestAnimationFrame(onFrame);
    const timer = window.setInterval(measure, 200);
    window.addEventListener('resize', measure);
    window.addEventListener('scroll', measure, { capture: true, passive: true });
    return () => {
      if (frame) window.cancelAnimationFrame(frame);
      window.clearInterval(timer);
      window.removeEventListener('resize', measure);
      window.removeEventListener('scroll', measure, { capture: true });
    };
  }, [key, together, bring]);

  return found;
}

/** Types into a field the way a person would, so the page's own handlers see it. */
function fillField(field: HTMLElement, value: string): void {
  if (!(field instanceof HTMLInputElement) && !(field instanceof HTMLTextAreaElement)) return;
  const proto = field instanceof HTMLInputElement ? HTMLInputElement.prototype : HTMLTextAreaElement.prototype;
  Object.getOwnPropertyDescriptor(proto, 'value')?.set?.call(field, value);
  field.dispatchEvent(new Event('input', { bubbles: true }));
  field.focus();
}

/* ── One hint ─────────────────────────────────────────────────────────────── */

/** One hint as drawn: which step and words, and where what it points at is (all of it, when it is several). */
interface HintView {
  key: string; index: number; step: TourStep; text: string; box: Box; element: HTMLElement | null; elements: readonly HTMLElement[];
  /** Said about the thing, not asking for a press: no ring round it. */
  quiet?: boolean;
  /** How long it waits before arriving, when that is its own to say (a whisper lets the page it is on come in first). */
  wait?: number;
  /** Whose words these are, set under them. */
  by?: string;
  /** A way on from it: the card is pressed, and these words are its link. */
  action?: { label: string; run: () => void };
  /** The page that way on opens: the card is a window onto it, with its name across the top. */
  from?: string;
  /** Said from the bar, not beside a thing: `box` is the bar's, the card sits on it, and there is no arrow. */
  docked?: boolean;
}

/** Where the card sits, which side of the thing that is, and which way its arrow comes in. */
interface Placed extends Box { side: HintSide; entry: ArrowEntry }

/**
 * The outline's dashes (2026-11-18: long, with room between them), spread so a
 * whole number of them goes round, with no short one where the line meets itself.
 */
function dashesRound(width: number, height: number, radius: number): string {
  const p = unit();
  const dash = Math.max(10, 22 * p);
  const gap = Math.max(8, 18 * p);
  const around = 2 * (width + height) - (8 - 2 * Math.PI) * radius;
  const count = Math.max(4, Math.round(around / (dash + gap)));
  const fit = around / (count * (dash + gap));
  return `${(dash * fit).toFixed(2)} ${(gap * fit).toFixed(2)}`;
}

function Hint({ view, ringOnly = false, leaving = false, onGone, onOver }: {
  view: HintView;
  /** The bar is saying the hint itself, right above the thing: only the ring is drawn. */
  ringOnly?: boolean;
  /** No longer wanted: it fades out where it is, and then says so (`onGone`). */
  leaving?: boolean;
  onGone?: () => void;
  /** Told when the pointer or the keyboard is on a card that can be pressed, so it is not taken from under them. */
  onOver?: (over: boolean) => void;
}) {
  const { step, text, box, element, elements, by, action } = view;
  // A window onto another page: only with a way into it.
  const from = action ? view.from : undefined;
  const card = useRef<HTMLDivElement>(null);
  const ring = useRef<HTMLSpanElement>(null);
  const outline = useRef<SVGRectElement>(null);
  const ripple = useRef<SVGRectElement>(null);
  const arrowLayer = useRef<SVGSVGElement>(null);
  const draw = useRef<SVGPathElement>(null);
  const head = useRef<SVGPathElement>(null);
  const [placed, setPlaced] = useState<Placed | null>(null);
  // Where it last stood, so it keeps its side while that fits, and a move to a new place glides there.
  const seen = useRef<{ element: HTMLElement | null; side: HintSide; entry: ArrowEntry; left: number; top: number } | null>(null);
  const glideFrom = useRef<{ x: number; y: number } | null>(null);
  // What the ring is round, and until when it is gliding to a new one.
  const ringOn = useRef<HTMLElement | null | undefined>(undefined);
  const ringGlidesUntil = useRef(0);

  // The ring: exactly round the thing as it moves; when the thing itself changes (a menu opened from its pill), it glides over.
  useLayoutEffect(() => {
    const node = ring.current;
    const line = outline.current;
    if (!node || !line) return;
    const geo = { left: box.left - RING, top: box.top - RING, width: box.width + RING * 2, height: box.height + RING * 2 };
    const radius = Math.min(parseFloat(window.getComputedStyle(node).borderTopLeftRadius) || 0, geo.width / 2, geo.height / 2);
    const shape = { width: geo.width, height: geo.height, rx: radius };
    line.setAttribute('stroke-dasharray', dashesRound(geo.width, geo.height, radius));
    if (ringOn.current !== undefined && ringOn.current !== element) ringGlidesUntil.current = performance.now() + GLIDE_MS;
    ringOn.current = element;
    const g = liveGsap();
    if (g && performance.now() < ringGlidesUntil.current) {
      g.to(node, { ...geo, duration: GLIDE_S, ease: EASE, overwrite: 'auto' });
      g.to(line, { attr: shape, duration: GLIDE_S, ease: EASE, overwrite: 'auto' });
      return;
    }
    g?.killTweensOf(node, 'left,top,width,height');
    g?.killTweensOf(line);
    Object.assign(node.style, { left: `${geo.left}px`, top: `${geo.top}px`, width: `${geo.width}px`, height: `${geo.height}px` });
    Object.entries(shape).forEach(([name, value]) => line.setAttribute(name, String(value)));
  }, [box, element]);

  // The card: beside the thing, kept on its side while that fits, and its arrow's way in chosen so it crosses nothing else.
  useLayoutEffect(() => {
    if (!card.current) return;
    const size = { width: card.current.offsetWidth, height: card.current.offsetHeight };
    // Beside the whole area the step keeps clear of, when it names one that holds what it points at.
    // On a phone that would be a long way from the thing itself, so there the hint sits by what it points at.
    const area = step.clear && element && window.innerWidth > NARROW ? contentBox(element.closest<HTMLElement>(step.clear)) : null;
    const top = barTop();
    // The bar hung from the top of the window: a hint keeps under it, and has the foot of the window to itself.
    const head = top === null ? barHead() : null;
    const room: { width: number; height: number; floor?: number; ceiling?: number } = {
      width: window.innerWidth,
      height: window.innerHeight,
      ...(top !== null ? { floor: top - OFF_THE_BAR } : head ? { floor: window.innerHeight - EDGE, ceiling: head.bottom + OFF_THE_BAR } : {}),
    };
    const spot = view.docked
      // On the bar: over its middle, a little off it, and kept on screen.
      ? { left: clamp(box.left + (box.width - size.width) / 2, EDGE, Math.max(EDGE, window.innerWidth - EDGE - size.width)), top: box.top - DOCK_GAP - size.height, side: 'above' as HintSide }
      : placeHint(area ?? box, size, room, step.side, area && step.clearGap !== 'arrow' ? SNUG : undefined, seen.current?.side, step.placeFirst);
    // Beside the area but level with the thing itself, when the step asks: its arrow then runs straight.
    if (area && step.level && !view.docked && (spot.side === 'left' || spot.side === 'right')) {
      const floor = room.floor ?? room.height - BAR_ROOM;
      const ceiling = room.ceiling ?? EDGE;
      spot.top = clamp(centre(box).y - size.height / 2, ceiling, Math.max(ceiling, floor - size.height));
    }
    const was = seen.current;
    const fresh = !was || was.element !== element || was.side !== spot.side;
    // Straight in, over whatever is between, when the step asks; otherwise the way in that crosses nothing else.
    const entry = step.through ? 'facing' : fresh ? clearEntry({ ...spot, ...size }, box, elements) : was.entry;
    seen.current = { element, side: spot.side, entry, left: spot.left, top: spot.top };
    // To a new place (what it points at changed, or there was no more room where it sat): it glides from the old one.
    if (was && fresh && Math.hypot(was.left - spot.left, was.top - spot.top) > 2) glideFrom.current = { x: was.left - spot.left, y: was.top - spot.top };
    setPlaced(current => {
      const next = { ...spot, ...size, entry };
      return same(current, next) && current?.side === next.side && current.entry === next.entry ? current : next;
    });
  }, [box, element, step.clear, step.clearGap, step.side, step.level, step.through, step.placeFirst, view.docked]);

  // From the bar it points at nothing: it is not about anything on this screen.
  const arrow = placed && !view.docked ? arrowBetween(placed, box, placed.entry) : null;

  // It arrives once, softly: the ring settles onto the thing and sends one ripple out, and the card rises in.
  useLayoutEffect(() => {
    const g = liveGsap();
    if (!g) return;
    if (ring.current) g.fromTo(ring.current, { autoAlpha: 0, scale: 1.04 }, { autoAlpha: 1, scale: 1, duration: 0.45, ease: SOFT });
    const wave = ripple.current;
    if (wave) {
      const w = box.width + RING * 2;
      const h = box.height + RING * 2;
      const r = Number(outline.current?.getAttribute('rx') ?? 0);
      const out = Math.max(12, 26 * unit());
      g.fromTo(wave,
        { attr: { x: 0, y: 0, width: w, height: h, rx: r }, opacity: 0.7 },
        { attr: { x: -out, y: -out, width: w + out * 2, height: h + out * 2, rx: r + out }, opacity: 0, duration: 0.8, delay: 0.12, ease: 'power2.out' });
    }
    // Said from the bar, it rises out of it, as the bar itself rises out of the foot of the window.
    if (card.current) g.fromTo(card.current, { autoAlpha: 0, y: view.docked ? 44 : 16, scale: view.docked ? 1 : 0.96 }, { autoAlpha: 1, y: 0, scale: 1, duration: HINT_IN_S, ease: SOFT });
    // Once, as it arrives.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Its arrow draws itself from the card to the thing, and the head lands last.
  const drawn = !!arrow;
  useLayoutEffect(() => {
    const g = liveGsap();
    if (!g || !drawn) return;
    if (draw.current) g.fromTo(draw.current, { strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: 0.42, delay: 0.16, ease: 'power2.inOut', autoRound: false });
    if (head.current) g.fromTo(head.current, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.2, delay: 0.52, ease: 'power1.out' });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [drawn]);

  // Moved to a new place: the card glides over from where it was, and the arrow waits until it has landed.
  useLayoutEffect(() => {
    const from = glideFrom.current;
    glideFrom.current = null;
    const g = liveGsap();
    if (!from || !g || !card.current) return;
    g.fromTo(card.current, { x: from.x, y: from.y }, { x: 0, y: 0, duration: GLIDE_S, ease: EASE, overwrite: 'auto' });
    if (arrowLayer.current) g.fromTo(arrowLayer.current, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.18, delay: GLIDE_S * 0.8, ease: 'power1.out', overwrite: 'auto' });
  }, [placed]);

  // It leaves as softly as it came: the card sinks a little and fades, its ring and arrow fading with it. Wanted again
  // before it has gone, it comes back from where it got to.
  const wentOut = useRef(false);
  useLayoutEffect(() => {
    const g = liveGsap();
    const parts = [card.current, ring.current, arrowLayer.current].filter(Boolean);
    if (!leaving) {
      if (g && wentOut.current) {
        g.to(parts, { autoAlpha: 1, duration: 0.3, ease: SOFT, overwrite: 'auto' });
        if (card.current) g.to(card.current, { y: 0, scale: 1, duration: 0.3, ease: SOFT, overwrite: 'auto' });
      }
      wentOut.current = false;
      return;
    }
    wentOut.current = true;
    if (!g || parts.length === 0) {
      onGone?.();
      return;
    }
    g.to(parts, { autoAlpha: 0, duration: HINT_OUT_S, ease: 'power1.in', overwrite: 'auto', onComplete: () => onGone?.() });
    if (card.current) g.to(card.current, { y: 8, scale: 0.97, duration: HINT_OUT_S, ease: 'power2.in', overwrite: 'auto' });
    return () => g.killTweensOf(parts);
    // Only its going (or its coming back) starts this.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [leaving]);

  const fillable = step.assist && (element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement);
  return <>
    {/* Dashed, drawn rather than a border, so its dashes can be long with room between them. Something only said about a thing has none. */}
    {!view.quiet && <span className="tour__ring" ref={ring}>
      <svg aria-hidden="true">
        {/* A size from the start, so what GSAP reads before it moves it is a number. */}
        <rect className="tour__ripple" ref={ripple} x={0} y={0} width={0} height={0} rx={0} />
        <rect className="tour__outline" ref={outline} />
      </svg>
    </span>}
    {!ringOnly && arrow && <svg className="tour__arrow" ref={arrowLayer} aria-hidden="true">
      {/* One solid line that draws itself from the hint to the thing (its length counted as 1), then its head. */}
      <path className="tour__line" ref={draw} d={arrow.line} pathLength={1} />
      <path className="tour__head" ref={head} d={arrow.head} />
    </svg>}
    {!ringOnly && <div
      className={`tour-hint${view.quiet ? ' is-quiet' : ''}${action ? ' is-pressable' : ''}${from ? ' is-window' : ''}${step.light ? ' is-light' : ''}${leaving ? ' is-leaving' : ''}`}
      ref={card}
      style={placed ? { left: placed.left, top: placed.top } : { left: 0, top: 0, visibility: 'hidden' }}
      // With a way on, the whole card is the press (its link's own press arrives here too).
      {...(action ? {
        onClick: action.run,
        onPointerEnter: () => onOver?.(true),
        onPointerLeave: () => onOver?.(false),
        onFocus: () => onOver?.(true),
        onBlur: () => onOver?.(false),
      } : {})}
    >
      {/* A window onto another page: that page's name across the top, as a window's is, and the way in beside it. */}
      {from && <div className="tour-hint__bar">
        <span aria-hidden="true">{from}</span>
        <button type="button" className="tour-hint__open" aria-label={`Open ${from}`}>
          Open
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 17 17 7M9 7h8v8" /></svg>
        </button>
      </div>}
      <div className="tour-hint__words">
        {/* The bar says each hint to a screen reader as it arrives; here the same words are only shown. */}
        <p>
          <span aria-hidden="true">{text}</span>
          {/* The way past typing runs on in the sentence, so the hint stays the size of its words. */}
          {fillable && element && <>{' '}<button type="button" className="tour-hint__assist" onClick={() => fillField(element, step.assist!.value)}>{step.assist!.label}</button></>}
        </p>
        {/* Somebody's own words: who said them, and the way to the rest (unless the window's top has it), on a smaller line under them. */}
        {(by || (action && !from)) && <p className="tour-hint__by">
          {by && <span aria-hidden="true">{by}</span>}
          {by && action && !from && ' '}
          {action && !from && <button type="button" className="tour-hint__assist">{action.label}</button>}
        </p>}
      </div>
    </div>}
  </>;
}

/**
 * Which hint is drawn. The moment the person does what it asked (or it has new
 * words), it is gone, at once (2026-11-18): nothing lingers over what they just
 * pressed. The next one waits a short beat, so the page's own answer to the
 * press is seen first, and then arrives. What a hint points at can blink out for
 * a moment (a menu closing); the hint holds still meanwhile rather than going
 * and coming back.
 */
function useHandoff(
  next: (Omit<HintView, 'box'> & { box: Box | null }) | null,
  lingerAfter: (index: number) => number,
  firstAfter: number,
): HintView | null {
  const last = useRef<HintView | null>(null);
  const lastIndex = useRef<number | null>(null);
  const key = next?.key ?? null;
  const hasBox = !!next?.box;
  const [blinked, setBlinked] = useState(false);
  useEffect(() => {
    setBlinked(false);
    if (hasBox || key === null) return;
    const timer = window.setTimeout(() => setBlinked(true), BLINK_MS);
    return () => window.clearTimeout(timer);
  }, [hasBox, key]);
  const box = next?.box ?? (!blinked && last.current?.key === key ? last.current.box : null);
  const want: HintView | null = next && box ? { ...next, box } : null;
  const wantKey = want?.key ?? null;

  const [shown, setShown] = useState<string | null>(null);
  // Only the hint whose turn it is; any other is gone in the same moment it stops being wanted.
  const drawn = want && want.key === shown ? want : null;
  useLayoutEffect(() => {
    if (!drawn) return;
    last.current = drawn;
    lastIndex.current = drawn.index;
  });

  useEffect(() => {
    if (wantKey === shown) return;
    if (shown !== null) setShown(null);
    if (wantKey === null || !want) return;
    const before = lastIndex.current;
    const delay = want.wait ?? (before === null ? firstAfter : before !== want.index ? lingerAfter(before) : NEW_WORDS_MS);
    const timer = window.setTimeout(() => setShown(wantKey), delay);
    return () => window.clearTimeout(timer);
    // Only a change of hint starts this; `shown` and `want` are read as they are then.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wantKey]);

  return drawn;
}

/* ── The cards that open and close a run ──────────────────────────────────── */

export function Card({ art, kicker, title, body, primary, onPrimary, secondary, onSecondary, primaryUnavailable = false, night = false }: {
  art: string;
  kicker: string;
  title: string;
  body: ReactNode;
  primaryUnavailable?: boolean;
  primary: string;
  onPrimary: () => void;
  secondary?: string;
  onSecondary?: () => void;
  /** With no page behind it to dim: it stands on the dark field the demo loads on. */
  night?: boolean;
}) {
  const id = useId();
  const go = useRef<HTMLButtonElement>(null);
  const card = useRef<HTMLElement>(null);
  const veil = useRef<HTMLDivElement>(null);
  useEffect(() => { go.current?.focus(); }, []);
  // The page dims, and the letter rises out of the dock, where the bar and the offer live, rather than fading in from nowhere.
  useLayoutEffect(() => {
    const g = liveGsap();
    if (!g) return;
    if (veil.current) g.fromTo(veil.current, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.25, ease: 'power1.out' });
    if (card.current) g.fromTo(card.current, { autoAlpha: 0, y: 60, scale: 0.94 }, { autoAlpha: 1, y: 0, scale: 1, duration: 0.5, ease: EASE });
  }, []);
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'Escape') { (onSecondary ?? onPrimary)(); return; }
    if (event.key !== 'Tab') return;
    // The page behind is covered, so Tab stays among the card's own buttons.
    const stops = Array.from(card.current?.querySelectorAll<HTMLElement>('button, a[href]') ?? []);
    const first = stops[0];
    const last = stops[stops.length - 1];
    if (!first || !last) return;
    if (event.shiftKey ? document.activeElement === first : document.activeElement === last) {
      event.preventDefault();
      (event.shiftKey ? last : first).focus();
    }
  };
  // The letter's layout: the words on a card, and the mint button under it, as wide.
  return <div className={`tour-veil${night ? ' is-night' : ''}`} ref={veil} onKeyDown={onKeyDown}>
    <section className="tour-card" ref={card} role="dialog" aria-modal="true" aria-labelledby={`${id}-title`} aria-describedby={`${id}-body`}>
      <div className="tour-card__paper">
        <img className="tour-card__art" src={art} alt="" />
        <p className="tour-card__kicker">{kicker}</p>
        <h2 id={`${id}-title`}>{title}</h2>
        <p className="tour-card__body" id={`${id}-body`}>{body}</p>
      </div>
      <button type="button" className="tour-card__go" ref={go} aria-disabled={primaryUnavailable || undefined} onClick={primaryUnavailable ? undefined : onPrimary}>{primary}</button>
      {secondary && onSecondary && <button type="button" className="tour-card__skip" onClick={onSecondary}>{secondary}</button>}
    </section>
  </div>;
}

/* ── The run ──────────────────────────────────────────────────────────────── */

/**
 * Draws the run of `plan` that is under way, on whatever screen of the practice
 * dashboard is showing. `onLeave` takes the person to their own dashboard: it is
 * what Skip does at any point, and what the last card's button does.
 */
export function TourLayer({ plan, who, onLeave }: { plan: TourPlan; who: string; onLeave: () => void }) {
  const run = usePractice();
  const active = run.plan === plan.id;
  const demo = plan.kind === 'demo';
  const step = active && run.phase === 'steps' ? plan.steps[run.step] : undefined;
  const finished = active && run.phase === 'done';
  const [closing, setClosing] = useState(false);
  // Once the run is done and the page is theirs: what is said, once, about the thing they have come across.
  const [heard, setHeard] = useState<ReadonlySet<string>>(() => new Set());
  const whisper = finished && closing ? plan.whispers?.find(item => !heard.has(item.id) && item.when(run.facts)) : undefined;
  const whisperStep = useMemo<TourStep | undefined>(() => whisper && {
    id: whisper.id,
    hint: whisper.text,
    targets: () => whisper.targets,
    done: () => false,
    away: () => '',
    ...(whisper.side ? { side: whisper.side } : {}),
    ...(whisper.inBar ? { inBar: true } : {}),
  }, [whisper]);
  const bar = useRef<HTMLDivElement>(null);
  // A whisper that follows them (`docks`, 2026-11-18): beside its thing while that is on screen; once it is
  // not (they have scrolled on), said from the bar, where it stays as they scroll. The page is never moved to
  // bring its thing back, and once on the bar it does not hop back when the thing comes by again.
  const docks = !step && !!whisper?.docks;
  const seen = useTarget(step ? step.targets(run.facts) : whisper ? whisper.targets : [], step?.together, !docks);
  const [dockedId, setDockedId] = useState<string | null>(null);
  const outOfSight = docks && !seen.box ? whisper?.id ?? null : null;
  useEffect(() => {
    if (!outOfSight) return;
    // Not for a flicker (a screen settling): only once it has really gone.
    const timer = window.setTimeout(() => setDockedId(outOfSight), DOCK_AFTER_MS);
    return () => window.clearTimeout(timer);
  }, [outOfSight]);
  const docked = docks && dockedId === whisper?.id;
  // Measured from the start, so the bar's place is known the moment the whisper goes to it.
  const onBar = useBarBox(docks);
  // A whisper that stays (`stay`) keeps the place it was first said, whatever its thing does after.
  const stayed = useRef<{ id: string; box: Box } | null>(null);
  if (!step && whisper?.stay && seen.box && stayed.current?.id !== whisper.id) stayed.current = { id: whisper.id, box: seen.box };
  const box = docked ? onBar : !step && whisper?.stay && stayed.current?.id === whisper.id ? stayed.current.box : seen.box;
  const element = docked ? bar.current : seen.element;
  const elements = docked ? (bar.current ? [bar.current] : []) : seen.elements;
  const text = step ? hintFor(step, run.facts) : '';
  const [away, setAway] = useState(false);
  // What the hint points at is on this page but out of sight (they have scrolled on): the bar says the hint, so
  // there is always something saying what to do. Not for a blink.
  const [unseen, setUnseen] = useState(false);
  useEffect(() => {
    setUnseen(false);
    // One the bar says itself (`inBar`) is never out of sight.
    if (!step || step.inBar || box || !element) return;
    const timer = window.setTimeout(() => setUnseen(true), AWAY_AFTER_MS);
    return () => window.clearTimeout(timer);
  }, [step, box, element]);

  // The last press shows what it did (the post is in, the chart has changed) before the closing card covers it.
  useEffect(() => {
    setClosing(false);
    if (!finished) return;
    const timer = window.setTimeout(() => setClosing(true), OUTRO_AFTER_MS);
    return () => window.clearTimeout(timer);
  }, [finished]);

  // Once somebody has begun a run, it is not offered to them again; a demo watched to its end is gone for good.
  useEffect(() => { if (active) markPracticeSeen(plan.id, who); }, [active, plan.id, who]);
  useEffect(() => { if (finished && demo) setPracticeStatus(plan.id, who, 'done'); }, [finished, demo, plan.id, who]);

  // What the hint points at can blink out while a screen changes; only a real absence is said.
  // Further down this same page is not an absence: it is being brought into view.
  useEffect(() => {
    setAway(false);
    if (!step || box || element) return;
    const timer = window.setTimeout(() => setAway(true), AWAY_AFTER_MS);
    return () => window.clearTimeout(timer);
  }, [step, box, element]);

  // What a hint points at can be pinned where the bar is (a phone's dock tab, under the bar). Scrolling cannot
  // bring that out, so the bar moves up to sit just above it, and says the hint itself from there.
  const [lift, setLift] = useState(0);
  useEffect(() => {
    if (!step || step.inBar || !element) { setLift(0); return; }
    const measure = () => {
      const node = bar.current;
      if (!node) return;
      // Hung from the top of a wide window it has nothing pinned under it (the menu's button and the shop's name
      // are either side of it), and what scrolls under it is brought out as anything out of sight is.
      if (node.classList.contains('is-top')) { setLift(0); return; }
      // Where the bar rests, whatever it has been moved by: its place across from its box, its place down from its layout.
      const across = node.getBoundingClientRect();
      const restTop = node.offsetTop;
      const target = element.getBoundingClientRect();
      const covered = target.height > 0 && target.left < across.right && target.right > across.left && target.bottom > restTop && target.top < window.innerHeight - 4;
      setLift(covered && pinned(element) ? Math.max(0, Math.round(restTop + node.offsetHeight - target.top + 10)) : 0);
    };
    measure();
    const timer = window.setInterval(measure, 200);
    return () => window.clearInterval(timer);
  }, [step, element]);

  // While the bar is up, a dashboard that scrolls gets room under its last row (tour.css), so nothing ends up behind the bar.
  const barUp = active && (finished ? !plan.outro || !closing : run.phase === 'steps' && !!step);
  useEffect(() => {
    if (!barUp) return;
    document.documentElement.classList.add('tour-on');
    return () => document.documentElement.classList.remove('tour-on');
  }, [barUp]);

  // The hint for this step and these words, where what it points at is; handed over from the last one.
  // A plan that waits on the page to land shows nothing until it says so, and then the first hint at once.
  const landed = !plan.waitFor || run.facts[plan.waitFor] === true;
  // What a step points at can be in a menu that is folding away. The hint then goes at once, not held where the
  // menu was, and comes back a beat after the menu has gone, on whatever it points at next.
  const folded = useRef(false);
  useLayoutEffect(() => {
    if (seen.folding) folded.current = true;
  }, [seen.folding]);
  // One the bar says itself (`inBar`) has nothing on the page to wait for: it comes when its turn does.
  const barSays = step ? !!step.inBar : !!whisper?.inBar;
  const handBox = barSays ? box ?? NOWHERE : box;
  const drawn = useHandoff(
    step && !away && landed && !seen.folding
      ? { key: `${run.step}:${text}`, index: run.step, step, text, box: handBox, element, elements, ...(folded.current ? { wait: BACK_AFTER_MS } : {}) }
      : whisper && whisperStep
        ? {
          key: `whisper:${whisper.id}`, index: plan.steps.length, step: whisperStep, text: whisper.text, box: handBox, element, elements, quiet: true, wait: WHISPER_AFTER_MS,
          ...(whisper.by ? { by: whisper.by } : {}),
          ...(whisper.action ? { action: whisper.action } : {}),
          ...(whisper.from ? { from: whisper.from } : {}),
          ...(docked ? { docked: true } : {}),
        }
        : null,
    index => plan.steps[index]?.linger ?? NEXT_HINT_MS,
    plan.waitFor ? LANDED_HINT_MS : FIRST_HINT_MS,
  );
  useEffect(() => {
    if (drawn) folded.current = false;
  }, [drawn]);
  // What the dashboard had noted when this step's hint first showed: a step can hush its card once they have
  // moved on from there, and never before it has been seen.
  const [shownAt, setShownAt] = useState<{ step: number; facts: TourFacts } | null>(null);
  useEffect(() => {
    if (!step || !drawn || drawn.quiet || drawn.index !== run.step) return;
    setShownAt(current => (current?.step === run.step ? current : { step: run.step, facts: run.facts }));
  }, [step, drawn, run.step, run.facts]);
  // A whisper is said once: it goes after a few seconds, or as soon as they move on from where it was said.
  const whispering = whisper && drawn?.key === `whisper:${whisper.id}` ? whisper.id : null;
  // One the bar says itself stays until they scroll (below), however long that is.
  const whisperHold = whisper?.inBar ? null : whisper?.hold ?? WHISPER_HOLD_MS;
  // One that can be pressed is not taken from under the pointer, or the keyboard, that is on it.
  const overWhisper = useRef(false);
  useEffect(() => {
    if (!whispering) return;
    overWhisper.current = false;
    const said = () => setHeard(current => (current.has(whispering) ? current : new Set(current).add(whispering)));
    let timer = 0;
    if (whisperHold !== null) {
      timer = window.setTimeout(function go() {
        if (overWhisper.current) timer = window.setTimeout(go, WHISPER_OVER_MS);
        else said();
      }, whisperHold);
    }
    return () => {
      window.clearTimeout(timer);
      said();
    };
  }, [whispering, whisperHold]);

  // With no closing card, the bar stays once the run is done: after the same beat a closing card waits
  // (the last press is seen first), it says so, and holds the way to their own dashboard.
  const afterDue = finished && !plan.outro && closing ? plan.after : undefined;
  // On a wide window it says so from the top of the page, out of the way of what they are about to look at (the
  // user, 2026-11-18). It leaves first, as it is, and only then turns into what it says next: `handed` is that
  // having happened. On a phone the top is the header's, so it stays at the foot and changes where it is.
  const [handed, setHanded] = useState(false);
  const toTop = window.innerWidth > NARROW;
  // A demo's bar is at the top of a wide window from its first step (the user, 2026-11-20: "put this at the top
  // of the screen instead of bottom"), so it leaves by the top as well. A practice run's stays at the foot.
  const hung = toTop && demo;
  useEffect(() => {
    if (!afterDue) {
      setHanded(false);
      return;
    }
    const node = bar.current;
    const g = liveGsap();
    if (!g || !node || !toTop) {
      setHanded(true);
      return;
    }
    let alive = true;
    g.fromTo(node, { xPercent: -50, x: 0, yPercent: 0 }, { yPercent: hung ? -115 : 115, duration: 0.3, ease: 'power2.in', onComplete: () => { if (alive) setHanded(true); } });
    return () => { alive = false; };
    // Only the run coming to its end starts this.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [!!afterDue]);
  const after = handed ? afterDue : undefined;
  const atTop = !!after && toTop;
  // A whisper the bar says itself (`inBar`) is said until they scroll the page: then it has been heard, and the bar
  // folds back up (2026-12-01, the owner: "when the user scrolls it goes back up"). From the count when it opened.
  const whisperOpened = useRef<{ id: string; moves: TourFacts[string] } | null>(null);
  useEffect(() => {
    if (!after || !whispering || !whisper?.inBar) return;
    const moves = run.facts['scrollMoves'];
    if (whisperOpened.current?.id !== whispering) {
      whisperOpened.current = { id: whispering, moves };
      return;
    }
    if (whisperOpened.current.moves !== moves) setHeard(current => (current.has(whispering) ? current : new Set(current).add(whispering)));
  }, [after, whispering, whisper, run.facts]);
  // Hung from the top, the bar says how far down the window it reaches (`--tour-head`), for a page with a bar and
  // buttons of its own up there: Manage Shop starts under it, so the bar hides none of them (the owner,
  // 2026-11-20: "the go to dashboard thing is hiding buttons"; founder-shop.css). Where it rests, whatever is
  // moving it just now: a transform does not change its layout.
  const headed = barUp && (hung || atTop);
  const sayHead = useCallback(() => {
    const node = bar.current;
    if (node) document.documentElement.style.setProperty('--tour-head', `${Math.max(0, Math.round(node.offsetTop + node.offsetHeight))}px`);
  }, []);
  useLayoutEffect(() => {
    const node = bar.current;
    const root = document.documentElement;
    if (!headed || !node) return;
    sayHead();
    root.classList.add('tour-head');
    const sized = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(sayHead);
    sized?.observe(node);
    window.addEventListener('resize', sayHead);
    return () => {
      sized?.disconnect();
      window.removeEventListener('resize', sayHead);
      root.classList.remove('tour-head');
      root.style.removeProperty('--tour-head');
    };
  }, [headed, sayHead]);
  // Its words change its height (a hint that runs to two lines); said again with each change, at once.
  useLayoutEffect(() => { if (headed) sayHead(); });
  const lifted = !!step && lift > 0;
  // Read, and out of the page's way (`hush`): the ring stays, and the bar says it.
  const hushed = !!step?.hush?.(run.facts, shownAt?.step === run.step ? shownAt.facts : null);
  // On a phone a card beside what it is about would lie over it (the sales have the chart above them and the
  // total under them), so there the bar says somebody's words itself, as it says a hint pinned under it.
  const spoken = after && whispering && whisper?.action && window.innerWidth <= NARROW ? whisper : null;
  // Where they are may have something of its own to say (the plan's `here`): from the top of the page the bar
  // says it, in place of its own heading and line. At the foot, on a phone, the page says it itself.
  const here = atTop ? after?.here?.(run.facts) : undefined;
  const heading = after && !spoken ? here?.title ?? after.title : null;
  const line = spoken ? spoken.by ?? '' : after ? here?.line ?? after.line
    // The hint itself, where there is no card to read it from: its thing is under the bar, or out of sight.
    : lifted || unseen ? text
      : step && away ? step.away(run.facts)
        // A step's card that has stepped aside leaves its words here, unless the step has a task of its own to say.
        : hushed && !step?.task ? text
          // What they are doing now: the step's own task where it has one, the run's otherwise.
          : step?.task ?? plan.task;

  // The hint showing, and any on their way out (2026-12-01): one goes as softly as it came while the next comes in.
  // Kept in the same list, by its key, so one that goes is the same card fading, not a new one drawn in its place.
  const hintNow = drawn && !drawn.step.inBar ? drawn : null;
  const hintRingOnly = lifted || hushed || !!spoken;
  const lastHint = useRef<{ view: HintView; ringOnly: boolean } | null>(null);
  const [hintsOut, setHintsOut] = useState<ReadonlyArray<{ view: HintView; ringOnly: boolean }>>([]);
  const hintBefore = lastHint.current;
  if (hintBefore && hintBefore.view.key !== hintNow?.key && !hintsOut.some(item => item.view.key === hintBefore.view.key)) {
    setHintsOut([...hintsOut, hintBefore]);
  }
  useLayoutEffect(() => {
    lastHint.current = hintNow ? { view: hintNow, ringOnly: hintRingOnly } : null;
  });
  const hints = [
    ...hintsOut.filter(item => item.view.key !== hintNow?.key).map(item => ({ ...item, out: true })),
    ...(hintNow ? [{ view: hintNow, ringOnly: hintRingOnly, out: false }] : []),
  ];

  // What the bar says itself (`inBar`, 2026-12-01, the owner: "the nav bar tip thing expands down with this tip then
  // when the user scrolls it goes back up"): it opens downward with the words in it while they are being said, and
  // folds back up once they are heard. The last words stay in it as it folds, so they go with it.
  const hasDrawer = plan.steps.some(item => item.inBar) || !!plan.whispers?.some(item => item.inBar);
  const drawerSays = step?.inBar && drawn?.step === step && !hushed && !away
    ? text
    : !step && after && whispering && whisper?.inBar
      ? whisper.text
      : null;
  const drawerLast = useRef<string | null>(null);
  if (drawerSays) drawerLast.current = drawerSays;

  // The bar rises out of the foot of the window a beat after the page arrives, and dips and rises again
  // to say the run is done; its words fade in as they change; it moves up off something pinned under it.
  const barRef = useCallback((node: HTMLDivElement | null) => {
    bar.current = node;
    if (node) enterBar(node);
  }, []);
  useLayoutEffect(() => {
    const node = bar.current;
    if (!after || !node) return;
    const g = liveGsap();
    // Let down from the top edge, as it rose from the foot; on a phone it only dips and rises again where it is.
    if (atTop && g) g.fromTo(node, { xPercent: -50, x: 0, yPercent: -115 }, { yPercent: 0, duration: 0.6, ease: EASE, clearProps: 'transform' });
    else riseFromFoot(node, { from: 55 });
    // `atTop` is settled with `after`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [after]);
  const lineRef = useRef<HTMLParagraphElement>(null);
  const lineSaid = useRef<string | null>(null);
  useLayoutEffect(() => {
    const before = lineSaid.current;
    lineSaid.current = line;
    // The first words come in with the bar itself, and the same words again are no change.
    if (before === null || before === line) return;
    const g = liveGsap();
    if (g && lineRef.current) g.fromTo(lineRef.current, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.22, ease: 'power1.out' });
  }, [line]);
  // The heading gives way to somebody's words, and comes back after them, the same way.
  const titleRef = useRef<HTMLParagraphElement>(null);
  // And to a page's own heading, fading in as the line beside it does.
  const headingSaid = useRef<string | null>(null);
  useLayoutEffect(() => {
    const before = headingSaid.current;
    headingSaid.current = heading;
    if (before === null || heading === null || before === heading) return;
    const g = liveGsap();
    if (g && titleRef.current) g.fromTo(titleRef.current, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.22, ease: 'power1.out' });
  }, [heading]);
  const saidInBar = spoken?.id ?? null;
  const titleSaid = useRef<string | null | undefined>(undefined);
  useLayoutEffect(() => {
    const before = titleSaid.current;
    titleSaid.current = saidInBar;
    if (before === undefined || before === saidInBar) return;
    const g = liveGsap();
    if (g && titleRef.current) g.fromTo(titleRef.current, { autoAlpha: 0, y: 6 }, { autoAlpha: 1, y: 0, duration: 0.3, ease: EASE, clearProps: 'transform' });
  }, [saidInBar]);
  const raise = lifted ? -lift : 0;
  const raisedBy = useRef(0);
  useLayoutEffect(() => {
    const node = bar.current;
    // Only a real change of how far up it sits moves it.
    if (!node || raise === raisedBy.current) return;
    raisedBy.current = raise;
    const g = liveGsap();
    if (!g) {
      node.style.translate = raise ? `0 ${raise}px` : '';
      return;
    }
    // GSAP leaves `translate: none` on what it has moved; a lift tweens from a real value.
    if (!node.style.translate || node.style.translate === 'none') g.set(node, { translate: '0px 0px' });
    g.to(node, { translate: `0px ${raise}px`, duration: 0.35, ease: EASE, overwrite: 'auto' });
  }, [raise]);

  // Once it has said the run is done, it sinks back to the bar's own size as soon as they move on (2026-11-18):
  // a scroll, a key, a press anywhere else, or the pointer moving about. Not in the first moment it shows,
  // when the page may still be settling under it.
  const [compact, setCompact] = useState(false);
  const fullHeight = useRef(0);
  useEffect(() => { if (!after) setCompact(false); }, [after]);
  useEffect(() => {
    if (!after || compact) return;
    const shownAt = performance.now();
    let travelled = 0;
    let lastPoint: { x: number; y: number } | null = null;
    const moveOn = () => {
      if (performance.now() - shownAt < DONE_HOLD_MS) return;
      fullHeight.current = bar.current?.offsetHeight ?? 0;
      setCompact(true);
    };
    const onPointerMove = (event: PointerEvent) => {
      if (lastPoint) travelled += Math.hypot(event.clientX - lastPoint.x, event.clientY - lastPoint.y);
      lastPoint = { x: event.clientX, y: event.clientY };
      if (travelled > MOVED_ON_PX) moveOn();
    };
    const onPress = (event: Event) => { if (!bar.current?.contains(event.target as Node)) moveOn(); };
    const quiet = { passive: true } as const;
    window.addEventListener('wheel', moveOn, quiet);
    window.addEventListener('touchmove', moveOn, quiet);
    window.addEventListener('scroll', moveOn, { capture: true, passive: true });
    window.addEventListener('keydown', moveOn);
    window.addEventListener('pointerdown', onPress);
    window.addEventListener('pointermove', onPointerMove, quiet);
    return () => {
      window.removeEventListener('wheel', moveOn);
      window.removeEventListener('touchmove', moveOn);
      window.removeEventListener('scroll', moveOn, { capture: true });
      window.removeEventListener('keydown', moveOn);
      window.removeEventListener('pointerdown', onPress);
      window.removeEventListener('pointermove', onPointerMove);
    };
  }, [after, compact]);
  // The change of size eases (GSAP): from the full card's height down to the bar's, its words coming back in.
  useLayoutEffect(() => {
    const node = bar.current;
    const g = liveGsap();
    if (!compact || !node || !g || !fullHeight.current) return;
    g.fromTo(node, { height: fullHeight.current }, { height: node.offsetHeight, duration: 0.4, ease: EASE, clearProps: 'height' });
    g.fromTo(node.querySelectorAll('.tour-bar__words, .tour-offer__start'), { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.25, delay: 0.1, ease: 'power1.out', clearProps: 'opacity,visibility' });
  }, [compact]);

  if (!active) return null;
  const leave = () => {
    markPracticeSeen(plan.id, who);
    endPractice();
    onLeave();
  };

  if (run.phase === 'intro' && plan.intro) {
    return createPortal(<Card
      art={plan.intro.art}
      kicker={plan.words?.introKicker ?? 'Sample data · about a minute'}
      title={plan.intro.title}
      body={plan.intro.body}
      primary={plan.intro.start}
      onPrimary={startPractice}
      secondary={plan.skip}
      onSecondary={leave}
    />, document.body);
  }
  if (plan.outro && (closing || (!finished && !step))) {
    return createPortal(<Card
      art={plan.outro.art}
      kicker={plan.words?.outroKicker ?? 'Practice run finished'}
      title={plan.outro.title}
      body={plan.outro.body}
      primary={plan.outro.leave}
      onPrimary={leave}
    />, document.body);
  }

  const total = plan.steps.length;
  // One landmark for the whole layer, so the hint's own button sits inside it as the bar's do.
  return createPortal(<div className="tour" role="region" aria-label={plan.words?.name ?? 'Practice run'} data-plan={plan.id}>
    {hints.map(({ view, ringOnly, out }) => <Hint
      key={view.key}
      view={view}
      ringOnly={ringOnly}
      leaving={out}
      onGone={() => setHintsOut(list => list.filter(item => item.view.key !== view.key))}
      onOver={over => { overWhisper.current = over; }}
    />)}
    <div className={`tour-bar${lifted ? ' is-lifted' : ''}${after ? ' is-done' : ''}${hung || atTop ? ' is-top' : ''}${here ? ' is-here' : ''}${after && compact ? ' is-compact' : ''}`} ref={barRef}>
      <div className="tour-bar__words">
        {/* Done, it says so in its heading alone, with nothing small over it unless the plan asks. */}
        {after ? after.kicker && <b>{after.kicker}</b> : <b>{plan.words?.bar ?? 'Practice run · sample data'}</b>}
        {after && <p key={saidInBar ?? heading ?? 'after'} ref={titleRef} className={`tour-bar__title${spoken ? ' is-said' : ''}`}>{spoken ? spoken.text : heading}</p>}
        {/* New words fade in rather than snap. Somebody's words bring their way on with them. */}
        <p key={line} ref={lineRef} className="tour-bar__line">
          {line}
          {spoken?.action && <>{' '}<button type="button" className="tour-hint__assist" onClick={spoken.action.run}>{spoken.action.label}</button></>}
        </p>
        {/* Each hint as it arrives, for a screen reader: the bar is there from the first hint to the last, so the change is heard. */}
        <p className="sr-only" role="status">{step ? (away ? step.away(run.facts) : text) : whispering && whisper ? [whisper.text, whisper.by].filter(Boolean).join(' ') : ''}</p>
      </div>
      {after
        ? <button type="button" className="tour-offer__start" onClick={leave}>{after.leave}</button>
        : <>
          <ol className="tour-bar__steps" aria-label={step ? `Step ${run.step + 1} of ${total}` : `All ${total} steps done`}>
            {plan.steps.map((item, index) => <li key={item.id} className={!step || index < run.step ? 'is-done' : index === run.step ? 'is-now' : undefined} />)}
          </ol>
          <button type="button" className="tour-bar__skip" aria-label={plan.skip} onClick={leave}>Skip</button>
        </>}
      {/* Heard by a screen reader from the status line above, so drawn only. */}
      {hasDrawer && (
        <div className="tour-bar__drawer" data-open={drawerSays ? 'true' : 'false'} aria-hidden="true">
          <div>
            <p className="tour-bar__tip">
              <span className="tour-bar__tip-mark"><svg viewBox="0 0 24 24"><path d="M12 5v13M6.5 12.5 12 18l5.5-5.5" /></svg></span>
              <span>{drawerSays ?? drawerLast.current}</span>
            </p>
          </div>
        </div>
      )}
    </div>
  </div>, document.body);
}

/* ── The offer, on the real dashboard ─────────────────────────────────────── */

/** The offer rises out of the dock a moment after the dashboard has arrived. */
const riseOffer = (node: HTMLDivElement | null) => {
  if (node) riseFromFoot(node, { delay: 0.5 });
};

/**
 * The practice run, offered on somebody's own dashboard: once in a dock tab at
 * the foot of the page, and from then on as a small dock tab in the corner, so
 * it is there when they want it and never in the way when they don't.
 */
export function TourOffer({ plan, who, onStart }: { plan: TourPlan; who: string; onStart: () => void }) {
  if (plan.kind === 'demo') return <DemoOffer plan={plan} who={who} onStart={onStart} />;
  return <PracticeOffer plan={plan} who={who} onStart={onStart} />;
}

/**
 * A demo on somebody's own dashboard (2026-11-17): offered once in the dock
 * tab at the foot of the page; turned down or left part-way, it stays as a
 * small "Demo" tab with a cross that takes it off for good; watched to the end,
 * it is gone.
 */
function DemoOffer({ plan, who, onStart }: { plan: TourPlan; who: string; onStart: () => void }) {
  const [status, setStatus] = useState<PracticeStatus>(() => practiceStatus(plan.id, who));
  useEffect(() => { if (practiceState().plan === plan.id) endPractice(); }, [plan.id]);
  const words = plan.words ?? {};
  const start = () => { markPracticeSeen(plan.id, who); onStart(); };
  if (status === 'done' || status === 'removed') return null;
  if (status === 'skipped') {
    return createPortal(<div className="tour-again-group" role="region" aria-label={words.name ?? 'Demo'}>
      <button type="button" className="tour-again" onClick={start}>{words.again ?? 'Demo'}</button>
      <button type="button" className="tour-again__remove" aria-label="Remove the demo" onClick={() => { setPracticeStatus(plan.id, who, 'removed'); setStatus('removed'); }}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m7 7 10 10M17 7 7 17" /></svg>
      </button>
    </div>, document.body);
  }
  return createPortal(<div className="tour-offer" ref={riseOffer} role="region" aria-label={words.name ?? 'Demo'}>
    <div className="tour-bar__words">
      <b>{words.offerLead ?? 'New here?'}</b>
      <p>{words.offerLine ?? 'Watch a quick demo on sample data.'}</p>
    </div>
    <button type="button" className="tour-offer__start" onClick={start}>Start</button>
    <button type="button" className="tour-offer__close" onClick={() => { setPracticeStatus(plan.id, who, 'skipped'); setStatus('skipped'); }}>Not now</button>
  </div>, document.body);
}

function PracticeOffer({ plan, who, onStart }: { plan: TourPlan; who: string; onStart: () => void }) {
  const [offered, setOffered] = useState(() => !practiceSeen(plan.id, who));
  // Its tab has the cross the Founder's demo tab has (2026-11-29, the owner: "click x on the practice run like the
  // founder dash"): pressed, the tab is gone for good on this device.
  const [removed, setRemoved] = useState(() => practiceStatus(plan.id, who) === 'removed');
  // Back on their own dashboard with a run still open (the Back button, an address typed): that run is over.
  useEffect(() => { if (practiceState().plan === plan.id) endPractice(); }, [plan.id]);
  const start = () => {
    markPracticeSeen(plan.id, who);
    onStart();
  };
  if (removed) return null;
  if (!offered) {
    return createPortal(<div className="tour-again-group" role="region" aria-label="Practice run">
      <button type="button" className="tour-again" onClick={start}>Practice run</button>
      <button type="button" className="tour-again__remove" aria-label="Remove the practice run" onClick={() => { setPracticeStatus(plan.id, who, 'removed'); setRemoved(true); }}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m7 7 10 10M17 7 7 17" /></svg>
      </button>
    </div>, document.body);
  }
  return createPortal(<div className="tour-offer" ref={riseOffer} role="region" aria-label="Practice run">
    <div className="tour-bar__words">
      <b>New here?</b>
      <p>Take a one-minute practice run on sample data.</p>
    </div>
    <button type="button" className="tour-offer__start" onClick={start}>Start</button>
    {/* In words, as Proovd's ways out are, never a bare cross. */}
    <button type="button" className="tour-offer__close" onClick={() => { markPracticeSeen(plan.id, who); setOffered(false); }}>Not now</button>
  </div>, document.body);
}
