/**
 * A list put in order by dragging its items by a grip (2026-12-02, the owner, of the affiliates' Move up / Move down
 * buttons: "make this like a grab thing on the left of the pics instead of buttons its awful ux").
 *
 * Pressed and moved, an item follows the pointer and the others slide out of its way; near the top or bottom of the
 * screen the page scrolls with it. Let go, it settles into its new place and `onMove(from, to)` says where it went.
 * The grip takes the up and down arrow keys too, a place at a time, so the order can be set without a pointer.
 *
 * The list is the element `list` is set on, and its items are its children marked `data-drag-id`, in order; the grip
 * inside each is marked `data-drag-grip`. Nothing is kept here: the screen puts the items in their new order at once,
 * and this only moves them on the way there.
 */

import { useCallback, useRef, type KeyboardEvent, type PointerEvent } from 'react';

interface Drag {
  pointer: number;
  from: number;
  to: number;
  items: HTMLElement[];
  /** Each item's top, from the list's own top, as it was picked up. */
  tops: number[];
  heights: number[];
  /** How far the others slide out of the way: the item's height and the gap after it. */
  slot: number;
  /** Where on the item it was taken, from its top. */
  grab: number;
  /** The pointer's latest height on screen. */
  y: number;
  /** What scrolls the list: null for the page itself. */
  scroller: HTMLElement | null;
  frame: number;
}

const GLIDE = 'transform 260ms cubic-bezier(.2, .8, .2, 1)';
/** How near the top or bottom of the screen the pointer is before the page scrolls with it, and how fast at most. */
const EDGE = 72;
const FASTEST = 22;

const nextFrame = (then: () => void): number =>
  typeof requestAnimationFrame === 'function' ? requestAnimationFrame(then) : window.setTimeout(then, 16);
const stopFrame = (frame: number) => {
  if (typeof cancelAnimationFrame === 'function') cancelAnimationFrame(frame);
  window.clearTimeout(frame);
};

const itemsOf = (list: HTMLElement | null): HTMLElement[] =>
  list ? Array.from(list.children).filter((child): child is HTMLElement => child instanceof HTMLElement && child.dataset.dragId !== undefined) : [];

function scrollerOf(start: HTMLElement): HTMLElement | null {
  for (let node = start.parentElement; node && node !== document.body && node !== document.documentElement; node = node.parentElement) {
    const { overflowY } = getComputedStyle(node);
    if ((overflowY === 'auto' || overflowY === 'scroll') && node.scrollHeight > node.clientHeight) return node;
  }
  return null;
}

/** Where each item is drawn now, by its id. */
const placesOf = (list: HTMLElement | null) => new Map(itemsOf(list).map((item) => [item.dataset.dragId as string, item.getBoundingClientRect().top]));

