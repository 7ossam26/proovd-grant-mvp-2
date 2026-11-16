/**
 * The Founder's practice run (2026-11-16): the designed homepage on its sample
 * campaign, with one task and one hint at a time. The designed homepage is the
 * pitch build's, so the pitch build is on here.
 */
import type { ReactElement } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { endPractice, practiceSeen, practiceState } from '../tour/tour.js';
import { FounderHome, FounderHomePractice } from './FounderHome.js';

vi.mock('../founder-flow/referenceWalkthrough.js', async original => ({ ...(await original<Record<string, unknown>>()), PITCH_DEMO: true }));

afterEach(() => {
  endPractice();
  window.sessionStorage.clear();
  window.localStorage.clear();
});

const OWN = 'The Founder’s own homepage';

function renderAt(path: string, own: ReactElement = <h1>{OWN}</h1>) {
  const router = createMemoryRouter([
    { path: 'campaigns/:campaignId/home/practice', element: <FounderHomePractice /> },
    { path: 'campaigns/:campaignId/home', element: own },
  ], { initialEntries: [path] });
  render(<RouterProvider router={router} />);
  return router;
}

const pick = (from: string, to: string) => {
  fireEvent.keyDown(screen.getByRole('button', { name: from }), { key: 'Enter' });
  fireEvent.click(screen.getByRole('menuitemradio', { name: to }));
};
const bar = () => screen.getByRole('region', { name: 'Practice run' });

describe('the Founder’s practice run', () => {
  it('walks the one task on the sample campaign, then goes to the Founder’s own homepage', async () => {
    const router = renderAt('/campaigns/c-1/home/practice');
    const intro = await screen.findByRole('dialog', { name: 'A quick practice run' });
    expect(intro.textContent).toContain('on sample numbers');
    fireEvent.click(within(intro).getByRole('button', { name: 'Start practice' }));

    // The sample campaign's homepage, with the task named in the bar.
    expect(screen.getByRole('img', { name: /total/ }).getAttribute('aria-label')).toBe('Weekly Views: 2.84M total views');
    expect(bar().textContent).toContain('Find which creator is selling the most');
    expect(within(bar()).getByRole('list', { name: 'Step 1 of 3' })).toBeTruthy();

    // Each step is done by doing it on the homepage itself.
    pick('Views', 'Sales');
    expect(within(bar()).getByRole('list', { name: 'Step 2 of 3' })).toBeTruthy();
    pick('Active posts', 'Creators');
    expect(within(bar()).getByRole('list', { name: 'Step 3 of 3' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Financial Audit' }));

    // What the last press did stays in view for a beat: the creator's share of the sales.
    expect(within(bar()).getByRole('list', { name: 'All 3 steps done' })).toBeTruthy();
    expect(screen.getByRole('list', { name: 'Selected creators' }).textContent).toContain('Financial Audit');

    const outro = await screen.findByRole('dialog', { name: 'That’s the one to know' });
    fireEvent.click(within(outro).getByRole('button', { name: 'Go to my dashboard' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/campaigns/c-1/home'));
    expect(await screen.findByRole('heading', { name: OWN })).toBeTruthy();
    expect(practiceState().plan).toBeNull();
    expect(practiceSeen('founder', 'c-1')).toBe(true);

    // Everything pressed was kept under the sample campaign, never under the Founder's own.
    const kept = Object.keys(window.sessionStorage);
    expect(kept.some(key => key.includes(':c-1:'))).toBe(false);
  });

  it('takes the steps in whatever order they are done', async () => {
    renderAt('/campaigns/c-1/home/practice');
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Start practice' }));
    // By creator first: the run still waits on Sales, and never asks for Creators afterwards.
    pick('Active posts', 'Creators');
    expect(within(bar()).getByRole('list', { name: 'Step 1 of 3' })).toBeTruthy();
    pick('Views', 'Sales');
    expect(within(bar()).getByRole('list', { name: 'Step 3 of 3' })).toBeTruthy();
  });

  it('skips to the Founder’s own homepage at any point', async () => {
    const router = renderAt('/campaigns/c-1/home/practice');
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Start practice' }));
    pick('Views', 'Sales');
    fireEvent.click(within(bar()).getByRole('button', { name: 'Skip to my dashboard' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/campaigns/c-1/home'));
    expect(practiceState().plan).toBeNull();
    expect(practiceSeen('founder', 'c-1')).toBe(true);
  });

  it('starts from the top each time its address opens', async () => {
    renderAt('/campaigns/c-1/home/practice');
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Start practice' }));
    pick('Views', 'Sales');
    expect(practiceState()).toMatchObject({ phase: 'steps', step: 1 });
    cleanup();

    renderAt('/campaigns/c-1/home/practice');
    expect(await screen.findByRole('dialog', { name: 'A quick practice run' })).toBeTruthy();
    expect(practiceState()).toMatchObject({ plan: 'founder', phase: 'intro', step: 0 });
  });

  it('is offered once on the homepage itself, and opens from there', async () => {
    const router = renderAt('/campaigns/reference/home', <FounderHome />);
    const offer = await screen.findByRole('region', { name: 'Practice run' });
    expect(offer.textContent).toContain('one-minute practice run on sample data');
    fireEvent.click(within(offer).getByRole('button', { name: 'Start' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/campaigns/reference/home/practice'));
    expect(await screen.findByRole('dialog', { name: 'A quick practice run' })).toBeTruthy();
  });
});
