/**
 * The Admin side of matches (2026-11-16): the affiliates block on a Founder's
 * Application review, and the Affiliates tab. `fetch` is stubbed at the network
 * boundary, so every assertion about a write is an assertion about the request.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { AffiliatesPanel } from './AffiliatesPanel.js';
import { CampaignMatchesSection } from './CampaignMatches.js';
import { channelLabel, percentFrom, type AdminMatch, type AffiliateListRow, type AffiliateRecord, type CampaignMatches, type MatchPost, type PoolAffiliate } from './api.js';

// jsdom has no canvas to shrink a picture on: the resize stands in, and says what it was given.
const PHOTO = 'data:image/webp;base64,UklGRhIAAABXRUJQVlA4IAYAAAAwAQCdASoBAAEAAkA0JaQAA3AA/vuUAAA=';
vi.mock('../photo.js', () => ({ photoDataUrl: vi.fn(async (file: File) => (file.name.endsWith('.png') ? PHOTO : Promise.reject(new Error('That photo is too large even when shrunk. Try a smaller one.')))) }));

const post = (over: Partial<MatchPost> = {}): MatchPost => ({
  id: 's-1', url: 'https://www.tiktok.com/@mayaspeaks/video/1', channel: 'tiktok', submittedAt: '2026-11-16T09:00:00.000Z', status: 'submitted', ...over,
});

const CAMPAIGN = 'c0000000-0000-4000-8000-000000000001';

const match = (over: Partial<AdminMatch> = {}): AdminMatch => ({
  associationId: 'a-1', prospectId: 'p-1', name: 'Maya Lin', handle: '@mayaspeaks', platform: 'youtube',
  audience: '250K subscribers', niche: 'Finance for students', percent: 30,
  founderDecision: null, affiliateDecision: null, state: 'waiting', hasAccount: false, addedAt: '2026-11-16T10:00:00.000Z',
  photo: null, posts: [], ...over,
});
const inPool = (over: Partial<PoolAffiliate> = {}): PoolAffiliate => ({
  prospectId: 'p-2', name: 'Omar Said', handle: '@omarbuilds', platform: 'tiktok', audience: '90K followers', hasAccount: false, ...over,
});

interface Seen { url: string; method: string; body: unknown }
let requests: Seen[] = [];
let view: CampaignMatches = { matches: [], pool: [] };
let list: AffiliateListRow[] = [];
let record: AffiliateRecord | null = null;
/** What the next write is refused with, when a test wants one refused. */
let refusal: { status: number; body: unknown } | null = null;
/** One affiliate whose setting the server refuses, when a test wants only that one refused. */
let refuseProspect: string | null = null;
/** Per-affiliate answers for a permanent DELETE; anything unlisted succeeds. */
let deleteAnswers: Record<string, { status: number; body: unknown }> = {};
let stylesheet: HTMLLinkElement;

const respond = (status: number, body: unknown) => ({ ok: status >= 200 && status < 300, status, json: async () => body }) as Response;

