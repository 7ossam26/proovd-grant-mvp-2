/**
 * The Admin side of matches (2026-11-16): the affiliates block on a Founder's
 * Application review, and the Affiliates tab. `fetch` is stubbed at the network
 * boundary, so every assertion about a write is an assertion about the request.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { readVideoAddress, type ShowcaseVideo } from '@proovd/shared';
import { AffiliatesPanel } from './AffiliatesPanel.js';
import { CampaignMatchesSection } from './CampaignMatches.js';
import { channelLabel, percentFrom, type AdminMatch, type AffiliateListRow, type AffiliateRecord, type CampaignMatches, type MatchPost, type PoolAffiliate } from './api.js';

// jsdom has no canvas to shrink a picture on: the resize stands in, and says what it was given.
const PHOTO = 'data:image/webp;base64,UklGRhIAAABXRUJQVlA4IAYAAAAwAQCdASoBAAEAAkA0JaQAA3AA/vuUAAA=';
vi.mock('../photo.js', () => ({
  photoDataUrl: vi.fn(async (file: File) => (file.name.endsWith('.png') ? PHOTO : Promise.reject(new Error('That photo is too large even when shrunk. Try a smaller one.')))),
  showcasePictureDataUrl: vi.fn(async (file: File) => (file.name.endsWith('.png') ? PHOTO : Promise.reject(new Error('That picture is too large even when shrunk. Try a smaller one.')))),
  // A picture the server read from its address: cropped and shrunk as an upload is. Here it says which it was given.
  photoFromDataUrl: vi.fn(async (dataUrl: string) => `${dataUrl}#shrunk`),
}));

/** An episode in Apple's directory, as the lookup lists it. */
const appleEpisode = (n: number, title: string) => ({
  url: `https://podcasts.apple.com/us/podcast/id1691595080?i=${1000 + n}`, platform: 'apple', title, thumbnail: `https://is1-ssl.mzstatic.com/image/thumb/Podcasts1/v4/aa/bb/ep${n}.jpg/600x600bb.jpg`,
  views: null, likes: null, publishedAt: `2026-10-${String((n % 28) + 1).padStart(2, '0')}T09:00:00.000Z`,
});

/** The stand-in server's whole reading of a post, by its address. */
const readPostAnswer = (url: string) => ({
  url,
  title: url.endsWith('/older') ? 'Older and wiser' : 'Budgeting on a student loan',
  site: 'Maya Speaks',
  publishedAt: '2026-11-01T09:00:00.000Z',
  cover: url.endsWith('/older') ? null : 'https://mayaspeaks.example/wallet.jpg',
  body: [{ kind: 'heading', text: 'Start with rent' }, { kind: 'paragraph', text: 'Rent comes first, then food.' }, { kind: 'bullet', text: 'Rent' }, { kind: 'bullet', text: 'Food' }],
  cut: false,
});

