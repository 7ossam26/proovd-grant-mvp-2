/**
 * The Founder's demo (2026-11-17): the designed homepage on its sample
 * campaign, and three things to try on its own controls — a chart's filter,
 * the menu that goes through a page, the menu that holds the other pages.
 * The designed homepage is the pitch build's, so the pitch build is on here.
 */
import type { ReactElement } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { endPractice, practiceState, practiceStatus } from '../tour/tour.js';
import { FOUNDER_DEMO } from '../tour/tours.js';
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
const openPage = (name: string) => {
  fireEvent.click(screen.getByRole('button', { name: 'Open menu' }));
  fireEvent.click(within(screen.getByRole('dialog', { name: 'Menu' })).getByRole('button', { name }));
};
const bar = () => screen.findByRole('region', { name: 'Demo' });
const step = async (label: string) => expect(within(await bar()).getByRole('list', { name: label })).toBeTruthy();

describe('the Founder’s demo', () => {
  it('opens straight on the sample dashboard, with no card in the way', async () => {
    renderAt('/campaigns/c-1/home/practice');
    expect((await bar()).textContent).toContain('Demo · test environment');
    expect((await bar()).textContent).toContain('Three things to try');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByRole('img', { name: /total/ }).getAttribute('aria-label')).toBe('Weekly Views: 2.84M total views');
    await step('Step 1 of 3');
    expect(within(await bar()).getByRole('status').textContent).toBe('Switch this chart from Views to Sales.');
    // Everything a hint points at is on the dashboard it opens on.
    for (const selector of ['[data-filter="metric"]', '[data-filter="dock"]', '.home__toggle']) expect(document.querySelector(selector)).not.toBeNull();
  });

  it('moves on as each thing is done on the dashboard itself, then leaves the way to the Founder’s own', async () => {
    const router = renderAt('/campaigns/c-1/home/practice');
    await step('Step 1 of 3');
    pick('Views', 'Sales');
    await step('Step 2 of 3');
    expect(within(await bar()).getByRole('status').textContent).toBe('This menu takes you through the page. Pick a section.');
    pick('Views and Clicks', 'Live Posts');
    await step('Step 3 of 3');
    expect(within(await bar()).getByRole('status').textContent).toBe('Your other pages are here. Open one.');
    openPage('Money Raised');

    // Done: no card. The bar says so and holds the way out, and the sample stays theirs to look around.
    await waitFor(async () => expect((await bar()).textContent).toContain('That’s how you get around. Have a look around.'));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(practiceStatus('founder-demo', 'c-1')).toBe('done');
    await new Promise(resolve => setTimeout(resolve, 1600));
    expect(screen.queryByRole('dialog')).toBeNull();

    fireEvent.click(within(await bar()).getByRole('button', { name: 'Go to my dashboard' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/campaigns/c-1/home'));
    expect(await screen.findByRole('heading', { name: OWN })).toBeTruthy();
    expect(practiceState().plan).toBeNull();
    expect(practiceStatus('founder-demo', 'c-1')).toBe('done');
    // Everything pressed was kept under the sample campaign, never under the Founder's own.
    expect(Object.keys(window.sessionStorage).some(key => key.includes(':c-1:'))).toBe(false);
  }, 15000);

  it('takes the three in whatever order they are done', async () => {
    renderAt('/campaigns/c-1/home/practice');
    await step('Step 1 of 3');
    // A section first: the demo still waits on the chart, and never asks for a section afterwards.
    pick('Views and Clicks', 'Quick Facts');
    await step('Step 1 of 3');
    pick('Views', 'Sales');
    await step('Step 3 of 3');
  });

  it('skips to the Founder’s own homepage at any point', async () => {
    const router = renderAt('/campaigns/c-1/home/practice');
    await step('Step 1 of 3');
    fireEvent.click(within(await bar()).getByRole('button', { name: 'Skip to my dashboard' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/campaigns/c-1/home'));
    expect(practiceState().plan).toBeNull();
    expect(practiceStatus('founder-demo', 'c-1')).toBe('skipped');
  });

  it('starts from the top each time its address opens', async () => {
    renderAt('/campaigns/c-1/home/practice');
    await step('Step 1 of 3');
    pick('Views', 'Sales');
    expect(practiceState()).toMatchObject({ plan: 'founder-demo', phase: 'steps', step: 1 });
    cleanup();

    renderAt('/campaigns/c-1/home/practice');
    await step('Step 1 of 3');
    expect(practiceState()).toMatchObject({ plan: 'founder-demo', phase: 'steps', step: 0 });
  });

  it('is offered once on the homepage; turned down it stays as a Demo tab, and its cross removes it for good', async () => {
    const router = renderAt('/campaigns/reference/home', <FounderHome />);
    const offer = await screen.findByRole('region', { name: 'Demo' });
    expect(offer.textContent).toContain(FOUNDER_DEMO.words?.offerLine);
    fireEvent.click(within(offer).getByRole('button', { name: 'Not now' }));

    const tab = await screen.findByRole('region', { name: 'Demo' });
    expect(within(tab).getByRole('button', { name: 'Demo' })).toBeTruthy();
    fireEvent.click(within(tab).getByRole('button', { name: 'Remove the demo' }));
    expect(screen.queryByRole('region', { name: 'Demo' })).toBeNull();
    expect(practiceStatus('founder-demo', 'reference')).toBe('removed');
    expect(router.state.location.pathname).toBe('/campaigns/reference/home');
  });

  it('opens from the offer, and is not offered again once done', async () => {
    const router = renderAt('/campaigns/reference/home', <FounderHome />);
    fireEvent.click(within(await screen.findByRole('region', { name: 'Demo' })).getByRole('button', { name: 'Start' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/campaigns/reference/home/practice'));
    await step('Step 1 of 3');
    cleanup();

    window.localStorage.setItem('proovd:practice:seen:founder-demo:reference', 'done');
    renderAt('/campaigns/reference/home', <FounderHome />);
    await new Promise(resolve => setTimeout(resolve, 300));
    expect(screen.queryByRole('region', { name: 'Demo' })).toBeNull();
  });
});
