/**
 * The Creator's practice run (2026-11-16), for a signed-in account: offered on
 * their own homepage, walked on sample campaigns at
 * `/creator-invitation/practice/home`, and back to their own on skip or finish.
 * The real route table in a memory router, with `fetch` stubbed at the network
 * boundary, so anything sent to the account would show up here.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { appRoutes } from '../../routes.js';
import type { AccountMatches, AccountPitch } from '../creator/api.js';
import { endPractice, practiceSeen, practiceState, practiceStatus } from '../tour/tour.js';
import { forgetAccount } from './invite.js';
import { takeHeldDecisions, takeHeldPosts } from './pitches.js';

/** Submit, once the link typed in has been read: until then it is grey and waits (2026-12-02). */
const submitReady = (scope: Pick<typeof screen, 'getByRole'> = screen) => waitFor(() => {
  const button = scope.getByRole('button', { name: 'Submit post' }) as HTMLButtonElement;
  expect(button.disabled).toBe(false);
  return button;
});

/** The account's one real campaign: accepted on both sides, with the link Proovd made for it. */
const pitch = (over: Partial<AccountPitch> = {}): AccountPitch => ({
  id: 'assoc-1', campaignId: 'c-1', product: 'Benchkit', founder: 'Ada', founderPhoto: null,
  tagline: 'A bench that never wobbles.', problem: 'Workbenches wobble on uneven floors.', solution: 'Benchkit levels itself with four bolts.',
  story: null, competition: null, commission: 30, shots: [], logo: null, colors: [], tones: [], socials: {},
  decision: 'accept', founderDecision: 'accept', state: 'matched', link: { url: 'https://proovd.co/c/wren-benchkit', active: false }, running: null, posts: [], ...over,
});
const signedIn = (...pitches: AccountPitch[]): AccountMatches => ({
  profile: { firstName: 'Wren', handle: '@solderandsawdust', platform: 'youtube', audience: '48000', bio: 'Weekly bench-build videos.', email: 'wren@example.com', photo: null },
  pitches,
});

let account: AccountMatches | null = null;
let requests: Array<{ url: string; method: string }> = [];
const respond = (status: number, body: unknown) => ({ ok: status >= 200 && status < 300, status, json: async () => body }) as Response;

beforeEach(() => {
  account = signedIn(pitch());
  requests = [];
  vi.stubGlobal('fetch', async (input: string, init?: RequestInit) => {
    const url = String(input);
    requests.push({ url, method: init?.method ?? 'GET' });
    if (url === '/api/account/me') return account ? respond(200, { account: { role: 'affiliate', email: account.profile.email, name: 'Wren Castillo' } }) : respond(401, {});
    if (url === '/api/creator/matches') return account ? respond(200, account) : respond(401, { error: 'unauthenticated' });
    return respond(404, { error: 'not_found' });
  });
});
afterEach(() => {
  vi.unstubAllGlobals();
  forgetAccount();
  endPractice();
  takeHeldDecisions();
  takeHeldPosts();
  window.sessionStorage.clear();
  window.localStorage.clear();
});

const renderAt = (path: string) => {
  const router = createMemoryRouter(appRoutes, { initialEntries: [path] });
  render(<RouterProvider router={router} />);
  return router;
};
const bar = () => screen.getByRole('region', { name: 'Practice run' });
const PRACTICE = '/creator-invitation/practice/home/management';
const OWN = '/creator-invitation/me/home';

