/**
 * The word a phone gets before the Founder's demo and on their dashboard
 * (the owner, 2026-11-20): far better on a laptop, said once, with a way on.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { LaptopAdvice } from './LaptopAdvice.js';

function windowIs(phone: boolean) {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: phone && query.includes('max-width'),
    media: query,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    addListener: () => undefined,
    removeListener: () => undefined,
    dispatchEvent: () => false,
    onchange: null,
  }));
}

beforeEach(() => {
  window.sessionStorage.clear();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('the laptop recommendation', () => {
  it('is never shown on a wide window', () => {
    windowIs(false);
    render(<LaptopAdvice about="dashboard" />);
    render(<LaptopAdvice about="demo" />);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('says on a phone that the dashboard is far better on a laptop, and lets them carry on', () => {
    windowIs(true);
    render(<LaptopAdvice about="dashboard" />);
    const dialog = screen.getByRole('dialog', { name: /way better on a laptop/i });
    expect(dialog.textContent).toMatch(/seriously recommend/i);

    fireEvent.click(screen.getByRole('button', { name: /continue on my phone/i }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('is said on the dashboard once a visit, not on every page opened', () => {
    windowIs(true);
    const first = render(<LaptopAdvice about="dashboard" />);
    fireEvent.click(screen.getByRole('button', { name: /continue on my phone/i }));
    first.unmount();

    render(<LaptopAdvice about="dashboard" />);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('comes before the demo each time it opens, and tells its caller once they carry on', () => {
    windowIs(true);
    const onContinue = vi.fn();
    const first = render(<LaptopAdvice about="demo" onContinue={onContinue} />);
    expect(screen.getByRole('dialog').textContent).toMatch(/the demo is built for a big screen/i);
    fireEvent.click(screen.getByRole('button', { name: /continue on my phone/i }));
    expect(onContinue).toHaveBeenCalledTimes(1);
    first.unmount();

    render(<LaptopAdvice about="demo" onContinue={onContinue} />);
    expect(screen.getByRole('dialog')).toBeTruthy();
  });
});
