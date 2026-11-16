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
import { channelLabel, percentFrom, type AdminMatch, type AffiliateListRow, type AffiliateRecord, type CampaignMatches, type PoolAffiliate } from './api.js';

const CAMPAIGN = 'c0000000-0000-4000-8000-000000000001';

const match = (over: Partial<AdminMatch> = {}): AdminMatch => ({
  associationId: 'a-1', prospectId: 'p-1', name: 'Maya Lin', handle: '@mayaspeaks', platform: 'youtube',
  audience: '250K subscribers', niche: 'Finance for students', percent: 30,
  founderDecision: null, affiliateDecision: null, state: 'waiting', hasAccount: false, addedAt: '2026-11-16T10:00:00.000Z', ...over,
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
let stylesheet: HTMLLinkElement;

const respond = (status: number, body: unknown) => ({ ok: status >= 200 && status < 300, status, json: async () => body }) as Response;

beforeEach(() => {
  requests = [];
  view = { matches: [match()], pool: [inPool()] };
  list = [];
  record = null;
  refusal = null;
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
    if (url === '/api/admin/creators' && method === 'POST') return respond(201, { prospectId: 'p-9' });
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

  it('sets an affiliate at a percentage in one step, with no reason asked', async () => {
    const user = userEvent.setup();
    renderBlock();
    await screen.findByRole('heading', { level: 3, name: 'Maya Lin' });
    await user.selectOptions(screen.getByRole('combobox', { name: 'Affiliate' }), 'p-2');
    await user.type(screen.getByRole('spinbutton', { name: 'Their share of each sale' }), '25');
    await user.click(screen.getByRole('button', { name: 'Set for Mohab' }));
    expect(await screen.findByRole('heading', { level: 3, name: 'Omar Said' })).toBeTruthy();
    expect(writes()).toEqual([['POST', `/api/admin/campaigns/${CAMPAIGN}/matches`, { prospectId: 'p-2', percent: 25 }]]);
    expect(screen.getByRole('status').textContent).toBe('Omar Said is set for Mohab at 25%.');
    expect(screen.getByText('2 affiliates · 0 partnerships on')).toBeTruthy();
  });

  it('asks for an affiliate and a percentage in range before sending anything', async () => {
    const user = userEvent.setup();
    renderBlock();
    await screen.findByRole('heading', { level: 3, name: 'Maya Lin' });
    await user.selectOptions(screen.getByRole('combobox', { name: 'Affiliate' }), 'p-2');
    await user.type(screen.getByRole('spinbutton', { name: 'Their share of each sale' }), '80');
    await user.click(screen.getByRole('button', { name: 'Set for Mohab' }));
    expect(screen.getByRole('alert').textContent).toBe('Choose an affiliate and enter a percentage between 0.1 and 50.');
    expect(writes()).toEqual([]);
  });

  it('edits a share in its own cell, and says the server’s refusal there', async () => {
    const user = userEvent.setup();
    renderBlock();
    await user.click(await screen.findByRole('button', { name: 'Edit Maya Lin’s share: 30%' }));
    const field = screen.getByRole('textbox', { name: 'Maya Lin’s share of each sale, in percent' });
    await user.clear(field);
    await user.type(field, '12.5{Enter}');
    expect(await screen.findByRole('button', { name: 'Edit Maya Lin’s share: 12.5%' })).toBeTruthy();
    expect(writes()).toEqual([['POST', `/api/admin/campaigns/${CAMPAIGN}/matches`, { prospectId: 'p-1', percent: 12.5 }]]);

    // Once somebody has accepted the number, it cannot move underneath them.
    refusal = { status: 422, body: { error: 'already_accepted', title: 'That could not be saved', whatHappened: 'This percentage has already been accepted.', next: 'Remove the affiliate and set them again.' } };
    await user.click(screen.getByRole('button', { name: 'Edit percentage' }));
    const again = screen.getByRole('textbox', { name: 'Maya Lin’s share of each sale, in percent' });
    await user.clear(again);
    await user.type(again, '20{Enter}');
    expect((await screen.findByRole('alert')).textContent).toBe('That could not be saved — This percentage has already been accepted. — Remove the affiliate and set them again.');
    // What was typed is kept, and Escape puts the saved share back.
    expect((again as HTMLInputElement).value).toBe('20');
    await user.keyboard('{Escape}');
    expect(screen.getByRole('button', { name: 'Edit Maya Lin’s share: 12.5%' })).toBeTruthy();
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

  it('adds someone new to the list from the block, ready to be given a share', async () => {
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
    // The new affiliate is chosen in the form, waiting only for their share.
    await waitFor(() => expect((screen.getByRole('combobox', { name: 'Affiliate' }) as HTMLSelectElement).value).toBe('p-9'));
    expect(screen.getByRole('status').textContent).toBe('Lina Farouk is on the list. Set their share to add them for Mohab.');
  });
});

describe('the Affiliates tab', () => {
  const row = (over: Partial<AffiliateListRow> = {}): AffiliateListRow => ({
    prospectId: 'p-1', name: 'Maya Lin', handle: '@mayaspeaks', email: 'maya@example.com', platform: 'youtube', audience: '250K subscribers',
    niche: 'Finance for students', hasAccount: false, founders: 1, partnerships: 0, addedAt: '2026-11-16T10:00:00.000Z', ...over,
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
      niche: 'Finance for students', bio: null, hasAccount: false,
      campaigns: [{ associationId: 'a-1', campaignId: 'c-1', campaignName: 'Datalink', founderName: 'Mohab Ali', founderProspectId: 'f-1', percent: 30, founderDecision: 'accept', affiliateDecision: null, state: 'waiting', addedAt: '2026-11-16T10:00:00.000Z' }],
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

    await user.selectOptions(screen.getByRole('combobox', { name: 'Founder and campaign' }), CAMPAIGN);
    await user.type(screen.getByRole('spinbutton', { name: 'Their share of each sale' }), '20');
    await user.click(screen.getByRole('button', { name: 'Set for this Founder' }));
    await waitFor(() => expect(writes()).toEqual([['POST', `/api/admin/campaigns/${CAMPAIGN}/matches`, { prospectId: 'p-1', percent: 20 }]]));
    expect((await screen.findByRole('status')).textContent).toBe('Maya is set for Ada at 20%.');
  });

  it('says so when there is no affiliate at the address', async () => {
    renderPanel('/admin/creators/nobody');
    expect(await screen.findByRole('heading', { level: 1, name: 'Affiliate not found' })).toBeTruthy();
    expect(screen.getByText(/There is no affiliate at that address/)).toBeTruthy();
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