/** A video on the stand-in YouTube channel, as its feed lists it, and as the showcase keeps it. */
const listed = (n: number) => ({ ...kept(n), views: n * 1000, likes: n * 10, publishedAt: `2026-11-1${n}T10:00:00+00:00` });
const kept = (n: number): ShowcaseVideo => ({ url: `https://www.youtube.com/watch?v=${String(n).repeat(11)}`, platform: 'youtube', title: `Video ${n}`, thumbnail: `https://i.ytimg.com/vi/${String(n).repeat(11)}/hqdefault.jpg` });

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
/** What saving an affiliate's showcase is refused with, when a test wants only that write refused. */
let refuseShowcase: { status: number; body: unknown } | null = null;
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
  refuseShowcase = null;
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
    // One post, read whole; a blog's front page is not one.
    if (url === '/api/admin/affiliate-channel/post' && method === 'POST') {
      if (body?.['url'] === 'https://mayaspeaks.example/') {
        return respond(422, { error: 'not_a_post', title: 'That post could not be read', whatHappened: 'That is the blog’s front page, not one of its posts.', next: 'Put it in the link at the top to choose from its posts, or paste the address of one post.' });
      }
      return respond(200, { post: readPostAnswer(String(body?.['url'])) });
    }
    // One of a website's pictures, passed on by Proovd's own server for the browser to draw and shrink.
    if (url.startsWith('/api/admin/affiliate-channel/site-picture?url=')) {
      return { ok: true, status: 200, json: async () => ({}), blob: async () => new Blob(['picture'], { type: 'image/jpeg' }) } as unknown as Response;
    }
    // A picture read from its own address on a platform's picture host.
    if (url === '/api/admin/affiliate-channel/picture' && method === 'POST') {
      return String(body?.['url']).includes('tiktokcdn.com')
        ? respond(200, { picture: 'data:image/jpeg;base64,BIGPICTURE' })
        : respond(400, { error: 'invalid_value', title: 'That picture could not be read', whatHappened: 'That is not the address of a picture on YouTube, TikTok or Instagram.', next: 'Right-click their profile picture there and copy the image’s address, or upload the picture instead.' });
    }
    // A channel read from its address: YouTube and TikTok list their videos and say who they are; Instagram gives only the name in its address.
    if (url === '/api/admin/affiliate-channel/videos' && method === 'POST') {
      // A podcast Apple's directory also has: its episodes, listed from there.
      if (String(body?.['url']).includes('1Ii04MZEAoxLdHnjRtd5cG')) {
        return respond(200, {
          platform: 'spotify', listed: true, audience: null, sitePictures: [], posts: [], feed: null,
          videos: [...Array.from({ length: 20 }, (_, at) => appleEpisode(at + 1, `Audit number ${at + 1}`)), appleEpisode(99, 'Financial Audit’s Marriage From Hell')],
          suggested: [{ label: 'Episodes', value: '441' }, { label: 'Episodes a week', value: '2.8' }],
          profile: { handle: null, name: 'Financial Audit', photo: 'data:image/jpeg;base64,SHOWART' },
          note: 'Spotify only shows Proovd a show’s latest episode, so these are from Apple Podcasts, where the same show is listed. A Founder hears them in Apple’s player.',
        });
      }
      // A blog: its latest posts, from its feed.
      if (String(body?.['url']).includes('mayaspeaks.example')) {
        return respond(200, {
          platform: 'other', listed: false, audience: null, videos: [], sitePictures: [], note: null,
          suggested: [{ label: 'Posts a week', value: '1' }],
          profile: { handle: null, name: 'Maya Speaks', photo: null },
          feed: 'https://mayaspeaks.example/feed/',
          posts: [
            { url: 'https://mayaspeaks.example/budgeting', title: 'Budgeting on a student loan', publishedAt: '2026-11-01T09:00:00.000Z', excerpt: 'Rent comes first.', cover: 'https://mayaspeaks.example/wallet.jpg' },
            { url: 'https://mayaspeaks.example/older', title: 'Older and wiser', publishedAt: '2026-10-18T09:00:00.000Z', excerpt: null, cover: null },
          ],
        });
      }
      // A podcast: Spotify gives its show's name and art, and its latest episode alone.
      if (String(body?.['url']).includes('spotify.com')) {
        return respond(200, {
          platform: 'spotify', listed: true, audience: null, suggested: [], sitePictures: [],
          videos: [{ url: 'https://open.spotify.com/episode/7ywcdUyAXA3dNFKU4xjFeY', platform: 'spotify', title: '#12 Budgeting', thumbnail: PHOTO, views: null, likes: null, publishedAt: '2026-11-11T00:06:00.000Z' }],
          profile: { handle: null, name: 'Money Talks', photo: 'data:image/jpeg;base64,SHOWART' },
          note: 'Spotify only gives a show’s latest episode this way. For more, paste each episode’s own address below.',
        });
      }
      // A club's own website: the pictures on it, by their addresses.
      if (String(body?.['url']).includes('financesoc.example')) {
        return respond(200, {
          platform: 'other', listed: false, audience: null, suggested: [], videos: [], note: null,
          profile: { handle: null, name: 'Finance Society', photo: null },
          sitePictures: ['https://financesoc.example/photos/fair.jpg', 'https://financesoc.example/photos/team.png'],
        });
      }
      if (String(body?.['url']).includes('tiktok.com')) {
        return respond(200, {
          platform: 'tiktok', listed: true, audience: '9M followers', note: null, sitePictures: [],
          videos: [1, 2].map(n => ({ url: `https://www.tiktok.com/@linacooks/video/713742396598259230${n}`, platform: 'tiktok', title: `Clip ${n}`, thumbnail: PHOTO, views: n * 1000, likes: null, publishedAt: `2026-11-1${n}T10:00:00.000Z` })),
          // TikTok gives views and when each was posted, and their likes in all: none for one video.
          suggested: [{ label: 'Average views', value: '31K' }, { label: 'Total likes', value: '108M' }, { label: 'Posts a week', value: '5.4' }],
          profile: { handle: '@linacooks', name: 'Lina Cooks', photo: 'data:image/jpeg;base64,SMALL' },
        });
      }
      return String(body?.['url']).includes('youtube.com')
        ? respond(200, { platform: 'youtube', listed: true, videos: [1, 2, 3, 4].map(listed), suggested: [{ label: 'Average views', value: '5K' }, { label: 'Engagement rate', value: '4%' }], audience: '12.4K subscribers', profile: { handle: '@linacooksyt', name: 'Lina Cooks', photo: PHOTO }, sitePictures: [], note: null })
        : respond(200, { platform: 'instagram', listed: false, videos: [], suggested: [], audience: null, profile: { handle: '@linacooks', name: null, photo: null }, sitePictures: [], note: 'Instagram does not let Proovd read a channel’s reels. Paste the addresses of three of their videos instead.' });
    }
    if (url === '/api/admin/affiliate-channel/video' && method === 'POST') {
      const address = readVideoAddress(String(body?.['url']));
      return address
        ? respond(200, { video: { url: address.url, platform: address.platform, title: null, thumbnail: null }, playable: address.embed !== null })
        : respond(400, { error: 'invalid_value', title: 'That video could not be read', whatHappened: 'That is not the address of a video.' });
    }
    if (/^\/api\/admin\/creators\/[^/]+\/showcase$/.test(url) && method === 'PUT' && body) {
      if (refuseShowcase) return respond(refuseShowcase.status, refuseShowcase.body);
      if (record) record = { ...record, showcase: body as unknown as NonNullable<AffiliateRecord['showcase']> };
      return respond(200, { showcase: body });
    }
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

