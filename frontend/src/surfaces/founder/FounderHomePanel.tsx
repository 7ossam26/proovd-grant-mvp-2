import { createContext, useContext, useEffect, useLayoutEffect, useRef, type ReactNode, type RefObject } from 'react';
import { Dialog } from 'radix-ui';
import { liveGsap, type Timeline } from './FounderHomeScreens.js';
import './founder-account.css';

/*
 * A panel that opens from one of the head's buttons on the right: the side
 * menu's twin. The same #fafafa sheet in the same dark edge, over the same
 * dimmed and blurred page (the menu's own overlay and its own panel rule,
 * founder-home.css), coming in from its corner as the menu comes in from its.
 *
 * What the button shows (the bell, the Founder's picture) is drawn again inside
 * the panel exactly over the button, as the menu's close icon sits over the
 * menu button. Pressing it folds the panel back onto the button while the mark
 * holds still, so the two hand over with nothing to see.
 */

/* Reference pixels, matching the stylesheet and the menu's own (FounderHomeMenu). */
const ICON_CLEARANCE = 4;
const COLLAPSED_RADIUS = 8;
const COLLAPSE = { duration: 0.42, ease: 'power3.inOut' };
/** Each kind's button in the design, and where its twin sits from the panel's top right. */
const ANCHOR = {
  news: { height: 39.2, right: 35.1, top: 40.7, round: false, overButtonOnPhones: false },
  me: { height: 74, right: 21.1, top: 23.3, round: true, overButtonOnPhones: true },
} as const;
/** On a phone the panel is pinned to the window; a page scrolled a little must not put its mark off the sheet. */
const MARK_MIN_TOP = 6;

export type PanelKind = keyof typeof ANCHOR;

const PanelClose = createContext<(then?: () => void) => void>(() => undefined);
/** Folds the panel away; what is given runs once it is gone (a page to open, say). */
export const usePanelClose = () => useContext(PanelClose);

