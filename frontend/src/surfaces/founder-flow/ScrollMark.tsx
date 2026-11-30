/**
 * The founder flow's own scroll mark for a writing box (2026-11-30).
 *
 * The owner, of the competitors and story boxes' browser scrollbar (a mint bar with arrows): "make these scroll bars
 * like the ones in the problem and solution ones". So it is that one (`.ff-prob__scroll-track` in
 * `problem-review.css`): a pale six-pixel track with a thin dark handle that travels down it as the text scrolls,
 * shown only when there is more to read. The box's own scrollbar is hidden; the mark only shows where you are, so it
 * takes no presses.
 *
 * It sits in the box's right padding, from the first line to the last the box shows, so it never runs behind the
 * microphone under the text. It reads all of that off the box itself, so each step's sizes for desktop and phone
 * place it without a rule of their own.
 */

import { useCallback, useEffect, useLayoutEffect, useRef, type RefObject } from 'react';
import './scroll-mark.css';

export function ScrollMark({ field, value, hidden = false }: {
  /** The text box it marks; its nearest positioned parent is where the mark is drawn. */
  field: RefObject<HTMLTextAreaElement | null>;
  /** What the box holds, so a change that types nothing (dictation, a reload) is measured too. */
  value: string;
  hidden?: boolean;
}) {
  const rail = useRef<HTMLSpanElement>(null);
  const handle = useRef<HTMLSpanElement>(null);

  const measure = useCallback(() => {
    const el = field.current;
    const track = rail.current;
    const thumb = handle.current;
    if (!el || !track || !thumb) return;
    const room = el.scrollHeight - el.clientHeight;
    track.hidden = hidden || room <= 1;
    if (track.hidden) return;
    const style = getComputedStyle(el);
    const top = parseFloat(style.paddingTop) || 0;
    const bottom = parseFloat(style.paddingBottom) || 0;
    const right = parseFloat(style.paddingRight) || 0;
    const parent = track.offsetParent instanceof HTMLElement ? track.offsetParent : null;
    const fromRight = parent ? parent.clientWidth - (el.offsetLeft + el.clientWidth) : 0;
    track.style.top = `${el.offsetTop + top}px`;
    track.style.height = `${Math.max(24, el.clientHeight - top - bottom)}px`;
    // In the middle of the box's right padding, as the problem's sits beside its text.
    track.style.right = `${fromRight + Math.max(4, right / 2 - 3)}px`;
    const travel = Math.max(0, track.clientHeight - thumb.offsetHeight - 4);
    thumb.style.transform = `translateY(${Math.min(1, Math.max(0, el.scrollTop / room)) * travel}px)`;
  }, [field, hidden]);

  useLayoutEffect(measure, [measure, value]);
  useEffect(() => {
    const el = field.current;
    if (!el) return;
    el.addEventListener('scroll', measure, { passive: true });
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null;
    observer?.observe(el);
    document.fonts?.addEventListener('loadingdone', measure);
    return () => {
      el.removeEventListener('scroll', measure);
      observer?.disconnect();
      document.fonts?.removeEventListener('loadingdone', measure);
    };
  }, [field, measure]);

  return (
    <span className="ff-scroll-mark" ref={rail} aria-hidden="true" hidden>
      <span className="ff-scroll-mark__handle" ref={handle} />
    </span>
  );
}