export function useDragOrder({ disabled, onMove }: { disabled: boolean; onMove: (from: number, to: number) => void }) {
  const list = useRef<HTMLElement>(null);
  const drag = useRef<Drag | null>(null);
  const move = useRef(onMove);
  move.current = onMove;
  const off = useRef(disabled);
  off.current = disabled;

  /**
   * Each item slides from where it was drawn (`before`) to where it is now, after the screen has drawn the new order.
   * The grip of `focus`, moved by a key, keeps the cursor and is scrolled to once it has arrived.
   */
  const glide = useCallback((before: Map<string, number>, focus?: string) => {
    const root = list.current;
    if (!root) return;
    const items = itemsOf(root);
    for (const item of items) {
      const was = before.get(item.dataset.dragId as string);
      const by = was === undefined ? 0 : was - item.getBoundingClientRect().top;
      item.style.transition = 'none';
      item.style.transform = Math.abs(by) < 0.5 ? '' : `translate3d(0, ${by}px, 0)`;
    }
    // The starting places are drawn before the slide is set.
    void root.offsetHeight;
    for (const item of items) {
      item.style.transition = item.style.transform ? GLIDE : '';
      item.style.transform = '';
    }
    window.setTimeout(() => {
      for (const item of items) item.style.transition = '';
    }, 320);
    if (focus === undefined) return;
    const grip = items.find((item) => item.dataset.dragId === focus)?.querySelector<HTMLElement>('[data-drag-grip]');
    if (grip && document.activeElement !== grip) grip.focus({ preventScroll: true });
    window.setTimeout(() => grip?.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' }), 280);
  }, []);

  /** Draws the item where the pointer has it, and the others out of its way. */
  const place = useCallback((now: Drag) => {
    const root = list.current;
    if (!root) return;
    const { from, tops, heights, items } = now;
    const last = items.length - 1;
    const top = root.getBoundingClientRect().top;
    const lowest = tops[0]! - tops[from]!;
    const highest = tops[last]! + heights[last]! - heights[from]! - tops[from]!;
    const dy = Math.min(highest, Math.max(lowest, now.y - now.grab - top - tops[from]!));
    const upper = tops[from]! + dy;
    const lower = upper + heights[from]!;
    let to = from;
    // Past half of a neighbour, the two change places.
    for (let index = from + 1; index <= last; index += 1) if (lower > tops[index]! + heights[index]! / 2) to = index;
    for (let index = from - 1; index >= 0; index -= 1) if (upper < tops[index]! + heights[index]! / 2) to = index;
    now.to = to;
    items.forEach((item, index) => {
      const by = index === from ? dy : index > from && index <= to ? -now.slot : index < from && index >= to ? now.slot : 0;
      item.style.transform = by ? `translate3d(0, ${by}px, 0)` : '';
    });
  }, []);

  /** Near the top or bottom of the screen, the page scrolls with the item, faster the nearer it is held. */
  const follow = useCallback(() => {
    const now = drag.current;
    if (!now) return;
    const view = now.scroller ? now.scroller.getBoundingClientRect() : { top: 0, bottom: window.innerHeight };
    const by = now.y < view.top + EDGE ? -(view.top + EDGE - now.y) / 3 : now.y > view.bottom - EDGE ? (now.y - (view.bottom - EDGE)) / 3 : 0;
    if (by) {
      const step = Math.round(Math.max(-FASTEST, Math.min(FASTEST, by)));
      if (now.scroller) now.scroller.scrollBy(0, step);
      else window.scrollBy(0, step);
      place(now);
    }
    now.frame = nextFrame(follow);
  }, [place]);

  const finish = useCallback((keep: boolean) => {
    const now = drag.current;
    if (!now) return;
    drag.current = null;
    stopFrame(now.frame);
    const before = placesOf(list.current);
    for (const item of now.items) {
      item.style.transition = 'none';
      item.style.transform = '';
      item.removeAttribute('data-dragging');
    }
    list.current?.removeAttribute('data-sorting');
    if (keep && now.to !== now.from) move.current(now.from, now.to);
    // After the screen has drawn the new order, before it is painted.
    nextFrame(() => glide(before));
  }, [glide]);

  /** What a grip is given, for the item at `index` of `count`. */
  const grip = useCallback((index: number, count: number) => ({
    'data-drag-grip': '',
    onPointerDown: (event: PointerEvent<HTMLElement>) => {
      const root = list.current;
      if (off.current || drag.current || event.button !== 0 || !root || count < 2) return;
      const items = itemsOf(root);
      const item = items[index];
      if (!item) return;
      event.preventDefault();
      event.currentTarget.setPointerCapture?.(event.pointerId);
      const top = root.getBoundingClientRect().top;
      const rects = items.map((each) => each.getBoundingClientRect());
      const tops = rects.map((rect) => rect.top - top);
      const heights = rects.map((rect) => rect.height);
      const gap = index + 1 < items.length
        ? tops[index + 1]! - tops[index]! - heights[index]!
        : index > 0 ? tops[index]! - tops[index - 1]! - heights[index - 1]! : 0;
      drag.current = {
        pointer: event.pointerId, from: index, to: index, items, tops, heights,
        slot: heights[index]! + Math.max(0, gap), grab: event.clientY - rects[index]!.top, y: event.clientY,
        scroller: scrollerOf(root), frame: 0,
      };
      for (const each of items) each.style.transition = each === item ? 'none' : GLIDE;
      item.setAttribute('data-dragging', '');
      root.setAttribute('data-sorting', '');
      drag.current.frame = nextFrame(follow);
    },
    onPointerMove: (event: PointerEvent<HTMLElement>) => {
      const now = drag.current;
      if (!now || event.pointerId !== now.pointer) return;
      now.y = event.clientY;
      place(now);
    },
    onPointerUp: (event: PointerEvent<HTMLElement>) => {
      if (drag.current && event.pointerId === drag.current.pointer) finish(true);
    },
    onPointerCancel: () => finish(false),
    onLostPointerCapture: () => finish(true),
    onKeyDown: (event: KeyboardEvent<HTMLElement>) => {
      const to = event.key === 'ArrowUp' ? index - 1 : event.key === 'ArrowDown' ? index + 1 : null;
      if (to === null) return;
      event.preventDefault();
      if (off.current || drag.current || to < 0 || to >= count) return;
      const root = list.current;
      const id = itemsOf(root)[index]?.dataset.dragId;
      const before = placesOf(root);
      move.current(index, to);
      nextFrame(() => glide(before, id));
    },
  }), [finish, follow, glide, place]);

  return { list, grip };
}
