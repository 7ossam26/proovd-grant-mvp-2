/**
 * Phones: keep what is being typed sitting just above the keyboard.
 *
 * The flow's rule on phones is that a screen sits centred while it is read,
 * and while a text field is in use it sits right on top of the on-screen
 * keyboard: the page's content ends GAP above the keyboard's top edge, the way
 * an iOS form rides up with its keyboard, with no empty band between them.
 *
 * This is the one mechanism for it. While a text field inside the page has
 * focus, the page root carries `data-input-active="true"` and
 * `--kb-height` (the keyboard's height in px); each page's own phone CSS may
 * compact its layout under that attribute (hide a pill, shorten a box). Then
 * every element marked `[data-kb-group]` is moved (a GSAP `y` offset, which it
 * keeps while the keyboard is up) so its content ends GAP above the keyboard. When the content is taller than the room
 * above the keyboard, it moves only as far as the field being typed in (with
 * its button, when the page marks the pair `[data-kb-anchor]`) needs to show
 * above the keyboard. The move
 * is glided from where the group was (the same glide the Problem page uses).
 *
 * The keyboard's height is the simulated keyboard's in local development
 * (simKeyboard.ts), the covered part of the screen on a real phone
 * (visualViewport), and Apple's own iPhone keyboard height until the real one
 * has come up.
 *
 * Desktop and tablet never get the attribute.
 */

import { keyboardSeatGlide } from '../../components/anim.js';
import { appleKeyboardHeight, simKeyboard, simKeyboardHeight } from './simKeyboard.js';

const PHONE = '(max-width: 600px)';
/** Space between the page's content and the keyboard's top edge. */
const GAP = 20;
/** Content that fits between here (just under the logo bar) and the keyboard sits whole on the keyboard. */
const TOP_CLEAR = 76;

/** Fields that bring up a keyboard. Buttons, checkboxes and file pickers do not. */
const TEXT_FIELD =
  'textarea, select, [contenteditable="true"], ' +
  'input:not([type="checkbox"]):not([type="radio"]):not([type="button"])' +
  ':not([type="submit"]):not([type="reset"]):not([type="file"]):not([type="range"])' +
  ':not([type="color"]):not([type="hidden"])';

// Read-only fields count: the Problem and Solution boxes are read-only until
// tapped, and the tap is exactly what turns editing on.
function isTextField(el: EventTarget | null): el is HTMLElement {
  return el instanceof HTMLElement && el.matches(TEXT_FIELD);
}

function keyboardHeight(field: HTMLElement): number {
  const simulated = simKeyboardHeight();
  if (simulated > 0) return simulated;
  const viewport = window.visualViewport;
  const covered = viewport ? window.innerHeight - viewport.height : 0;
  return covered > 120 ? covered : appleKeyboardHeight(field);
}

/** The top and bottom of what a group shows: its laid-out children, not its own box. */
function contentBox(group: HTMLElement): { top: number; bottom: number } {
  let top = Infinity;
  let bottom = -Infinity;
  for (const child of Array.from(group.children)) {
    const box = child.getBoundingClientRect();
    if (box.height < 2 || box.width < 2) continue;
    const style = getComputedStyle(child);
    if (style.position === 'absolute' || style.position === 'fixed' || style.visibility === 'hidden') continue;
    top = Math.min(top, box.top);
    bottom = Math.max(bottom, box.bottom);
  }
  if (bottom === -Infinity) {
    const box = group.getBoundingClientRect();
    return { top: box.top, bottom: box.bottom };
  }
  return { top, bottom };
}

/**
 * Runs `read` with the page's running CSS transitions (a box shortening, a
 * padding changing) at their end, then puts them back so they still play: the
 * seat is worked out from where the layout is going, not where it is mid-way.
 */
function atTransitionEnd<T>(root: HTMLElement, read: () => T): T {
  const running = (root.getAnimations?.({ subtree: true }) ?? []).filter(
    (a): a is CSSTransition => typeof CSSTransition !== 'undefined' && a instanceof CSSTransition,
  );
  const times = running.map((a) => a.currentTime);
  for (const a of running) {
    const end = a.effect?.getComputedTiming().endTime;
    if (typeof end === 'number' && end > 0) a.currentTime = end - 0.01;
  }
  try {
    return read();
  } finally {
    running.forEach((a, i) => { a.currentTime = times[i] ?? 0; });
  }
}

/**
 * Wires the lift onto a page root. Returns the cleanup.
 */
