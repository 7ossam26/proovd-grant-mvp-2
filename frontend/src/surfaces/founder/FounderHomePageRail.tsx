/**
 * The page's own scrollbar (2026-11-18).
 *
 * Every dashboard page hides the browser's scrollbar and scrolls bare, which
 * leaves nothing on screen to say there is more below. This draws one the way
 * the lists' are drawn (founder-home.css, .home__rail): a pale track down the
 * window's right edge and a short rounded dark thumb (a set length, as the
 * lists' is: the user asked for it shorter than the share of the page in view,
 * 2026-11-18). The thumb can be dragged, and a press on the track takes the
 * page there. While the page fits its window it is not shown.
 *
 * It is laid inside the page it belongs to (a `.home`, which is the scroller)
 * and finds it from there, so a page gets one by holding one: the Founder's
 * pages and the Creator's, the demo's and their own. The affiliate invitation's
 * pages that scroll (a `.ci-page`) hold one too (2026-11-29, the owner:
 * "disable the default browser scroll bars make them custom proovd ones").
 */

import { useLayoutEffect, useRef } from 'react';
import { tourNote } from '../tour/tour.js';

/** The gap the thumb keeps from each end of its track (founder-home.css sets the same at its top). */
const END_PX = 2;

/**
 * How many times they have moved down or up a page, in coarse steps (2026-12-01), on every page that has a rail: the
 * demo's scroll tips fold back into its bar as soon as they start scrolling (the owner: "when the user scrolls it goes
 * back up"). One count for all the pages, only ever rising, so opening another page is never taken for a scroll, and
 * scrolling back to where a tip first showed does not bring it back.
 */
const MOVE_PX = 120;
let scrollMoves = 0;

export function PageRail() {
  const rail = useRef<HTMLSpanElement>(null);
  const thumb = useRef<HTMLSpanElement>(null);

  useLayoutEffect(() => {
    const bar = rail.current;
    const handle = thumb.current;
    const page = bar?.closest<HTMLElement>('.home, .ci-page');
    if (!bar || !handle || !page) return;

    // How far the page can scroll, how long the thumb is for that, and how far the thumb can travel.
    const measure = () => {
      const room = page.scrollHeight - page.clientHeight;
      const track = bar.clientHeight - 2 * END_PX;
      // The thumb's length is the stylesheet's (founder-home.css, .home__page-thumb).
      const size = Math.min(track, handle.offsetHeight);
      return { room, size, travel: Math.max(0, track - size) };
    };
    const place = () => {
      const { room, size, travel } = measure();
      bar.classList.toggle('is-idle', room <= 2);
      if (room <= 2) return;
      handle.style.transform = `translateY(${(Math.min(Math.max(page.scrollTop, 0), room) / room) * travel}px)`;
    };
    place();
    page.addEventListener('scroll', place, { passive: true });
    let band = Math.floor(page.scrollTop / MOVE_PX);
    const moved = () => {
      const now = Math.floor(page.scrollTop / MOVE_PX);
      if (now === band) return;
      band = now;
      scrollMoves += 1;
      tourNote('scrollMoves', scrollMoves);
    };
    tourNote('scrollMoves', scrollMoves);
    page.addEventListener('scroll', moved, { passive: true });
    window.addEventListener('resize', place);
    // The page grows and shrinks without the window changing (rows arriving, a tab's longer list).
    const watch = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(place);
    watch?.observe(page);
    Array.from(page.children).forEach(child => {
      if (child !== bar) watch?.observe(child);
    });

    // Held, the thumb takes the page with it. A press on the track first brings the thumb's middle there.
    let held: { y: number; top: number } | null = null;
    const onDown = (event: PointerEvent) => {
      if (event.button !== 0) return;
      event.preventDefault();
      const { room, size, travel } = measure();
      if (event.target !== handle && travel > 0) {
        const at = event.clientY - bar.getBoundingClientRect().top - END_PX - size / 2;
        page.scrollTop = (Math.min(Math.max(at, 0), travel) / travel) * room;
      }
      held = { y: event.clientY, top: page.scrollTop };
      // Kept hold of past the rail's edges, where the browser will give it (it will not for a made-up pointer).
      try { bar.setPointerCapture(event.pointerId); } catch { /* the drag still works while the pointer is over the rail */ }
      bar.classList.add('is-held');
    };
    const onMove = (event: PointerEvent) => {
      if (!held) return;
      const { room, travel } = measure();
      if (travel > 0) page.scrollTop = held.top + ((event.clientY - held.y) / travel) * room;
    };
    const onUp = (event: PointerEvent) => {
      if (!held) return;
      held = null;
      if (bar.hasPointerCapture?.(event.pointerId)) bar.releasePointerCapture(event.pointerId);
      bar.classList.remove('is-held');
    };
    bar.addEventListener('pointerdown', onDown);
    bar.addEventListener('pointermove', onMove);
    bar.addEventListener('pointerup', onUp);
    bar.addEventListener('pointercancel', onUp);
    return () => {
      page.removeEventListener('scroll', place);
      page.removeEventListener('scroll', moved);
      window.removeEventListener('resize', place);
      watch?.disconnect();
      bar.removeEventListener('pointerdown', onDown);
      bar.removeEventListener('pointermove', onMove);
      bar.removeEventListener('pointerup', onUp);
      bar.removeEventListener('pointercancel', onUp);
    };
  }, []);

  // Drawn only: the page scrolls by wheel, key and touch as it always has, and says where it is itself.
  return <span className="home__page-rail" ref={rail} aria-hidden="true"><span className="home__page-thumb" ref={thumb} /></span>;
}
