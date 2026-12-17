import { useCallback, useLayoutEffect, type CSSProperties, type DependencyList, type ReactNode, type RefObject } from 'react';
import { motionLive } from '../../components/anim.js';

type Vars = Record<string, unknown>;
export interface Timeline {
  fromTo: (target: unknown, from: Vars, to: Vars, at?: number) => Timeline;
  to: (target: unknown, vars: Vars, at?: number) => Timeline;
  play: () => Timeline;
  reverse: () => Timeline;
  timeScale: (value: number) => Timeline;
  kill: () => void;
}
export interface Gsap {
  timeline: (vars: Vars) => Timeline;
  to: (target: unknown, vars: Vars) => { kill: () => void };
  fromTo: (target: unknown, from: Vars, to: Vars) => unknown;
  set: (target: unknown, vars: Vars) => void;
  killTweensOf: (target: unknown) => void;
  /** GSAP's own frame clock, for motion that runs on (the podcast CD's turn, FounderHomeDisc). */
  ticker?: { add: (tick: (time: number, deltaMs: number) => void) => void; remove: (tick: (time: number, deltaMs: number) => void) => void };
  delayedCall?: (delay: number, callback: () => void) => { kill: () => void };
}

export const liveGsap = () => (motionLive() ? (window as unknown as { gsap: Gsap }).gsap : null);

/** A line of text placed by its baseline, in reference pixels from the top-left of its box. */
export function Copy({ x, base, size, weight = 700, center = false, className = '', countTo, children }: {
  x?: number;
  base: number;
  size: number;
  weight?: number;
  center?: boolean;
  className?: string;
  /** The value this line counts up to when the section arrives. */
  countTo?: number;
  children: ReactNode;
}) {
  return <p
    className={`home-copy${center ? ' home-copy--center' : ''}${className ? ` ${className}` : ''}`}
    data-to={countTo}
    style={{ '--x': x ?? 0, '--b': base, '--s': size, '--w': weight } as CSSProperties}
  >{children}</p>;
}

/**
 * How far down a scroller's content reaches, from layout alone, so transforms
 * don't count. Looks two levels in, which covers the lists and panels here:
 * their rows, or a track and the blocks placed on it.
 */
export function laidOutBottom(node: HTMLElement): number {
  const placed = (parent: HTMLElement) => Array.from(parent.children).filter((child): child is HTMLElement => child instanceof HTMLElement && child.offsetParent === parent);
  let bottom = 0;
  for (const child of placed(node)) {
    const inner = placed(child).reduce((reach, grandchild) => Math.max(reach, grandchild.offsetTop + grandchild.offsetHeight), child.offsetHeight);
    bottom = Math.max(bottom, child.offsetTop + inner);
  }
  return bottom + parseFloat(getComputedStyle(node).paddingBottom || '0');
}

/**
 * Keeps a drawn scrollbar in step with the list it belongs to: the thumb
 * follows the scroll, and the whole bar is hidden (`is-idle`) whenever the
 * list has nothing more to show. It rechecks when the list or what's in it
 * changes size, and whenever `deps` change. The thumb's parent is the rail.
 */