export function keyboardLift(root: HTMLElement | null): () => void {
  if (!root) return () => {};
  const stops: Array<() => void> = [];
  let current: HTMLElement | null = null;
  // Each seated group's content height once its layout has settled. A group
  // whose content grows or shrinks while seated (a hint gives way to a button,
  // an error line appears) is seated again, so it still ends GAP above the
  // keyboard; a size that is only mid-transition does not count.
  const seated = new Map<HTMLElement, number>();
  const resizes = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => {
    if (!current || root.dataset['inputActive'] !== 'true') return;
    const changed = atTransitionEnd(root, () => Array.from(seated).some(([g, height]) => {
      const box = contentBox(g);
      return Math.abs(box.bottom - box.top - height) >= 1;
    }));
    if (changed) place(current);
  });

  /** Seats the groups above the keyboard for `field` (or back at rest for null), gliding from where they are. */
  const place = (field: HTMLElement | null) => {
    const groups = Array.from(root.querySelectorAll<HTMLElement>('[data-kb-group]'));
    // Where each group's content shows now (its content, not its box: a box
    // that stops stretching moves without its content moving), then back to
    // where the layout puts it.
    const before = groups.map((g) => contentBox(g).top);
    for (const stop of stops.splice(0)) stop();

    let limit = 0;
    if (field) {
      const height = keyboardHeight(field);
      root.style.setProperty('--kb-height', `${height}px`);
      root.dataset['inputActive'] = 'true';
      limit = window.innerHeight - height - GAP;
    } else {
      delete root.dataset['inputActive'];
      root.style.removeProperty('--kb-height');
    }

    const seats = atTransitionEnd(root, () => groups.map((g) => {
      const box = contentBox(g);
      let shift = 0;
      if (field) {
        if (box.bottom - box.top <= limit - TOP_CLEAR) {
          shift = limit - box.bottom;
        } else {
          // Too tall to sit whole on the keyboard: move it only as far as the
          // field (or its marked pair) needs to show between the logo bar and
          // the keyboard, the way iOS scrolls a form. A field already in view
          // stays where it is rather than being pulled down to the keyboard.
          const anchor = field.closest<HTMLElement>('[data-kb-anchor]') ?? field;
          if (g.contains(anchor)) {
            const at = anchor.getBoundingClientRect();
            shift = Math.min(limit - at.bottom, Math.max(TOP_CLEAR - at.top, 0));
          }
        }
      }
      return { top: box.top, height: box.bottom - box.top, shift };
    }));
    seated.clear();
    resizes?.disconnect();
    groups.forEach((g, i) => {
      const { top, height, shift } = seats[i]!;
      stops.push(keyboardSeatGlide(g, (before[i] ?? top) - top, Math.round(shift)));
      if (field) {
        seated.set(g, height);
        resizes?.observe(g);
      }
    });
  };

  let pending = 0;
  const onFocusIn = (event: FocusEvent) => {
    if (!window.matchMedia?.(PHONE).matches) return;
    if (!isTextField(event.target)) return;
    window.clearTimeout(pending);
    // The keyboard first, so its height is known when the page is placed.
    simKeyboard(event.target);
    if (current === event.target && root.dataset['inputActive'] === 'true') return;
    current = event.target;
    place(current);
  };

  // Focus moving from one field to the next fires focusout then focusin; wait a
  // tick so that hop does not drop the page and lift it again.
  const onFocusOut = () => {
    window.clearTimeout(pending);
    pending = window.setTimeout(() => {
      const active = document.activeElement;
      if (!(active && root.contains(active) && isTextField(active))) {
        current = null;
        if (root.dataset['inputActive'] === 'true') place(null);
        simKeyboard(null);
      }
    }, 0);
  };

  // A real keyboard comes up after the focus, and changes height (suggestions,
  // emoji): settle the page on the height it really has.
  const viewport = window.visualViewport;
  const onViewport = () => {
    if (current && root.dataset['inputActive'] === 'true') place(current);
  };

  root.addEventListener('focusin', onFocusIn);
  root.addEventListener('focusout', onFocusOut);
  viewport?.addEventListener('resize', onViewport);
  return () => {
    window.clearTimeout(pending);
    root.removeEventListener('focusin', onFocusIn);
    root.removeEventListener('focusout', onFocusOut);
    viewport?.removeEventListener('resize', onViewport);
    resizes?.disconnect();
    seated.clear();
    for (const stop of stops.splice(0)) stop();
    delete root.dataset['inputActive'];
    root.style.removeProperty('--kb-height');
    simKeyboard(null);
  };
}