beforeEach(() => {
  requests = [];
  view = { matches: [match()], pool: [inPool()] };
  list = [];
  record = null;
  refusal = null;
  refuseProspect = null;
  deleteAnswers = {};
  // The panel waits for its stylesheet before drawing; mark it present.
  stylesheet = document.createElement('link');
  stylesheet.rel = 'stylesheet';
  stylesheet.href = '/admin-founders.css';
  document.head.appendChild(stylesheet);

  vi.stubGlobal('fetch', async (input: string, init?: RequestInit) => {
    const url = String(input);
    const method = init?.method ?? 'GET';
    const body = init?.body ? JSON.parse(String(init.body)) as Record<string, unknown> : null;
    requests.push({ url, method, body });
    const write = method !== 'GET';
    if (write && refusal) return respond(refusal.status, refusal.body);
    if (write && refuseProspect && body?.['prospectId'] === refuseProspect) {
      return respond(409, { error: 'paused', title: 'That could not be saved', whatHappened: 'Omar is paused.' });
    }

    if (url === `/api/admin/campaigns/${CAMPAIGN}/matches`) {
      if (method === 'POST' && body) {
        const moved = view.pool.find(row => row.prospectId === body['prospectId']);
        view = moved
          ? { matches: [...view.matches, match({ associationId: 'a-new', prospectId: moved.prospectId, name: moved.name, handle: moved.handle, platform: moved.platform, audience: moved.audience, niche: null, percent: Number(body['percent']) })], pool: view.pool.filter(row => row !== moved) }
          : { ...view, matches: view.matches.map(row => (row.prospectId === body['prospectId'] ? { ...row, percent: Number(body['percent']) } : row)) };
        return respond(201, view);
      }
      return respond(200, view);
    }
    const removed = new RegExp(`^/api/admin/campaigns/${CAMPAIGN}/matches/([^/]+)$`).exec(url);
    if (removed && method === 'DELETE') {
      view = { ...view, matches: view.matches.filter(row => row.associationId !== removed[1]) };
      return respond(200, view);
    }
    if (/^\/api\/admin\/creators\/[^/]+\/invitation-link$/.test(url) && method === 'POST') {
      return respond(201, { url: 'https://proovd.test/creator-invitation/raw-token-value', expiresAt: '2026-12-16T10:00:00.000Z', associationId: 'a-1' });
    }
    if (url === '/api/admin/affiliate-directory') return respond(200, { affiliates: list });
    const gone = /^\/api\/admin\/creators\/([^/]+)$/.exec(url);
    if (gone && method === 'DELETE') {
      const answer = deleteAnswers[gone[1]!];
      if (answer) return respond(answer.status, answer.body);
      list = list.filter(row => row.prospectId !== gone[1]);
      return respond(200, { deleted: true, email: body?.['confirmation'] ?? null, associationCount: 0, deletedAccount: false, deletedRows: 1, legalName: null });
    }
    if (url === '/api/admin/creators' && method === 'POST') return respond(201, { prospectId: 'p-9' });
    if (/^\/api\/admin\/creators\/[^/]+\/photo$/.test(url) && method === 'PUT' && body) {
      if (record) record = { ...record, photo: (body['photo'] as string | null) ?? null };
      return respond(200, { photo: body['photo'] ?? null });
    }
    if (/^\/api\/admin\/creators\/[^/]+\/matches$/.test(url)) return record ? respond(200, record) : respond(404, { error: 'not_found', title: 'Affiliate not found', whatHappened: 'There is no affiliate at that address.' });
    return respond(404, { error: 'not_found', title: 'No stub' });
  });
});

afterEach(() => {
  cleanup();
  stylesheet.remove();
  vi.unstubAllGlobals();
});

const writes = () => requests.filter(request => request.method !== 'GET').map(request => [request.method, request.url, request.body]);

function renderBlock() {
  const router = createMemoryRouter(
    [
      { path: '/', element: <CampaignMatchesSection campaignId={CAMPAIGN} founderName="Mohab" /> },
      { path: '/admin/creators/:prospectId', element: <h1>Affiliate record</h1> },
    ],
    { initialEntries: ['/'] },
  );
  render(<RouterProvider router={router} />);
  return router;
}

