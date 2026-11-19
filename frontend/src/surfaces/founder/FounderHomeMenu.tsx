import { useEffect, useLayoutEffect, useRef, type RefObject } from 'react';
import { Dialog } from 'radix-ui';
import { motionLive } from '../../components/anim.js';
import { tourNote } from '../tour/tour.js';
import { useHomeKit, type MenuPage } from './home-kit.js';


/** The homepage's pages the menu can open. */
export type HomePage = 'reach' | 'money' | 'feedback' | 'shop' | 'payouts';
export const HOME_PAGES: readonly HomePage[] = ['reach', 'money', 'feedback', 'shop', 'payouts'];

type Vars = Record<string, unknown>;
interface Timeline {
  fromTo: (target: unknown, from: Vars, to: Vars, at?: number) => Timeline;
  to: (target: unknown, vars: Vars, at?: number) => Timeline;
  kill: () => void;
}
interface Gsap { timeline: (vars: Vars) => Timeline }

const liveGsap = () => (motionLive() ? (window as unknown as { gsap: Gsap }).gsap : null);

/* Reference pixels, matching the stylesheet. */
const PANEL_WIDTH = 486.7;
const ICON_CLEARANCE = 4;
const COLLAPSED_RADIUS = 8;
const COLLAPSE = { duration: 0.42, ease: 'power3.inOut' };

