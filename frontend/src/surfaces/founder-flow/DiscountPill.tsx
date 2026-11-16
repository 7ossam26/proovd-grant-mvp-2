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
  const earned = Boolean(saved);
  const previous = useRef({ earned, celebration });
  useEffect(() => {
    const celebrate = celebration !== previous.current.celebration || (earned && !previous.current.earned);
    previous.current = { earned, celebration };
    if (!celebrate || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    // The pop alone: no shadow or glow anywhere in the flow (2026-11-16).
    const animation = badge.current?.animate?.([
      { transform: 'translateY(0) scale(1)' },
      { transform: 'translateY(-8px) scale(1.16)', offset: .28 },
      { transform: 'translateY(-4px) scale(1.08)', offset: .62 },
      { transform: 'translateY(0) scale(1)' },
    ], { duration: 1000, easing: 'cubic-bezier(.16,1,.3,1)' });
    return () => animation?.cancel();
  }, [earned, celebration]);
  return <span ref={badge} className={`${className} ff-discount`} data-stage-anim="pill" data-discount={earned ? 'earned' : ready ? 'ready' : 'optional'} role="status" aria-live="polite" aria-atomic="true">
    {saved ? `${saved} saved` : ready ? `${offered ? `${offered} ` : ''}Discount ready` : `optional: ${offered ? `${offered} ` : ''}discount`}
  </span>;
}
