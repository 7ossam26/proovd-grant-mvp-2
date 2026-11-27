/**
 * Phones: a form that scrolls in its own window between the page's head and
 * its foot (Edit your FAQs; Set your plans keeps the same rules in
 * PlansPhone.tsx). Only the window scrolls, so nothing slides under the top
 * bar. While a field is in use the page pins the column between the bar and
 * the keyboard (keyboardLift's viewport mode) and the window keeps the field
 * whole in view: at once when the keyboard has just come up, in one glide
 * when focus moves on.
 */
import { useCallback, useEffect, useRef, type RefObject } from 'react';
import { planScrollGlide } from '../../components/anim.js';

/**
 * The window's edges and scroller: a hairline at the top once scrolled and at
 * the foot while more is below, and Proovd's own thin rail beside it (the
 * element marked [data-window-thumb] in the window's parent), its thumb
 * following the scroll and hidden while everything fits.
 */
export function markWindowEdges(frame: HTMLElement): void {
  frame.toggleAttribute('data-scrolled', frame.scrollTop > 0);
  frame.toggleAttribute('data-more', frame.scrollTop + frame.clientHeight < frame.scrollHeight - 1);
  const thumb = frame.parentElement?.querySelector<HTMLElement>('[data-window-thumb]');
  const rail = thumb?.parentElement;
  if (!thumb || !rail) return;
  const room = frame.scrollHeight - frame.clientHeight;
  rail.classList.toggle('is-idle', room <= 2);
  const travel = Math.max(0, rail.clientHeight - thumb.offsetHeight);
  thumb.style.transform = `translateY(${room > 0 ? (Math.min(Math.max(frame.scrollTop, 0), room) / room) * travel : 0}px)`;
}

/**
 * Wires the window: edges and rail, and keeping the field in use in view.
 * `rowSelector` names what should show whole around a field (its card); a
 * row taller than the room shows the field itself. Returns `reveal`, to call
 * after moving focus in code.
 */
export function useWindowReveal(win: RefObject<HTMLElement | null>, rowSelector: string, active: boolean) {
  const stopGlide = useRef<() => void>(() => {});
  const reveal = useCallback((instant = false) => {
    const frame = win.current, field = document.activeElement;
    if (!frame || !(field instanceof HTMLElement) || !frame.contains(field)) return;
    const page = frame.closest<HTMLElement>('.ff');
    const typing = page?.getAttribute('data-input-active') === 'true';
    const room = page ? parseFloat(getComputedStyle(page).getPropertyValue('--kb-room')) : NaN;
    // While typing the window is the whole pinned column (the head steps aside).
    const view = typing && Number.isFinite(room) ? room - frame.clientTop : frame.clientHeight;
    const row = field.closest<HTMLElement>(rowSelector) ?? field;
    const box = (row.getBoundingClientRect().height > view - 24 ? field : row).getBoundingClientRect();
    const top = box.top - frame.getBoundingClientRect().top - frame.clientTop + frame.scrollTop;
    const bottom = top + box.height;
    let next = frame.scrollTop;
    if (bottom + 12 > next + view) next = bottom + 12 - view;
    if (top - 12 < next) next = top - 12;
    next = Math.max(0, Math.min(next, frame.scrollHeight - view));
    if (Math.abs(next - frame.scrollTop) < 1) return;
    stopGlide.current();
    if (instant) { frame.scrollTop = next; markWindowEdges(frame); return; }
    stopGlide.current = planScrollGlide(frame, next);
  }, [win, rowSelector]);

  useEffect(() => {
    const frame = win.current;
    if (!active || !frame) return;
    const page = frame.closest('.ff');
    let raf = 0;
    let typing = page?.getAttribute('data-input-active') === 'true';
    const soon = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => reveal()); };
    const edges = () => markWindowEdges(frame);
    frame.addEventListener('focusin', soon);
    frame.addEventListener('scroll', edges, { passive: true });
    // The keyboard arriving places the field at once; a later change of its height glides.
    const watch = page && typeof MutationObserver !== 'undefined' ? new MutationObserver(() => {
      const now = page.getAttribute('data-input-active') === 'true';
      if (now && !typing) { cancelAnimationFrame(raf); reveal(true); } else soon();
      typing = now;
    }) : null;
    if (page) watch?.observe(page, { attributes: true, attributeFilter: ['data-input-active', 'style'] });
    // The form grows and shrinks without the window changing size (a question added or removed).
    const sizes = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(edges);
    sizes?.observe(frame);
    Array.from(frame.children).forEach((child) => sizes?.observe(child));
    edges();
    return () => {
      cancelAnimationFrame(raf);
      frame.removeEventListener('focusin', soon);
      frame.removeEventListener('scroll', edges);
      watch?.disconnect();
      sizes?.disconnect();
      stopGlide.current();
    };
  }, [active, reveal, win]);

  return reveal;
}
