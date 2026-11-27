import { CHECKOUT_PHONE } from './usePhoneLayout.js';
import { useEffect, useRef } from 'react';
import type { OptionalItemKey } from '@proovd/shared';
import type { FeeState } from '../founder/api.js';
import './discount-pill.css';

function amount(cents: string | undefined) {
  const value = Number(cents);
  return Number.isFinite(value) && value > 0 ? `$${value % 100 === 0 ? value / 100 : (value / 100).toFixed(2)}` : null;
}

export function DiscountPill({ fee, item, className, celebration = 0, ready = false }: {
  fee: FeeState | null; item: OptionalItemKey; className: string; celebration?: number; ready?: boolean;
}) {
  const badge = useRef<HTMLSpanElement>(null);
  const saved = amount(fee?.discountLines.find((line) => line.item === item)?.discountCents);
  const offered = amount(fee?.itemDiscountCents);
  const successAmount = saved ?? (ready ? offered : null);
  const earned = Boolean(saved);
  const previous = useRef({ earned, celebration });
  const waiting = useRef(false);
  useEffect(() => {
    const celebrate = celebration !== previous.current.celebration || (earned && !previous.current.earned);
    previous.current = { earned, celebration };
    const node = badge.current;
    if (!node || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    waiting.current ||= celebrate;
    if (!waiting.current) return;
    const phone = window.matchMedia(CHECKOUT_PHONE).matches;
    let animation: Animation | undefined;
    const play = () => {
      waiting.current = false;
      animation = node.animate?.([
        { transform: 'translateY(0) scale(1)' },
        { transform: 'translateY(-8px) scale(1.16)', offset: .28 },
        { transform: 'translateY(-4px) scale(1.08)', offset: .62 },
        { transform: 'translateY(0) scale(1)' },
      ], { duration: phone ? 460 : 1000, easing: 'cubic-bezier(.16,1,.3,1)' });
    };
    // Phone forms hide this badge behind the keyboard or outside their scroll
    // region during autosave. Start the pop when the badge actually arrives.
    if (phone && typeof IntersectionObserver !== 'undefined') {
      const observer = new IntersectionObserver(entries => {
        if (!entries.some(entry => entry.isIntersecting && entry.intersectionRatio >= .5)) return;
        observer.disconnect();
        play();
      }, { threshold: .5 });
      observer.observe(node);
      return () => { observer.disconnect(); animation?.cancel(); };
    }
    play();
    return () => animation?.cancel();
  }, [earned, celebration]);
  return <span ref={badge} className={`${className} ff-discount`} data-stage-anim="pill" data-discount={earned ? 'earned' : ready ? 'ready' : 'optional'} role="status" aria-live="polite" aria-atomic="true">
    {successAmount ? `${successAmount} saved` : ready ? 'Discount ready' : `optional: ${offered ? `${offered} ` : ''}discount`}
  </span>;
}
