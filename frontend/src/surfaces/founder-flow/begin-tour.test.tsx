/**
 * Where "Begin Tour" leads in the pitch build (2026-11-16): the setup flow's
 * last screens hand over to the homepage's practice run, where one task is
 * done on sample data before the Founder's own dashboard.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { CampaignReadyStep } from './CampaignReadyStep.js';
import { CreatorMatchesStep } from './CreatorMatchesStep.js';

vi.mock('./referenceWalkthrough.js', async original => ({ ...(await original<Record<string, unknown>>()), PITCH_DEMO: true }));

const respond = (status: number, body: unknown) => ({ ok: status >= 200 && status < 300, status, headers: new Headers(), json: async () => body }) as Response;

beforeEach(() => {
  vi.stubGlobal('fetch', async (input: string) => {
    const url = String(input);
    if (url === '/api/account/me') return respond(200, { account: { role: 'founder', email: 'ada@example.com', name: 'Ada Lovelace' } });
    if (url === '/api/founder/campaigns/c-1/workspace') return respond(200, { workspace: { businessName: 'Benchkit' } });
    // No affiliate is set for this campaign yet.
    if (url === '/api/founder/campaigns/c-1/matches') return respond(200, { matches: [] });
    return respond(404, { error: 'not_found' });
  });
});
afterEach(() => {
  vi.unstubAllGlobals();
  window.sessionStorage.clear();
});

const PRACTICE = 'The practice run';
function renderAt(path: string) {
  const router = createMemoryRouter([
    { path: 'campaigns/:campaignId/setup/campaign-ready', element: <CampaignReadyStep /> },
    { path: 'campaigns/:campaignId/setup/creator-matches', element: <CreatorMatchesStep /> },
    { path: 'campaigns/:campaignId/setup/live', element: <h1>The parade</h1> },
    { path: 'campaigns/:campaignId/home/practice', element: <h1>{PRACTICE}</h1> },
    { path: '*', element: <h1>Somewhere else</h1> },
  ], { initialEntries: [path] });
  render(<RouterProvider router={router} />);
  return router;
}

describe('Begin Tour in the pitch build', () => {
  it('goes from the letter straight to the practice run when no affiliate is set yet', async () => {
    const user = userEvent.setup();
    const router = renderAt('/campaigns/c-1/setup/campaign-ready');
    await user.click(await screen.findByRole('button', { name: 'Begin Tour' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/campaigns/c-1/home/practice'));
    expect(await screen.findByRole('heading', { name: PRACTICE })).toBeTruthy();
  });

  it('waits for the campaign’s affiliates when pressed before they are read, then goes to them, not past them', async () => {
    // A phone on Wi-Fi: the matches (a few megabytes of pictures) arrive after Begin Tour is pressed.
    let arrive = (_: Response) => {};
    vi.stubGlobal('fetch', async (input: string) => {
      const url = String(input);
      if (url === '/api/account/me') return respond(200, { account: { role: 'founder', email: 'ada@example.com', name: 'Ada Lovelace' } });
      if (url === '/api/founder/campaigns/c-1/workspace') return respond(200, { workspace: { businessName: 'Benchkit' } });
      if (url === '/api/founder/campaigns/c-1/matches') return new Promise<Response>(resolve => { arrive = resolve; });
      return respond(404, { error: 'not_found' });
    });
    const user = userEvent.setup();
    const router = renderAt('/campaigns/c-1/setup/campaign-ready');
    const begin = await screen.findByRole('button', { name: 'Begin Tour' });
    await user.click(begin);
    // It holds: not the practice run while the answer is on its way.
    expect(begin.getAttribute('aria-busy')).toBe('true');
    await new Promise(resolve => setTimeout(resolve, 300));
    expect(router.state.location.pathname).toBe('/campaigns/c-1/setup/campaign-ready');
    arrive(respond(200, { matches: [{ associationId: 'a-1', handle: '@one', photo: null, platform: 'youtube', audience: null, niche: null, bio: null, percent: 30, decision: null, affiliateDecision: null, state: 'waiting' }] }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/campaigns/c-1/setup/live'));
  });

  it('goes on to the practice run once the affiliates are chosen', async () => {
    const user = userEvent.setup();
    const router = renderAt('/campaigns/reference/setup/creator-matches');
    await screen.findByRole('heading', { name: 'David warhul' });
    // An answer to each one still waiting; the last brings up who you accepted and who you passed on, with Finalize.
    for (let step = 0; step < 6 && !screen.queryByRole('button', { name: 'Finalize' }); step++) {
      const accept = screen.queryByRole('button', { name: 'Accept' });
      await user.click(accept ?? screen.getByRole('button', { name: 'Next creator' }));
    }
    await user.click(await screen.findByRole('button', { name: 'Finalize' }, { timeout: 3000 }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/campaigns/reference/home/practice'));
    expect(await screen.findByRole('heading', { name: PRACTICE })).toBeTruthy();
  });
});
