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
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { endPractice, practiceState, practiceStatus } from '../tour/tour.js';
import { FOUNDER_DEMO } from '../tour/tours.js';
import { fetchBuild, fetchFounderDetails, fetchMatches, fetchPageContent, fetchWorkspace, type FounderMatch } from './api.js';
import { FounderHome, FounderHomePractice, previewKit, recapOf } from './FounderHome.js';
import { FOUNDER_KIT } from './home-kit.js';

vi.mock('../founder-flow/referenceWalkthrough.js', async original => ({ ...(await original<Record<string, unknown>>()), PITCH_DEMO: true }));
vi.mock('./api.js', async original => ({
  ...(await original<Record<string, unknown>>()),
  fetchWorkspace: vi.fn(),
  fetchFounderDetails: vi.fn(),
  fetchMatches: vi.fn(),
  fetchBuild: vi.fn(),
  fetchPageContent: vi.fn(),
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

/** The recap's own way past. */
const skipRecap = () => fireEvent.click(screen.getByRole('button', { name: 'Skip Recap' }));
/**
 * A moment's loading is moved on with Enter, Space or Escape, never a click (2026-12-01, the owner: "when you click on
 * the loading screen it skips that shouldn't happen"); that lands on its recap, which is then skipped.
 */
const onPast = (opening: HTMLElement) => fireEvent.keyDown(opening, { key: 'Enter' });
const past = async (label: string) => {
  onPast(await screen.findByRole('region', { name: label }));
  skipRecap();
};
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
/** The third step: the list's menu, then Active posts in it. */
const throughViews = async () => {
  await step('Step 3 of 7');
  expect(await said()).toBe('Open this to see your posts or your channels.');
  fireEvent.keyDown(document.querySelector('[data-filter="posts"]')!, { key: 'Enter' });
  fireEvent.click(screen.getByRole('menuitemradio', { name: 'Active posts' }));
};
/** The fourth: the chart's two menus, Sales to Views and then This week to Today. */
const throughChart = async () => {
  await step('Step 4 of 7');
  expect(await said()).toBe('Switch this to Views.');
  fireEvent.keyDown(document.querySelector('[data-filter="metric"]')!, { key: 'Enter' });
  fireEvent.click(screen.getByRole('menuitemradio', { name: 'Views' }));
  await step('Step 4 of 7');
  expect(await said()).toBe('Now switch this to Today.');
  fireEvent.keyDown(document.querySelector('[data-filter="range"]')!, { key: 'Enter' });
  fireEvent.click(screen.getByRole('menuitemradio', { name: 'Today' }));
};
/**
 * Goes through every screen of the page by the tab's menu, one after the other: the sections step is done with the
 * first, and the scroll step after it only with the last.
 */
const throughSections = async () => {
  for (const [index, next] of ['Quick Facts', 'Live Posts', 'Creator Leaderboard', 'Creator Management'].entries()) {
    // The fourth step until one screen has been opened; then the fifth, until the last.
    await step(index === 0 ? 'Step 5 of 7' : 'Step 6 of 7');
    // The tab itself: its name is the screen showing, which the list's own link to the leaderboard shares.
    fireEvent.keyDown(document.querySelector('[data-filter="dock"]')!, { key: 'Enter' });
    fireEvent.click(screen.getByRole('menuitemradio', { name: next }));
  }
};

/** Who Reach's list shows, by name, in its order. */
const listed = () => Array.from(document.querySelectorAll('.home__list--creators .home-creator'), creator => creator.getAttribute('aria-label'));
const board = () => screen.getByRole('region', { name: 'Creator leaderboard' });
const boardRows = () => [...board().querySelectorAll('.home-board__row')];
const boardHandles = () => boardRows().map(row => row.querySelector('.home-board__name')?.textContent);
const podium = () => within(screen.getByRole('list', { name: 'Top sellers' })).getAllByRole('listitem').map(place => place.getAttribute('aria-label'));
const manage = () => screen.getByRole('region', { name: 'Creator management' });
const manageCards = () => within(screen.getByRole('list', { name: 'Creators' })).getAllByRole('button');
const manageHandles = () => manageCards().map(card => card.querySelector('.home-manage__card-handle')?.textContent);
const facts = () => screen.getByRole('region', { name: 'Quick facts' });
/** Who Live Posts can be narrowed to, as its menu lists them; the menu is closed again on the row it was on. */
const liveCreators = () => {
  fireEvent.keyDown(screen.getByRole('button', { name: 'Creator' }), { key: 'Enter' });
  const rows = screen.getAllByRole('menuitemradio').map(item => item.textContent);
  fireEvent.click(screen.getByRole('menuitemradio', { name: 'All creators' }));
  return rows;
};
const PHOTO = 'data:image/png;base64,AAAA';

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
    expect(opening.getAttribute('data-phase')).toBe('load');

    // A click or a tap on the loading moves nothing on (2026-12-01, the owner: "when you click on the loading screen it
    // skips that shouldn't happen").
    fireEvent.click(opening);
    expect(opening.getAttribute('data-phase')).toBe('load');
    // Enter moves the loading on, to its recap: what happened "while you were gone", the day's three figures, and
    // who did best: who tops the sample's leaderboard.
    onPast(opening);
    expect(opening.getAttribute('data-phase')).toBe('recap');
    expect(within(opening).getByRole('heading', { name: 'While you were gone...' })).toBeTruthy();
    for (const said of ['Clicks Wed 23', '270K', 'Revenue Wed 23', '$2400', 'Views Wed 23', '650K']) expect(opening.textContent).toContain(said);
    expect(within(opening).getByRole('heading', { name: 'Best Performing Affiliate' })).toBeTruthy();
    for (const said of ['@that-boy-charles', 'Youtuber', '280K views', '60K Clicks', '$560 in revenue']) expect(opening.textContent).toContain(said);
    // Still nothing behind it, and a click that is not on its way past moves nothing on.
    fireEvent.click(opening);
    expect(practiceState().plan).toBeNull();
    expect(screen.queryByRole('region', { name: 'Demo' })).toBeNull();

    skipRecap();
    expect((await bar()).textContent).toContain('Example numbers');
    expect((await bar()).textContent).toContain('See who’s selling for you');
    expect(screen.queryByRole('region', { name: OPENING })).toBeNull();
    // It opens on what a Founder asks first: sales, and the creators behind them.
    expect(screen.getByRole('img', { name: /total/ }).getAttribute('aria-label')).toMatch(/^Weekly Sales: /);
    await step('Step 1 of 7');
    expect(await said()).toBe('Pick a creator to see what they’ve sold.');
    expect(document.querySelectorAll('.home__list--creators .home-creator').length).toBeGreaterThanOrEqual(2);
  });

  it('plays its opening by itself, and Enter moves its loading on as a click does', async () => {
    renderAt('/campaigns/c-1/home/practice');
    const opening = await screen.findByRole('region', { name: OPENING });
    fireEvent.keyDown(opening, { key: 'Enter' });
    // Onto the recap, where Enter is its own button's to answer, and Escape leaves from anywhere.
    expect(opening.getAttribute('data-phase')).toBe('recap');
    fireEvent.keyDown(opening, { key: 'Enter' });
    expect(screen.queryByRole('region', { name: 'Demo' })).toBeNull();
    fireEvent.keyDown(opening, { key: 'Escape' });
    await step('Step 1 of 7');
    cleanup();
    endPractice();

    // Left alone, its seven seconds of loading pass, the recap's three parts stand in turn, and it goes.
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      renderAt('/campaigns/c-1/home/practice');
      const alone = await screen.findByRole('region', { name: OPENING });
      await act(() => vi.advanceTimersByTimeAsync(6500));
      expect(alone.getAttribute('data-phase')).toBe('load');
      await act(() => vi.advanceTimersByTimeAsync(600));
      expect(alone.getAttribute('data-phase')).toBe('recap');
      expect(alone.getAttribute('data-beat')).toBe('a');
      await act(() => vi.advanceTimersByTimeAsync(1700));
      expect(alone.getAttribute('data-beat')).toBe('b');
      await act(() => vi.advanceTimersByTimeAsync(2600));
      expect(alone.getAttribute('data-beat')).toBe('c');
      expect(screen.queryByRole('region', { name: 'Demo' })).toBeNull();
      await act(() => vi.advanceTimersByTimeAsync(3100));
      await waitFor(() => expect(screen.queryByRole('region', { name: 'Demo' })).not.toBeNull());
    } finally {
      vi.useRealTimers();
    }
  }, 17000);

  it('names a sample affiliate as the recap’s best, never one of the Founder’s own', async () => {
    // Who tops the sample's leaderboard, with the day's figures and what they brought in as drawn.
    expect(recapOf()).toMatchObject({
      day: 'Wed 23',
      clicks: { label: 'Clicks', value: 270, suffix: 'K' },
      revenue: { label: 'Revenue', prefix: '$', value: 2400 },
      views: { label: 'Views', value: 650, suffix: 'K' },
      best: { handle: '@that-boy-charles', role: 'Youtuber', photo: '/assets/founder-home/creator-night.webp', views: '280K views', clicks: '60K Clicks', revenue: '$560 in revenue' },
    });

    // A Founder with affiliates of their own still sees the sample's there: made-up views, clicks and money are
    // not put beside a real person's name and face.
    vi.mocked(fetchWorkspace).mockResolvedValue({ workspace: { businessName: 'Lumen' } } as never);
    vi.mocked(fetchMatches).mockResolvedValue({ matches: [{ ...match('@maya'), photo: 'data:image/png;base64,AAAA' }, match('@jonas')] });
    renderAt('/campaigns/c-1/home/practice');
    const opening = await screen.findByRole('region', { name: OPENING });
    onPast(opening);
    expect(opening.getAttribute('data-phase')).toBe('recap');
    expect(opening.textContent).toContain('@that-boy-charles');
    expect(opening.textContent).not.toContain('@maya');
    expect(opening.querySelector('img[src="data:image/png;base64,AAAA"]')).toBeNull();
  });

  it('is the Founder’s own: their shop, their picture and their creators, in the opening and on the page', async () => {
    vi.mocked(fetchWorkspace).mockResolvedValue({ workspace: { businessName: 'Lumen' } } as never);
    vi.mocked(fetchFounderDetails).mockResolvedValue({ details: { name: 'Aya Noor', avatar: 'preset:03' } } as never);
    vi.mocked(fetchMatches).mockResolvedValue({ matches: [match('@maya'), match('@left', 'ended'), match('@jonas', 'waiting')] });
    const router = renderAt('/campaigns/c-1/home/practice');

    const opening = await screen.findByRole('region', { name: OPENING });
    // Their company's name in the sentence.
    expect(opening.textContent).toContain('This demo shows how Lumen could look in two weeks and helps you get comfortable using Proovd.');
    onPast(opening);
    // The recap's best performer is the sample's, never one of theirs (the user, 2026-11-20).
    expect(opening.textContent).toContain('@that-boy-charles');
    expect(opening.textContent).not.toContain('@maya');
    skipRecap();

    // The page is theirs: the shop's name, and their creators still at work in place of the sample's.
    expect(await screen.findByText('Lumen’s Shop')).toBeTruthy();
    expect(await said()).toBe('These are your creators. Pick one to see what they’ve sold.');
    // Theirs first, and the sample's own in the places they have nobody for, so the list is as full as it is drawn.
    expect(listed()).toEqual(['@maya', '@jonas', 'Creator 3', '@Marc', 'Financial Audit', 'Creator 6']);

    fireEvent.click(screen.getByRole('button', { name: '@maya' }));
    await step('Step 2 of 7');
    expect(await said()).toBe('Now add another to compare them.');
    // The chart names their slice as the list names them.
    expect(within(screen.getByRole('list', { name: 'Selected creators' })).getByText('@maya')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '@jonas' }));
    // Third, the way through the page: the tab that names the screen they are on. Its menu open, the ring is on the
    // next screen not yet seen; the step goes on until they have been through them all, by the menu or by scrolling.
    await throughViews();
    await throughChart();
    await step('Step 5 of 7');
    expect(await said()).toBe('This takes you through the page. Or just scroll.');
    await throughSections();
    await step('Step 7 of 7');
    expect(await said()).toBe('After you’re done with this page, open the main menu to see what you’ve raised.');

    // The third press takes them to the money, where their name is too.
    openPage('Money Raised');
    expect(within(await bar()).getByRole('list', { name: 'All 7 steps done' })).toBeTruthy();
    expect(await screen.findByText('Aya')).toBeTruthy();

    // Leaving goes straight to their own homepage.
    await waitFor(async () => expect((await bar()).textContent).toContain('Now look around.'), { timeout: 3000 });
    fireEvent.click(within(await bar()).getByRole('button', { name: 'Go to my dashboard' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/campaigns/c-1/home'));
  }, 15000);

  it('puts the Founder’s own affiliates in the first places of every section, and the sample’s after them', async () => {
    vi.mocked(fetchWorkspace).mockResolvedValue({ workspace: { businessName: 'Lumen' } } as never);
    vi.mocked(fetchMatches).mockResolvedValue({ matches: [
      { ...match('@maya'), photo: PHOTO, platform: 'youtube' },
      { ...match('@jonas', 'waiting'), platform: 'podcast' },
      { ...match('@lin'), platform: 'instagram' },
    ] });
    await start();
    await step('Step 1 of 7');

    // Reach: theirs, then the sample's own. The two the first hint rings are both theirs, so it calls them that.
    expect(listed()).toEqual(['@maya', '@jonas', '@lin', '@Marc', 'Financial Audit', 'Creator 6']);
    expect(await said()).toBe('These are your creators. Pick one to see what they’ve sold.');

    // Quick Facts: the best seller is their first, by their own picture; the best post is their second’s.
    expect(facts().textContent).toContain('@maya');
    expect(facts().textContent).toContain('Go to @jonas’s Post');
    expect(facts().textContent).not.toMatch(/Chandler|Marks Post/);
    expect(facts().querySelector('.home-quick__photo--creator img')?.getAttribute('src')).toBe(PHOTO);
    // A post’s artwork stays the sample’s.
    expect(facts().querySelector('.home-quick__photo--post img')?.getAttribute('src')).toBe('/assets/founder-home/post-consulting.webp');

    // Live Posts: the posts that are one person’s are theirs, and they come first among who can be picked.
    expect(liveCreators()).toEqual(['All creators', '@maya', '@jonas', '@lin', '@Chen', 'NYIM Training', 'Financial Audit', '@Ksenia', 'NYU Finance Club']);

    // The leaderboard and its podium: the three best sellers are theirs, on the sample’s numbers, each by what
    // they are and their own picture (the plain one where Proovd has none).
    expect(podium()).toEqual(['1. @maya, 62 sold', '2. @jonas, 50 sold', '3. @lin, 32 sold']);
    expect(boardHandles()).toEqual(['@maya', '@jonas', '@lin', '@elanabudgets']);
    expect(boardRows().map(row => row.querySelector('.home-board__role')?.textContent)).toEqual(['Youtuber', 'Podcaster', 'Instagrammer', 'Podcast Host']);
    expect(boardRows().map(row => row.querySelector('.home-board__avatar img')?.getAttribute('src'))).toEqual([PHOTO, '/assets/avatar.webp', '/assets/avatar.webp', '/assets/founder-home/creator-hoops.webp']);
    for (const text of ['Sold 62', 'CTR 18%', 'Views 225K', 'Clicks 185']) expect(boardRows()[0]!.textContent).toContain(text);
    // The sample’s third is an illustration cut to fit its circle: their picture in its place is not cut that way.
    expect(boardRows()[2]!.querySelector('.home-board__avatar')?.className).not.toContain('is-art');
    expect(boardRows()[3]!.querySelector('.home-board__avatar')?.className).toContain('is-art');

    // Creator Management: the same people best seller first, each under their own handle.
    expect(manageHandles()).toEqual(['@maya', '@jonas', '@lin', '@elanabudgets', '@marcsmoneymoves', '@financialaudit', '@bubblebudget', '@numbers.nate']);
    expect(manage().textContent).toContain('Money @maya Made');
    expect(manage().textContent).toMatch(/@maya Has been promoting \S+ for 6 days now, they’re ranked 1st among all other creators\./);
    expect(manage().textContent).not.toContain('Charles');
    expect(manage().querySelector('.home-manage__platform')).not.toBeNull();
    // Their posts are their own, not the ones the design draws of the sample’s creator.
    fireEvent.click(within(manage()).getByRole('tab', { name: 'Posts' }));
    const posts = within(manage()).getByRole('list', { name: '@maya’s posts' });
    expect([...posts.querySelectorAll('img')].map(image => image.getAttribute('src'))).toEqual([PHOTO, PHOTO, PHOTO]);
    expect(within(posts).getAllByRole('article')[0]!.getAttribute('aria-label')).toBe('YouTube post 1');
    // Somewhere the design draws no mark for: what they are in words, and no mark.
    fireEvent.click(manageCards()[2]!);
    expect(manage().querySelector('.home-manage__role-text')?.textContent).toBe('Instagrammer');
    expect(manage().querySelector('.home-manage__platform')).toBeNull();
    expect(within(manage()).getByRole('list', { name: '@lin’s posts' })).toBeTruthy();

    // Reach’s posts: the ones that are one person’s are named as theirs, on the card and in the chart.
    fireEvent.keyDown(screen.getByRole('button', { name: 'Creators' }), { key: 'Enter' });
    fireEvent.click(screen.getByRole('menuitemradio', { name: 'Active posts' }));
    const active = document.querySelector('.home__posts')!.textContent!;
    for (const caption of ['View @maya’s Tiktok', 'View @jonas’s Tiktok', 'View @lin’s Message', 'View @Ksenia’s Thread', 'View NYU Finance Club’s Post']) expect(active).toContain(caption);
    fireEvent.click(screen.getByRole('button', { name: 'Wallet video' }));
    expect(within(screen.getByRole('list', { name: 'Selected posts' })).getByText('@maya’s Tiktok')).toBeTruthy();

    // Money Raised: their faces first, the sample’s after; and its links are about the same people.
    openPage('Money Raised');
    await waitFor(() => expect(document.querySelectorAll('.home-money__faces img')).toHaveLength(3));
    expect([...document.querySelectorAll('.home-money__faces img')].map(face => face.getAttribute('src'))).toEqual([PHOTO, '/assets/founder-home/creator-portrait.webp', '/assets/founder-home/creator-night.webp']);
    expect(document.querySelector('.home-raised__link--creator')?.getAttribute('aria-label')).toContain(': @maya. Open it in Reach');
    expect(document.querySelector('.home-raised__link--creator img')?.getAttribute('src')).toBe(PHOTO);
    expect(document.querySelector('.home-raised__link--post')?.getAttribute('aria-label')).toContain(': @jonas’s Post. Open it in Reach');
  }, 15000);

  it('gives a Founder’s one affiliate first place everywhere, beside the sample’s', async () => {
    vi.mocked(fetchMatches).mockResolvedValue({ matches: [match('@solo')] });
    await start();
    await step('Step 1 of 7');
    expect(listed()).toEqual(['@solo', '@Chen', 'Creator 3', '@Marc', 'Financial Audit', 'Creator 6']);
    // One of theirs beside one of the sample’s is not "your creators".
    expect(await said()).toBe('Pick a creator to see what they’ve sold.');
    expect(podium()).toEqual(['1. @solo, 62 sold', '2. @angela_yang, 50 sold', '3. @thefinanceblog, 32 sold']);
    expect(boardHandles()).toEqual(['@solo', '@angela_yang', '@thefinanceblog', '@elanabudgets']);
    expect(boardRows()[0]!.querySelector('.home-board__role')?.textContent).toBe('TikToker');
    expect(manageHandles().slice(0, 2)).toEqual(['@solo', '@angela_yang']);
    expect(manage().textContent).toContain('Money @solo Made');
    // The best seller is theirs; the best post is still the sample’s, which they have nobody for.
    expect(facts().textContent).toContain('@solo');
    expect(facts().textContent).toContain('Go to Marks Post');
    expect(liveCreators()).toEqual(['All creators', '@solo', '@Markovitch', '@Chen', '@Theanine', 'NYIM Training', 'Financial Audit', '@Ksenia', 'NYU Finance Club']);
    // With the sample’s beside them there is still somebody to compare them with.
    fireEvent.click(screen.getByRole('button', { name: '@solo' }));
    await step('Step 2 of 7');
    fireEvent.click(screen.getByRole('button', { name: '@Chen' }));
    await step('Step 3 of 7');
  }, 15000);

  it('leaves the sample as it stands for a Founder with no affiliates at work', async () => {
    vi.mocked(fetchWorkspace).mockResolvedValue({ workspace: { businessName: 'Lumen' } } as never);
    vi.mocked(fetchMatches).mockResolvedValue({ matches: [match('@left', 'ended')] });
    await start();
    await step('Step 1 of 7');
    expect(listed()).toEqual(['@Alan', '@Chen', 'Creator 3', '@Marc', 'Financial Audit', 'Creator 6']);
    expect(await said()).toBe('Pick a creator to see what they’ve sold.');
    expect(podium()).toEqual(['1. @that-boy-charles, 62 sold', '2. @angela_yang, 50 sold', '3. @thefinanceblog, 32 sold']);
    expect(boardHandles()).toEqual(['@that-boy-charles', '@angela_yang', '@thefinanceblog', '@elanabudgets']);
    expect(manageHandles()[0]).toBe('@that-boy-charles');
    expect(manage().textContent).toContain('Money Charles Made');
    expect(facts().textContent).toContain('@Chandler_Posts');
    expect(facts().textContent).toContain('Go to Marks Post');
    expect(liveCreators()).toEqual(['All creators', '@Markovitch', '@Alans', '@Chen', '@Theanine', 'NYIM Training', 'Financial Audit', '@Ksenia', 'NYU Finance Club']);
  }, 15000);

  it('takes no more of a Founder’s affiliates than the sample has places for', () => {
    const nobody = { firstName: null, company: null, avatar: null, faqs: [] };
    const many = Array.from({ length: 12 }, (_, index) => ({ handle: `@a${index + 1}`, photo: index < 2 ? `${PHOTO}${index}` : null, platform: 'tiktok' }));
    const kit = previewKit({ ...nobody, creators: many });
    // Eight on the leaderboard, six in Reach's list, three faces on the money: theirs as far as they go.
    expect(kit.own?.map(creator => creator.handle)).toEqual(['@a1', '@a2', '@a3', '@a4', '@a5', '@a6', '@a7', '@a8']);
    expect(kit.own?.[0]).toEqual({ handle: '@a1', image: `${PHOTO}0`, role: 'TikToker', where: 'TikTok', mark: 'tiktok', channel: 'social' });
    expect(kit.reach?.creators?.map(creator => creator.name)).toEqual(['@a1', '@a2', '@a3', '@a4', '@a5', '@a6']);
    expect(kit.money.creatorFaces).toEqual([`${PHOTO}0`, `${PHOTO}1`, '/assets/founder-home/creator-portrait.webp']);
    // Nobody of their own: the sample's, as it stands.
    const none = previewKit({ ...nobody, creators: [] });
    expect(none.own).toBeUndefined();
    expect(none.reach?.creators).toBeUndefined();
    expect(none.money.creatorFaces).toEqual(FOUNDER_KIT.money.creatorFaces);
  });

  it('asks for seven things, the last the money page, hands the page over, and leaves for the Founder’s own homepage', async () => {
    const router = await start();
    await step('Step 1 of 7');
    fireEvent.click(screen.getByRole('button', { name: '@Alan' }));
    // What the bar says they are doing: who is selling, for the first two steps.
    expect((await bar()).querySelector('.tour-bar__line')?.textContent).toBe('See who’s selling for you');
    await step('Step 2 of 7');
    expect(await said()).toBe('Now add another to compare them.');
    fireEvent.click(screen.getByRole('button', { name: '@Chen' }));

    // Third, the way through the page: the tab that names the screen they are on. Its menu open, the ring is on the
    // next screen not yet seen; the step goes on until they have been through them all, by the menu or by scrolling.
    await throughViews();
    await throughChart();
    await step('Step 5 of 7');
    expect(await said()).toBe('This takes you through the page. Or just scroll.');
    // The bar's line changes with the task: for this part, how to get through the page.
    expect((await bar()).querySelector('.tour-bar__line')?.textContent).toBe('Click through or scroll through the page');
    await throughSections();
    // Last: the page of what that selling has raised, through the side menu. Its words change once the menu is open.
    await step('Step 7 of 7');
    expect(await said()).toBe('After you’re done with this page, open the main menu to see what you’ve raised.');
    expect((await bar()).querySelector('.tour-bar__line')?.textContent).toBe('See what you’ve raised');
    fireEvent.click(screen.getByRole('button', { name: 'Open menu' }));
    // The open menu is modal, so the bar is out of the accessibility tree while it is up: its words are read from the page.
    await waitFor(() => expect(document.querySelector('.tour [role="status"]')?.textContent).toBe('Choose Money Raised.'));
    fireEvent.click(within(screen.getByRole('dialog', { name: 'Menu' })).getByRole('button', { name: 'Money Raised' }));
    expect(within(await bar()).getByRole('list', { name: 'All 7 steps done' })).toBeTruthy();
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
    await step('Step 1 of 7');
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
    await step('Step 1 of 7');
    openPage('Backers Feedback');
    await screen.findByRole('region', { name: 'Sentiment overview' });
    const said = document.querySelector('.home--feedback')!.textContent!;
    expect(said).toContain('Stop chasing payments myself');
    expect(screen.queryByText('Example answers')).toBeNull();
  }, 15000);

  it('skips straight to the Founder’s own homepage at any point', async () => {
    const router = await start();
    await step('Step 1 of 7');
    fireEvent.click(within(await bar()).getByRole('button', { name: 'Skip to my dashboard' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/campaigns/c-1/home'));
    expect(practiceState().plan).toBeNull();
    expect(practiceStatus('founder-demo', 'c-1')).toBe('skipped');
  });

  it('says how far down its bar reaches while it hangs from the top, so Manage Shop starts under it', async () => {
    const root = document.documentElement;
    await start();
    await step('Step 1 of 7');
    // The owner, 2026-11-20: "the go to dashboard thing is hiding buttons". The page's own bar is at the top too,
    // so the page is told where the demo's ends (founder-shop.css) and none of its buttons is behind it.
    expect(root.classList.contains('tour-head')).toBe(true);
    expect(root.style.getPropertyValue('--tour-head')).toMatch(/^\d+px$/);
    openPage('Manage Shop');
    expect(document.querySelector('.home--shop')).toBeTruthy();
    expect(root.classList.contains('tour-head')).toBe(true);
    // Gone with the bar.
    cleanup();
    endPractice();
    expect(root.classList.contains('tour-head')).toBe(false);
    expect(root.style.getPropertyValue('--tour-head')).toBe('');
  });

  it('starts from the top each time its address opens', async () => {
    await start();
    await step('Step 1 of 7');
    fireEvent.click(screen.getByRole('button', { name: '@Alan' }));
    expect(practiceState()).toMatchObject({ plan: 'founder-demo', phase: 'steps', step: 1 });
    cleanup();

    await start();
    await step('Step 1 of 7');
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

  it('shows the Founder’s own campaign page in Manage Shop, kept apart from their real one', async () => {
    const OWN = '2f68e1bb-8e63-4163-89ae-042d5df4d4c9';
    const shop = () => screen.findByTitle('Your campaign page and editor');
    // Something an earlier run tried on the page, which a new run starts without.
    window.localStorage.setItem('proovd:campaign-reference:demo:brand', 'kept');
    window.localStorage.setItem('proovd:campaign-reference:reference:brand', 'the sample’s own');
    vi.mocked(fetchPageContent).mockResolvedValue({ approved: true, content: { name: 'Lumen' } } as never);
    await start(`/campaigns/${OWN}/home/practice`);
    expect(window.localStorage.getItem('proovd:campaign-reference:demo:brand')).toBeNull();
    expect(window.localStorage.getItem('proovd:campaign-reference:reference:brand')).toBe('the sample’s own');
    // The link under the shop's name opens their own page too, as the demo shows it: never the sample campaign's address.
    expect(document.querySelector('.home__shop-link')?.getAttribute('href')).toBe(`/campaigns/${OWN}/page?demo`);
    openPage('Manage Shop');
    // Their page is the one read, and it opens under the demo's own name: neither the sample's nor their real shop's.
    expect(vi.mocked(fetchPageContent)).toHaveBeenCalledWith(OWN);
    expect((await shop()).getAttribute('src')).toBe('/campaign-reference/editor.html?campaign=demo&host=home');
    cleanup();
    endPractice();

    // No page of their own yet: the sample's, rather than a wait in the middle of a demo.
    vi.mocked(fetchPageContent).mockResolvedValue({ approved: false, content: null } as never);
    await start(`/campaigns/${OWN}/home/practice`);
    openPage('Manage Shop');
    expect((await shop()).getAttribute('src')).toBe('/campaign-reference/editor.html?campaign=reference&host=home');
    expect(screen.queryByText('Your campaign page opens once you’re approved.')).toBeNull();
    cleanup();
    endPractice();

    // Their page could not be read: it is asked again, and the sample's never stands in for it (the owner,
    // 2026-11-20: "the campaign page should be the actual campaign page the admin approved ... not clipzy").
    vi.mocked(fetchPageContent).mockReset();
    vi.mocked(fetchPageContent).mockRejectedValue(new Error('offline'));
    await start(`/campaigns/${OWN}/home/practice`);
    openPage('Manage Shop');
    expect(await screen.findByText('Your shop couldn’t open.', undefined, { timeout: 4000 })).toBeTruthy();
    expect(document.querySelector('.home--shop iframe')).toBeNull();
    expect(vi.mocked(fetchPageContent)).toHaveBeenCalledTimes(3);
    vi.mocked(fetchPageContent).mockResolvedValue({ approved: true, content: { name: 'Lumen' } } as never);
    fireEvent.click(screen.getByRole('button', { name: 'Reload' }));
    expect((await shop()).getAttribute('src')).toBe('/campaign-reference/editor.html?campaign=demo&host=home');
    cleanup();
    endPractice();

    // The sample campaign's own demo has only the sample's page.
    vi.mocked(fetchPageContent).mockReset();
    await start('/campaigns/reference/home/practice');
    expect(document.querySelector('.home__shop-link')?.getAttribute('href')).toBe('/campaigns/reference/page');
    openPage('Manage Shop');
    expect((await shop()).getAttribute('src')).toBe('/campaign-reference/editor.html?campaign=reference&host=home');
    expect(vi.mocked(fetchPageContent)).not.toHaveBeenCalled();
  });

  it('opens from the offer, and is not offered again once done', async () => {
    const router = renderAt('/campaigns/reference/home', <FounderHome />);
    fireEvent.click(within(await screen.findByRole('region', { name: 'Demo' })).getByRole('button', { name: 'Start' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/campaigns/reference/home/practice'));
    // The sample campaign's own name on the opening.
    const opening = await screen.findByRole('region', { name: OPENING });
    expect(opening.textContent).toContain('This demo shows how Data link could look in two weeks and helps you get comfortable using Proovd.');
    onPast(opening);
    skipRecap();
    await step('Step 1 of 7');
    cleanup();

    window.localStorage.setItem('proovd:practice:seen:founder-demo:reference', 'done');
    renderAt('/campaigns/reference/home', <FounderHome />);
    await new Promise(resolve => setTimeout(resolve, 300));
    expect(screen.queryByRole('region', { name: 'Demo' })).toBeNull();
  });
});
