/**
 * Where "Begin Tour" leads outside the pitch build (2026-11-16). The practice
 * run is on the designed homepage, which a production build does not have, so
 * the letter takes a Founder straight to their own dashboard.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { CampaignReadyStep } from './CampaignReadyStep.js';

const respond = (status: number, body: unknown) => ({ ok: status >= 200 && status < 300, status, headers: new Headers(), json: async () => body }) as Response;

beforeEach(() => {
  vi.stubGlobal('fetch', async (input: string) => {
    const url = String(input);
    if (url === '/api/account/me') return respond(200, { account: { role: 'founder', email: 'ada@example.com', name: 'Ada Lovelace' } });
    if (url === '/api/founder/campaigns/c-1/workspace') return respond(200, { workspace: { businessName: 'Benchkit' } });
    if (url === '/api/founder/campaigns/c-1/matches') return respond(200, { matches: [] });
    return respond(404, { error: 'not_found' });
  });
});
afterEach(() => {
  vi.unstubAllGlobals();
  window.sessionStorage.clear();
});

describe('Begin Tour in a production build', () => {
  it('goes from the letter to the Founder’s own dashboard, never through a practice address', async () => {
    const user = userEvent.setup();
    const router = createMemoryRouter([
      { path: 'campaigns/:campaignId/setup/campaign-ready', element: <CampaignReadyStep /> },
      { path: 'campaigns/:campaignId/home', element: <h1>The working dashboard</h1> },
      { path: '*', element: <h1>Somewhere else</h1> },
    ], { initialEntries: ['/campaigns/c-1/setup/campaign-ready'] });
    const visited: string[] = [];
    router.subscribe(state => visited.push(state.location.pathname));
    render(<RouterProvider router={router} />);
    await user.click(await screen.findByRole('button', { name: 'Begin Tour' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/campaigns/c-1/home'));
    expect(await screen.findByRole('heading', { name: 'The working dashboard' })).toBeTruthy();
    expect(visited.some(path => path.includes('practice'))).toBe(false);
  });
});
