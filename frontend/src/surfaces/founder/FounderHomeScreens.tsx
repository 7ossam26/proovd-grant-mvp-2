import type { CSSProperties, ReactNode } from 'react';
import { motionLive } from '../../components/anim.js';

type Vars = Record<string, unknown>;
export interface Timeline {
  fromTo: (target: unknown, from: Vars, to: Vars, at?: number) => Timeline;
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
    const goal = up ? 1 : 0;
    if (!motionLive()) {
      riders.forEach(rider => { rider.progress = goal; place(rider); });
      return;
    }
    dock.classList.add('is-orbiting');
    // Whichever is further along the direction of travel sets off first.
    const order = up ? riders : [...riders].reverse();
    order.forEach((rider, index) => gsap.to(rider, {
      progress: goal,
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

export type ScreenView = 'views-clicks' | 'quick-facts' | 'live-posts';
export interface Screen {
  section: HTMLElement;
  view: ScreenView;
  reveal: Timeline | null;
}

/** How far one wheel gesture moves the Live Posts rows, in reference pixels. */
const ROW_STEP = 820.5;

/**
 * Everything that follows the page's position: each screen's reveal, the
 * section the dock names, one wheel gesture per screen or row, and whether the
 * dock has climbed out of the way of more rows.
 */
export function watchScreens({ scroller, firstScreen, screens, list, dock, onView }: {
  scroller: HTMLElement;
  firstScreen: HTMLElement;
  /** In page order. The last one holds `list`. */
  screens: readonly Screen[];
  list: HTMLElement;
  dock: HTMLElement;
  onView: (view: ScreenView) => void;
}): () => void {
  if (typeof IntersectionObserver === 'undefined') return () => undefined;
  const wide = window.matchMedia('(min-width:901px)');
  const lastSection = screens[screens.length - 1]!.section;
  const orbit = createDockOrbit(dock);

  const arrival = new IntersectionObserver(entries => {
    entries.forEach(entry => {
      const reveal = screens.find(screen => screen.section === entry.target)?.reveal;
      if (entry.isIntersecting) reveal?.timeScale(1).play();
      else reveal?.timeScale(2.4).reverse();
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

  // Where a turn in progress will land, so the dock sets off with it rather than after it.
  let aimPage: number | null = null;
  let aimRow: number | null = null;
  const syncDock = () => {
    const room = list.scrollHeight - list.clientHeight;
    const onLastScreen = Math.abs((aimPage ?? scroller.scrollTop) - lastSection.offsetTop) < scroller.clientHeight / 2;
    orbit.go(wide.matches && onLastScreen && room > 2 && (aimRow ?? list.scrollTop) < room - 2);
  };

  // Left unset at rest: a transform here would throw off the chart's filter menus.
  const recedes = Boolean(liveGsap()) && wide.matches;
  let frame = 0;
  const paint = () => {
    frame = 0;
    if (recedes) {
      const progress = Math.min(1, scroller.scrollTop / scroller.clientHeight);
      firstScreen.style.opacity = progress ? String(1 - progress * 0.75) : '';
      firstScreen.style.transform = progress ? `translateY(${progress * scroller.clientHeight * 0.14}px) scale(${1 - progress * 0.07})` : '';
    }
    const room = list.scrollHeight - list.clientHeight;
    list.style.setProperty('--settle', String(room > 0 ? list.scrollTop / room : 0));
    syncDock();
  };
  const onScroll = () => { if (!frame) frame = requestAnimationFrame(paint); };
  scroller.addEventListener('scroll', onScroll, { passive: true });
  list.addEventListener('scroll', onScroll, { passive: true });
  const onResize = () => { orbit.refresh(); onScroll(); };
  window.addEventListener('resize', onResize);

  // Snapping alone sends a few wheel notches back where they started, so one
  // gesture turns the page. A pause marks a new gesture, which also absorbs a
  // trackpad's inertia.
  let turning = false;
  let lastWheel = 0;
  const turn = (node: HTMLElement, top: number) => {
    if (node === scroller) aimPage = top;
    else aimRow = top;
    syncDock();
    const land = () => {
      node.style.scrollSnapType = '';
      aimPage = null;
      aimRow = null;
      turning = false;
      syncDock();
    };
    const gsap = liveGsap();
    if (!gsap) {
      node.scrollTo({ top });
      land();
      return;
    }
    turning = true;
    node.style.scrollSnapType = 'none';
    gsap.to(node, { scrollTop: top, duration: 0.9, ease: 'power3.inOut', onComplete: land });
  };
  const turnRow = (direction: number) => {
    const room = list.scrollHeight - list.clientHeight;
    const step = (ROW_STEP * list.clientWidth) / DESIGN_WIDTH;
    const next = Math.min(room, Math.max(0, (Math.round(list.scrollTop / step) + direction) * step));
    if (room < 2 || Math.abs(next - list.scrollTop) < 2) return false;
    turn(list, next);
    return true;
  };
  const onWheel = (event: WheelEvent) => {
    if (!wide.matches || event.ctrlKey || (event.target as Element).closest('.home__list')) return;
    event.preventDefault();
    const now = performance.now();
    const newGesture = now - lastWheel > 140;
    lastWheel = now;
    if (!newGesture || turning || event.deltaY === 0 || scroller.querySelector('.home-menu, .home-filter-anchor')) return;
    const direction = Math.sign(event.deltaY);
    const stops = [0, ...screens.map(screen => screen.section.offsetTop)];
    const distance = (stop: number) => Math.abs(stop - scroller.scrollTop);
    const nearest = stops.reduce((best, stop, index) => (distance(stop) < distance(stops[best]!) ? index : best), 0);
    if (stops[nearest] === lastSection.offsetTop && turnRow(direction)) return;
    const target = stops[Math.min(stops.length - 1, Math.max(0, nearest + direction))]!;
    if (distance(target) > 2) turn(scroller, target);
  };
  scroller.addEventListener('wheel', onWheel, { passive: false });

  return () => {
    arrival.disconnect();
    midline.disconnect();
    scroller.removeEventListener('scroll', onScroll);
    list.removeEventListener('scroll', onScroll);
    scroller.removeEventListener('wheel', onWheel);
    window.removeEventListener('resize', onResize);
    cancelAnimationFrame(frame);
    screens.forEach(screen => screen.reveal?.kill());
    orbit.stop();
  };
}