export function FounderHomeMenu({ open, onClosed, returnFocusTo, page = 'reach', onPage }: {
  open: boolean;
  onClosed: () => void;
  returnFocusTo: RefObject<HTMLButtonElement | null>;
  /** The page showing, which the menu marks as current. */
  page?: MenuPage;
  /** Opens another page once the menu has folded away. */
  onPage?(page: MenuPage): void;
}) {
  // The founder's sections, or the Creator's on their homepage.
  const sections = useHomeKit().menu;
  const overlay = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const motion = useRef<Timeline | null>(null);
  const closing = useRef(false);
  const goingTo = useRef<MenuPage | null>(null);
  // A demo that asks for a page from here changes its words once the menu is open (surfaces/tour).
  useEffect(() => { tourNote('menu', open); }, [open]);
  // The menu folds back into its button first; the page it was asked for opens after.
  const closed = () => {
    const next = goingTo.current;
    goingTo.current = null;
    onClosed();
    if (next) onPage?.(next);
  };

  useLayoutEffect(() => {
    if (!open || !overlay.current || !panel.current) return;
    closing.current = false;
    // The blur is on from the first frame at its full strength; only the overlay's fade moves,
    // so it arrives with the dark instead of after the panel has finished.
    overlay.current.classList.add('is-settled');
    const gsap = liveGsap();
    if (!gsap) return;
    const items = panel.current.querySelectorAll('.home-menu__item');
    const side = panel.current.querySelector('.home-menu__side');
    motion.current = gsap.timeline({ defaults: { ease: 'power3.out' } })
      .fromTo(overlay.current, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.42, ease: 'power2.out' }, 0)
      .fromTo(panel.current, { autoAlpha: 0, x: -26, y: -10, scale: 0.965 }, { autoAlpha: 1, x: 0, y: 0, scale: 1, duration: 0.56, ease: 'expo.out' }, 0)
      // The icon's side widens as the menu opens, as the menu has, from the closed icon's width.
      .fromTo(side, { attr: { width: MENU_SIDE } }, { attr: { width: MENU_SIDE_OPEN }, duration: 0.52, ease: 'power3.inOut' }, 0.04)
      .fromTo(items, { autoAlpha: 0, x: -14 }, { autoAlpha: 1, x: 0, duration: 0.46, stagger: 0.05 }, 0.12);
    return () => motion.current?.kill();
  }, [open]);

  const close = () => {
    if (closing.current) return;
    const gsap = liveGsap();
    if (!gsap || !overlay.current || !panel.current) {
      closed();
      return;
    }
    closing.current = true;
    // Said on the panel too, so a demo's hint stops pointing into a menu that is folding away.
    panel.current.dataset.closing = '';
    motion.current?.kill();
    // The close icon sits exactly over the page's menu button, so the panel collapses
    // onto it while the icon holds still, and hands over with nothing to see.
    const closeButton = panel.current.querySelector('.home-menu__close')!;
    const from = panel.current.getBoundingClientRect();
    const icon = closeButton.getBoundingClientRect();
    const unit = from.width / PANEL_WIDTH;
    const pad = ICON_CLEARANCE * unit;
    const dx = icon.left - pad - from.left;
    const dy = icon.top - pad - from.top;
    motion.current = gsap.timeline({ onComplete: closed })
      .to(panel.current.querySelectorAll('.home-menu__item'), { autoAlpha: 0, duration: 0.12, ease: 'power1.out' }, 0)
      .to(panel.current.querySelector('.home-menu__side'), { attr: { width: MENU_SIDE }, duration: 0.3, ease: 'power2.inOut' }, 0)
      .to(panel.current, { x: `+=${dx}`, y: `+=${dy}`, scale: 1, width: icon.width + pad * 2, height: icon.height + pad * 2, borderRadius: COLLAPSED_RADIUS * unit, ...COLLAPSE }, 0)
      .to(closeButton, { x: -dx, y: -dy, ...COLLAPSE }, 0)
      .to(panel.current, { '--edge': '#fafafa', duration: 0.12, ease: 'none' }, COLLAPSE.duration - 0.12)
      .to(overlay.current, { autoAlpha: 0, duration: COLLAPSE.duration * 0.85, ease: 'power1.inOut' }, 0);
  };

  return <Dialog.Root open={open} onOpenChange={next => { if (!next) close(); }}>
    {open && <>
      <Dialog.Overlay forceMount ref={overlay} className="home-menu__overlay" />
      <Dialog.Content
        forceMount
        ref={panel}
        className="home-menu"
        aria-describedby={undefined}
        onOpenAutoFocus={event => { event.preventDefault(); panel.current?.focus(); }}
        onCloseAutoFocus={event => { event.preventDefault(); returnFocusTo.current?.focus(); }}
      >
        <Dialog.Title className="home-menu__title">Menu</Dialog.Title>
        <Dialog.Close className="home-menu__close" aria-label="Close menu">
          <MenuMark />
        </Dialog.Close>
        <ul className="home-menu__list">
          {sections.map(section => {
            const current = section.page === page;
            const opens = section.page !== undefined && (current || onPage !== undefined);
            return <li key={section.label}>
              <button
                type="button"
                className={`home-menu__item${current ? ' is-current' : ''}`}
                data-long={section.label.length > 18 || undefined}
                data-page={section.page}
                aria-current={current ? 'page' : undefined}
                aria-disabled={opens ? undefined : true}
                onClick={opens ? () => {
                  goingTo.current = current ? null : section.page ?? null;
                  // A demo counts the choice as made now, not once the menu has folded away, so its hint
                  // is gone at the press rather than riding the menu out.
                  if (goingTo.current) tourNote('page', goingTo.current);
                  close();
                } : undefined}
              >
                <span data-label={section.label}>{section.label}</span>
                {section.count ? <>
                  <span className="home-menu__count" aria-hidden="true">{section.count}</span>
                  <span className="sr-only">{`, ${section.count} waiting`}</span>
                </> : null}
              </button>
            </li>;
          })}
        </ul>
      </Dialog.Content>
    </>}
  </Dialog.Root>;
}

/** How wide the menu icon's filled side is, closed and with the menu open (out of the 18 its panel spans). */
const MENU_SIDE = 6.5;
const MENU_SIDE_OPEN = 14;

/**
 * The menu icon, as the page's menu button draws it (`sidebar-toggle.svg`):
 * a panel with its side filled. In the open menu its side widens, as the menu
 * has, and narrows again as the menu closes onto the button.
 */
function MenuMark() {
  return <svg viewBox="2.1 3.6 19.8 16.8" fill="none" aria-hidden="true">
    <defs><clipPath id="home-menu-inside"><rect x="3" y="4.5" width="18" height="15" rx="3.5" /></clipPath></defs>
    <rect className="home-menu__side" x="3" y="4.5" width={MENU_SIDE} height="15" fill="#022E10" clipPath="url(#home-menu-inside)" />
    <rect x="3" y="4.5" width="18" height="15" rx="3.5" stroke="#022E10" strokeWidth="1.8" />
  </svg>;
}