describe('the Creator’s practice run', () => {
  it('is offered once on their own homepage, then kept as a small link', async () => {
    const user = userEvent.setup();
    renderAt(OWN);
    const offer = await screen.findByRole('region', { name: 'Practice run' });
    expect(offer.textContent).toContain('one-minute practice run on sample data');
    await user.click(within(offer).getByRole('button', { name: 'Not now' }));
    expect(screen.queryByText('New here?')).toBeNull();
    expect(screen.getByRole('button', { name: 'Practice run' })).toBeTruthy();
    expect(practiceSeen('creator', 'me')).toBe(true);
    // Turning it down starts nothing.
    expect(practiceState().plan).toBeNull();
    // Its cross takes the tab off for good, as the Founder's demo tab's does (2026-11-29).
    await user.click(screen.getByRole('button', { name: 'Remove the practice run' }));
    expect(screen.queryByRole('button', { name: 'Practice run' })).toBeNull();
    expect(practiceStatus('creator', 'me')).toBe('removed');
  });

  it('walks the one task on sample campaigns under their own name, sends nothing to their account, and comes back to their own', async () => {
    const user = userEvent.setup();
    const router = renderAt(OWN);
    expect(await screen.findByRole('heading', { level: 2, name: 'Benchkit' })).toBeTruthy();
    await user.click(within(screen.getByRole('region', { name: 'Practice run' })).getByRole('button', { name: 'Start' }));
    await waitFor(() => expect(router.state.location.pathname).toBe(PRACTICE));

    const intro = await screen.findByRole('dialog', { name: 'A quick practice run' });
    expect(intro.textContent).toContain('Nothing you press is real.');
    await user.click(within(intro).getByRole('button', { name: 'Start practice' }));

    // The sample's campaigns, not theirs, with their own handle in the links.
    expect(screen.getAllByRole('heading', { level: 2 }).map(heading => heading.textContent)).toEqual(['Stackd', 'Notely']);
    expect(Array.from(document.querySelectorAll('.ci-ccard__link-url'), link => link.textContent)).toEqual([
      'proovd.co/stackd/solderandsawdust',
      'proovd.co/notely/solderandsawdust',
    ]);
    expect(bar().textContent).toContain('Share your link and hand in your first post');
    expect(within(bar()).getByRole('list', { name: 'Step 1 of 2' })).toBeTruthy();

    await user.click(screen.getByRole('button', { name: 'Copy your Stackd link' }));
    expect(within(bar()).getByRole('list', { name: 'Step 2 of 2' })).toBeTruthy();

    await user.click(screen.getByRole('button', { name: 'Submit a post for Stackd' }));
    const field = await screen.findByRole('textbox', { name: 'Link to your post' });
    // The form says when its link can be handed in, which is when the hint moves to Submit.
    expect(field.closest('form')?.hasAttribute('data-ready')).toBe(false);
    await user.type(field, 'https://www.tiktok.com/@solderandsawdust/video/1');
    expect(field.closest('form')?.hasAttribute('data-ready')).toBe(true);
    await user.click(await submitReady());

    // The page says the post is in before the closing card covers it.
    expect(screen.getByText(/Your TikTok post is in/)).toBeTruthy();
    expect(within(bar()).getByRole('list', { name: 'All 2 steps done' })).toBeTruthy();
    const outro = await screen.findByRole('dialog', { name: 'That’s the whole job' });

    // What was pressed is kept in this tab, under the practice run's own address...
    expect(JSON.parse(window.sessionStorage.getItem('proovd:creator-invite:practice:posts')!).stackd).toHaveLength(1);
    expect(takeHeldPosts()).toEqual({});
    // ...and nothing at all was sent to the account.
    expect(requests.filter(request => request.method !== 'GET')).toEqual([]);

    await user.click(within(outro).getByRole('button', { name: 'Go to my homepage' }));
    await waitFor(() => expect(router.state.location.pathname).toBe(OWN));
    expect(await screen.findByRole('heading', { level: 2, name: 'Benchkit' })).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'Stackd' })).toBeNull();
    expect(practiceState().plan).toBeNull();
    // Seen now: the corner link, not the offer.
    expect(screen.queryByText('New here?')).toBeNull();
    expect(screen.getByRole('button', { name: 'Practice run' })).toBeTruthy();
  });

  it('opened cold, practises as whoever is signed in, and skips to their own homepage at any point', async () => {
    const user = userEvent.setup();
    const router = renderAt(PRACTICE);
    const intro = await screen.findByRole('dialog', { name: 'A quick practice run' });
    // Their own name at the top of the sample homepage.
    expect(document.querySelector('.ci-ccard__link-url')?.textContent).toBe('proovd.co/stackd/solderandsawdust');
    await user.click(within(intro).getByRole('button', { name: 'Start practice' }));
    await user.click(screen.getByRole('button', { name: 'Copy your Notely link' }));
    await user.click(within(bar()).getByRole('button', { name: 'Skip to my homepage' }));
    await waitFor(() => expect(router.state.location.pathname).toBe(OWN));
    expect(await screen.findByRole('heading', { level: 2, name: 'Benchkit' })).toBeTruthy();
    expect(practiceState().plan).toBeNull();
    expect(practiceSeen('creator', 'me')).toBe(true);
  });

  it('carries on from where it was after a reload of its tab', async () => {
    const user = userEvent.setup();
    renderAt(PRACTICE);
    await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Start practice' }));
    await user.click(screen.getByRole('button', { name: 'Copy your Stackd link' }));
    cleanup();

    renderAt(PRACTICE);
    expect(within(await screen.findByRole('region', { name: 'Practice run' })).getByRole('list', { name: 'Step 2 of 2' })).toBeTruthy();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('says where the task is when they wander to another page of the homepage', async () => {
    const user = userEvent.setup();
    renderAt('/creator-invitation/practice/home/pitches');
    await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Start practice' }));
    // The sample's pitches are there to look at; the bar points back to the task.
    expect(await screen.findByRole('heading', { level: 1, name: 'Pitches' })).toBeTruthy();
    await waitFor(() => expect(bar().textContent).toContain('Open the menu and choose Management to carry on.'));
  });

  it('has no screens from before the account: those addresses open the run itself', async () => {
    const router = renderAt('/creator-invitation/practice/email');
    await waitFor(() => expect(router.state.location.pathname).toBe(PRACTICE));
    expect(await screen.findByRole('dialog', { name: 'A quick practice run' })).toBeTruthy();
  });

  it('sends a signed-out visitor to sign in, and back to the run', async () => {
    account = null;
    const router = renderAt(PRACTICE);
    await waitFor(() => expect(router.state.location.pathname).toBe('/signin'));
    expect(router.state.location.search).toBe(`?next=${encodeURIComponent(PRACTICE)}`);
    expect(practiceState().plan).toBeNull();
  });

  it('notes nothing on their own homepage: copying a real link is not a step of anything', async () => {
    const user = userEvent.setup();
    renderAt(OWN);
    await user.click(await screen.findByRole('button', { name: 'Copy your Benchkit link' }));
    expect(practiceState()).toMatchObject({ plan: null, facts: {} });
    expect(window.sessionStorage.getItem('proovd:practice')).toBeNull();
  });
});