export function useScrollThumb(list: RefObject<HTMLElement | null>, thumb: RefObject<HTMLElement | null>, deps: DependencyList = []) {
  const place = useCallback(() => {
    const node = list.current;
    const handle = thumb.current;
    const rail = handle?.parentElement;
    if (!node || !handle || !rail) return;
    // Whether there's more than fits is judged on the layout, not scrollHeight:
    // an entrance animation still under way nudges rows down, which the browser
    // counts as overflow.
    rail.classList.toggle('is-idle', laidOutBottom(node) - node.clientHeight <= 2);
    const room = node.scrollHeight - node.clientHeight;
    // A thumb inset from the rail's ends keeps the same gap at the bottom as at the top.
    const travel = rail.clientHeight - handle.offsetHeight - 2 * handle.offsetTop;
    handle.style.transform = `translateY(${room > 0 ? (Math.min(node.scrollTop, room) / room) * travel : 0}px)`;
  }, [list, thumb]);

  useLayoutEffect(() => {
    place();
    const node = list.current;
    if (!node || typeof ResizeObserver === 'undefined') return;
    const watch = new ResizeObserver(() => place());
    watch.observe(node);
    // What's inside can grow or shrink without the list itself changing size.
    node.querySelectorAll(':scope > *, :scope > * > *').forEach(child => watch.observe(child));
    return () => watch.disconnect();
    // `deps` name what changes the list's contents.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [place, list, ...deps]);

  return place;
}

/** The width the design was drawn at, which every dock measurement below is relative to. */
const DESIGN_WIDTH = 2000;
const ORBIT_CORNER = 56;
const ORBIT_SECONDS = 1.35;
const ORBIT_GAP = 0.07;

interface Spot { x: number; y: number; angle: number }

/**
 * A point part of the way round the frame: along the bottom, round the corner,
 * up the right side, round the corner, and along the top to where it rests.
 */
export function aroundFrame(from: { x: number; y: number }, to: { x: number; y: number }, rail: number, radius: number, progress: number): Spot {
  const quarter = (Math.PI / 2) * radius;
  const bottom = rail - radius - from.x;
  const side = from.y - to.y - 2 * radius;
  const top = rail - radius - to.x;
  let travelled = progress * (bottom + quarter + side + quarter + top);
  if (travelled < bottom) return { x: from.x + travelled, y: from.y, angle: 0 };
  travelled -= bottom;
  if (travelled < quarter) {
    const turned = travelled / radius;
    return { x: rail - radius + radius * Math.sin(turned), y: from.y - radius + radius * Math.cos(turned), angle: (-turned * 180) / Math.PI };
  }
  travelled -= quarter;
  if (travelled < side) return { x: rail, y: from.y - radius - travelled, angle: -90 };
  travelled -= side;
  if (travelled < quarter) {
    const turned = travelled / radius;
    return { x: rail - radius + radius * Math.cos(turned), y: to.y + radius - radius * Math.sin(turned), angle: -90 - (turned * 180) / Math.PI };
  }
  travelled -= quarter;
  return { x: rail - radius - travelled, y: to.y, angle: -180 };
}

interface Rider {
  node: HTMLElement;
  label: HTMLElement;
  /** Its centre when resting along the top of the frame, and the line it climbs, in reference pixels. */
  topX: number;
  topY: number;
  rail: number;
  /** A single character fits upright across the side of the frame; a word doesn't. */
  staysUpright: boolean;
  progress: number;
}

/**
 * Carries the section tab and the help button round the frame between the
 * bottom and top edges. They keep their order, like cars on one track.
 */
function createDockOrbit(dock: HTMLElement) {
  const gsap = (window as unknown as { gsap?: Gsap }).gsap;
  const help = dock.querySelector<HTMLElement>('.home__help');
  const tab = dock.querySelector<HTMLElement>('.home__dock-tab');
  const helpLabel = help?.querySelector<HTMLElement>('span');
  const tabLabel = tab?.querySelector<HTMLElement>('span');
  if (!gsap || !help || !tab || !helpLabel || !tabLabel) return { go: () => undefined, refresh: () => undefined, stop: () => undefined };

  const riders: Rider[] = [
    { node: help, label: helpLabel, topX: 1406, topY: 15, rail: 1970, staysUpright: true, progress: 0 },
    { node: tab, label: tabLabel, topX: 1520.5, topY: 16.5, rail: 1960, staysUpright: false, progress: 0 },
  ];

  const place = (rider: Rider) => {
    const unit = dock.clientWidth / DESIGN_WIDTH;
    const from = { x: rider.node.offsetLeft + rider.node.offsetWidth / 2, y: rider.node.offsetTop + rider.node.offsetHeight / 2 };
    const to = { x: rider.topX * unit, y: rider.topY * unit - dock.offsetTop };
    const rail = rider.rail * unit;
    const spot = aroundFrame(from, to, rail, Math.min(ORBIT_CORNER * unit, rail - from.x), rider.progress);
    gsap.set(rider.node, { x: spot.x - from.x, y: spot.y - from.y, rotation: spot.angle });
    // A word reads up the side like a bookmark, then comes upright rounding the top corner.
    const untwist = spot.angle < -90 ? -2 * (spot.angle + 90) : 0;
    gsap.set(rider.label, { rotation: rider.staysUpright ? -spot.angle : untwist });
  };

  let up = false;
  const go = (next: boolean) => {
    if (next === up) return;
    up = next;
    dock.classList.toggle('is-up', up);
    const target = up ? 1 : 0;
    if (!motionLive()) {
      riders.forEach(rider => { rider.progress = target; place(rider); });
      return;
    }
    dock.classList.add('is-orbiting');
    // Whichever is further along the direction of travel sets off first.
    const order = up ? riders : [...riders].reverse();
    order.forEach((rider, index) => gsap.to(rider, {
      progress: target,
      duration: ORBIT_SECONDS,
      delay: index * ORBIT_GAP,
      ease: 'sine.inOut',
      overwrite: true,
      onUpdate: () => place(rider),
      onComplete: () => { if (index === order.length - 1) dock.classList.remove('is-orbiting'); },
    }));
  };

  return { go, refresh: () => riders.forEach(place), stop: () => gsap.killTweensOf(riders) };
}

export type ScreenView = 'views-clicks' | 'quick-facts' | 'live-posts' | 'leaderboard' | 'management';
export interface Screen {
  section: HTMLElement;
  view: ScreenView;
  reveal: Timeline | null;
}

/** How long a scroller has to sit still before it counts as having come to rest: longer than a pause between wheel notches. */
const REST_MS = 220;

type Span = readonly [number, number];

export interface SettleOptions {
  /** Where the scroller lines up neatly. */
  stops: () => number[];
  /** Stretches it can come to rest anywhere in, left exactly where it stops. */
  free: () => Span[];
  /** While true, it is left exactly where it stops. */
  paused: () => boolean;
}

/** A short look past a stop, up to this share of the way to the next, is left where it is. */
const PEEK = 0.15;

/**
 * Where a scroller that has just come to rest should ease to. It only ever
 * carries on the way the founder was scrolling, never back against them: past
 * a short look beyond the last stop, it finishes the move to the next one, so
 * the page is never left stranded between two. Inside a free stretch it stays
 * wherever it stopped.
 */
export function settleTarget({ now, heading, stops, free = [] }: {
  now: number;
  /** Which way it was last moving: 1 down, -1 up. */
  heading: number;
  stops: readonly number[];
  free?: readonly Span[];
}): number | null {
  if (heading === 0 || free.some(([from, to]) => now > from && now < to)) return null;
  const sorted = [...stops].sort((a, b) => a - b);
  if (sorted.some(stop => Math.abs(stop - now) < 1)) return null;
  const above = [...sorted].reverse().find(stop => stop < now);
  const below = sorted.find(stop => stop > now);
  const ahead = heading > 0 ? below : above;
  const behind = heading > 0 ? above : below;
  if (ahead === undefined) return null;
  if (behind === undefined) return ahead;
  return Math.abs(now - behind) <= PEEK * Math.abs(ahead - behind) ? null : ahead;
}

/**
 * Lets a scroller move freely under the founder's hand, then, once it has
 * properly come to rest, carries it on the way it was going onto the next stop,
 * so it is never left between two. It never pulls against them, and any new
 * input lets go at once.
 */
export function settleOnto(node: HTMLElement, options: SettleOptions): () => void {
  let last = node.scrollTop;
  /** Which way the founder last moved it. */
  let heading = 0;
  let timer = 0;
  let glide: { kill: () => void } | null = null;
  let touching = false;

  const letGo = () => {
    glide?.kill();
    glide = null;
    window.clearTimeout(timer);
  };

  const rest = () => {
    timer = 0;
    const gsap = liveGsap();
    if (!gsap || touching || options.paused()) return;
    const now = node.scrollTop;
    const room = node.scrollHeight - node.clientHeight;
    const stops = options.stops().map(stop => Math.min(room, Math.max(0, stop)));
    const target = settleTarget({ now, heading, stops, free: options.free() });
    if (target === null) return;
    // Quick for a short way, and well under a second for a whole screen.
    const distance = Math.abs(target - now);
    glide = gsap.to(node, {
      scrollTop: target,
      duration: 0.3 + 0.35 * Math.min(1, distance / node.clientHeight),
      ease: 'sine.inOut',
      onComplete: () => { glide = null; last = node.scrollTop; },
    });
  };

  const onScroll = () => {
    const now = node.scrollTop;
    const before = last;
    last = now;
    // The glide's own movement isn't the founder's, so it neither sets the direction nor starts a new wait.
    if (glide) return;
    if (now !== before) heading = Math.sign(now - before);
    window.clearTimeout(timer);
    timer = window.setTimeout(rest, REST_MS);
  };
  const onTouchStart = () => { touching = true; letGo(); };
  const onTouchEnd = () => { touching = false; };

  node.addEventListener('scroll', onScroll, { passive: true });
  node.addEventListener('wheel', letGo, { passive: true });
  node.addEventListener('touchstart', onTouchStart, { passive: true });
  node.addEventListener('touchend', onTouchEnd, { passive: true });
  node.addEventListener('touchcancel', onTouchEnd, { passive: true });
  node.addEventListener('pointerdown', letGo, { passive: true });
  window.addEventListener('keydown', letGo);
  return () => {
    letGo();
    window.clearTimeout(timer);
    node.removeEventListener('scroll', onScroll);
    node.removeEventListener('wheel', letGo);
    node.removeEventListener('touchstart', onTouchStart);
    node.removeEventListener('touchend', onTouchEnd);
    node.removeEventListener('touchcancel', onTouchEnd);
    node.removeEventListener('pointerdown', letGo);
    window.removeEventListener('keydown', letGo);
  };
}

/**
 * Everything that follows the page's position: each screen's reveal, the
 * section the dock names, the gentle settle onto a screen or a row of Live
 * Posts, and whether the dock has climbed out of the way of more rows.
 */
export function watchScreens({ scroller, screens, list, dock, onView }: {
  scroller: HTMLElement;
  /** In page order. One of them holds `list`. */
  screens: readonly Screen[];
  list: HTMLElement;
  dock: HTMLElement;
  onView: (view: ScreenView) => void;
}): () => void {
  if (typeof IntersectionObserver === 'undefined') return () => undefined;
  const wide = window.matchMedia('(min-width:901px)');
  const listSection = screens.find(screen => screen.section.contains(list))!.section;
  const orbit = createDockOrbit(dock);

  // Each screen comes in the first time it's reached and then stays: scrolling
  // past it, or back to it, leaves it as it is.
  const arrival = new IntersectionObserver(entries => {
    entries.forEach(entry => {
      if (!entry.isIntersecting) return;
      screens.find(screen => screen.section === entry.target)?.reveal?.play();
      arrival.unobserve(entry.target);
    });
  }, { root: scroller, rootMargin: '0px 0px -18% 0px' });

  const onMidline = new Set<Element>();
  const midline = new IntersectionObserver(entries => {
    entries.forEach(entry => {
      if (entry.isIntersecting) onMidline.add(entry.target);
      else onMidline.delete(entry.target);
    });
    onView(screens.find(screen => onMidline.has(screen.section))?.view ?? 'views-clicks');
  }, { root: scroller, rootMargin: '-50% 0px -50% 0px' });

  screens.forEach(({ section }) => {
    arrival.observe(section);
    midline.observe(section);
  });

  // Live Posts is as tall as its rows: the page itself scrolls down through
  // them. This is how far past the screen's top its last row sits.
  const liveRoom = () => Math.max(0, listSection.offsetHeight - scroller.clientHeight);
  const intoLive = () => scroller.scrollTop - listSection.offsetTop;

  // The dock climbs out of the way while there are rows still to come.
  const syncDock = () => {
    const room = liveRoom();
    const into = intoLive();
    // It used to climb the right edge while Live Posts had rows still to come. It stays at the foot now (the user,
    // 2026-11-18: "make the ? and live posts button not move here"): room, into and the ride itself are kept for
    // the day it is wanted back.
    void room;
    void into;
    orbit.go(false);
  };

  // Nothing fades or shrinks as it scrolls away; screens simply scroll.
  let frame = 0;
  const paint = () => {
    frame = 0;
    const room = liveRoom();
    list.style.setProperty('--settle', String(room > 0 ? Math.min(1, Math.max(0, intoLive() / room)) : 0));
    syncDock();
  };
  const onScroll = () => { if (!frame) frame = requestAnimationFrame(paint); };
  scroller.addEventListener('scroll', onScroll, { passive: true });
  // Live Posts announces a change in its rows with a scroll event on the list.
  list.addEventListener('scroll', onScroll, { passive: true });
  const onResize = () => { orbit.refresh(); onScroll(); };
  window.addEventListener('resize', onResize);

  // The page scrolls natively. Coming to rest between two screens carries it
  // on to the one it was heading for. Within a screen taller than the window
  // (Live Posts' rows, a long Creator Management tab), from its top down to
  // its end, it rests wherever the founder leaves it.
  // The sections menu is not one of these: it is a way through the page, and a scroll closes it and carries on.
  const menuOpen = () => Boolean(scroller.querySelector('.home-menu, .home-filter-anchor:not(.home-filter-anchor--dock)'));
  const tallSpans = () => screens
    .map(({ section }) => [section.offsetTop, section.offsetTop + section.offsetHeight - scroller.clientHeight] as const)
    .filter(([top, end]) => end - top > 2);
  const stopSettlingPage = settleOnto(scroller, {
    stops: () => [0, ...screens.map(screen => screen.section.offsetTop), ...tallSpans().map(([, end]) => end)],
    free: () => [...tallSpans()],
    paused: () => !wide.matches || menuOpen(),
  });

  // An open menu holds the page still under it.
  const holdForMenu = (event: WheelEvent) => {
    if (menuOpen() && !(event.target as Element).closest('.home-menu, .home-filter-anchor')) event.preventDefault();
  };
  scroller.addEventListener('wheel', holdForMenu, { passive: false });

  return () => {
    arrival.disconnect();
    midline.disconnect();
    scroller.removeEventListener('scroll', onScroll);
    list.removeEventListener('scroll', onScroll);
    scroller.removeEventListener('wheel', holdForMenu);
    window.removeEventListener('resize', onResize);
    cancelAnimationFrame(frame);
    stopSettlingPage();
    screens.forEach(screen => screen.reveal?.kill());
    orbit.stop();
  };
}
