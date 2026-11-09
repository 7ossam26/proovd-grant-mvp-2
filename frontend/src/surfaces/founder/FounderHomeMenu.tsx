import { useLayoutEffect, useRef, type RefObject } from 'react';
import { Dialog } from 'radix-ui';
import { motionLive } from '../../components/anim.js';

const ICON = '/assets/founder-home/sidebar-toggle.svg';
/** Only Reach exists so far, so the other sections are listed but go nowhere yet. */
const SECTIONS = ['Reach', 'Money Raised', 'Manage Shop', 'Backers Feedback', 'Payouts'];

type Vars = Record<string, unknown>;
interface Timeline {
  fromTo: (target: unknown, from: Vars, to: Vars, at?: number) => Timeline;
  to: (target: unknown, vars: Vars, at?: number) => Timeline;
  kill: () => void;
}
interface Gsap { timeline: (vars: Vars) => Timeline }

const liveGsap = () => (motionLive() ? (window as unknown as { gsap: Gsap }).gsap : null);

/* Reference pixels, matching the stylesheet. */
const PANEL_WIDTH = 374.4;
const ICON_CLEARANCE = 4;
const COLLAPSED_RADIUS = 8;
const COLLAPSE = { duration: 0.42, ease: 'power3.inOut' };

export function FounderHomeMenu({ open, onClosed, returnFocusTo }: {
  open: boolean;
  onClosed: () => void;
  returnFocusTo: RefObject<HTMLButtonElement | null>;
}) {
  const overlay = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const motion = useRef<Timeline | null>(null);
  const closing = useRef(false);

  useLayoutEffect(() => {
    if (!open || !overlay.current || !panel.current) return;
    closing.current = false;
    // Blurring the whole page every frame is what makes this stutter, so the blur waits until nothing is moving.
    const settle = () => overlay.current?.classList.add('is-settled');
    const gsap = liveGsap();
    if (!gsap) {
      settle();
      return;
    }
    const items = panel.current.querySelectorAll('.home-menu__item');
    const arrow = panel.current.querySelector('.home-menu__arrow');
    motion.current = gsap.timeline({ defaults: { ease: 'power3.out' }, onComplete: settle })
      .fromTo(overlay.current, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.42, ease: 'power2.out' }, 0)
      .fromTo(panel.current, { autoAlpha: 0, x: -26, y: -10, scale: 0.965 }, { autoAlpha: 1, x: 0, y: 0, scale: 1, duration: 0.56, ease: 'expo.out' }, 0)
      // The artwork already points left; starting mirrored makes it flip from the closed icon's direction.
      .fromTo(arrow, { scaleX: -1 }, { scaleX: 1, duration: 0.52, ease: 'power3.inOut' }, 0.04)
      .fromTo(items, { autoAlpha: 0, x: -14 }, { autoAlpha: 1, x: 0, duration: 0.46, stagger: 0.05 }, 0.12);
    return () => motion.current?.kill();
  }, [open]);

  const close = () => {
    if (closing.current) return;
    const gsap = liveGsap();
    if (!gsap || !overlay.current || !panel.current) {
      onClosed();
      return;
    }
    closing.current = true;
    motion.current?.kill();
    overlay.current.classList.remove('is-settled');
    // The close icon sits exactly over the page's menu button, so the panel collapses
    // onto it while the icon holds still, and hands over with nothing to see.
    const closeButton = panel.current.querySelector('.home-menu__close')!;
    const from = panel.current.getBoundingClientRect();
    const icon = closeButton.getBoundingClientRect();
    const unit = from.width / PANEL_WIDTH;
    const pad = ICON_CLEARANCE * unit;
    const dx = icon.left - pad - from.left;
    const dy = icon.top - pad - from.top;
    motion.current = gsap.timeline({ onComplete: onClosed })
      .to(panel.current.querySelectorAll('.home-menu__item'), { autoAlpha: 0, duration: 0.12, ease: 'power1.out' }, 0)
      .to(panel.current.querySelector('.home-menu__arrow'), { scaleX: -1, duration: 0.3, ease: 'power2.inOut' }, 0)
      .to(panel.current, { x: `+=${dx}`, y: `+=${dy}`, scale: 1, width: icon.width + pad * 2, height: icon.height + pad * 2, borderRadius: COLLAPSED_RADIUS * unit, ...COLLAPSE }, 0)
      .to(closeButton, { x: -dx, y: -dy, ...COLLAPSE }, 0)
      .to(panel.current, { borderColor: '#fafafa', duration: 0.12, ease: 'none' }, COLLAPSE.duration - 0.12)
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
          <svg viewBox="0 0 772 697" aria-hidden="true"><use href={`${ICON}#frame`} /></svg>
          <svg className="home-menu__arrow" viewBox="0 0 772 697" aria-hidden="true"><use href={`${ICON}#arrow`} transform="matrix(-1 0 0 1 974.5 0)" /></svg>
        </Dialog.Close>
        <ul className="home-menu__list">
          {SECTIONS.map((section, index) => <li key={section}>
            <button
              type="button"
              className={`home-menu__item${index === 0 ? ' is-current' : ''}`}
              aria-current={index === 0 ? 'page' : undefined}
              aria-disabled={index === 0 ? undefined : true}
              onClick={index === 0 ? close : undefined}
            >
              <span data-label={section}>{section}</span>
            </button>
          </li>)}
        </ul>
      </Dialog.Content>
    </>}
  </Dialog.Root>;
}
