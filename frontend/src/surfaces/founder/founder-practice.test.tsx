/**
 * The Founder's preview (2026-11-18): their own campaign as it could look two
 * weeks in. It opens on a moment in their shop's name, runs on the designed
 * homepage's sample campaign with their picture, name and creators in it, asks
 * for four things (who is selling, another to compare, the way through the page, then the page of what it
 * has raised), hands the page over to look round, and goes to their own homepage when they leave.
 * The designed homepage is the pitch build's, so the pitch build is on here.
 */
import type { ReactElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { endPractice, practiceState, practiceStatus } from '../tour/tour.js';
import { FOUNDER_DEMO } from '../tour/tours.js';
import { fetchBuild, fetchFounderDetails, fetchMatches, fetchWorkspace, type FounderMatch } from './api.js';
import { FounderHome, FounderHomePractice } from './FounderHome.js';

vi.mock('../founder-flow/referenceWalkthrough.js', async original => ({ ...(await original<Record<string, unknown>>()), PITCH_DEMO: true }));
vi.mock('./api.js', async original => ({
  ...(await original<Record<string, unknown>>()),
  fetchWorkspace: vi.fn(),
  fetchFounderDetails: vi.fn(),
  fetchMatches: vi.fn(),
  fetchBuild: vi.fn(),
}));

beforeEach(() => {
  // Somebody Proovd knows nothing of yet: every answer fails, and the preview falls back to the sample.
  vi.mocked(fetchWorkspace).mockRejectedValue(new Error('offline'));
  vi.mocked(fetchFounderDetails).mockRejectedValue(new Error('offline'));
  vi.mocked(fetchMatches).mockRejectedValue(new Error('offline'));
  vi.mocked(fetchBuild).mockRejectedValue(new Error('offline'));
});

afterEach(() => {
  endPractice();
  window.sessionStorage.clear();
  window.localStorage.clear();
});

const OWN = 'The Founder’s own homepage';
const OPENING = 'Your campaign, two weeks from now';

function renderAt(path: string, own: ReactElement = <h1>{OWN}</h1>) {
  const router = createMemoryRouter([
    { path: 'campaigns/:campaignId/home/practice', element: <FounderHomePractice /> },
    { path: 'campaigns/:campaignId/home', element: own },
  ], { initialEntries: [path] });
  render(<RouterProvider router={router} />);
  return router;
}

/** A moment is moved on with a click, as with Enter or Space. */
const past = async (label: string) => fireEvent.click(await screen.findByRole('region', { name: label }));
/** Opens the preview and goes past its opening moment, onto the homepage. */
async function start(path = '/campaigns/c-1/home/practice') {
  const router = renderAt(path);
  await past(OPENING);
  return router;
}

const bar = () => screen.findByRole('region', { name: 'Demo' });
const said = async () => within(await bar()).getByRole('status').textContent;
const step = async (label: string) => expect(within(await bar()).getByRole('list', { name: label })).toBeTruthy();
const openPage = (name: string) => {
  fireEvent.click(screen.getByRole('button', { name: 'Open menu' }));
  fireEvent.click(within(screen.getByRole('dialog', { name: 'Menu' })).getByRole('button', { name }));
};
/** Goes through every screen of the page by the tab's menu, one after the other: the sections step is done only then. */
const throughSections = async () => {
  for (const next of ['Quick Facts', 'Live Posts', 'Creator Leaderboard', 'Creator Management']) {
    // Still the third step, however many of them have been seen, until the last.
    await step('Step 3 of 4');
    // The tab itself: its name is the screen showing, which the list's own link to the leaderboard shares.
    fireEvent.keyDown(document.querySelector('[data-filter="dock"]')!, { key: 'Enter' });
    fireEvent.click(screen.getByRole('menuitemradio', { name: next }));
  }
};

const match = (handle: string, state: FounderMatch['state'] = 'matched'): FounderMatch => ({
  associationId: handle, handle, photo: null, platform: 'tiktok', audience: null, niche: null, bio: null, percent: 30, decision: 'yes' as FounderMatch['decision'], affiliateDecision: null, state,
});

describe('the Founder’s preview', () => {
  it('opens on a moment that says what it is, then the homepage with who is selling to find', async () => {
    renderAt('/campaigns/c-1/home/practice');
    const opening = await screen.findByRole('region', { name: OPENING });
    // It is the demo "loading": the sticker's count, and beside it what the demo is and whose two weeks it shows.
    expect(within(opening).getByRole('progressbar', { name: 'Loading demo' })).toBeTruthy();
    expect(opening.textContent).toContain('Loading Demo');
    expect(opening.textContent).toContain('This demo shows how your campaign could look in two weeks and helps you get comfortable using Proovd.');
    // Nothing runs behind it: the homepage and its run start once it has gone.
    expect(practiceState().plan).toBeNull();
    expect(screen.queryByRole('region', { name: 'Demo' })).toBeNull();

    fireEvent.click(opening);
    expect((await bar()).textContent).toContain('Example numbers');
    expect((await bar()).textContent).toContain('See who’s selling for you');
    expect(screen.queryByRole('region', { name: OPENING })).toBeNull();
    // It opens on what a Founder asks first: sales, and the creators behind them.
    expect(screen.getByRole('img', { name: /total/ }).getAttribute('aria-label')).toMatch(/^Weekly Sales: /);
    await step('Step 1 of 4');
    expect(await said()).toBe('Pick a creator to see what they’ve sold.');
    expect(document.querySelectorAll('.home__list--creators .home-creator').length).toBeGreaterThanOrEqual(2);
  });

  it('plays its opening by itself, and Enter moves it on as a click does', async () => {
    renderAt('/campaigns/c-1/home/practice');
    fireEvent.keyDown(await screen.findByRole('region', { name: OPENING }), { key: 'Enter' });
    await step('Step 1 of 4');
    cleanup();
    endPractice();

    // Left alone, its seven seconds of loading pass and it goes.
    renderAt('/campaigns/c-1/home/practice');
    await screen.findByRole('region', { name: OPENING });
    await waitFor(() => expect(screen.queryByRole('region', { name: 'Demo' })).not.toBeNull(), { timeout: 9500 });
  }, 17000);

  it('is the Founder’s own: their shop, their picture and their creators, in the opening and on the page', async () => {
    vi.mocked(fetchWorkspace).mockResolvedValue({ workspace: { businessName: 'Lumen' } } as never);
    vi.mocked(fetchFounderDetails).mockResolvedValue({ details: { name: 'Aya Noor', avatar: 'preset:03' } } as never);
    vi.mocked(fetchMatches).mockResolvedValue({ matches: [match('@maya'), match('@left', 'ended'), match('@jonas', 'waiting')] });
    const router = renderAt('/campaigns/c-1/home/practice');

    const opening = await screen.findByRole('region', { name: OPENING });
    // Their company's name in the sentence.
    expect(opening.textContent).toContain('This demo shows how Lumen could look in two weeks and helps you get comfortable using Proovd.');
    fireEvent.click(opening);

    // The page is theirs: the shop's name, and their creators still at work in place of the sample's.
    expect(await screen.findByText('Lumen’s Shop')).toBeTruthy();
    expect(await said()).toBe('These are your creators. Pick one to see what they’ve sold.');
    expect(Array.from(document.querySelectorAll('.home__list--creators .home-creator'), creator => creator.getAttribute('aria-label'))).toEqual(['@maya', '@jonas']);

    fireEvent.click(screen.getByRole('button', { name: '@maya' }));
    await step('Step 2 of 4');
    expect(await said()).toBe('Now add another to compare them.');
    // The chart names their slice as the list names them.
    expect(within(screen.getByRole('list', { name: 'Selected creators' })).getByText('@maya')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '@jonas' }));
    // Third, the way through the page: the tab that names the screen they are on. Its menu open, the ring is on the
    // next screen not yet seen; the step goes on until they have been through them all, by the menu or by scrolling.
    await step('Step 3 of 4');
    expect(await said()).toBe('This takes you through the page. Or just scroll.');
    await throughSections();
    await step('Step 4 of 4');
    expect(await said()).toBe('After you’re done with this page, open the main menu to see what you’ve raised.');

    // The third press takes them to the money, where their name is too.
    openPage('Money Raised');
    expect(within(await bar()).getByRole('list', { name: 'All 4 steps done' })).toBeTruthy();
    expect(await screen.findByText('Aya')).toBeTruthy();

    // Leaving goes straight to their own homepage.
    await waitFor(async () => expect((await bar()).textContent).toContain('Now look around.'), { timeout: 3000 });
    fireEvent.click(within(await bar()).getByRole('button', { name: 'Go to my dashboard' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/campaigns/c-1/home'));
  }, 15000);

  it('asks for four things, the last the money page, hands the page over, and leaves for the Founder’s own homepage', async () => {
    const router = await start();
    await step('Step 1 of 4');
    fireEvent.click(screen.getByRole('button', { name: '@Alan' }));
    // What the bar says they are doing: who is selling, for the first two steps.
    expect((await bar()).querySelector('.tour-bar__line')?.textContent).toBe('See who’s selling for you');
    await step('Step 2 of 4');
    expect(await said()).toBe('Now add another to compare them.');
    fireEvent.click(screen.getByRole('button', { name: '@Chen' }));

    // Third, the way through the page: the tab that names the screen they are on. Its menu open, the ring is on the
    // next screen not yet seen; the step goes on until they have been through them all, by the menu or by scrolling.
    await step('Step 3 of 4');
    expect(await said()).toBe('This takes you through the page. Or just scroll.');
    // The bar's line changes with the task: for this part, how to get through the page.
    expect((await bar()).querySelector('.tour-bar__line')?.textContent).toBe('Click through or scroll through the page');
    await throughSections();
    // Last: the page of what that selling has raised, through the side menu. Its words change once the menu is open.
    await step('Step 4 of 4');
    expect(await said()).toBe('After you’re done with this page, open the main menu to see what you’ve raised.');
    expect((await bar()).querySelector('.tour-bar__line')?.textContent).toBe('See what you’ve raised');
    fireEvent.click(screen.getByRole('button', { name: 'Open menu' }));
    // The open menu is modal, so the bar is out of the accessibility tree while it is up: its words are read from the page.
    await waitFor(() => expect(document.querySelector('.tour [role="status"]')?.textContent).toBe('Choose Money Raised.'));
    fireEvent.click(within(screen.getByRole('dialog', { name: 'Menu' })).getByRole('button', { name: 'Money Raised' }));
    expect(within(await bar()).getByRole('list', { name: 'All 4 steps done' })).toBeTruthy();
    expect(window.sessionStorage.getItem('proovd:founder-home:reference:page')).toBe('money');

    // Done with the asking: no card. After a beat that shows the last press, the bar says the page is theirs
    // and holds the way out.
    await waitFor(async () => expect((await bar()).textContent).toContain('Now look around.'), { timeout: 3000 });
    expect((await bar()).textContent).toContain('Make sure you scroll until the end!');
    // Its heading says it alone: no small words over it.
    expect((await bar()).querySelector('.tour-bar__words > b')).toBeNull();
    expect(practiceStatus('founder-demo', 'c-1')).toBe('done');
    // On Backers Feedback the bar, at the top of the page, says what that page is not; and its own words again
    // anywhere else.
    openPage('Backers Feedback');
    await waitFor(() => expect(document.querySelector('.tour-bar__title')?.textContent).toBe('This is a demo.'));
    expect(document.querySelector('.tour-bar__line')?.textContent).toBe('Yours will be more detailed and personal.');
    expect(document.querySelector('.tour-bar')?.className).toContain('is-here');
    openPage('Money Raised');
    await waitFor(() => expect(document.querySelector('.tour-bar__title')?.textContent).toBe('Now look around.'));
    expect(document.querySelector('.tour-bar__line')?.textContent).toBe('Make sure you scroll until the end!');
    expect(document.querySelector('.tour-bar')?.className).not.toContain('is-here');
    await new Promise(resolve => setTimeout(resolve, 1100));
    // Moving on (a scroll), once it has had its moment, sinks it back to the bar's own size, way out and all.
    const finished = (await bar()).querySelector('.tour-bar')!;
    expect(finished.className).not.toContain('is-compact');
    fireEvent.wheel(window);
    await waitFor(() => expect(finished.className).toContain('is-compact'));

    fireEvent.click(within(await bar()).getByRole('button', { name: 'Go to my dashboard' }));
    expect(practiceState().plan).toBeNull();
    await waitFor(() => expect(router.state.location.pathname).toBe('/campaigns/c-1/home'));
    expect(await screen.findByRole('heading', { name: OWN })).toBeTruthy();
    expect(practiceStatus('founder-demo', 'c-1')).toBe('done');
    // Everything pressed was kept under the sample campaign, never under the Founder's own.
    expect(Object.keys(window.sessionStorage).some(key => key.includes(':c-1:'))).toBe(false);
  }, 15000);

  it('shows backers’ answers that fit any product, with the Founder’s own name, affiliates and FAQ in them', async () => {
    vi.mocked(fetchWorkspace).mockResolvedValue({ workspace: { businessName: 'Lumen' } } as never);
    vi.mocked(fetchMatches).mockResolvedValue({ matches: [match('@maya'), match('@jonas', 'waiting')] });
    vi.mocked(fetchBuild).mockResolvedValue({ faqs: [{ id: 'f1', question: 'Does it work with Slack?', answer: 'Yes, from the first day.' }] } as never);
    await start();
    await step('Step 1 of 4');
    openPage('Backers Feedback');
    await screen.findByRole('region', { name: 'Sentiment overview' });
    const said = document.querySelector('.home--feedback')!.textContent!;

    // Said once, where the page opens, that none of this is anybody's answer yet.
    expect(screen.getAllByText('Example answers')).toHaveLength(1);
    // And at the top of the page, that this is a demo, and the real page more detailed and personal. The run is
    // not finished, so its bar is at the foot and the header says it.
    expect(document.querySelector('.home__head-note')?.textContent).toBe('This is a demo. Yours will be more detailed and personal.');
    expect(document.querySelector('.tour-bar')?.textContent).not.toContain('This is a demo.');
    // Nothing of the page's own example, which is a budgeting app's backers.
    expect(said).not.toContain('Stop chasing payments myself');
    expect(said).not.toMatch(/subscription|spreadsheet|bank/i);
    // What it says instead names no kind of software, and is about the product itself: what it does for them,
    // what they want it to do, what they ask of it. Things a Founder could build or change.
    expect(said).toContain('It does a job I do by hand today');
    expect(said).toContain('A workaround I made myself');
    expect(said).toContain('“Make it work with the tools I already use every day.”');
    expect(said).toContain('“Can I bring in the data I already have?”');
    expect(said).toContain('Import from what I use now');
    // It is software: nothing is shipped or ordered. And nothing is beside the product: no dates, prices or refunds.
    expect(said).not.toMatch(/\bship|\border\b|deliver|warranty|gift/i);
    expect(said).not.toMatch(/refund|launch|price|discount|update/i);
    // And where Proovd knows something of them, it is theirs: their company by name, an affiliate as who a backer
    // came through and as a reason to back, and their own FAQ as a question asked and already answered.
    expect(said).toContain('Reasons To Back Lumen');
    expect(said).toContain('LUMEN’S BACKERS ARE ASKING...');
    expect(said).toContain('via @maya');
    expect(said).toContain('@maya showed it working');
    expect(said).toContain('“Does it work with Slack?”');
    expect(said).toContain('Yes, from the first day.');
    expect(said).toContain('In the FAQ');
  }, 15000);

  it('keeps the reference campaign’s own example on its own preview: Data link’s backers, as they stand', async () => {
    await start('/campaigns/reference/home/practice');
    await step('Step 1 of 4');
    openPage('Backers Feedback');
    await screen.findByRole('region', { name: 'Sentiment overview' });
    const said = document.querySelector('.home--feedback')!.textContent!;
    expect(said).toContain('Stop chasing payments myself');
    expect(screen.queryByText('Example answers')).toBeNull();
  }, 15000);

  it('skips straight to the Founder’s own homepage at any point', async () => {
    const router = await start();
    await step('Step 1 of 4');
    fireEvent.click(within(await bar()).getByRole('button', { name: 'Skip to my dashboard' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/campaigns/c-1/home'));
    expect(practiceState().plan).toBeNull();
    expect(practiceStatus('founder-demo', 'c-1')).toBe('skipped');
  });

  it('starts from the top each time its address opens', async () => {
    await start();
    await step('Step 1 of 4');
    fireEvent.click(screen.getByRole('button', { name: '@Alan' }));
    expect(practiceState()).toMatchObject({ plan: 'founder-demo', phase: 'steps', step: 1 });
    cleanup();

    await start();
    await step('Step 1 of 4');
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
    // The sample campaign's own name on the opening.
    const opening = await screen.findByRole('region', { name: OPENING });
    expect(opening.textContent).toContain('This demo shows how Data link could look in two weeks and helps you get comfortable using Proovd.');
    fireEvent.click(opening);
    await step('Step 1 of 4');
    cleanup();

    window.localStorage.setItem('proovd:practice:seen:founder-demo:reference', 'done');
    renderAt('/campaigns/reference/home', <FounderHome />);
    await new Promise(resolve => setTimeout(resolve, 300));
    expect(screen.queryByRole('region', { name: 'Demo' })).toBeNull();
  });
});
