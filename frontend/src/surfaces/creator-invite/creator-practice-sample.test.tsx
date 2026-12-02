/**
 * The Creator's practice run in the pitch build (2026-11-16), where the sample
 * Creator, Maya, walks the homepage with no account. The run is offered on her
 * sample homepage too, keeps what is pressed apart from the sample visit's own,
 * and comes back to it.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { appRoutes } from '../../routes.js';
import { endPractice, practiceState } from '../tour/tour.js';
import { takeHeldEnded } from './campaign-manage-data.js';
import { forgetAccount } from './invite.js';
import { takeHeldDecisions, takeHeldPosts } from './pitches.js';

/** Submit, once the link typed in has been read: until then it is grey and waits (2026-12-02). */
const submitReady = (scope: Pick<typeof screen, 'getByRole'> = screen) => waitFor(() => {
  const button = scope.getByRole('button', { name: 'Submit post' }) as HTMLButtonElement;
  expect(button.disabled).toBe(false);
  return button;
});

vi.mock('../founder-flow/referenceWalkthrough.js', async original => ({ ...(await original<Record<string, unknown>>()), PITCH_DEMO: true }));

beforeEach(() => {
  // Nobody is signed in: every read of an account is refused.
  vi.stubGlobal('fetch', async () => ({ ok: false, status: 401, headers: new Headers(), json: async () => ({ error: 'unauthenticated' }) }) as Response);
});
afterEach(() => {
  vi.unstubAllGlobals();
  forgetAccount();
  endPractice();
  takeHeldDecisions();
  takeHeldPosts();
  takeHeldEnded();
  window.sessionStorage.clear();
  window.localStorage.clear();
});

const renderAt = (path: string) => {
  const router = createMemoryRouter(appRoutes, { initialEntries: [path] });
  render(<RouterProvider router={router} />);
  return router;
};
const SAMPLE = '/creator-invitation/reference/home';
const PRACTICE = '/creator-invitation/practice/home/management';

describe('the practice run in the pitch build', () => {
  it('is offered on the sample homepage, keeps its posts apart from the sample visit’s, and comes back to it', async () => {
    const user = userEvent.setup();
    const router = renderAt(`${SAMPLE}/management`);
    // A post handed in on the sample visit itself, before the run.
    await user.click(await screen.findByRole('button', { name: 'Submit a post for Notely' }));
    await user.type(await screen.findByRole('textbox', { name: 'Link to your post' }), 'https://www.instagram.com/reel/abc/');
    await user.click(await submitReady());
    expect(JSON.parse(window.sessionStorage.getItem('proovd:creator-invite:reference:posts')!).notely).toHaveLength(1);

    await user.click(within(screen.getByRole('region', { name: 'Practice run' })).getByRole('button', { name: 'Start' }));
    await waitFor(() => expect(router.state.location.pathname).toBe(PRACTICE));
    await user.click(within(await screen.findByRole('dialog', { name: 'A quick practice run' })).getByRole('button', { name: 'Start practice' }));

    // Maya's own name on the run, and none of the sample visit's posts in it.
    expect(document.querySelector('.ci-ccard__link-url')?.textContent).toBe('proovd.co/stackd/mayaspeaks');
    expect(Array.from(document.querySelectorAll('.ci-ccard__live'), line => line.textContent)).toEqual(['Live · 3 posts', 'Live · 2 posts']);

    await user.click(screen.getByRole('button', { name: 'Copy your Stackd link' }));
    await user.click(screen.getByRole('button', { name: 'Submit a post for Stackd' }));
    await user.type(await screen.findByRole('textbox', { name: 'Link to your post' }), 'https://www.tiktok.com/@mayaspeaks/video/1');
    await user.click(await submitReady());
    const outro = await screen.findByRole('dialog', { name: 'That’s the whole job' });

    // Each visit kept its own, under its own address.
    expect(Object.keys(JSON.parse(window.sessionStorage.getItem('proovd:creator-invite:practice:posts')!))).toEqual(['stackd']);
    expect(Object.keys(JSON.parse(window.sessionStorage.getItem('proovd:creator-invite:reference:posts')!))).toEqual(['notely']);

    await user.click(within(outro).getByRole('button', { name: 'Go to my homepage' }));
    await waitFor(() => expect(router.state.location.pathname).toBe(SAMPLE));
    expect(practiceState().plan).toBeNull();
  });

  it('has only the Creator’s picture at the top of the homepage: no name and no link beside it', async () => {
    renderAt(`${SAMPLE}/management`);
    await screen.findByRole('button', { name: 'Submit a post for Notely' });
    expect(document.querySelector('.home__head .home__avatar')).toBeTruthy();
    expect(document.querySelector('.home__shop')).toBeNull();
    expect(document.querySelector('.home__head a')).toBeNull();
  });

  it('opens cold as the sample Creator when nobody is signed in', async () => {
    const user = userEvent.setup();
    const router = renderAt(PRACTICE);
    const intro = await screen.findByRole('dialog', { name: 'A quick practice run' });
    expect(document.querySelector('.ci-ccard__link-url')?.textContent).toBe('proovd.co/stackd/mayaspeaks');
    await user.click(within(intro).getByRole('button', { name: 'Skip to my homepage' }));
    await waitFor(() => expect(router.state.location.pathname).toBe(SAMPLE));
  });

  it('starts each run with nothing left over from the last', async () => {
    const user = userEvent.setup();
    const router = renderAt(PRACTICE);
    await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Start practice' }));
    await user.click(screen.getByRole('button', { name: 'Copy your Stackd link' }));
    await user.click(screen.getByRole('button', { name: 'Submit a post for Stackd' }));
    await user.type(await screen.findByRole('textbox', { name: 'Link to your post' }), 'https://www.tiktok.com/@mayaspeaks/video/1');
    await user.click(await submitReady());
    await user.click(within(await screen.findByRole('dialog', { name: 'That’s the whole job' })).getByRole('button', { name: 'Go to my homepage' }));
    await waitFor(() => expect(router.state.location.pathname).toBe(SAMPLE));

    // Again, from the corner link: the sample's own three posts, not four.
    await user.click(await screen.findByRole('button', { name: 'Practice run' }));
    await waitFor(() => expect(router.state.location.pathname).toBe(PRACTICE));
    await user.click(within(await screen.findByRole('dialog', { name: 'A quick practice run' })).getByRole('button', { name: 'Start practice' }));
    expect(document.querySelector('.ci-ccard__live')?.textContent).toBe('Live · 3 posts');
    expect(window.sessionStorage.getItem('proovd:creator-invite:practice:posts')).toBeNull();
  });
});
