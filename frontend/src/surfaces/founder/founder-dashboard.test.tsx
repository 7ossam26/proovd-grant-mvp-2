import { home } from '../../features/qa/fixtures.js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { invalidateSession } from '../../lib/session.js';
import { appRoutes } from '../../routes.js';

const CAMPAIGN = 'campaign-founder-dashboard';

beforeEach(() => {
  invalidateSession();
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      const body = url.endsWith('/home') ? { home: { ...home, campaignId: CAMPAIGN } } : url.endsWith(`/api/founder/campaigns/${CAMPAIGN}/dashboard`)
        ? {
            dashboard: {
              campaignId: CAMPAIGN,
              status: 'approved',
              type: 'pre_build',
              campaignLiveAt: null,
              campaignCloseAt: null,
              listingPaidAt: '2026-08-23T12:00:00.000Z',
              highEffort: false,
              title: 'Connected campaign',
              founderName: 'Real Founder',
              founderEmail: 'founder@example.com',
            },
          }
        : { account: { role: 'founder', email: 'founder@example.com', name: 'Founder' } };
      return { ok: true, status: 200, json: async () => body } as Response;
    }),
  );
});

afterEach(() => vi.unstubAllGlobals());

function renderAt(path: string) {
  const router = createMemoryRouter(appRoutes, { initialEntries: [path] });
  return render(<RouterProvider router={router} />);
}

describe('the final founder dashboard', () => {
  it('shows the connected campaign and links to its creators', async () => {
    renderAt('/campaigns/' + CAMPAIGN + '/home');
    expect(await screen.findByRole('heading', { name: 'Connected campaign dashboard' })).toBeInTheDocument();
    expect(screen.getByText('approved')).toBeVisible();
    expect(screen.getByRole('link', { name: 'View creators' })).toHaveAttribute('href', '/campaigns/' + CAMPAIGN + '/roster');
    expect(screen.getByText(home.glance.notYetChargedNotice)).toBeVisible();
  });

  it('uses recorded campaign facts even when an address requests a different phase and chapter', async () => {
    renderAt('/campaigns/' + CAMPAIGN + '/home?phase=live&day=9&type=product&effort=high&upfront=1&chapter=payouts');
    expect(await screen.findByRole('heading', { name: 'Results' })).toBeVisible();
    expect(screen.getByRole('heading', { name: 'Connected campaign dashboard' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'View creators' })).toBeNull();
    expect(document.querySelector('a[href="/campaign/' + CAMPAIGN + '"]')).toBeNull();
    expect(document.querySelector('a[href="/campaigns/' + CAMPAIGN + '/page"]')).toBeTruthy();
  });
});
