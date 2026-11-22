/**
 * On a phone, before the Founder's demo and on their dashboard (the owner,
 * 2026-11-20: "a popup on both saying this experience is way better on laptop,
 * we recommend that seriously").
 *
 * Both are drawn for a wide screen. This says so once, in the founders' letter
 * (the card that opens and closes a run, TourLayer), with one way on: the
 * phone still works, and nobody is turned away from their own campaign.
 *
 * Never on a wide window. Before the demo it shows each time the demo opens;
 * on the dashboard, once for as long as the tab is open.
 */

import { useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { motionLive } from '../../components/anim.js';
import { Card } from './TourLayer.js';

/** The dashboards' own phone layout starts here (founder-home.css, tour.css). */
const PHONE = '(max-width: 900px)';

export const onPhone = (): boolean =>
  typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia(PHONE).matches;

const SAID = 'proovd:laptop-advice:dashboard';

function saidThisVisit(): boolean {
  try {
    return window.sessionStorage.getItem(SAID) === '1';
  } catch {
    return false;
  }
}

function rememberSaid() {
  try {
    window.sessionStorage.setItem(SAID, '1');
  } catch {
    // Nothing to keep it in: it is said again on the next visit to the page.
  }
}

const WORDS = {
  demo: {
    kicker: 'Before you start',
    body: 'The demo is built for a big screen. We seriously recommend opening it on your laptop.',
  },
  dashboard: {
    kicker: 'A quick word',
    body: 'Your dashboard is built for a big screen. We seriously recommend opening it on your laptop.',
  },
} as const;

type Tween = (target: Element, vars: Record<string, unknown>) => unknown;

export function LaptopAdvice({ about, onContinue }: {
  about: 'demo' | 'dashboard';
  /** Once they have said they are carrying on here. The dashboard's keeps itself; the demo's is its caller's to hide. */
  onContinue?: () => void;
}) {
  const [open, setOpen] = useState(() => onPhone() && (about === 'demo' || !saidThisVisit()));
  const root = useRef<HTMLDivElement>(null);
  const leaving = useRef(false);
  if (!open) return null;

  const done = () => {
    if (about === 'dashboard') rememberSaid();
    setOpen(false);
    onContinue?.();
  };
  const carryOn = () => {
    if (leaving.current) return;
    leaving.current = true;
    const g = motionLive() ? (window as unknown as { gsap?: { to: Tween } }).gsap : null;
    const card = root.current?.querySelector('.tour-card');
    const veil = root.current?.querySelector('.tour-veil');
    if (!g || !card) { done(); return; }
    // The letter goes up and out; over the dashboard the dimming goes with it, and before the demo the dark stays
    // for the loader to arrive on.
    g.to(card, { autoAlpha: 0, y: -18, scale: 0.97, duration: 0.24, ease: 'power2.in', onComplete: done });
    if (veil && about === 'dashboard') g.to(veil, { autoAlpha: 0, duration: 0.24, ease: 'power1.in' });
  };

  return createPortal(<div ref={root} data-laptop-advice={about}>
    <Card
      art="/assets/sticker-idea.webp"
      kicker={WORDS[about].kicker}
      title="This is way better on a laptop"
      body={WORDS[about].body}
      primary="Continue on my phone"
      onPrimary={carryOn}
      night={about === 'demo'}
    />
  </div>, document.body);
}
