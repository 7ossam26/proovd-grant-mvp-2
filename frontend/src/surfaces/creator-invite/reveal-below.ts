/**
 * Scrolls the page down to what a form just showed (2026-12-02, the owner: "when a user uploads a pic or video or the
 * link pulls anything scroll the screen down").
 *
 * It moves down, never up: as far as it takes for the end of `scope` (a post form, with its Submit) to be in view, but
 * no further than puts the top of `keep` (inside `scope`: what just showed, or the link and its Submit) at the top of
 * the screen. What covers the page as it scrolls is kept clear of: the scroller's `--reveal-top` and `--reveal-bottom`
 * (any CSS length; creator-home.css sets them for the pinned name and the dock). For a moment after, it follows the
 * form as its pictures and videos load and it grows, until the person scrolls or touches the page themselves.
 *
 * Returns what stops it following.
 */
export function revealBelow(scope: HTMLElement, keep: string): () => void {
  const scroller = scrollerOf(scope);
  const top = coverOf(scroller ?? document.body, '--reveal-top');
  const bottom = coverOf(scroller ?? document.body, '--reveal-bottom');
  const smooth = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches !== true;

  const go = () => {
    const kept = scope.querySelector(keep);
    if (!kept || !scope.isConnected) return;
    const box = scroller ? scroller.getBoundingClientRect() : { top: 0, bottom: window.innerHeight };
    const wanted = scope.getBoundingClientRect().bottom - (box.bottom - bottom);
    const most = kept.getBoundingClientRect().top - (box.top + top);
    const by = Math.min(wanted, most);
    if (by < 2) return;
    const options: ScrollToOptions = { top: by, behavior: smooth ? 'smooth' : 'auto' };
    if (scroller) scroller.scrollBy?.(options);
    else window.scrollBy?.(options);
  };

  if (typeof ResizeObserver === 'undefined') {
    const frame = requestAnimationFrame(go);
    return () => cancelAnimationFrame(frame);
  }
  // Called once as soon as the form is laid out, then each time it grows while its media load.
  const watch = new ResizeObserver(go);
  watch.observe(scope);
  const target: EventTarget = scroller ?? window;
  const stop = () => {
    watch.disconnect();
    window.clearTimeout(timer);
    for (const kind of HANDS) target.removeEventListener(kind, stop);
  };
  const timer = window.setTimeout(stop, FOLLOW_MS);
  for (const kind of HANDS) target.addEventListener(kind, stop, { passive: true });
  return stop;
}

/** How long it keeps the form's end in view as it grows. */
const FOLLOW_MS = 1800;
/** The person's own hand on the page: from then on, where it is is theirs. */
const HANDS = ['wheel', 'touchstart', 'keydown', 'pointerdown'] as const;

/** The nearest box that scrolls `element`; null where the page itself does. */
function scrollerOf(element: HTMLElement): HTMLElement | null {
  for (let at = element.parentElement; at && at !== document.body && at !== document.documentElement; at = at.parentElement) {
    const { overflowY } = getComputedStyle(at);
    if ((overflowY === 'auto' || overflowY === 'scroll') && at.scrollHeight > at.clientHeight) return at;
  }
  return null;
}

/** A length the scroller sets in CSS, in pixels: measured on a hidden box, so it may be any CSS length. */
function coverOf(host: Element, name: string): number {
  const probe = document.createElement('div');
  probe.style.cssText = `position:absolute;top:0;left:0;width:0;visibility:hidden;pointer-events:none;height:var(${name}, 16px)`;
  host.appendChild(probe);
  const size = probe.getBoundingClientRect().height;
  probe.remove();
  return size;
}
