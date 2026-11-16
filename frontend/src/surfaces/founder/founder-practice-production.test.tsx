/**
 * The Founder's practice run outside the pitch build (2026-11-16). The designed
 * homepage it runs on is the pitch build's alone; a production Founder has the
 * working dashboard, which the practice address hands over to.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { endPractice, practiceState } from '../tour/tour.js';
import { FounderHomePractice } from './FounderHome.js';

afterEach(() => {
  endPractice();
  window.sessionStorage.clear();
});

describe('the Founder’s practice address in a production build', () => {
  it('goes to the Founder’s own dashboard, and starts no run', async () => {
    const router = createMemoryRouter([
      { path: 'campaigns/:campaignId/home/practice', element: <FounderHomePractice /> },
      { path: 'campaigns/:campaignId/home', element: <h1>The working dashboard</h1> },
    ], { initialEntries: ['/campaigns/c-1/home/practice'] });
    render(<RouterProvider router={router} />);
    await waitFor(() => expect(router.state.location.pathname).toBe('/campaigns/c-1/home'));
    expect(await screen.findByRole('heading', { name: 'The working dashboard' })).toBeTruthy();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(practiceState().plan).toBeNull();
    expect(window.sessionStorage.getItem('proovd:practice')).toBeNull();
  });
});
