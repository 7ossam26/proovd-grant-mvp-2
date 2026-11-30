/**
 * The word a phone gets before the Founder's demo and on their dashboard
 * (the owner, 2026-11-20): far better on a laptop, said once, with a way on.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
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
    render(<LaptopAdvice campaignId="campaign-1" about="dashboard" />);
    render(<LaptopAdvice campaignId="campaign-1" about="demo" />);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('says on a phone that the dashboard is far better on a laptop, and lets them carry on', () => {
    windowIs(true);
    render(<LaptopAdvice campaignId="campaign-1" about="dashboard" />);
    const dialog = screen.getByRole('dialog', { name: 'Sure you don’t want to try desktop?' });
    expect(dialog.textContent).toMatch(/your dashboard is ready/i);

    fireEvent.click(screen.getByRole('button', { name: /continue on my phone/i }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it.each(['demo', 'dashboard'] as const)('emails the %s link only when requested', async about => {
    windowIs(true);
    const fetcher = vi.fn().mockResolvedValue(Response.json({ status: 'sent', email: 'founder@example.com' }));
    vi.stubGlobal('fetch', fetcher);
    const onContinue = vi.fn();
    render(<LaptopAdvice campaignId="campaign-1" about={about} onContinue={onContinue} />);
    const send = screen.getByRole('button', { name: 'Send link to my desktop' });
    fireEvent.click(send);
    fireEvent.click(send);
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('founder@example.com'));
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(fetcher).toHaveBeenCalledWith('/api/founder/campaigns/campaign-1/desktop-link', expect.objectContaining({ method: 'POST', body: JSON.stringify({ destination: about }) }));
    expect(onContinue).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Continue on my phone' }));
    expect(onContinue).toHaveBeenCalledTimes(1);
  });

  it('lets the founder retry an unsuccessful send and previews simulated email in test mode', async () => {
    windowIs(true);
    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(new Response('', { status: 503 }))
      .mockResolvedValueOnce(Response.json({ status: 'simulated', email: 'founder@example.com', path: '/campaigns/reference/home/practice' })));
    render(<LaptopAdvice campaignId="reference" about="demo" />);
    fireEvent.click(screen.getByRole('button', { name: 'Send link to my desktop' }));
    await screen.findByText(/try again in a minute/i);
    fireEvent.click(screen.getByRole('button', { name: 'Send link to my desktop' }));
    expect(await screen.findByRole('link', { name: 'Preview the desktop link' })).toHaveAttribute('href', '/campaigns/reference/home/practice');
  });

  it('is said on the dashboard once a visit, not on every page opened', () => {
    windowIs(true);
    const first = render(<LaptopAdvice campaignId="campaign-1" about="dashboard" />);
    fireEvent.click(screen.getByRole('button', { name: /continue on my phone/i }));
    first.unmount();

    render(<LaptopAdvice campaignId="campaign-1" about="dashboard" />);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('comes before the demo each time it opens, and tells its caller once they carry on', () => {
    windowIs(true);
    const onContinue = vi.fn();
    const first = render(<LaptopAdvice campaignId="campaign-1" about="demo" onContinue={onContinue} />);
    expect(screen.getByRole('dialog').textContent).toMatch(/the demo is built for a big screen/i);
    fireEvent.click(screen.getByRole('button', { name: /continue on my phone/i }));
    expect(onContinue).toHaveBeenCalledTimes(1);
    first.unmount();

    render(<LaptopAdvice campaignId="campaign-1" about="demo" onContinue={onContinue} />);
    expect(screen.getByRole('dialog')).toBeTruthy();
  });
});