describe('the affiliates set for a Founder', () => {
  it('lists who is set, with their share and what each side has said', async () => {
    view = { matches: [match({ founderDecision: 'accept', affiliateDecision: 'accept', state: 'matched', hasAccount: true })], pool: [] };
    renderBlock();
    const list = await screen.findByRole('region', { name: 'Affiliates set for Mohab' });
    expect(within(list).getByRole('heading', { level: 3, name: 'Maya Lin' })).toBeTruthy();
    expect(within(list).getByText('1 affiliate · 1 partnership on')).toBeTruthy();
    expect(within(list).getByText('YouTube · Finance for students')).toBeTruthy();
    const facts = Object.fromEntries(within(list).getAllByRole('term').map(term => [term.textContent, term.nextElementSibling?.textContent]));
    expect(facts).toEqual({
      Audience: '250K subscribers',
      'Share of each sale': '30%',
      'Maya’s answer': 'Accepted',
      'Mohab’s answer': 'Accepted',
      'Where it stands': 'Partnership on',
    });
    // Somebody with an account signs in; they are not sent another invitation.
    expect(within(list).queryByRole('button', { name: /invitation link/ })).toBeNull();
  });

  it('shows each affiliate’s face and the posts they handed in for this Founder', async () => {
    view = {
      matches: [
        match({ photo: PHOTO, state: 'matched', founderDecision: 'accept', affiliateDecision: 'accept', posts: [post()] }),
        match({ associationId: 'a-2', prospectId: 'p-3', name: 'Omar Said', handle: '@omarbuilds', posts: [] }),
      ],
      pool: [],
    };
    renderBlock();
    const posts = await screen.findByRole('list', { name: 'Maya’s posts' });
    expect(within(posts).getByRole('link', { name: 'TikTok post (opens in a new tab)' }).getAttribute('href')).toBe('https://www.tiktok.com/@mayaspeaks/video/1');
    expect(within(posts).getByText('Not checked yet')).toBeTruthy();
    expect(screen.getByText('Omar hands in posts here once both sides have accepted.')).toBeTruthy();
    const faces = document.querySelectorAll('.creator-record .affiliate-face');
    expect(faces[0]?.querySelector('img')?.getAttribute('src')).toBe(PHOTO);
    expect(faces[1]?.textContent).toBe('O');
  });

  // 2026-11-17: the share is always 35% and several are set at once.
  it('sets every ticked affiliate at 35% in one step, with no percentage or reason asked', async () => {
    const user = userEvent.setup();
    view = { matches: [match()], pool: [inPool(), inPool({ prospectId: 'p-3', name: 'Lina Farouk', handle: '@linacooks', platform: 'instagram', audience: '40K followers' })] };
    renderBlock();
    await screen.findByRole('heading', { level: 3, name: 'Maya Lin' });
    expect(screen.queryByRole('spinbutton')).toBeNull();
    expect(screen.getByText('Always 35%, for every affiliate.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Set for Mohab' })).toBeDisabled();

    await user.click(screen.getByRole('checkbox', { name: /Omar Said/ }));
    await user.click(screen.getByRole('checkbox', { name: /Lina Farouk/ }));
    expect(screen.getByText('2 ticked')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Set 2 for Mohab' }));
    expect(await screen.findByRole('heading', { level: 3, name: 'Lina Farouk' })).toBeTruthy();
    expect(writes()).toEqual([
      ['POST', `/api/admin/campaigns/${CAMPAIGN}/matches`, { prospectId: 'p-2', percent: 35 }],
      ['POST', `/api/admin/campaigns/${CAMPAIGN}/matches`, { prospectId: 'p-3', percent: 35 }],
    ]);
    expect(screen.getByRole('status').textContent).toBe('Omar Said and Lina Farouk are set for Mohab at 35%.');
    expect(screen.getByText('3 affiliates · 0 partnerships on')).toBeTruthy();
  });

  it('keeps an affiliate the server refuses ticked, says why, and sets the rest', async () => {
    const user = userEvent.setup();
    view = { matches: [match()], pool: [inPool(), inPool({ prospectId: 'p-3', name: 'Lina Farouk', handle: '@linacooks' })] };
    refuseProspect = 'p-2';
    renderBlock();
    await screen.findByRole('heading', { level: 3, name: 'Maya Lin' });
    await user.click(screen.getByRole('button', { name: 'Tick all' }));
    await user.click(screen.getByRole('button', { name: 'Set 2 for Mohab' }));
    expect(await screen.findByRole('heading', { level: 3, name: 'Lina Farouk' })).toBeTruthy();
    expect(screen.getByRole('status').textContent).toBe('Lina Farouk is set for Mohab at 35%.');
    expect(screen.getByRole('alert').textContent).toBe('Omar Said was not set: That could not be saved — Omar is paused.');
    expect(screen.getByRole('checkbox', { name: /Omar Said/ })).toBeChecked();
  });

  it('puts a share set before the 35% rule to 35% from its row, and says a refusal there', async () => {
    const user = userEvent.setup();
    renderBlock();
    // Once somebody has accepted the number, it cannot move underneath them.
    refusal = { status: 422, body: { error: 'already_accepted', title: 'That could not be saved', whatHappened: 'This percentage has already been accepted.', next: 'Remove the affiliate and set them again.' } };
    await user.click(await screen.findByRole('button', { name: 'Make Maya Lin’s share 35%' }));
    expect((await screen.findByRole('alert')).textContent).toBe('That could not be saved — This percentage has already been accepted. — Remove the affiliate and set them again.');

    refusal = null;
    await user.click(screen.getByRole('button', { name: 'Make Maya Lin’s share 35%' }));
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Make Maya Lin’s share 35%' })).toBeNull());
    expect(writes()).toEqual([
      ['POST', `/api/admin/campaigns/${CAMPAIGN}/matches`, { prospectId: 'p-1', percent: 35 }],
      ['POST', `/api/admin/campaigns/${CAMPAIGN}/matches`, { prospectId: 'p-1', percent: 35 }],
    ]);
    expect(screen.getByRole('status').textContent).toBe('Maya Lin’s share is now 35%.');
  });

  it('removes an affiliate only when asked twice', async () => {
    const user = userEvent.setup();
    renderBlock();
    await user.click(await screen.findByRole('button', { name: 'Remove' }));
    expect(writes()).toEqual([]);
    await user.click(screen.getByRole('button', { name: 'Keep' }));
    expect(screen.getByRole('heading', { level: 3, name: 'Maya Lin' })).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Remove' }));
    await user.click(screen.getByRole('button', { name: 'Yes, remove Maya' }));
    await waitFor(() => expect(screen.queryByRole('heading', { level: 3, name: 'Maya Lin' })).toBeNull());
    expect(writes()).toEqual([['DELETE', `/api/admin/campaigns/${CAMPAIGN}/matches/a-1`, null]]);
    expect(screen.getByText(/No affiliate is set for Mohab yet/)).toBeTruthy();
    expect(screen.getByRole('status').textContent).toBe('Maya Lin is no longer set for Mohab.');
  });

  it('makes an invitation link to pass on by hand, and shows it', async () => {
    const user = userEvent.setup();
    renderBlock();
    await user.click(await screen.findByRole('button', { name: 'Copy invitation link' }));
    const link = await screen.findByRole('textbox', { name: 'Invitation link' });
    expect((link as HTMLInputElement).value).toBe('https://proovd.test/creator-invitation/raw-token-value');
    expect(writes()).toEqual([['POST', '/api/admin/creators/p-1/invitation-link', {}]]);
    // No email is sent, and the next link switches this one off.
    expect(screen.getByText(/no email was sent/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Make a new invitation link' })).toBeTruthy();
  });

  it('adds someone new to the list from the block, ticked and ready to set', async () => {
    const user = userEvent.setup();
    renderBlock();
    await user.click(await screen.findByRole('button', { name: 'Add someone new to the list' }));
    const dialog = screen.getByRole('dialog', { name: 'Add affiliate' });
    await user.type(within(dialog).getByRole('textbox', { name: 'Name' }), 'Lina Farouk');
    await user.type(within(dialog).getByRole('textbox', { name: 'Email' }), 'lina@example.com');
    await user.type(within(dialog).getByRole('textbox', { name: 'Handle' }), '@linacooks');
    await user.selectOptions(within(dialog).getByRole('combobox', { name: 'Channel' }), 'instagram');
    view = { ...view, pool: [...view.pool, inPool({ prospectId: 'p-9', name: 'Lina Farouk', handle: '@linacooks', platform: 'instagram', audience: null })] };
    await user.click(within(dialog).getByRole('button', { name: 'Add affiliate' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(writes()).toEqual([['POST', '/api/admin/creators', { legalName: 'Lina Farouk', publicHandle: '@linacooks', email: 'lina@example.com', platform: 'instagram' }]]);
    // The new affiliate is ticked in the form, waiting only for Set.
    await waitFor(() => expect(screen.getByRole('checkbox', { name: /Lina Farouk/ })).toBeChecked());
    expect(screen.getByRole('status').textContent).toBe('Lina Farouk is on the list and ticked. Set them for Mohab when you are ready.');
  });
});

describe('the Affiliates tab', () => {
  const row = (over: Partial<AffiliateListRow> = {}): AffiliateListRow => ({
    prospectId: 'p-1', name: 'Maya Lin', handle: '@mayaspeaks', email: 'maya@example.com', platform: 'youtube', audience: '250K subscribers',
    niche: 'Finance for students', hasAccount: false, founders: 1, partnerships: 0, posts: 0, addedAt: '2026-11-16T10:00:00.000Z', photo: null, ...over,
  });
  const renderPanel = (path = '/admin/creators') => {
    const router = createMemoryRouter(
      [
        { path: '/admin/creators/:prospectId?', element: <AffiliatesPanel /> },
        { path: '/admin/founders/:prospectId?', element: <h1>Founders</h1> },
      ],
      { initialEntries: [path] },
    );
    render(<RouterProvider router={router} />);
    return router;
  };

  it('lists everyone on Proovd’s list with where their matches stand, and finds one by search', async () => {
    const user = userEvent.setup();
    list = [row(), row({ prospectId: 'p-2', name: 'Omar Said', handle: '@omarbuilds', email: 'omar@example.com', platform: 'tiktok', niche: null, audience: null, founders: 0, hasAccount: true })];
    const router = renderPanel();
    expect(await screen.findByRole('heading', { level: 1, name: 'All Affiliates' })).toBeTruthy();
    expect(screen.getByText('2 total · 1 set for a Founder')).toBeTruthy();
    // Both sections of the panel are a tab away.
    expect(within(screen.getByRole('navigation', { name: 'Admin sections' })).getAllByRole('link').map(link => [link.textContent, link.getAttribute('href')]))
      .toEqual([['Founders', '/admin/founders'], ['Affiliates', '/admin/creators']]);
    const maya = screen.getByRole('button', { name: /Maya Lin/ });
    expect(within(maya).getByText('Set for 1 Founder')).toBeTruthy();
    expect(within(maya).getByText('No account yet')).toBeTruthy();
    expect(within(screen.getByRole('button', { name: /Omar Said/ })).getByText('Not set for anyone')).toBeTruthy();

    await user.type(screen.getByRole('textbox', { name: 'Find an affiliate' }), 'tiktok');
    expect(screen.queryByRole('button', { name: /Maya Lin/ })).toBeNull();
    // Each row says its own column for a screen reader, since the header row is for the eye.
    expect(screen.getByRole('button', { name: /Omar Said/ }).textContent).toContain('Partnerships: None on yet');
    await user.click(screen.getByRole('button', { name: /Omar Said/ }));
    expect(router.state.location.pathname).toBe('/admin/creators/p-2');
  });

  it('adds an affiliate and opens their record', async () => {
    const user = userEvent.setup();
    const router = renderPanel();
    await user.click(await screen.findByRole('button', { name: 'Add affiliate' }));
    const dialog = screen.getByRole('dialog', { name: 'Add affiliate' });
    // Name, handle and a real email are needed before anything is sent.
    await user.type(within(dialog).getByRole('textbox', { name: 'Name' }), 'Lina Farouk');
    await user.click(within(dialog).getByRole('button', { name: 'Add affiliate' }));
    expect(within(dialog).getByRole('alert').textContent).toBe('Name, handle and a valid email are needed.');
    expect(writes()).toEqual([]);
    await user.type(within(dialog).getByRole('textbox', { name: 'Email' }), 'lina@example.com');
    await user.type(within(dialog).getByRole('textbox', { name: 'Handle' }), '@linacooks');
    await user.type(within(dialog).getByRole('textbox', { name: 'Audience size' }), '40K followers');
    await user.click(within(dialog).getByRole('button', { name: 'Add affiliate' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/admin/creators/p-9'));
    expect(writes()).toEqual([['POST', '/api/admin/creators', { legalName: 'Lina Farouk', publicHandle: '@linacooks', email: 'lina@example.com', audienceSize: '40K followers' }]]);
  });

  it('shows one affiliate’s Founders, and sets them for another from their own record', async () => {
    const user = userEvent.setup();
    record = {
      prospectId: 'p-1', name: 'Maya Lin', handle: '@mayaspeaks', email: 'maya@example.com', platform: 'youtube', audience: '250K subscribers',
      niche: 'Finance for students', bio: null, hasAccount: false, photo: null,
      campaigns: [{ associationId: 'a-1', campaignId: 'c-1', campaignName: 'Datalink', founderName: 'Mohab Ali', founderProspectId: 'f-1', percent: 30, founderDecision: 'accept', affiliateDecision: null, state: 'waiting', addedAt: '2026-11-16T10:00:00.000Z', posts: [] }],
      open: [{ campaignId: CAMPAIGN, campaignName: 'Benchkit', founderName: 'Ada Reyes' }],
    };
    renderPanel('/admin/creators/p-1');
    expect(await screen.findByRole('heading', { level: 1, name: 'Maya’s Founders' })).toBeTruthy();
    expect(screen.getByText('Set for 1 Founder · 0 partnerships on')).toBeTruthy();
    const set = screen.getByRole('region', { name: 'Founders Maya is set for' });
    expect(within(set).getByRole('heading', { level: 3, name: 'Datalink' })).toBeTruthy();
    const facts = Object.fromEntries(within(set).getAllByRole('term').map(term => [term.textContent, term.nextElementSibling?.textContent]));
    expect(facts).toMatchObject({ 'Share of each sale': '30%', 'Mohab’s answer': 'Accepted', 'Maya’s answer': 'Not answered yet', 'Where it stands': 'Waiting for answers' });
    expect(within(set).getByRole('link', { name: 'Open Founder' }).getAttribute('href')).toBe('/admin/founders/f-1');
    // What is on file, with an absence said rather than left blank.
    expect(screen.getByText('No bio recorded')).toBeTruthy();

    // The share is always 35%: there is nothing to type.
    expect(screen.queryByRole('spinbutton')).toBeNull();
    await user.selectOptions(screen.getByRole('combobox', { name: 'Founder and campaign' }), CAMPAIGN);
    await user.click(screen.getByRole('button', { name: 'Set for this Founder' }));
    await waitFor(() => expect(writes()).toEqual([['POST', `/api/admin/campaigns/${CAMPAIGN}/matches`, { prospectId: 'p-1', percent: 35 }]]));
    expect((await screen.findByRole('status')).textContent).toBe('Maya is set for Ada at 35%.');
  });

  it('puts a profile picture on the record, and takes it off again', async () => {
    const user = userEvent.setup();
    record = {
      prospectId: 'p-1', name: 'Maya Lin', handle: '@mayaspeaks', email: 'maya@example.com', platform: 'youtube', audience: '250K subscribers',
      niche: 'Finance for students', bio: null, hasAccount: true, photo: null, campaigns: [], open: [],
    };
    renderPanel('/admin/creators/p-1');
    const section = await screen.findByRole('region', { name: 'Profile picture' });
    expect(section.textContent).toContain('None yet. Founders see Maya’s initial until there is one.');
    // Until there is one, the initial stands in for the picture and says nothing of its own.
    expect(within(section).queryByRole('img')).toBeNull();

    // A file that cannot be shrunk far enough is said, and nothing is sent.
    await user.upload(within(section).getByLabelText('Upload a picture'), new File(['x'], 'huge.webp', { type: 'image/webp' }));
    expect((await screen.findByRole('alert')).textContent).toBe('That photo is too large even when shrunk. Try a smaller one.');
    expect(writes()).toEqual([]);

    await user.upload(within(section).getByLabelText('Upload a picture'), new File(['x'], 'maya.png', { type: 'image/png' }));
    await waitFor(() => expect(writes()).toEqual([['PUT', '/api/admin/creators/p-1/photo', { photo: PHOTO }]]));
    expect((await screen.findByRole('status')).textContent).toBe('Maya’s picture is saved.');
    expect(within(section).getByRole('img', { name: 'Maya’s profile picture' }).querySelector('img')?.getAttribute('src')).toBe(PHOTO);
    expect(section.textContent).toContain('Founders see it beside Maya’s handle, and Maya sees it on their own screens.');

    await user.click(within(section).getByRole('button', { name: 'Take the picture off' }));
    await waitFor(() => expect(writes()).toEqual([
      ['PUT', '/api/admin/creators/p-1/photo', { photo: PHOTO }],
      ['PUT', '/api/admin/creators/p-1/photo', { photo: null }],
    ]));
    expect((await screen.findByRole('status')).textContent).toBe('Maya’s picture is off.');
    expect(within(section).getByLabelText('Upload a picture')).toBeTruthy();
  });

  it('shows the posts an affiliate handed in, beside each Founder, and counts them on the list', async () => {
    record = {
      prospectId: 'p-1', name: 'Maya Lin', handle: '@mayaspeaks', email: 'maya@example.com', platform: 'youtube', audience: '250K subscribers',
      niche: 'Finance for students', bio: null, hasAccount: true, photo: PHOTO,
      campaigns: [
        {
          associationId: 'a-1', campaignId: 'c-1', campaignName: 'Datalink', founderName: 'Mohab Ali', founderProspectId: 'f-1', percent: 30,
          founderDecision: 'accept', affiliateDecision: 'accept', state: 'matched', addedAt: '2026-11-16T10:00:00.000Z',
          posts: [
            post({ id: 's-2', url: 'https://www.instagram.com/reel/abc/', channel: null, status: 'passed' }),
            post(),
          ],
        },
        {
          associationId: 'a-2', campaignId: 'c-2', campaignName: 'Benchkit', founderName: 'Ada Reyes', founderProspectId: 'f-2', percent: 20,
          founderDecision: null, affiliateDecision: 'accept', state: 'waiting', addedAt: '2026-11-16T10:00:00.000Z', posts: [],
        },
      ],
      open: [],
    };
    renderPanel('/admin/creators/p-1');
    const posts = await screen.findByRole('list', { name: 'Maya’s posts' });
    expect(within(posts).getAllByRole('listitem').map(item => item.textContent?.replace(/\s+/g, ' ').replace(/Handed in .*? ago|Handed in .*?(?=Checked|Not checked)/, 'Handed in when'))).toEqual([
      'Instagram post (opens in a new tab)Handed in whenChecked',
      'TikTok post (opens in a new tab)Handed in whenNot checked yet',
    ]);
    expect(within(posts).getByRole('link', { name: 'TikTok post (opens in a new tab)' }).getAttribute('href')).toBe('https://www.tiktok.com/@mayaspeaks/video/1');
    // Where nobody has accepted both ways yet, it says when posts can come in.
    expect(screen.getByText('Maya hands in posts here once both sides have accepted.')).toBeTruthy();
    cleanup();

    list = [row({ posts: 2, partnerships: 1, photo: PHOTO }), row({ prospectId: 'p-2', name: 'Omar Said', handle: '@omarbuilds', posts: 0 })];
    renderPanel();
    const maya = await screen.findByRole('button', { name: /^Maya Lin/ });
    expect(maya.textContent).toContain('2 posts handed in');
    expect(maya.querySelector('.affiliate-face img')?.getAttribute('src')).toBe(PHOTO);
    const omar = screen.getByRole('button', { name: /^Omar Said/ });
    expect(omar.textContent).toContain('No posts yet');
    // No picture: the initial stands in.
    expect(omar.querySelector('.affiliate-face')?.textContent).toBe('O');
  });

  it('says so when there is no affiliate at the address', async () => {
    renderPanel('/admin/creators/nobody');
    expect(await screen.findByRole('heading', { level: 1, name: 'Affiliate not found' })).toBeTruthy();
    expect(screen.getByText(/There is no affiliate at that address/)).toBeTruthy();
  });

  describe('bulk deletion', () => {
    const three = () => [
      row(),
      row({ prospectId: 'p-2', name: 'Omar Said', handle: '@omarbuilds', email: 'omar@example.com' }),
      // No email on file: the handle is what confirms them.
      row({ prospectId: 'p-3', name: 'Lina Haddad', handle: '@linamakes', email: null }),
    ];
    const deletes = () => requests.filter(request => request.method === 'DELETE').map(request => [request.url, request.body]);

    async function selectAndOpen(user: ReturnType<typeof userEvent.setup>, names: string[]) {
      for (const name of names) await user.click(await screen.findByRole('checkbox', { name: `Select ${name}` }));
      await user.click(screen.getByRole('button', { name: `Delete ${names.length} selected` }));
      return screen.getByRole('dialog', { name: 'Permanently delete Affiliates' });
    }

    it('deletes each selected affiliate through its own recorded delete, with what confirms them', async () => {
      const user = userEvent.setup();
      list = three();
      renderPanel();
      const dialog = await selectAndOpen(user, ['Maya Lin', 'Lina Haddad']);
      const listed = within(dialog).getByRole('list', { name: 'Affiliates to delete' });
      expect(within(listed).getAllByRole('listitem').map(item => item.textContent)).toEqual(['Maya Linmaya@example.com', 'Lina Haddad@linamakes']);

      const submit = within(dialog).getByRole('button', { name: 'Delete 2 Affiliates permanently' });
      await user.type(within(dialog).getByLabelText('Type delete 2 affiliates to confirm'), 'delete 2 affiliates');
      expect((submit as HTMLButtonElement).disabled).toBe(true);
      await user.type(within(dialog).getByLabelText('Required deletion reason'), 'Test records');
      await user.click(submit);

      await screen.findByText('2 affiliates deleted permanently');
      expect(deletes()).toEqual([
        ['/api/admin/creators/p-1', { confirmation: 'maya@example.com', reason: 'Test records' }],
        ['/api/admin/creators/p-3', { confirmation: '@linamakes', reason: 'Test records' }],
      ]);
      expect(screen.queryByRole('dialog')).toBeNull();
      await waitFor(() => expect(screen.queryByRole('button', { name: /^Maya Lin/ })).toBeNull());
      expect(screen.getByRole('button', { name: /^Omar Said/ })).toBeTruthy();
      expect(screen.getByText('Select all shown')).toBeTruthy();
    });

    it('keeps a refused affiliate selected and carries on with the rest', async () => {
      const user = userEvent.setup();
      list = three();
      deleteAnswers['p-1'] = {
        status: 409,
        body: { error: 'deletion_blocked', title: 'That affiliate was not deleted', whatHappened: 'A protected related record prevented permanent deletion. Nothing was deleted.' },
      };
      renderPanel();
      const dialog = await selectAndOpen(user, ['Maya Lin', 'Omar Said']);
      await user.type(within(dialog).getByLabelText('Type delete 2 affiliates to confirm'), 'Delete 2 Affiliates');
      await user.type(within(dialog).getByLabelText('Required deletion reason'), 'Test records');
      await user.click(within(dialog).getByRole('button', { name: 'Delete 2 Affiliates permanently' }));

      const report = await screen.findByRole('dialog', { name: 'Affiliates not deleted' });
      expect(within(report).getByText('1 of 2 deleted')).toBeTruthy();
      expect(within(report).getByText(/A protected related record prevented permanent deletion/)).toBeTruthy();
      expect(deletes()).toHaveLength(2);
      await user.click(within(report).getByRole('button', { name: 'Done' }));
      await screen.findByText('1 affiliate deleted permanently; 1 not deleted');
      expect((screen.getByRole('checkbox', { name: 'Select Maya Lin' }) as HTMLInputElement).checked).toBe(true);
    });

    it('stops at a refusal that would stop every one after it', async () => {
      const user = userEvent.setup();
      list = three();
      deleteAnswers['p-1'] = { status: 401, body: { error: 'reauth_required', title: 'Sign in again', whatHappened: 'Your admin session is too old for this.' } };
      renderPanel();
      await user.click(await screen.findByRole('checkbox', { name: 'Select all shown' }));
      await user.click(screen.getByRole('button', { name: 'Delete 3 selected' }));
      const dialog = screen.getByRole('dialog', { name: 'Permanently delete Affiliates' });
      await user.type(within(dialog).getByLabelText('Type delete 3 affiliates to confirm'), 'delete 3 affiliates');
      await user.type(within(dialog).getByLabelText('Required deletion reason'), 'Test records');
      await user.click(within(dialog).getByRole('button', { name: 'Delete 3 Affiliates permanently' }));

      const report = await screen.findByRole('dialog', { name: 'Affiliates not deleted' });
      expect(within(report).getByText('0 of 3 deleted')).toBeTruthy();
      expect(within(report).getAllByText('Not attempted')).toHaveLength(2);
      expect(deletes()).toHaveLength(1);
    });
  });
});

describe('words and numbers', () => {
  it('reads a typed percentage, and only between 0.1 and 50', () => {
    expect(percentFrom('30')).toBe(30);
    expect(percentFrom('12.5%')).toBe(12.5);
    expect(percentFrom('0.1')).toBe(0.1);
    expect([percentFrom(''), percentFrom('0'), percentFrom('50.1'), percentFrom('abc')]).toEqual([null, null, null, null]);
  });

  it('names a channel from the tile the affiliate confirmed or the type Proovd recorded', () => {
    expect(channelLabel('youtube')).toBe('YouTube');
    expect(channelLabel('podcast_host')).toBe('Podcast host');
    expect(channelLabel(null)).toBeNull();
  });
});