export function HomePanel({ open, onClosed, anchor, kind, title, mark, closeLabel, children }: {
  open: boolean;
  onClosed: () => void;
  /** The head's button this opens from, and folds back onto. */
  anchor: RefObject<HTMLButtonElement | null>;
  kind: PanelKind;
  title: string;
  /** What the head's button shows, drawn again exactly over it. */
  mark: ReactNode;
  closeLabel: string;
  children: ReactNode;
}) {
  const overlay = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const motion = useRef<Timeline | null>(null);
  const closing = useRef(false);
  const after = useRef<(() => void) | null>(null);

  const closed = () => {
    const next = after.current;
    after.current = null;
    onClosed();
    next?.();
  };

  /** Puts the panel by its button, and its mark exactly over the button. */
  const place = () => {
    const node = panel.current;
    const button = anchor.current;
    const twin = closeButton.current;
    if (!node || !button || !twin) return;
    const at = button.getBoundingClientRect();
    const spot = ANCHOR[kind];
    // On a phone the stylesheet pins the panel to the window's corner.
    const phone = !!window.matchMedia?.('(max-width:900px)').matches;
    if (phone) {
      node.style.right = '';
      node.style.top = '';
    } else {
      const frame = (node.offsetParent ?? document.documentElement).getBoundingClientRect();
      const unit = at.height / spot.height;
      node.style.right = `${frame.right - at.right - spot.right * unit}px`;
      node.style.top = `${at.top - frame.top - spot.top * unit}px`;
    }
    // A phone's bell is mid-row, under where the list's title goes: there the stylesheet keeps the mark in the
    // sheet's corner, and it travels back onto the bell as the sheet folds away.
    if (phone && !spot.overButtonOnPhones) {
      twin.style.right = twin.style.top = twin.style.width = twin.style.height = '';
      return;
    }
    const box = node.getBoundingClientRect();
    twin.style.right = `${box.right - at.right}px`;
    twin.style.top = `${Math.max(MARK_MIN_TOP, at.top - box.top)}px`;
    twin.style.width = `${at.width}px`;
    twin.style.height = `${at.height}px`;
  };

  useLayoutEffect(() => {
    if (!open || !overlay.current || !panel.current) return;
    closing.current = false;
    place();
    // Blurred from the first frame, as the menu's is; only the fade moves.
    overlay.current.classList.add('is-settled');
    const gsap = liveGsap();
    if (!gsap) return;
    const rows = panel.current.querySelectorAll('[data-panel-row]');
    motion.current = gsap.timeline({ defaults: { ease: 'power3.out' } })
      .fromTo(overlay.current, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.42, ease: 'power2.out' }, 0)
      .fromTo(panel.current, { autoAlpha: 0, x: 26, y: -10, scale: 0.965 }, { autoAlpha: 1, x: 0, y: 0, scale: 1, duration: 0.56, ease: 'expo.out' }, 0)
      .fromTo(rows, { autoAlpha: 0, x: 14 }, { autoAlpha: 1, x: 0, duration: 0.46, stagger: 0.045 }, 0.12);
    return () => motion.current?.kill();
    // Only the moment of opening starts it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // The window changing size moves the button; the panel follows while it is open and still.
  useEffect(() => {
    if (!open) return;
    const follow = () => { if (!closing.current) place(); };
    window.addEventListener('resize', follow);
    return () => window.removeEventListener('resize', follow);
    // `place` reads refs only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const close = (then?: () => void) => {
    if (closing.current) return;
    after.current = then ?? null;
    const gsap = liveGsap();
    if (!gsap || !overlay.current || !panel.current || !closeButton.current) {
      closed();
      return;
    }
    closing.current = true;
    panel.current.dataset.closing = '';
    motion.current?.kill();
    // The panel folds onto the head's button. Its mark ends exactly over the button: where it has been all along
    // (so it holds still), or where it travels to from the sheet's corner on a phone.
    const from = panel.current.getBoundingClientRect();
    const twin = closeButton.current.getBoundingClientRect();
    const to = anchor.current?.getBoundingClientRect() ?? twin;
    const spot = ANCHOR[kind];
    const unit = to.height / spot.height;
    const pad = ICON_CLEARANCE * unit;
    const dx = from.right - to.right - pad;
    const dy = to.top - pad - from.top;
    motion.current = gsap.timeline({ onComplete: closed })
      .to(panel.current.querySelectorAll('.home-panel__title, .home-panel__body, .home-panel__foot'), { autoAlpha: 0, duration: 0.12, ease: 'power1.out' }, 0)
      .to(panel.current, {
        x: `-=${dx}`,
        y: `+=${dy}`,
        scale: 1,
        width: to.width + pad * 2,
        height: to.height + pad * 2,
        minHeight: 0,
        borderRadius: spot.round ? to.width / 2 + pad : COLLAPSED_RADIUS * unit,
        ...COLLAPSE,
      }, 0)
      // Against the panel's own travel, plus whatever is left between the mark and the button.
      .to(closeButton.current, { x: dx + (to.right - twin.right), y: -dy + (to.top - twin.top), ...COLLAPSE }, 0)
      .to(panel.current, { '--edge': '#fafafa', duration: 0.12, ease: 'none' }, COLLAPSE.duration - 0.12)
      .to(overlay.current, { autoAlpha: 0, duration: COLLAPSE.duration * 0.85, ease: 'power1.inOut' }, 0);
  };

  return <Dialog.Root open={open} onOpenChange={next => { if (!next) close(); }}>
    {open && <>
      <Dialog.Overlay forceMount ref={overlay} className="home-menu__overlay" />
      <Dialog.Content
        forceMount
        ref={panel}
        className={`home-panel home-panel--${kind}`}
        aria-describedby={undefined}
        onOpenAutoFocus={event => { event.preventDefault(); panel.current?.focus(); }}
        onCloseAutoFocus={event => { event.preventDefault(); anchor.current?.focus(); }}
      >
        <Dialog.Title className="home-panel__title">{title}</Dialog.Title>
        <Dialog.Close ref={closeButton} className="home-panel__close" aria-label={closeLabel}>{mark}</Dialog.Close>
        <PanelClose.Provider value={close}>{children}</PanelClose.Provider>
      </Dialog.Content>
    </>}
  </Dialog.Root>;
}