describe('what an affiliate has to show a Founder', () => {
  const renderPanel = (path = '/admin/creators') => {
    const router = createMemoryRouter([{ path: '/admin/creators/:prospectId?', element: <AffiliatesPanel /> }], { initialEntries: [path] });
    render(<RouterProvider router={router} />);
    return router;
  };

  const openAdd = async (user: ReturnType<typeof userEvent.setup>) => {
    await user.click(await screen.findByRole('button', { name: 'Add affiliate' }));
    const dialog = screen.getByRole('dialog', { name: 'Add affiliate' });
    await user.type(within(dialog).getByRole('textbox', { name: 'Name' }), 'Lina Farouk');
    await user.type(within(dialog).getByRole('textbox', { name: 'Email' }), 'lina@example.com');
    await user.type(within(dialog).getByRole('textbox', { name: 'Handle' }), '@linacooks');
    return dialog;
  };
  const LINA = { legalName: 'Lina Farouk', publicHandle: '@linacooks', email: 'lina@example.com' };

  it('reads a YouTube channel in Add affiliate, takes three of its videos and its numbers, and saves them with the new affiliate', async () => {
    const user = userEvent.setup();
    const router = renderPanel();
    const dialog = await openAdd(user);
    await user.selectOptions(within(dialog).getByRole('combobox', { name: 'Channel' }), 'youtube');
    // The numbers a Founder asks of a social channel are waiting to be filled.
    expect(within(dialog).getAllByRole('textbox', { name: /^What number \d counts$/ }).map(field => (field as HTMLInputElement).value))
      .toEqual(['Average views', 'Average likes', 'Engagement rate', 'Posts a week']);

    await user.type(within(dialog).getByRole('textbox', { name: 'Channel link' }), 'https://www.youtube.com/@linacooks');
    await user.click(within(dialog).getByRole('button', { name: 'Find their videos' }));
    const picks = within(await within(dialog).findByRole('list', { name: 'Videos on their channel' })).getAllByRole('button');
    expect(picks.map(pick => pick.textContent)).toEqual(['Video 11K views · 11 Nov', 'Video 22K views · 12 Nov', 'Video 33K views · 13 Nov', 'Video 44K views · 14 Nov']);
    await user.click(picks[0]!);
    await user.click(picks[1]!);
    await user.click(picks[3]!);
    // Three is all a Founder is shown: a fourth cannot be chosen until one comes off.
    expect(picks.map(pick => [pick.getAttribute('aria-pressed'), (pick as HTMLButtonElement).disabled])).toEqual([['true', false], ['true', false], ['false', true], ['true', false]]);
    expect(within(dialog).getByText('Their latest 4 videos on YouTube. 3 of 3 chosen.')).toBeTruthy();
    expect(within(within(dialog).getByRole('list', { name: 'Chosen videos' })).getAllByRole('link').map(link => link.getAttribute('href'))).toEqual([kept(1).url, kept(2).url, kept(4).url]);
    // The audience the channel states fills the field that was left empty; the handle Admin typed is left as typed.
    expect((within(dialog).getByRole('textbox', { name: 'Audience size' }) as HTMLInputElement).value).toBe('12.4K subscribers');
    expect((within(dialog).getByRole('textbox', { name: 'Handle' }) as HTMLInputElement).value).toBe('@linacooks');
    // Its picture is offered as their profile picture.
    expect(within(dialog).getByRole('img', { name: 'Their profile picture' }).getAttribute('src')).toBe(PHOTO);
    // What the channel says is said in one line, its followers first; the numbers are taken with one press.
    expect(within(dialog).getByText('Read from their channel: 12.4K subscribers, average views 5K, engagement rate 4%.')).toBeTruthy();
    await user.click(within(dialog).getByRole('button', { name: 'Use these numbers' }));
    expect((within(dialog).getByRole('textbox', { name: 'Average views' }) as HTMLInputElement).value).toBe('5K');

    await user.click(within(dialog).getByRole('button', { name: 'Add affiliate' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/admin/creators/p-9'));
    expect(writes()).toEqual([
      ['POST', '/api/admin/affiliate-channel/videos', { url: 'https://www.youtube.com/@linacooks' }],
      ['POST', '/api/admin/creators', { ...LINA, platform: 'youtube', channelReference: 'https://www.youtube.com/@linacooks', audienceSize: '12.4K subscribers' }],
      // Their own write, straight after: the rows left empty are left out.
      ['PUT', '/api/admin/creators/p-9/showcase', { posts: [], messages: [], channels: [], videos: [kept(1), kept(2), kept(4)], pictures: [], stats: [{ label: 'Average views', value: '5K' }, { label: 'Engagement rate', value: '4%' }] }],
      // And the channel's picture, as their profile picture.
      ['PUT', '/api/admin/creators/p-9/photo', { photo: PHOTO }],
    ]);
  });

  it('fills the handle and the channel from their channel where they were left empty, and leaves its picture out when told to', async () => {
    const user = userEvent.setup();
    const router = renderPanel();
    await user.click(await screen.findByRole('button', { name: 'Add affiliate' }));
    const dialog = screen.getByRole('dialog', { name: 'Add affiliate' });
    await user.type(within(dialog).getByRole('textbox', { name: 'Name' }), 'Lina Farouk');
    await user.type(within(dialog).getByRole('textbox', { name: 'Email' }), 'lina@example.com');
    await user.type(within(dialog).getByRole('textbox', { name: 'Channel link' }), 'https://www.youtube.com/@linacooksyt');
    await user.click(within(dialog).getByRole('button', { name: 'Find their videos' }));
    await within(dialog).findByRole('list', { name: 'Videos on their channel' });
    // What the channel says of itself, where nothing was typed or chosen.
    expect((within(dialog).getByRole('textbox', { name: 'Handle' }) as HTMLInputElement).value).toBe('@linacooksyt');
    expect((within(dialog).getByRole('combobox', { name: 'Channel' }) as HTMLSelectElement).value).toBe('youtube');
    // With the channel known, the numbers are a social channel's four.
    expect(within(dialog).getAllByRole('textbox', { name: /^What number \d counts$/ })).toHaveLength(4);
    // Never the affiliate's name: that is theirs, not their channel's.
    expect((within(dialog).getByRole('textbox', { name: 'Name' }) as HTMLInputElement).value).toBe('Lina Farouk');

    await user.click(within(dialog).getByRole('button', { name: 'Don’t use it' }));
    expect(within(dialog).queryByRole('img', { name: 'Their profile picture' })).toBeNull();
    await user.click(within(dialog).getByRole('button', { name: 'Add affiliate' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/admin/creators/p-9'));
    expect(writes().slice(1)).toEqual([
      ['POST', '/api/admin/creators', { legalName: 'Lina Farouk', publicHandle: '@linacooksyt', email: 'lina@example.com', platform: 'youtube', channelReference: 'https://www.youtube.com/@linacooksyt', audienceSize: '12.4K subscribers' }],
    ]);
  });

  it('says so when a channel cannot be read, and takes a video by its own link, pictures and a club’s own numbers', async () => {
    const user = userEvent.setup();
    const router = renderPanel();
    const dialog = await openAdd(user);
    await user.type(within(dialog).getByRole('textbox', { name: 'Channel link' }), 'https://www.instagram.com/linacooks/');
    await user.click(within(dialog).getByRole('button', { name: 'Find their videos' }));
    expect((await within(dialog).findByText(/Instagram does not let Proovd read a channel’s reels/)).getAttribute('role')).toBe('status');
    expect(within(dialog).queryByRole('list', { name: 'Videos on their channel' })).toBeNull();

    // By its own link, with the tracking left off; a video with no still of its own can be given a cover.
    await user.type(within(dialog).getByRole('textbox', { name: 'Or add one video by its link' }), 'https://www.tiktok.com/@linacooks/video/7137423965982592302?lang=en');
    await user.click(within(dialog).getByRole('button', { name: 'Add video' }));
    const chosen = await within(dialog).findByRole('list', { name: 'Chosen videos' });
    expect(within(chosen).getByRole('link').getAttribute('href')).toBe('https://www.tiktok.com/@linacooks/video/7137423965982592302');
    await user.upload(within(chosen).getByLabelText('Cover picture for video 1'), new File(['x'], 'cover.png', { type: 'image/png' }));
    expect(await within(chosen).findByText('Change its cover')).toBeTruthy();
    // A channel's own address is not a video, and says so beside the field.
    await user.type(within(dialog).getByRole('textbox', { name: 'Or add one video by its link' }), 'https://www.tiktok.com/@linacooks');
    await user.click(within(dialog).getByRole('button', { name: 'Add video' }));
    expect((await within(dialog).findByRole('alert')).textContent).toContain('That is not the address of a video.');

    // Pictures, for an affiliate with nothing to link; and one number of their own.
    await user.upload(within(dialog).getByLabelText('Upload pictures'), new File(['x'], 'club.png', { type: 'image/png' }));
    expect(await within(dialog).findByRole('img', { name: 'Picture 1' })).toBeTruthy();
    // The link said Instagram, so the rows are a social channel's: the first is renamed to a number of their own.
    const counted = within(dialog).getByRole('textbox', { name: 'What number 1 counts' });
    await user.clear(counted);
    await user.type(counted, 'Members');
    await user.type(within(dialog).getByRole('textbox', { name: 'Members' }), '240');

    await user.click(within(dialog).getByRole('button', { name: 'Add affiliate' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/admin/creators/p-9'));
    expect(writes().slice(-2)).toEqual([
      // The channel is known from its link, though nothing of it could be read.
      ['POST', '/api/admin/creators', { ...LINA, platform: 'instagram', channelReference: 'https://www.instagram.com/linacooks/' }],
      ['PUT', '/api/admin/creators/p-9/showcase', { posts: [], messages: [], channels: [],
        videos: [{ url: 'https://www.tiktok.com/@linacooks/video/7137423965982592302', platform: 'tiktok', title: null, thumbnail: PHOTO }],
        pictures: [PHOTO],
        stats: [{ label: 'Members', value: '240' }],
      }],
    ]);
  });

  it('reads a TikTok channel: its videos, its followers and its likes in all, and takes a full-size picture by its link', async () => {
    const user = userEvent.setup();
    const router = renderPanel();
    await user.click(await screen.findByRole('button', { name: 'Add affiliate' }));
    const dialog = screen.getByRole('dialog', { name: 'Add affiliate' });
    await user.type(within(dialog).getByRole('textbox', { name: 'Name' }), 'Lina Farouk');
    await user.type(within(dialog).getByRole('textbox', { name: 'Email' }), 'lina@example.com');
    await user.type(within(dialog).getByRole('textbox', { name: 'Channel link' }), 'https://www.tiktok.com/@linacooks');
    await user.click(within(dialog).getByRole('button', { name: 'Find their videos' }));
    const picks = within(await within(dialog).findByRole('list', { name: 'Videos on their channel' })).getAllByRole('button');
    expect(within(dialog).getByText('Their latest 2 videos on TikTok. 0 of 3 chosen.')).toBeTruthy();
    await user.click(picks[0]!);
    // Its followers fill the audience size, and are said with what else it gave.
    expect((within(dialog).getByRole('textbox', { name: 'Audience size' }) as HTMLInputElement).value).toBe('9M followers');
    expect(within(dialog).getByText('Read from their channel: 9M followers, average views 31K, total likes 108M, posts a week 5.4.')).toBeTruthy();
    // TikTok has no average likes: its likes in all take that row, and the row it has nothing for stays empty.
    await user.click(within(dialog).getByRole('button', { name: 'Use these numbers' }));
    expect(within(dialog).getAllByRole('textbox', { name: /^What number \d counts$/ }).map(field => (field as HTMLInputElement).value))
      .toEqual(['Average views', 'Total likes', 'Engagement rate', 'Posts a week']);
    expect((within(dialog).getByRole('textbox', { name: 'Total likes' }) as HTMLInputElement).value).toBe('108M');
    expect((within(dialog).getByRole('textbox', { name: 'Engagement rate' }) as HTMLInputElement).value).toBe('');

    // The picture it gave is the small one. The full-size one is read from its own address, pasted.
    expect(within(dialog).getByRole('img', { name: 'Their profile picture' }).getAttribute('src')).toBe('data:image/jpeg;base64,SMALL');
    const link = within(dialog).getByRole('textbox', { name: 'Or paste the link of their picture' });
    await user.type(link, 'https://example.org/picture.jpg');
    await user.click(within(dialog).getByRole('button', { name: 'Use this picture' }));
    expect((await within(dialog).findByRole('alert')).textContent).toContain('That is not the address of a picture on YouTube, TikTok or Instagram.');
    await user.clear(link);
    await user.type(link, 'https://p16-common-sign.tiktokcdn.com/avatar~tplv-tiktokx-cropcenter:1080:1080.jpeg?x-signature=abc');
    await user.click(within(dialog).getByRole('button', { name: 'Use this picture' }));
    // Cropped and shrunk in the browser, as an uploaded picture is.
    await waitFor(() => expect(within(dialog).getByRole('img', { name: 'Their profile picture' }).getAttribute('src')).toBe('data:image/jpeg;base64,BIGPICTURE#shrunk'));
    expect((link as HTMLInputElement).value).toBe('');
    // Or uploaded.
    await user.upload(within(dialog).getByLabelText('Upload a profile picture'), new File(['x'], 'lina.png', { type: 'image/png' }));
    await waitFor(() => expect(within(dialog).getByRole('img', { name: 'Their profile picture' }).getAttribute('src')).toBe(PHOTO));

    await user.click(within(dialog).getByRole('button', { name: 'Add affiliate' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/admin/creators/p-9'));
    expect(writes().slice(-3)).toEqual([
      ['POST', '/api/admin/creators', { legalName: 'Lina Farouk', publicHandle: '@linacooks', email: 'lina@example.com', platform: 'tiktok', channelReference: 'https://www.tiktok.com/@linacooks', audienceSize: '9M followers' }],
      ['PUT', '/api/admin/creators/p-9/showcase', { posts: [], messages: [], channels: [],
        videos: [{ url: 'https://www.tiktok.com/@linacooks/video/7137423965982592301', platform: 'tiktok', title: 'Clip 1', thumbnail: PHOTO }],
        pictures: [],
        stats: [{ label: 'Average views', value: '31K' }, { label: 'Total likes', value: '108M' }, { label: 'Posts a week', value: '5.4' }],
      }],
      ['PUT', '/api/admin/creators/p-9/photo', { photo: PHOTO }],
    ]);
  });

  it('reads a podcast from its show on Spotify: the latest episode, more by their links, and the show’s art', async () => {
    const user = userEvent.setup();
    const router = renderPanel();
    const dialog = await openAdd(user);
    await user.type(within(dialog).getByRole('textbox', { name: 'Channel link' }), 'https://open.spotify.com/show/2MAi0BvDc6GTFvKFPXnkCL');
    // The button says what the link will be read for.
    await user.click(within(dialog).getByRole('button', { name: 'Find their episodes' }));
    const picks = within(await within(dialog).findByRole('list', { name: 'Videos on their channel' })).getAllByRole('button');
    expect(picks.map(pick => pick.textContent)).toEqual(['#12 Budgeting11 Nov']);
    expect(within(dialog).getByText('Their latest episode on Spotify. 0 of 3 chosen.')).toBeTruthy();
    // Said plainly: one is all Spotify gives, and where the rest go.
    expect(within(dialog).getByText('Spotify only gives a show’s latest episode this way. For more, paste each episode’s own address below.')).toBeTruthy();
    await user.click(picks[0]!);
    // Another, by its own link, wherever it was copied from.
    await user.type(within(dialog).getByRole('textbox', { name: 'Or add one video by its link' }), 'https://open.spotify.com/intl-fr/episode/1AbcDefGhiJklMnoPqrStu?si=x');
    await user.click(within(dialog).getByRole('button', { name: 'Add video' }));
    await waitFor(() => expect(within(within(dialog).getByRole('list', { name: 'Chosen videos' })).getAllByRole('link')).toHaveLength(2));
    // A show on Spotify is a podcast, and its art is their picture.
    expect((within(dialog).getByRole('combobox', { name: 'Channel' }) as HTMLSelectElement).value).toBe('podcast');
    expect(within(dialog).getByRole('img', { name: 'Their profile picture' }).getAttribute('src')).toBe('data:image/jpeg;base64,SHOWART');
    // A show's name is not a handle: the one Admin typed stays.
    expect((within(dialog).getByRole('textbox', { name: 'Handle' }) as HTMLInputElement).value).toBe('@linacooks');

    await user.click(within(dialog).getByRole('button', { name: 'Add affiliate' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/admin/creators/p-9'));
    expect(writes().slice(-3)).toEqual([
      ['POST', '/api/admin/creators', { ...LINA, platform: 'podcast', channelReference: 'https://open.spotify.com/show/2MAi0BvDc6GTFvKFPXnkCL' }],
      ['PUT', '/api/admin/creators/p-9/showcase', { posts: [], messages: [], channels: [],
        videos: [
          { url: 'https://open.spotify.com/episode/7ywcdUyAXA3dNFKU4xjFeY', platform: 'spotify', title: '#12 Budgeting', thumbnail: PHOTO },
          { url: 'https://open.spotify.com/episode/1AbcDefGhiJklMnoPqrStu', platform: 'spotify', title: null, thumbnail: null },
        ],
        pictures: [],
        stats: [],
      }],
      ['PUT', '/api/admin/creators/p-9/photo', { photo: 'data:image/jpeg;base64,SHOWART' }],
    ]);
  });

  it('shows a club’s own website’s pictures to choose from, for their pictures and their profile picture', async () => {
    const user = userEvent.setup();
    const router = renderPanel();
    const dialog = await openAdd(user);
    await user.type(within(dialog).getByRole('textbox', { name: 'Channel link' }), 'https://financesoc.example/about');
    await user.click(within(dialog).getByRole('button', { name: 'Read their site' }));
    const site = await within(dialog).findByRole('list', { name: 'Pictures on their site' });
    expect(within(dialog).getByText('Finance Society: pictures found on their site. Choose from them under Pictures below.')).toBeTruthy();
    // Each is drawn through Proovd's own server, never from the site itself.
    expect(Array.from(site.querySelectorAll('img')).map(image => image.getAttribute('src'))).toEqual([
      `/api/admin/affiliate-channel/site-picture?url=${encodeURIComponent('https://financesoc.example/photos/fair.jpg')}`,
      `/api/admin/affiliate-channel/site-picture?url=${encodeURIComponent('https://financesoc.example/photos/team.png')}`,
    ]);
    // A website has no videos to list, and is no channel to record.
    expect(within(dialog).queryByRole('list', { name: 'Videos on their channel' })).toBeNull();
    expect((within(dialog).getByRole('combobox', { name: 'Channel' }) as HTMLSelectElement).value).toBe('');

    // One for their pictures: shrunk in the browser, and kept. Chosen again, it comes back off.
    const first = within(site).getByRole('button', { name: 'Picture 1 on their site' });
    await user.click(first);
    await waitFor(() => expect(first.getAttribute('aria-pressed')).toBe('true'));
    expect(within(dialog).getByText('On their site. 1 of 3 chosen.')).toBeTruthy();
    expect(within(within(dialog).getByRole('list', { name: 'Pictures' })).getByRole('img', { name: 'Picture 1' }).getAttribute('src')).toBe(PHOTO);
    await user.click(first);
    await waitFor(() => expect(first.getAttribute('aria-pressed')).toBe('false'));
    expect(within(dialog).queryByRole('list', { name: 'Pictures' })).toBeNull();
    await user.click(first);
    await waitFor(() => expect(first.getAttribute('aria-pressed')).toBe('true'));
    // Another as their profile picture.
    await user.click(within(site).getByRole('button', { name: 'Use picture 2 as their profile picture' }));
    await waitFor(() => expect(within(dialog).getByRole('img', { name: 'Their profile picture' }).getAttribute('src')).toBe(PHOTO));
    // An icon or a spacer, once it has loaded and shown how small it is, is not offered.
    const tiny = site.querySelectorAll('img')[1]!;
    Object.defineProperty(tiny, 'naturalWidth', { value: 32 });
    Object.defineProperty(tiny, 'naturalHeight', { value: 32 });
    fireEvent.load(tiny);
    await waitFor(() => expect(within(site).queryByRole('button', { name: 'Picture 2 on their site' })).toBeNull());

    await user.click(within(dialog).getByRole('button', { name: 'Add affiliate' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/admin/creators/p-9'));
    expect(writes().slice(-3)).toEqual([
      ['POST', '/api/admin/creators', { ...LINA, channelReference: 'https://financesoc.example/about' }],
      ['PUT', '/api/admin/creators/p-9/showcase', { posts: [], messages: [], channels: [], videos: [], pictures: [PHOTO], stats: [] }],
      ['PUT', '/api/admin/creators/p-9/photo', { photo: PHOTO }],
    ]);
  });

  it('lists a Spotify show’s episodes from Apple, searched by title, and keeps one as an Apple episode', async () => {
    const user = userEvent.setup();
    const router = renderPanel();
    const dialog = await openAdd(user);
    await user.type(within(dialog).getByRole('textbox', { name: 'Channel link' }), 'https://open.spotify.com/show/1Ii04MZEAoxLdHnjRtd5cG?si=c1c3fc3eed32446c');
    await user.click(within(dialog).getByRole('button', { name: 'Find their episodes' }));
    const grid = await within(dialog).findByRole('list', { name: 'Videos on their channel' });
    expect(within(grid).getAllByRole('button')).toHaveLength(21);
    // Where they are from, said plainly.
    expect(within(dialog).getByText('Their latest 21 episodes on Apple Podcasts. 0 of 3 chosen.')).toBeTruthy();
    expect(within(dialog).getByText(/so these are from Apple Podcasts, where the same show is listed/)).toBeTruthy();
    // A long list is searched by title.
    await user.type(within(dialog).getByRole('searchbox', { name: 'Find one by its title' }), 'marriage');
    expect(within(grid).getAllByRole('button').map((button) => button.textContent?.split(/\d{1,2} \w{3}$/)[0])).toEqual(['Financial Audit’s Marriage From Hell']);
    expect(within(dialog).getByText('1 of 21')).toBeTruthy();
    await user.click(within(grid).getByRole('button'));
    await user.clear(within(dialog).getByRole('searchbox', { name: 'Find one by its title' }));
    await user.type(within(dialog).getByRole('searchbox', { name: 'Find one by its title' }), 'nothing like it');
    expect(within(dialog).getByText('None has that in its title.')).toBeTruthy();
    // A show is a podcast, and its numbers are offered.
    expect((within(dialog).getByRole('combobox', { name: 'Channel' }) as HTMLSelectElement).value).toBe('podcast');
    expect(within(dialog).getByText('Read from their channel: episodes 441, episodes a week 2.8.')).toBeTruthy();

    await user.click(within(dialog).getByRole('button', { name: 'Add affiliate' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/admin/creators/p-9'));
    const saved = writes().find(([method, url]) => method === 'PUT' && url === '/api/admin/creators/p-9/showcase')?.[2] as { videos: unknown[] };
    expect(saved.videos).toEqual([{ url: 'https://podcasts.apple.com/us/podcast/id1691595080?i=1099', platform: 'apple', title: 'Financial Audit’s Marriage From Hell', thumbnail: 'https://is1-ssl.mzstatic.com/image/thumb/Podcasts1/v4/aa/bb/ep99.jpg/600x600bb.jpg' }]);
  });

  it('lists a blog’s posts, reads a chosen one whole, and keeps it with its picture shrunk', async () => {
    const user = userEvent.setup();
    const router = renderPanel();
    const dialog = await openAdd(user);
    await user.type(within(dialog).getByRole('textbox', { name: 'Channel link' }), 'https://mayaspeaks.example/');
    await user.click(within(dialog).getByRole('button', { name: 'Read their site' }));
    const grid = await within(dialog).findByRole('list', { name: 'Posts on their blog' });
    expect(within(dialog).getByText('Their latest 2 posts on Maya Speaks. 0 of 3 chosen.')).toBeTruthy();
    // Each with its picture drawn through Proovd's own server, its opening and its date.
    expect(grid.querySelector('img')?.getAttribute('src')).toBe(`/api/admin/affiliate-channel/site-picture?url=${encodeURIComponent('https://mayaspeaks.example/wallet.jpg')}`);
    const first = within(grid).getByRole('button', { name: /Budgeting on a student loan/ });
    expect(first.textContent).toContain('Rent comes first.');
    // A blog is a newsletter or blog.
    expect((within(dialog).getByRole('combobox', { name: 'Channel' }) as HTMLSelectElement).value).toBe('newsletter');

    await user.click(first);
    const chosen = await within(dialog).findByRole('list', { name: 'Chosen posts' });
    expect(first.getAttribute('aria-pressed')).toBe('true');
    expect(within(chosen).getByText('Maya Speaks · 1 Nov · 1 min read')).toBeTruthy();
    // What a Founder will read, readable here first.
    await user.click(within(chosen).getByText('Read what a Founder reads'));
    expect(within(chosen).getByRole('heading', { name: 'Start with rent' })).toBeTruthy();
    expect(within(chosen).getAllByRole('listitem').map((item) => item.textContent)).toContain('Food');
    // A front page pasted as one post says what to do instead.
    await user.type(within(dialog).getByRole('textbox', { name: 'Or add one post by its link' }), 'https://mayaspeaks.example/');
    await user.click(within(dialog).getByRole('button', { name: 'Add post' }));
    expect((await within(dialog).findByText(/That is the blog’s front page/)).getAttribute('role')).toBe('alert');
    // One more, by its link, with no picture of its own.
    await user.clear(within(dialog).getByRole('textbox', { name: 'Or add one post by its link' }));
    await user.type(within(dialog).getByRole('textbox', { name: 'Or add one post by its link' }), 'https://mayaspeaks.example/older');
    await user.click(within(dialog).getByRole('button', { name: 'Add post' }));
    await waitFor(() => expect(within(within(dialog).getByRole('list', { name: 'Chosen posts' })).getAllByRole('link')).toHaveLength(2));

    await user.click(within(dialog).getByRole('button', { name: 'Add affiliate' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/admin/creators/p-9'));
    expect(writes().filter(([, url]) => url === '/api/admin/affiliate-channel/post').map(([, , sent]) => sent)).toEqual([
      // A post from the list is read with its blog's feed; one by its link, alone.
      { url: 'https://mayaspeaks.example/budgeting', feed: 'https://mayaspeaks.example/feed/' },
      { url: 'https://mayaspeaks.example/' },
      { url: 'https://mayaspeaks.example/older' },
    ]);
    const saved = writes().find(([method, url]) => method === 'PUT' && url === '/api/admin/creators/p-9/showcase')?.[2] as { posts: unknown[]; stats: unknown[] };
    expect(saved.posts).toEqual([
      { ...readPostAnswer('https://mayaspeaks.example/budgeting'), cover: PHOTO },
      { ...readPostAnswer('https://mayaspeaks.example/older'), cover: null },
    ]);
    expect(writes().find(([, url]) => url === '/api/admin/creators')?.[2]).toMatchObject({ platform: 'newsletter', channelReference: 'https://mayaspeaks.example/' });
  });

  it('keeps the new affiliate when only what they show fails to save, and does not add them twice', async () => {
    const user = userEvent.setup();
    const router = renderPanel();
    const dialog = await openAdd(user);
    // A figure with no word for what it counts is caught before anything is sent.
    await user.type(within(dialog).getByRole('textbox', { name: 'Number 1' }), '240');
    await user.click(within(dialog).getByRole('button', { name: 'Add affiliate' }));
    expect(within(dialog).getByRole('alert').textContent).toBe('One of their numbers has no word for what it counts. Name it, or clear the row.');
    expect(writes()).toEqual([]);
    await user.type(within(dialog).getByRole('textbox', { name: 'What number 1 counts' }), 'Members');

    refuseShowcase = { status: 500, body: { error: 'server', title: 'That was not saved', whatHappened: 'Something went wrong on our side.' } };
    await user.click(within(dialog).getByRole('button', { name: 'Add affiliate' }));
    expect((await within(dialog).findByRole('alert')).textContent).toContain('Lina Farouk is on the list, but their picture, videos and numbers were not all saved.');
    // The way on is to try that one write again, or to finish on their record.
    expect(within(dialog).getByRole('button', { name: 'Open their record' })).toBeTruthy();
    refuseShowcase = null;
    await user.click(within(dialog).getByRole('button', { name: 'Try saving again' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/admin/creators/p-9'));
    expect(writes().map(([method, url]) => [method, url])).toEqual([
      ['POST', '/api/admin/creators'],
      ['PUT', '/api/admin/creators/p-9/showcase'],
      ['PUT', '/api/admin/creators/p-9/showcase'],
    ]);
  });

  it('adds a community message, another platform and words on a picture on their record', async () => {
    const user = userEvent.setup();
    record = {
      prospectId: 'p-1', name: 'Maya Lin', handle: '@mayaspeaks', email: 'maya@example.com', platform: 'youtube', audience: '250K subscribers',
      niche: 'Finance for students', bio: null, hasAccount: false, photo: null, channelLink: 'https://www.youtube.com/@mayaspeaks',
      showcase: { videos: [kept(1)], posts: [], messages: [], channels: [], pictures: [PHOTO], stats: [{ label: 'Average views', value: '320K' }] },
      campaigns: [], open: [],
    };
    renderPanel('/admin/creators/p-1');
    const section = await screen.findByRole('region', { name: 'What a Founder sees of Maya' });
    await user.click(within(section).getByRole('button', { name: 'Change these' }));

    // Words written on a picture, as on a club's photo.
    await user.type(within(section).getByRole('textbox', { name: 'Caption for picture 1' }), 'Our first meeting');

    // A message: where it was posted, chosen by the community's mark; its words; the name it was posted under.
    expect(within(section).getAllByRole('radio').map((mark) => mark.getAttribute('aria-label'))).toEqual(['Discord', 'Reddit', 'Twitch', 'YouTube', 'TikTok', 'Kick', 'Instagram', 'X']);
    expect((within(section).getByRole('button', { name: 'Add the message' }) as HTMLButtonElement).disabled).toBe(true);
    await user.click(within(section).getByRole('radio', { name: 'Reddit' }));
    await user.type(within(section).getByRole('textbox', { name: 'Message' }), 'Budget template is up');
    await user.type(within(section).getByRole('textbox', { name: 'Username' }), 'u/maya');
    await user.click(within(section).getByRole('button', { name: 'Add the message' }));
    const chosen = within(section).getByRole('list', { name: 'Chosen messages' });
    expect(within(chosen).getByText('Budget template is up')).toBeTruthy();
    expect(within(chosen).getByText('Reddit · u/maya')).toBeTruthy();
    // X asks for the post's link, to read it from.
    await user.click(within(section).getByRole('radio', { name: 'X' }));
    expect(within(section).getByRole('textbox', { name: 'Link to the post on X' })).toBeTruthy();

    // Another platform: its link says which one it is.
    await user.click(within(section).getByRole('button', { name: 'Add another platform' }));
    const link = within(section).getByRole('textbox', { name: 'Link to platform 1' });
    await user.type(link, 'https://www.tiktok.com/@maya');
    expect(link.closest('li')?.textContent).toContain('TikTok');
    await user.type(within(section).getByRole('textbox', { name: 'Their audience on platform 1' }), '1.2M followers');
    // A second row left empty is no platform.
    await user.click(within(section).getByRole('button', { name: 'Add one more' }));

    await user.click(within(section).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(writes()).toEqual([['PUT', '/api/admin/creators/p-1/showcase', {
      videos: [kept(1)],
      posts: [],
      messages: [{ community: 'reddit', text: 'Budget template is up', username: 'u/maya', photo: null, url: null }],
      pictures: [PHOTO],
      captions: ['Our first meeting'],
      stats: [{ label: 'Average views', value: '320K' }],
      channels: [{ platform: 'tiktok', url: 'https://www.tiktok.com/@maya', handle: null, audience: '1.2M followers' }],
    }]]));
  });

  it('shows what a Founder sees of an affiliate on their record, and changes it there', async () => {
    const user = userEvent.setup();
    record = {
      prospectId: 'p-1', name: 'Maya Lin', handle: '@mayaspeaks', email: 'maya@example.com', platform: 'youtube', audience: '250K subscribers',
      niche: 'Finance for students', bio: null, hasAccount: false, photo: null, channelLink: 'https://www.youtube.com/@mayaspeaks',
      showcase: { videos: [kept(1)], posts: [], messages: [], channels: [], pictures: [], stats: [{ label: 'Average views', value: '320K' }] },
      campaigns: [], open: [],
    };
    renderPanel('/admin/creators/p-1');
    const section = await screen.findByRole('region', { name: 'What a Founder sees of Maya' });
    expect(within(section).getByRole('link', { name: 'Video 1' }).getAttribute('href')).toBe(kept(1).url);
    expect(within(section).getByText('Average views').nextElementSibling?.textContent).toBe('320K');

    await user.click(within(section).getByRole('button', { name: 'Change these' }));
    // The channel link on file is there to read their videos from.
    expect((within(section).getByRole('textbox', { name: 'Maya’s channel link' }) as HTMLInputElement).value).toBe('https://www.youtube.com/@mayaspeaks');
    await user.click(within(section).getByRole('button', { name: 'Take video 1 off' }));
    const views = within(section).getByRole('textbox', { name: 'Average views' });
    await user.clear(views);
    await user.type(views, '410K');
    await user.click(within(section).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(writes()).toEqual([['PUT', '/api/admin/creators/p-1/showcase', { posts: [], messages: [], channels: [], videos: [], pictures: [], stats: [{ label: 'Average views', value: '410K' }] }]]));
    expect((await screen.findByRole('status')).textContent).toBe('What a Founder sees of Maya is saved.');
    // Saved, it is read again rather than edited.
    const after = screen.getByRole('region', { name: 'What a Founder sees of Maya' });
    // Reading their channel there offers its picture as their profile picture.
    await user.click(within(after).getByRole('button', { name: 'Change these' }));
    await user.click(within(after).getByRole('button', { name: 'Find their videos' }));
    await user.click(await within(after).findByRole('button', { name: 'Use as their profile picture' }));
    await waitFor(() => expect(writes().slice(-1)).toEqual([['PUT', '/api/admin/creators/p-1/photo', { photo: PHOTO }]]));
    await waitFor(() => expect(within(screen.getByRole('region', { name: 'What a Founder sees of Maya' })).queryByRole('button', { name: 'Use as their profile picture' })).toBeNull());
    await user.click(within(screen.getByRole('region', { name: 'What a Founder sees of Maya' })).getByRole('button', { name: 'Cancel' }));
    expect(within(after).queryByRole('textbox')).toBeNull();
    expect(within(after).getByText('Average views').nextElementSibling?.textContent).toBe('410K');
  });

  it('says so on the record of an affiliate with nothing to show yet', async () => {
    record = {
      prospectId: 'p-1', name: 'Maya Lin', handle: '@mayaspeaks', email: 'maya@example.com', platform: 'community', audience: null,
      niche: null, bio: null, hasAccount: false, photo: null, campaigns: [], open: [],
    };
    const user = userEvent.setup();
    renderPanel('/admin/creators/p-1');
    const section = await screen.findByRole('region', { name: 'What a Founder sees of Maya' });
    expect(within(section).getByText(/Nothing yet\. A Founder sees Maya’s handle, audience and bio/)).toBeTruthy();
    // A club starts with one empty number of its own, not a social channel's four.
    await user.click(within(section).getByRole('button', { name: 'Add their videos and numbers' }));
    expect(within(section).getAllByRole('textbox', { name: /^What number \d counts$/ }).map(field => (field as HTMLInputElement).value)).toEqual(['']);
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
