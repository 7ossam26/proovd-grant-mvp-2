/** Shared mobile keyboard handling: measure the real viewport, move in layout
 * space for reliable Safari carets, and restore on keyboard dismissal. */
import { keyboardLayoutGlide, keyboardHeadingGlide, keyboardViewportGlide, keyboardCollapseGlide } from '../../components/anim.js';
import { simKeyboard, simKeyboardHeight } from './simKeyboard.js';
import { CHECKOUT_PHONE } from './usePhoneLayout.js';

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

/** The top and bottom of what a group shows: its laid-out children, not its own box. */
function contentBox(group: HTMLElement): { top: number; bottom: number } {
  if (group.hasAttribute('data-kb-fit')) {
    const box = group.getBoundingClientRect();
    return { top: box.top, bottom: box.bottom };
  }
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
  const viewportStops = new Map<HTMLElement, () => void>();
  let current: HTMLElement | null = null;
  const viewport = window.visualViewport;
  let restHeight = Math.max(viewport?.height ?? 0, window.innerHeight);
  let keyboardSeen = false;
  let viewportFrame = 0;
  let caretTimer = 0;
  const clearCaretPause = () => {
    window.clearTimeout(caretTimer);
    root.querySelectorAll('[data-kb-settling]').forEach(group => group.removeAttribute('data-kb-settling'));
  };
  let stopHeading = () => {};
  let stopCollapse = () => {};
  const viewportKey = () => `${viewport?.height ?? window.innerHeight}:${viewport?.offsetTop ?? 0}:${simKeyboardHeight()}`;
  let placedViewport = '';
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
    const viewportChanged = placedViewport !== viewportKey();
    placedViewport = viewportKey();
    const groups = Array.from(root.querySelectorAll<HTMLElement>('[data-kb-group]'));
    // Where each group's content shows now (its content, not its box: a box
    // that stops stretching moves without its content moving), then back to
    // where the layout puts it.
    const before = groups.map((g) => contentBox(g).top);
    for (const stop of stops.splice(0)) stop();

    const wasActive = root.dataset['inputActive'] === 'true';
    const collapsible = root.querySelector<HTMLElement>('[data-kb-collapse]');
    const previousHeadingHeight = collapsible?.getBoundingClientRect().height ?? 0;
    const previousHeadingMargin = collapsible ? parseFloat(getComputedStyle(collapsible).marginBottom) || 0 : 0;
    const heading = root.dataset['flowPage'] === 'draft-password'
      ? root.querySelector<HTMLElement>('.ff-draft-pw__content h1') : null;
    const previousFontSize = heading ? parseFloat(getComputedStyle(heading).fontSize) : 0;
    let limit = 0;
    const viewportInset = parseFloat(getComputedStyle(root).getPropertyValue('--kb-nav-clear'));
    const topClear = root.dataset['flowPage'] === 'draft-password' ? (viewport?.offsetTop ?? 0)
      : Number.isFinite(viewportInset) ? (viewport?.offsetTop ?? 0) + viewportInset : TOP_CLEAR;
    const coveredHeight = simKeyboardHeight() || Math.max(0, restHeight - (viewport?.height ?? window.innerHeight));
    // Focus is not proof that iOS is showing a keyboard. Wait for its viewport
    // change, and never substitute the guessed keyboard height.
    if (coveredHeight < 120) field = null;
    if (wasActive !== !!field) {
      stopCollapse();
      for (const stop of viewportStops.values()) stop();
      viewportStops.clear();
    }
    if (field) {
      const height = coveredHeight;
      root.style.setProperty('--kb-height', `${height}px`);
      root.style.setProperty('--kb-top', `${viewport?.offsetTop ?? 0}px`);
      root.dataset['inputActive'] = 'true';
      const clearance = parseFloat(getComputedStyle(root).getPropertyValue('--kb-clearance')) || GAP;
      limit = viewport && !simKeyboardHeight()
        ? viewport.offsetTop + viewport.height - clearance
        : window.innerHeight - height - clearance;
      const room = Math.max(44, limit - topClear);
      root.style.setProperty('--kb-room', `${room}px`);
      const compactBelow = parseFloat(getComputedStyle(root).getPropertyValue('--kb-compact-below')) || 230;
      root.toggleAttribute('data-kb-compact', room < compactBelow);
      const tightBelow = parseFloat(getComputedStyle(root).getPropertyValue('--kb-tight-below')) || 196;
      root.toggleAttribute('data-kb-tight', room < tightBelow);
      keyboardSeen = true;
    } else {
      delete root.dataset['inputActive'];
      root.removeAttribute('data-kb-compact');
      root.removeAttribute('data-kb-tight');
      root.style.removeProperty('--kb-height');
      root.style.removeProperty('--kb-room');
      root.style.removeProperty('--kb-top');
    }

    // iOS paints the native caret separately from a viewport-pinned input.
    // Pause that paint while the keyboard pans, then restore it in the final
    // editing line. Keep the same focused input and selection throughout.
    if (!field) clearCaretPause();
    else if (!wasActive || viewportChanged) {
      const viewportGroup = field.closest<HTMLElement>('[data-kb-viewport]');
      if (viewportGroup) {
        clearCaretPause();
        viewportGroup.setAttribute('data-kb-settling', '');
        caretTimer = window.setTimeout(clearCaretPause, 180);
      }
    }

    if (heading && wasActive !== !!field) {
      const visualScale = heading.getBoundingClientRect().width / (heading.offsetWidth || 1);
      stopHeading();
      const nextFontSize = parseFloat(getComputedStyle(heading).fontSize);
      stopHeading = keyboardHeadingGlide(heading, previousFontSize * visualScale / nextFontSize);
    }

    const seats = atTransitionEnd(root, () => groups.map((g) => {
      const box = contentBox(g);
      let shift = 0;
      if (field && g.contains(field)) {
        if (g.hasAttribute('data-kb-viewport') || (root.dataset['flowPage'] === 'draft-password' && g.hasAttribute('data-kb-fit'))) {
          // CSS pins this form to the visible viewport. Content changes and
          // focus hops must not re-center it against the full-height page.
          shift = 0;
        } else if (box.bottom - box.top <= limit - topClear) {
          shift = root.dataset['flowPage'] === 'draft-password'
            ? topClear - box.top
            : Math.max(topClear - box.top, Math.min(0, limit - box.bottom));
        } else {
          // Too tall to sit whole on the keyboard: move it only as far as the
          // field (or its marked pair) needs to show between the logo bar and
          // the keyboard, the way iOS scrolls a form. A field already in view
          // stays where it is rather than being pulled down to the keyboard.
          const anchor = field.closest<HTMLElement>('[data-kb-anchor]') ?? field;
          if (g.contains(anchor)) {
            const at = anchor.getBoundingClientRect();
            shift = Math.min(limit - at.bottom, Math.max(topClear - at.top, 0));
          }
        }
      }
      return { top: box.top, height: box.bottom - box.top, shift };
    }));
    seated.clear();
    resizes?.disconnect();
    groups.forEach((g, i) => {
      const { top, height, shift } = seats[i]!;
      if (g.hasAttribute('data-kb-viewport')) {
        if (field) g.style.setProperty('--kb-travel-room', `${Math.max(0, limit - topClear - height)}px`);
        else g.style.removeProperty('--kb-travel-room');
        // Safari pans its visual viewport during focus. Follow that anchor
        // directly; restarting a 280ms layout tween on every event lags behind it.
        if (wasActive !== !!field) {
          const delta = (before[i] ?? top) - top;
          const from = field ? Math.max(0, Math.min(delta, limit - top - height)) : delta;
          viewportStops.set(g, keyboardViewportGlide(g, from));
        }
      } else stops.push(keyboardLayoutGlide(g, (before[i] ?? top) - top, Math.round(shift)));
      if (field) {
        seated.set(g, height);
        resizes?.observe(g);
      }
    });
    if (collapsible && wasActive !== !!field) {
      stopCollapse = keyboardCollapseGlide(collapsible, previousHeadingHeight, previousHeadingMargin, !!field);
    }
  };

  let pending = 0;
  // WebKit can remove an editing field during a save without sending its
  // focusout through this root. Release the keyboard layout in that case too.
  const fields = typeof MutationObserver === 'undefined' ? null : new MutationObserver(() => {
    if (current && !root.contains(current)) onFocusOut();
  });
  const onFocusIn = (event: FocusEvent) => {
    const portraitLayout = window.matchMedia?.(PHONE).matches;
    if (!portraitLayout && !(root.dataset['flowPage'] === 'fee' && window.matchMedia?.(CHECKOUT_PHONE).matches)) return;
    if (!isTextField(event.target)) return;
    window.clearTimeout(pending);
    if (!current) {
      restHeight = Math.max(restHeight, viewport?.height ?? window.innerHeight);
      keyboardSeen = false;
    }
    // The keyboard first, so its height is known when the page is placed.
    if (portraitLayout) simKeyboard(event.target);
    if (current === event.target && root.dataset['inputActive'] === 'true') return;
    const samePasswordForm = root.dataset['flowPage'] === 'draft-password'
      && root.dataset['inputActive'] === 'true' && current
      && current.closest('[data-kb-group]') === event.target.closest('[data-kb-group]');
    current = event.target;
    // Moving the caret between password fields is not a layout change.
    if (samePasswordForm && viewportKey() === placedViewport) return;
    fields?.observe(root, { childList:true, subtree:true });
    place(current);
    requestAnimationFrame(() => { if (current) place(current); });
  };

  // Focus moving from one field to the next fires focusout then focusin; wait a
  // tick so that hop does not drop the page and lift it again.
  const onFocusOut = () => {
    window.clearTimeout(pending);
    pending = window.setTimeout(() => {
      const active = document.activeElement;
      if (!(active && root.contains(active) && isTextField(active))) {
        current = null;
        keyboardSeen = false;
        fields?.disconnect();
        if (root.dataset['inputActive'] === 'true') place(null);
        simKeyboard(null);
      }
    }, 0);
  };

  // A real keyboard comes up after the focus, and changes height (suggestions,
  // emoji): settle the page on the height it really has.
  const onViewport = () => {
    cancelAnimationFrame(viewportFrame);
    viewportFrame = requestAnimationFrame(() => {
      if (!current) { restHeight = Math.max(viewport?.height ?? 0, window.innerHeight); return; }
      if (viewport && viewport.scale !== 1) return;
      const covered = simKeyboardHeight() || Math.max(0, restHeight - (viewport?.height ?? window.innerHeight));
      if (keyboardSeen && covered < 80) {
        // The keyboard hide button can leave the input focused in Safari.
        const input = current;
        current = null;
        keyboardSeen = false;
        fields?.disconnect();
        input.blur();
        place(null);
        simKeyboard(null);
      } else if (viewportKey() !== placedViewport) place(current);
    });
  };
  // A tap off the fields closes the keyboard. 'click', not 'pointerdown': iOS
  // sends no click after a pan, so a drag that starts beside the fields (a
  // form that scrolls while typing, such as Set your plans) leaves it up.
  const onOutsideTap = (event: Event) => {
    if (current && event.target instanceof Element && !event.target.closest('input, textarea, select, [contenteditable="true"], button, a, label')) current.blur();
  };

  root.addEventListener('focusin', onFocusIn);
  root.addEventListener('focusout', onFocusOut);
  root.addEventListener('click', onOutsideTap);
  viewport?.addEventListener('resize', onViewport);
  viewport?.addEventListener('scroll', onViewport);
  return () => {
    window.clearTimeout(pending);
    clearCaretPause();
    stopHeading();
    stopCollapse();
    cancelAnimationFrame(viewportFrame);
    fields?.disconnect();
    root.removeEventListener('focusin', onFocusIn);
    root.removeEventListener('focusout', onFocusOut);
    root.removeEventListener('click', onOutsideTap);
    viewport?.removeEventListener('resize', onViewport);
    viewport?.removeEventListener('scroll', onViewport);
    resizes?.disconnect();
    seated.clear();
    for (const stop of stops.splice(0)) stop();
    for (const stop of viewportStops.values()) stop();
    viewportStops.clear();
    root.querySelectorAll<HTMLElement>('[data-kb-viewport]').forEach(g => g.style.removeProperty('--kb-travel-room'));
    delete root.dataset['inputActive'];
    root.removeAttribute('data-kb-compact');
    root.removeAttribute('data-kb-tight');
    root.style.removeProperty('--kb-height');
    root.style.removeProperty('--kb-room');
    root.style.removeProperty('--kb-top');
    simKeyboard(null);
  };
}
