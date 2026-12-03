/**
 * On a phone, before the Founder's demo and on their dashboard (the owner,
 * 2026-11-20: "a popup on both saying this experience is way better on laptop,
 * we recommend that seriously").
 *
 * Both are drawn for a wide screen. This says so once, in the founders' letter
 * (the card that opens and closes a run, TourLayer). With either choice the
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
    title: 'This demo is better on a laptop',
    body: 'The demo is built for a big screen. We can email you a link to open on your computer.',
  },
  dashboard: {
    kicker: 'Before your dashboard',
    title: 'Sure you don’t want to try desktop?',
    body: 'Your dashboard is ready. Open it on your computer for a little more room, or keep going here.',
  },
} as const;

type Tween = (target: Element, vars: Record<string, unknown>) => unknown;

export function LaptopAdvice({ about, campaignId, onContinue }: {
  campaignId: string;
  about: 'demo' | 'dashboard';
  /** Once they have said they are carrying on here. The dashboard's keeps itself; the demo's is its caller's to hide. */
  onContinue?: () => void;
}) {
  const [open, setOpen] = useState(() => onPhone() && (about === 'demo' || !saidThisVisit()));
  const [delivery, setDelivery] = useState<'idle' | 'sending' | 'sent' | 'simulated' | 'error'>('idle');
  const [recipient, setRecipient] = useState('');
  const [previewPath, setPreviewPath] = useState('');
  const requestPending = useRef(false);
  const root = useRef<HTMLDivElement>(null);
  const leaving = useRef(false);
  if (!open) return null;

  const sendLink = async () => {
    if (requestPending.current || leaving.current || delivery === 'sent' || delivery === 'simulated') return;
    requestPending.current = true;
    setDelivery('sending');
    try {
      const response = await fetch('/api/founder/campaigns/' + encodeURIComponent(campaignId) + '/desktop-link', {
        method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ destination: about }),
      });
      if (!response.ok) throw new Error('Delivery unavailable');
      const result = await response.json();
      if (result.status !== 'sent' && result.status !== 'simulated') throw new Error('Unexpected delivery response');
      setRecipient(result.email);
      if (result.status === 'simulated') setPreviewPath(result.path);
      setDelivery(result.status);
    } catch {
      setDelivery('error');
    } finally {
      requestPending.current = false;
    }
  };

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
      art="/assets/laptop-sticker.webp"
      kicker={WORDS[about].kicker}
      title={WORDS[about].title}
      body={<>{delivery === 'idle' || delivery === 'sending' ? WORDS[about].body : null}
        <span role="status">{delivery === 'sent' ? `We emailed your ${about} link to ${recipient}. Open it on your computer.`
          : delivery === 'simulated' ? <>Test mode simulated the email to {recipient}. <a href={previewPath}>Preview the desktop link</a>.</>
          : delivery === 'error' ? 'We couldn’t confirm the email. Try again in a minute, or continue on your phone.' : ''}</span></>}
      primary={delivery === 'sending' ? 'Sending…' : delivery === 'sent' ? 'Link sent' : delivery === 'simulated' ? 'Test email simulated' : 'Send link to my desktop'}
      primaryUnavailable={delivery === 'sending' || delivery === 'sent' || delivery === 'simulated'}
      onPrimary={() => void sendLink()}
      secondary="Continue on my phone"
      onSecondary={carryOn}
      night={about === 'demo'}
    />
  </div>, document.body);
}
