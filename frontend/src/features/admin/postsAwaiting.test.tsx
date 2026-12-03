/**
 * Posts waiting on Admin (2026-11-29): the dot on the Founders tab and on each
 * Founder's row, and the posts to check at the top of a Founder's page.
 *
 * Nothing here navigates: the tab is drawn inside a memory router at the
 * address it is already on.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { PanelShell } from './PanelShell.js';
import { Directory } from './founders/Directory.js';
import { PostsWaiting } from './founders/PostsWaiting.js';
import type { AdminMatch, CampaignMatches, MatchPost } from './affiliates/api.js';
import * as founderApi from '../../surfaces/founder/api.js';

type SeenRequest = { url: string; method: string; body: Record<string, unknown> | null };
let requests: SeenRequest[] = [];
let stylesheet: HTMLLinkElement;

const CAMPAIGN = 'c-1';
let total = 0;
let founders: Array<Record<string, unknown>> = [];
let view: CampaignMatches = { matches: [], pool: [] };

const respond = (status: number, body?: unknown) => ({ ok: status >= 200 && status < 300, status, json: async () => body }) as Response;

const post = (over: Partial<MatchPost> = {}): MatchPost => ({
  id: 's-1',
  url: 'https://www.tiktok.com/@maya/video/1',
  channel: 'tiktok',
  submittedAt: new Date().toISOString(),
  status: 'submitted',
  still: null,
  stillX: null,
  ...over,
});

const match = (over: Partial<AdminMatch> = {}): AdminMatch => ({
  associationId: 'a-1',
  prospectId: 'p-1',
  name: 'Maya Speaks',
  handle: '@maya',
  platform: 'tiktok',
  audience: '250K',
  niche: 'Student finance',
  percent: 35,
  founderDecision: 'accept',
  affiliateDecision: 'accept',
  state: 'matched',
  hasAccount: true,
  addedAt: new Date().toISOString(),
  photo: null,
  posts: [],
  simDay: null,
  ...over,
});

const founderRow = (legalName: string, postsAwaitingReview?: number) => ({
  prospectId: legalName,
  legalName,
  email: `${legalName.toLowerCase()}@example.com`,
  typeLabel: 'Proposed Campaign',
  workflowStatus: 'Live',
  avatar: null,
  ...(postsAwaitingReview === undefined ? {} : { postsAwaitingReview }),
});

beforeEach(() => {
  requests = [];
  total = 0;
  founders = [];
  view = { matches: [], pool: [] };
  stylesheet = document.createElement('link');
  stylesheet.rel = 'stylesheet';
  stylesheet.href = '/admin-founders.css';
  document.head.appendChild(stylesheet);

  vi.stubGlobal('fetch', async (input: string, init?: RequestInit) => {
    const url = String(input);
    const method = init?.method ?? 'GET';
    const body = typeof init?.body === 'string' ? (JSON.parse(init.body) as Record<string, unknown>) : init?.body instanceof File ? { file: init.body.name } : null;
    requests.push({ url, method, body });

    if (url === '/api/admin/post-submissions/awaiting' && method === 'GET') return respond(200, { total, campaigns: {} });
    if (url === '/api/admin/founders' && method === 'GET') return respond(200, { founders });
    if (url === `/api/admin/campaigns/${CAMPAIGN}/matches` && method === 'GET') return respond(200, view);
    // What a post says, and its picture, changed by Admin while it waits (2026-12-03).
    const worded = /^\/api\/admin\/post-submissions\/([^/]+)\/words$/.exec(url);
    if (worded && method === 'PATCH' && body) {
      const words = { caption: (body['caption'] as string) || null, description: (body['description'] as string) || null };
      view = { ...view, matches: view.matches.map((row) => ({ ...row, posts: row.posts.map((one) => (one.id === worded[1] ? { ...one, ...words } : one)) })) };
      return respond(200, { post: { ...post({ id: worded[1]! }), ...words } });
    }
    const uploading = /^\/api\/admin\/post-submissions\/([^/]+)\/upload$/.exec(url);
    if (uploading && method === 'POST' && body) {
      return respond(200, { src: `/api/post-media/a-1/${String(body['hash'])}.png`, url: '/storage/incoming/post', requiredHeaders: {} });
    }
    if (url === '/storage/incoming/post' && method === 'PUT') return respond(201, {});
    const pictured = /^\/api\/admin\/post-submissions\/([^/]+)\/media$/.exec(url);
    if (pictured && method === 'PUT') return respond(200, { post: post({ id: pictured[1]! }) });
    const decided = /^\/api\/admin\/post-submissions\/([^/]+)\/decide$/.exec(url);
    if (decided && method === 'POST') {
      const status = body?.['outcome'] === 'accept' ? 'passed' : 'correction_needed';
      let answer: MatchPost | null = null;
      view = {
        ...view,
        matches: view.matches.map((row) => ({
          ...row,
          posts: row.posts.map((one) => (one.id === decided[1] ? (answer = { ...one, status }) : one)),
        })),
      };
      total = Math.max(0, total - 1);
      return respond(200, { post: answer, simDay: status === 'passed' ? 1 : null });
    }
    return respond(404, { error: 'not_found', title: 'No stub' });
  });
});

afterEach(() => {
  cleanup();
  stylesheet.remove();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const writes = () => requests.filter((request) => request.method !== 'GET').map((request) => [request.method, request.url, request.body]);

function renderTabs() {
  const router = createMemoryRouter(
    [{ path: '/admin/founders', element: <PanelShell><p>Inside</p></PanelShell> }],
    { initialEntries: ['/admin/founders'] },
  );
  render(<RouterProvider router={router} />);
}

describe('the dot on the Founders tab', () => {
  it('carries how many posts wait on Admin, and is not drawn at zero', async () => {
    total = 3;
    renderTabs();
    const tab = await screen.findByRole('link', { name: /^Founders\W+3 posts waiting for you to check$/ });
    expect(tab.querySelector('.count-dot')?.textContent).toContain('3');
    // The other tab carries no dot.
    expect(screen.getByRole('link', { name: 'Affiliates' }).querySelector('.count-dot')).toBeNull();
  });

  it('draws nothing when no post is waiting', async () => {
    total = 0;
    renderTabs();
    await waitFor(() => expect(requests.some((request) => request.url === '/api/admin/post-submissions/awaiting')).toBe(true));
    expect(screen.getByRole('link', { name: 'Founders' }).querySelector('.count-dot')).toBeNull();
  });
});

describe('the dot on a Founder’s row', () => {
  it('shows each Founder’s own count beside their name, and none at zero or from an older server', async () => {
    founders = [founderRow('Dana', 2), founderRow('Sam', 0), founderRow('Lina')];
    render(<Directory onOpenFounder={vi.fn()} />);
    const row = async (name: string) => (await screen.findByText(name)).closest('button')!;

    const dana = await row('Dana');
    expect(dana.querySelector('.count-dot [aria-hidden="true"]')?.textContent).toBe('2');
    expect(within(dana).getByText(', 2 posts waiting for you to check')).toBeInTheDocument();
    expect((await row('Sam')).querySelector('.count-dot')).toBeNull();
    expect((await row('Lina')).querySelector('.count-dot')).toBeNull();
  });
});

describe('the posts to check on a Founder’s page', () => {
  it('lists only the posts not checked yet, and accepts one from there', async () => {
    const user = userEvent.setup();
    view = {
      matches: [
        match({ posts: [post(), post({ id: 's-old', url: 'https://www.tiktok.com/@maya/video/0', status: 'passed' })] }),
        match({ associationId: 'a-2', prospectId: 'p-2', name: 'Omar Clips', handle: '@omar', posts: [] }),
      ],
      pool: [],
    };
    render(<PostsWaiting campaignId={CAMPAIGN} founderName="Dana" />);

    const block = await screen.findByRole('region', { name: 'Posts to check for Dana' });
    expect(within(block).getByText('1 waiting')).toBeInTheDocument();
    // The accepted one and the affiliate with nothing waiting are not here.
    const posts = within(block).getByRole('list', { name: 'Maya’s posts' });
    expect(within(posts).getAllByRole('listitem')).toHaveLength(1);
    expect(within(block).queryByText('Omar Clips')).toBeNull();

    await user.click(within(posts).getByRole('button', { name: 'Accept' }));

    expect(await within(block).findByRole('status')).toHaveTextContent('Maya’s TikTok post is accepted.');
    expect(writes()).toEqual([['POST', '/api/admin/post-submissions/s-1/decide', { outcome: 'accept' }]]);
    // Read again, nothing is left to check.
    expect(await within(block).findByText('Nothing else is waiting for you on Dana’s campaign.')).toBeInTheDocument();
    expect(within(block).getByText('None waiting')).toBeInTheDocument();
  });

  it('asks for a change in Admin’s own words', async () => {
    const user = userEvent.setup();
    view = { matches: [match({ posts: [post()] })], pool: [] };
    render(<PostsWaiting campaignId={CAMPAIGN} founderName="Dana" />);

    const block = await screen.findByRole('region', { name: 'Posts to check for Dana' });
    await user.click(within(block).getByRole('button', { name: 'Ask for a change' }));
    await user.type(within(block).getByLabelText('What should Maya change?'), 'Say it is a paid partnership.');
    await user.click(within(block).getByRole('button', { name: 'Send' }));

    expect(await within(block).findByRole('status')).toHaveTextContent('Maya was asked to change their TikTok post.');
    expect(writes()).toEqual([
      ['POST', '/api/admin/post-submissions/s-1/decide', { outcome: 'ask_for_change', detail: 'Say it is a paid partnership.' }],
    ]);
  });

  it('tells the tab’s dot to read again once a post is decided', async () => {
    const user = userEvent.setup();
    total = 1;
    view = { matches: [match({ posts: [post()] })], pool: [] };
    const router = createMemoryRouter(
      [{ path: '/admin/founders/:id', element: <PanelShell><PostsWaiting campaignId={CAMPAIGN} founderName="Dana" /></PanelShell> }],
      { initialEntries: ['/admin/founders/p'] },
    );
    render(<RouterProvider router={router} />);

    await screen.findByRole('link', { name: /^Founders\W+1 post waiting for you to check$/ });
    await user.click(await screen.findByRole('button', { name: 'Accept' }));
    await waitFor(() => expect(screen.getByRole('link', { name: 'Founders' }).querySelector('.count-dot')).toBeNull());
  });

  it('changes what a waiting post says, and replaces its picture, from there (2026-12-03)', async () => {
    // The owner: "admin should be able to edit these and replace the image itself".
    const user = userEvent.setup();
    // jsdom's files can't be read for their checksum; the browser's can.
    vi.spyOn(founderApi, 'fileChecksum').mockResolvedValue('c'.repeat(64));
    view = { matches: [match({ posts: [post({ caption: 'This caption is my caption for this post', description: 'This is my description' })] })], pool: [] };
    render(<PostsWaiting campaignId={CAMPAIGN} founderName="Dana" />);
    const block = await screen.findByRole('region', { name: 'Posts to check for Dana' });

    await user.click(within(block).getByRole('button', { name: 'Edit caption and description' }));
    const words = within(block).getByRole('form', { name: 'What TikTok post says' });
    await user.clear(within(words).getByRole('textbox', { name: 'Caption' }));
    await user.type(within(words).getByRole('textbox', { name: 'Caption' }), 'A better caption');
    await user.click(within(words).getByRole('button', { name: 'Save' }));
    expect(await within(block).findByRole('status')).toHaveTextContent('What Maya’s TikTok post says is saved.');
    expect(await within(block).findByText('A better caption')).toBeInTheDocument();

    await user.upload(within(block).getByLabelText('New picture for TikTok post'), new File([new Uint8Array([1, 2, 3])], 'cover.png', { type: 'image/png' }));
    expect(await within(block).findByText('Maya’s TikTok post has its new picture.')).toBeInTheDocument();
    expect(writes().map(([method, url]) => `${method} ${url}`)).toEqual([
      'PATCH /api/admin/post-submissions/s-1/words',
      'POST /api/admin/post-submissions/s-1/upload',
      'PUT /storage/incoming/post',
      'PUT /api/admin/post-submissions/s-1/media',
    ]);
    // Still waiting: its two answers are where they were.
    expect(within(block).getByRole('button', { name: 'Accept' })).toBeInTheDocument();
  });

  it('shows what the affiliate wrote about a post handed in as a file, which has no link to read it by', async () => {
    view = {
      matches: [match({
        name: 'AI @ Penn',
        handle: '@aiclubpenn',
        platform: 'student',
        posts: [post({ channel: 'student', url: '/api/admin/post-submissions/s-1/file', caption: 'Our first meeting of the term', description: 'Shared in the club’s GroupMe and on the board in Levine Hall.' })],
      })],
      pool: [],
    };
    render(<PostsWaiting campaignId={CAMPAIGN} founderName="Dana" />);
    const block = await screen.findByRole('region', { name: 'Posts to check for Dana' });
    expect(within(block).getByText('Our first meeting of the term')).toBeInTheDocument();
    expect(within(block).getByText('Shared in the club’s GroupMe and on the board in Levine Hall.')).toBeInTheDocument();
  });

  it('draws nothing while no post is waiting', async () => {
    view = { matches: [match({ posts: [post({ status: 'passed' })] })], pool: [] };
    const { container } = render(<PostsWaiting campaignId={CAMPAIGN} founderName="Dana" />);
    await waitFor(() => expect(requests.some((request) => request.url.endsWith('/matches'))).toBe(true));
    expect(container).toBeEmptyDOMElement();
  });
});
