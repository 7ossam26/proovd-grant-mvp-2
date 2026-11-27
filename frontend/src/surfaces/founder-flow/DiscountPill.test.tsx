import { cleanup, render } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { DiscountPill } from './DiscountPill.js';
import type { FeeState } from '../founder/api.js';

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

const fee: FeeState = {
  baseCents:'3500', itemDiscountCents:'200', maxDiscountCents:'1000', minSubtotalCents:'2500',
  completedItems:0, discountLines:[], discountCents:'0', subtotalCents:'3500', remainingDiscountCents:'1000',
  calculatedAt:null, locked:false, separateStreamNote:'The 5% is separate.',
};

it('shows the upload success copy using the supplied discount amount', () => {
  const {getByRole, rerender} = render(<DiscountPill fee={fee} item="visuals" className="pill" ready />);
  expect(getByRole('status')).toHaveTextContent('$2 saved');
  expect(getByRole('status')).toHaveAttribute('data-discount', 'ready');
  rerender(<DiscountPill fee={{...fee, discountLines:[{item:'visuals',discountCents:'275'}]}} item="visuals" className="pill" ready />);
  expect(getByRole('status')).toHaveTextContent('$2.75 saved');
  expect(getByRole('status')).toHaveAttribute('data-discount', 'earned');
});

it('holds a phone celebration until the keyboard-hidden badge becomes visible', () => {
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: query.includes('max-width') }));
  let callback: ((entries: Partial<IntersectionObserverEntry>[]) => void) | undefined;
  const disconnect = vi.fn();
  vi.stubGlobal('IntersectionObserver', class {
    constructor(onChange: typeof callback) { callback = onChange; }
    observe() {}
    disconnect = disconnect;
  });
  const view = (count: number) => <DiscountPill fee={null} item="socials" className="pill" celebration={count} />;
  const { getByRole, rerender } = render(view(0));
  const animate = vi.fn(() => ({ cancel: vi.fn() }));
  Object.defineProperty(getByRole('status'), 'animate', { value: animate });
  rerender(view(1));
  callback?.([{ isIntersecting:false, intersectionRatio:0 }]);
  expect(animate).not.toHaveBeenCalled();
  callback?.([{ isIntersecting:true, intersectionRatio:1 }]);
  expect(animate).toHaveBeenCalledTimes(1);
  expect(disconnect).toHaveBeenCalledTimes(1);
  rerender(view(1));
  expect(animate).toHaveBeenCalledTimes(1);
});

it('shows the status without movement when reduced motion is enabled', () => {
  vi.stubGlobal('matchMedia', () => ({ matches:true }));
  const { getByRole, rerender } = render(<DiscountPill fee={null} item="visuals" className="pill" />);
  const animate = vi.fn();
  Object.defineProperty(getByRole('status'), 'animate', { value: animate });
  rerender(<DiscountPill fee={null} item="visuals" className="pill" celebration={1} ready />);
  expect(getByRole('status')).toHaveTextContent('Discount ready');
  expect(animate).not.toHaveBeenCalled();
});
