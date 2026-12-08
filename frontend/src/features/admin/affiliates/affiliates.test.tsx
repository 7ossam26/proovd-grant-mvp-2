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
import { MatchPosts } from './AffiliateParts.js';
import { AffiliatesPanel } from './AffiliatesPanel.js';
import { CampaignMatchesSection } from './CampaignMatches.js';
import { channelLabel, percentFrom, type AdminMatch, type AffiliateCampaign, type AffiliateListRow, type AffiliateRecord, type CampaignMatches, type MatchPost, type PoolAffiliate } from './api.js';
import type { FounderMatch } from '../../../surfaces/founder/api.js';
import * as founderApi from '../../../surfaces/founder/api.js';

// Capture the match sent to the founder preview.
const founderView = vi.hoisted(() => ({ seen: [] as unknown[] }));
vi.mock('../../../surfaces/founder-flow/AffiliatePreview.js', async () => {
  const { createElement } = await import('react');
  return {
    AffiliatePreview: ({ match }: { match: unknown }) => {
      founderView.seen.push(match);
      return createElement('div', { 'data-testid': 'founder-view' });
    },
  };
});
/** What the Founder's view was last drawn from. */
const lastFounderView = () => founderView.seen[founderView.seen.length - 1] as FounderMatch;

// jsdom has no canvas to shrink a picture on: the resize stands in, and says what it was given.
const PHOTO = 'data:image/webp;base64,UklGRhIAAABXRUJQVlA4IAYAAAAwAQCdASoBAAEAAkA0JaQAA3AA/vuUAAA=';
vi.mock('../photo.js', () => ({
  youtubeCoverFile: vi.fn(async (file: File) => file),
  originalShowcasePicture: vi.fn(async (file: File) => file.name.endsWith('.png') ? PHOTO : Promise.reject(new Error('This image could not be opened.'))),
  photoDataUrl: vi.fn(async (file: File) => (file.name.endsWith('.png') ? PHOTO : Promise.reject(new Error('That photo is too large even when shrunk. Try a smaller one.')))),
  showcasePictureDataUrl: vi.fn(async (file: File) => (file.name.endsWith('.png') ? PHOTO : Promise.reject(new Error('That picture is too large even when shrunk. Try a smaller one.')))),
  // A picture the server read from its address: cropped and shrunk as an upload is. Here it says which it was given.
  photoFromDataUrl: vi.fn(async (dataUrl: string, resize?: unknown) => resize ? PHOTO : `${dataUrl}#shrunk`),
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
const listed = (n: number) => ({ ...kept(n), thumbnail: `https://i.ytimg.com/vi/${String(n).repeat(11)}/hqdefault.jpg`, views: n * 1000, likes: n * 10, publishedAt: `2026-11-1${n}T10:00:00+00:00` });
const kept = (n: number): ShowcaseVideo => ({ url: `https://www.youtube.com/watch?v=${String(n).repeat(11)}`, platform: 'youtube', title: `Video ${n}`, thumbnail: PHOTO });

const post = (over: Partial<MatchPost> = {}): MatchPost => ({
  id: 's-1', url: 'https://www.tiktok.com/@mayaspeaks/video/1', channel: 'tiktok', submittedAt: '2026-11-16T09:00:00.000Z', status: 'submitted', ...over,
});

const CAMPAIGN = 'c0000000-0000-4000-8000-000000000001';
/** The soft blurred copy of a picture the server makes for one shown whole on it. */
const BLUR_COPY = 'data:image/webp;base64,QkxVUg==';

const match = (over: Partial<AdminMatch> = {}): AdminMatch => ({
  associationId: 'a-1', prospectId: 'p-1', name: 'Maya Lin', handle: '@mayaspeaks', platform: 'youtube',
  audience: '250K subscribers', niche: 'Finance for students', percent: 30,
  founderDecision: null, affiliateDecision: null, state: 'waiting', hasAccount: false, addedAt: '2026-11-16T10:00:00.000Z',
  photo: null, posts: [], simDay: null, ...over,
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
/** Holds every write until it settles, when a test wants to look at the screen while one is being sent. */
let hold: Promise<void> | null = null;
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
  hold = null;
  founderView.seen.length = 0;
  // The panel waits for its stylesheet before drawing; mark it present.
  stylesheet = document.createElement('link');
  stylesheet.rel = 'stylesheet';
  stylesheet.href = '/admin-founders.css';
  document.head.appendChild(stylesheet);

  vi.stubGlobal('fetch', async (input: string, init?: RequestInit) => {
    const url = String(input);
    const method = init?.method ?? 'GET';
    const body = typeof init?.body === 'string' ? JSON.parse(init.body) as Record<string, unknown> : init?.body instanceof File ? { file: init.body.name } : null;
    requests.push({ url, method, body });
    const write = method !== 'GET';
    if (write && hold) await hold;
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
    if (url === `/api/admin/campaigns/${CAMPAIGN}/matches/order` && method === 'PUT' && body) {
      const order = body['order'] as string[];
      view = { ...view, matches: order.map(id => view.matches.find(row => row.associationId === id)!) };
      return respond(200, view);
    }
    // A post handed in by Admin for an affiliate (2026-12-02): theirs, waiting to be checked.
    const handedFor = new RegExp(`^/api/admin/campaigns/${CAMPAIGN}/matches/([^/]+)/posts$`).exec(url);
    if (handedFor && method === 'POST' && body) {
      const handed = post({ id: 's-admin', url: String(body['url']), channel: String(body['channel']), caption: (body['caption'] as string | undefined) ?? null, description: (body['description'] as string | undefined) ?? null });
      view = { ...view, matches: view.matches.map(row => (row.associationId === handedFor[1] ? { ...row, posts: [handed, ...row.posts] } : row)) };
      return respond(201, { post: handed });
    }
    // A post's new picture (2026-12-03): uploaded under the post's partnership, then put on the post.
    const uploading = /^\/api\/admin\/post-submissions\/([^/]+)\/upload$/.exec(url);
    if (uploading && method === 'POST' && body) {
      return respond(200, { src: `/api/post-media/a-1/${String(body['hash'])}.${String(body['ext'])}`, url: '/storage/incoming/post', requiredHeaders: { 'content-type': 'image/png' } });
    }
    if (url === '/storage/incoming/post' && method === 'PUT') return respond(201, {});
    const pictured = /^\/api\/admin\/post-submissions\/([^/]+)\/media$/.exec(url);
    if (pictured && method === 'PUT') {
      const still = `/api/admin/post-submissions/${pictured[1]}/still?v=000000000001`;
      view = { ...view, matches: view.matches.map(row => ({ ...row, posts: row.posts.map(one => (one.id === pictured[1] ? { ...one, still, stillCrop: null, stillCropTile: null } : one)) })) };
      return respond(200, { post: post({ id: pictured[1]! }) });
    }
    // What a post says, changed by Admin (2026-12-02).
    const worded = /^\/api\/admin\/post-submissions\/([^/]+)\/words$/.exec(url);
    if (worded && method === 'PATCH' && body) {
      const words = { caption: (body['caption'] as string) || null, description: (body['description'] as string) || null };
      view = { ...view, matches: view.matches.map(row => ({ ...row, posts: row.posts.map(one => (one.id === worded[1] ? { ...one, ...words } : one)) })) };
      return respond(200, { post: { ...post({ id: worded[1]! }), ...words } });
    }
    const removed = new RegExp(`^/api/admin/campaigns/${CAMPAIGN}/matches/([^/]+)$`).exec(url);
    if (removed && method === 'DELETE') {
      view = { ...view, matches: view.matches.filter(row => row.associationId !== removed[1]) };
      return respond(200, view);
    }
    // What Admin said of one handed-in post. The first one accepted for a campaign starts its sim at Day 1.
    const decided = /^\/api\/admin\/post-submissions\/([^/]+)\/decide$/.exec(url);
    if (decided && method === 'POST' && body) {
      const accepted = body['outcome'] === 'accept';
      const isIt = (one: MatchPost) => one.id === decided[1];
      const marked = (one: MatchPost): MatchPost => (isIt(one) ? { ...one, status: accepted ? 'passed' : 'correction_needed' } : one);
      let simDay: number | null = null;
      // The Founder's block: one campaign, so every row carries the same day.
      if (view.matches.some(row => row.posts.some(isIt))) {
        simDay = view.matches[0]?.simDay ?? (accepted ? 1 : null);
        view = { ...view, matches: view.matches.map(row => ({ ...row, simDay, posts: row.posts.map(marked) })) };
      }
      // One affiliate's record: only the campaign the post was handed in for.
      if (record) {
        record = {
          ...record,
          campaigns: record.campaigns.map((row) => {
            if (!row.posts.some(isIt)) return row;
            simDay = row.simDay ?? (accepted ? 1 : null);
            return { ...row, simDay, posts: row.posts.map(marked) };
          }),
        };
      }
      return respond(200, { post: marked(post({ id: decided[1]! })), simDay });
    }
    // An accepted post Admin removes. It stays in the list as removed, and the sim's day does not move.
    const takenOff = /^\/api\/admin\/post-submissions\/([^/]+)\/remove$/.exec(url);
    if (takenOff && method === 'POST') {
      const isIt = (one: MatchPost) => one.id === takenOff[1];
      const marked = (one: MatchPost): MatchPost => (isIt(one) ? { ...one, status: 'removed' } : one);
      const simDay = view.matches.find(row => row.posts.some(isIt))?.simDay ?? record?.campaigns.find(row => row.posts.some(isIt))?.simDay ?? null;
      view = { ...view, matches: view.matches.map(row => ({ ...row, posts: row.posts.map(marked) })) };
      if (record) record = { ...record, campaigns: record.campaigns.map(row => ({ ...row, posts: row.posts.map(marked) })) };
      return respond(200, { post: marked(post({ id: takenOff[1]! })), simDay });
    }
    // How a post's picture is framed on a dashboard (2026-12-01): kept on the post, wherever it is listed.
    const framed = /^\/api\/admin\/post-submissions\/([^/]+)\/still-crop$/.exec(url);
    if (framed && method === 'PUT' && body) {
      // Shown whole on its blurred copy, which the server makes as it keeps the framing (2026-12-04).
      const sent = (body['crop'] ?? null) as MatchPost['stillCrop'];
      const crop = sent?.backdrop === 'blur' ? { ...sent, blur: BLUR_COPY } : sent;
      // Live Posts' framing, or Active posts' with `layout: 'tile'` (2026-12-02).
      const field = body['layout'] === 'tile' ? 'stillCropTile' : 'stillCrop';
      const moved = (one: MatchPost): MatchPost => (one.id === framed[1] ? { ...one, [field]: crop } : one);
      view = { ...view, matches: view.matches.map(row => ({ ...row, posts: row.posts.map(moved) })) };
      if (record) record = { ...record, campaigns: record.campaigns.map(row => ({ ...row, posts: row.posts.map(moved) })) };
      return respond(200, { [field]: crop });
    }
    // The day one campaign's dashboard sim is on, moved by Admin alone.
    const simMoved = /^\/api\/admin\/campaigns\/([^/]+)\/sim-day$/.exec(url);
    if (simMoved && method === 'POST' && body) {
      const day = Number(body['day']);
      const previous = (simMoved[1] === CAMPAIGN ? view.matches[0]?.simDay : record?.campaigns.find(row => row.campaignId === simMoved[1])?.simDay) ?? 1;
      if (simMoved[1] === CAMPAIGN) view = { ...view, matches: view.matches.map(row => ({ ...row, simDay: day })) };
      if (record) record = { ...record, campaigns: record.campaigns.map(row => (row.campaignId === simMoved[1] ? { ...row, simDay: day } : row)) };
      return respond(200, { simDay: day, previous });
    }
    if (/^\/api\/admin\/creators\/[^/]+\/invitation-link$/.test(url) && method === 'POST') {
      return respond(201, { url: 'https://proovd.test/creator-invitation/raw-token-value', expiresAt: '2026-12-16T10:00:00.000Z', associationId: 'a-1' });
    }
    if (url === '/api/admin/affiliate-directory') return respond(200, { affiliates: list });
    if (url === '/api/admin/creators/p-1/send-invitation' && method === 'POST') return respond(200, { simulated: true });
    const gone = /^\/api\/admin\/creators\/([^/]+)$/.exec(url);
    if (gone && method === 'DELETE') {
      const answer = deleteAnswers[gone[1]!];
      if (answer) return respond(answer.status, answer.body);
      list = list.filter(row => row.prospectId !== gone[1]);
      return respond(200, { deleted: true, email: body?.['confirmation'] ?? null, associationCount: 0, deletedAccount: false, deletedRows: 1, legalName: null });
    }
    if (url === '/api/admin/creators' && method === 'POST') return respond(201, { prospectId: 'p-9' });
    if (url === '/api/admin/affiliate-channel/message' && method === 'POST') return respond(200, { message: {
      community: 'x', text: '', username: '@linacooks', photo: 'https://pbs.twimg.com/profile_images/lina.jpg', url: body?.url,
      media: [{ type: 'photo', url: 'https://pbs.twimg.com/media/lunch.jpg', alt: 'Lunch on the table' }],
    } });
    // One post, read whole; a blog's front page is not one.
    if (url === '/api/admin/affiliate-channel/post' && method === 'POST') {
      if (body?.['feed'] && body['url'] === 'https://mayaspeaks.example/older') {
        return respond(422, { error: 'unreadable', title: 'That article is unavailable.' });
      }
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
      if (body?.['url'] === 'https://course.example/promotion/') return respond(200, {
        platform: 'other', listed: false, profile: { handle: null, name: null, photo: null },
        videos: [], audience: null, suggested: [], sitePictures: [], pageReadFailed: true,
        note: 'This site requires browser verification, so Proovd could not read the page.',
      });
      if (body?.['url'] === 'https://www.instagram.com/gridartist/reels/') {
        const gridOrder = ['PinnedA', 'PinnedB', 'PinnedC', ...Array.from({ length: 27 }, (_, at) => 'Clip' + (99 - at))];
        return respond(200, { platform: 'instagram', listed: true, profile: { handle: '@gridartist', name: null, photo: null },
          gridOrder, videos: gridOrder.map(id => ({ url: 'https://www.instagram.com/reel/' + id + '/', platform: 'instagram',
            thumbnail: PHOTO, title: id, views: 100, likes: null, publishedAt: null })), audience: null, suggested: [], sitePictures: [], note: null });
      }
      if (String(body?.['url']).includes('instagram.com/publicartist')) return respond(200, {
        platform: 'instagram', listed: true, profile: { handle: '@publicartist', name: null, photo: null },
        videos: [1, 2, 3, 4].map(n => ({ url: `https://www.instagram.com/reel/Clip00${n}/`, platform: 'instagram',
          title: `Clip ${n}`, thumbnail: null, coverSource: `https://photos.cdninstagram.com/${n}.jpg`, views: null, likes: null, publishedAt: null })),
        audience: null, suggested: [], sitePictures: [], note: null,
      });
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
          platform: 'spotify', listed: true, audience: String(body?.['url']).includes('0PublishedExample00001') ? '14K monthly listeners' : null, suggested: [], sitePictures: [],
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
      // A channel whose reading counts its followers among its numbers, as well as stating them as its audience.
      if (String(body?.['url']).includes('@countsfollowers')) {
        return respond(200, { platform: 'youtube', listed: true, videos: [1].map(listed), suggested: [{ label: 'Followers', value: '61.9K' }, { label: 'Average views', value: '5K' }], audience: '61.9K followers', profile: { handle: '@countsfollowers', name: 'Counts Followers', photo: null }, sitePictures: [], note: null });
      }
      return String(body?.['url']).includes('youtube.com')
        ? respond(200, { platform: 'youtube', listed: true, videos: [1, 2, 3, 4].map(listed), suggested: [{ label: 'Average views', value: '5K' }, { label: 'Engagement rate', value: '4%' }], audience: '12.4K subscribers', profile: { handle: '@linacooksyt', name: 'Lina Cooks', photo: PHOTO }, sitePictures: [], note: null })
        : respond(200, { platform: 'instagram', listed: false, videos: [], suggested: [], audience: null, profile: { handle: '@linacooks', name: null, photo: null }, sitePictures: [], profileRestricted: true, note: 'Instagram limits posts from @linacooks to viewers aged 24 and over.' });
    }
    if (url === '/api/admin/affiliate-channel/video' && method === 'POST') {
      const address = readVideoAddress(String(body?.['url']));
      return address
        ? respond(200, { video: { url: address.url, platform: address.platform, title: null, thumbnail: address.id === 'LargeCover' ? 'data:image/jpeg;base64,' + 'A'.repeat(200_000) : null }, playable: address.embed !== null })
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
    // One alone has no order to set, so no grip.
    expect(within(list).queryByRole('button', { name: /^Move / })).toBeNull();
  });

  it('replaces the picture a post is drawn by from its row, and draws the new one (2026-12-03)', async () => {
    // The owner: "admin should be able to edit these and replace the image itself".
    view = { matches: [match({ state: 'matched', founderDecision: 'accept', affiliateDecision: 'accept', posts: [post({ url: 'https://club.example.com/posts/1', channel: 'community' })] })], pool: [] };
    const user = userEvent.setup();
    renderBlock();
    // jsdom's files can't be read for their checksum; the browser's can.
    const checksum = vi.spyOn(founderApi, 'fileChecksum').mockResolvedValue('b'.repeat(64));
    const list = await screen.findByRole('region', { name: 'Affiliates set for Mohab' });
    const choose = within(list).getByLabelText('New picture for Community post') as HTMLInputElement;
    expect(choose.accept).toBe('image/png,image/jpeg,image/webp,image/gif');
    const picture = new File([new Uint8Array([137, 80, 78, 71, 1, 2, 3])], 'flyer.png', { type: 'image/png' });
    await user.upload(choose, picture);
    expect(await screen.findByText('Maya’s Community post has its new picture.')).toBeTruthy();
    const [asked, sent, put] = writes();
    expect(asked).toEqual(['POST', '/api/admin/post-submissions/s-1/upload', { hash: 'b'.repeat(64), ext: 'png', size: 7 }]);
    expect(sent).toEqual(['PUT', '/storage/incoming/post', { file: 'flyer.png' }]);
    expect(put).toEqual(['PUT', '/api/admin/post-submissions/s-1/media', { src: `/api/post-media/a-1/${'b'.repeat(64)}.png` }]);
    // Read again, the row's picture is the new one.
    await waitFor(() => expect(within(list).getByRole('group', { name: 'Community post as the Founder’s dashboard shows it' }).querySelector('img')?.getAttribute('src')).toBe('/api/admin/post-submissions/s-1/still?v=000000000001'));

    // Only a picture: anything else is said, and nothing is sent.
    const before = writes().length;
    await userEvent.setup({ applyAccept: false }).upload(choose, new File(['notes'], 'notes.txt', { type: 'text/plain' }));
    expect((await screen.findByRole('alert')).textContent).toBe('That file can’t be used — Choose a picture: a PNG, JPEG, WebP or GIF. — Nothing has changed.');
    expect(writes()).toHaveLength(before);
    checksum.mockRestore();
  });

  it('hands a post in for an affiliate, and changes what a post says, from the Founder’s page (2026-12-02)', async () => {
    // The owner: "you should be able to edit this from the admin dash also you should also be able to post for an
    // affiliate from the admin dash".
    view = { matches: [match({ state: 'matched', founderDecision: 'accept', affiliateDecision: 'accept', platform: 'community_owner', posts: [post({ caption: 'Flyer night' })] })], pool: [] };
    const user = userEvent.setup();
    renderBlock();
    const list = await screen.findByRole('region', { name: 'Affiliates set for Mohab' });

    // What a post says, changed where it is read.
    await user.click(within(list).getByRole('button', { name: 'Edit caption and description' }));
    const words = within(list).getByRole('form', { name: 'What TikTok post says' });
    expect((within(words).getByRole('textbox', { name: 'Caption' }) as HTMLInputElement).value).toBe('Flyer night');
    await user.clear(within(words).getByRole('textbox', { name: 'Caption' }));
    await user.type(within(words).getByRole('textbox', { name: 'Caption' }), 'Flyer night, week one');
    await user.type(within(words).getByRole('textbox', { name: 'Description' }), 'Pinned in the club chat.');
    await user.click(within(words).getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('What Maya’s TikTok post says is saved.')).toBeTruthy();
    expect(writes()).toEqual([['PATCH', '/api/admin/post-submissions/s-1/words', { caption: 'Flyer night, week one', description: 'Pinned in the club chat.' }]]);
    expect(within(list).getByText('Flyer night, week one')).toBeTruthy();

    // A post handed in for them: its link, where it went up (starting from their kind), and what it says.
    await user.click(within(list).getByRole('button', { name: 'Hand in a post for Maya' }));
    const form = within(list).getByRole('form', { name: 'Hand in a post for Maya' });
    expect((within(form).getByRole('combobox', { name: 'Where it went up' }) as HTMLSelectElement).value).toBe('community');
    expect((within(form).getByRole('button', { name: 'Hand it in' }) as HTMLButtonElement).disabled).toBe(true);
    await user.type(within(form).getByRole('textbox', { name: 'Link to the post' }), 'https://club.example.com/meetup');
    await user.type(within(form).getByRole('textbox', { name: /^Caption/ }), 'Meetup recap');
    await user.click(within(form).getByRole('button', { name: 'Hand it in' }));
    expect(await screen.findByText('A post is handed in for Maya. It waits to be checked.')).toBeTruthy();
    expect(writes().slice(1)).toEqual([['POST', `/api/admin/campaigns/${CAMPAIGN}/matches/a-1/posts`, { url: 'https://club.example.com/meetup', channel: 'community', caption: 'Meetup recap' }]]);
    expect(within(list).queryByRole('form', { name: 'Hand in a post for Maya' })).toBeNull();
  });

  it('orders the affiliates by a grip left of each picture, not by buttons (2026-12-02)', async () => {
    // The owner: "make this like a grab thing on the left of the pics instead of buttons its awful ux".
    view = {
      matches: [
        match(),
        match({ associationId: 'a-2', prospectId: 'p-3', name: 'Omar Said', handle: '@omarbuilds' }),
        match({ associationId: 'a-3', prospectId: 'p-4', name: 'Lina Cooks', handle: '@linacooks' }),
      ],
      pool: [],
    };
    renderBlock();
    const list = await screen.findByRole('region', { name: 'Affiliates set for Mohab' });
    const names = () => within(list).getAllByRole('heading', { level: 3 }).map(heading => heading.textContent);
    expect(names()).toEqual(['Maya Lin', 'Omar Said', 'Lina Cooks']);
    expect(within(list).queryByRole('button', { name: /^Move (up|down)$/ })).toBeNull();
    expect(list.querySelector('.match-place')).toBeNull();
    const grip = within(list).getByRole('button', { name: 'Move Lina Cooks, 3rd of 3' });
    // Left of their picture, in the record's identity rail, and it says how it is used.
    expect(grip.nextElementSibling?.classList.contains('affiliate-face')).toBe(true);
    expect(document.getElementById(grip.getAttribute('aria-describedby') ?? '')?.textContent).toMatch(/Drag up or down, or use the up and down arrow keys. Mohab meets the affiliates in this order./);
    // A key moves it a place: the list takes its new order at once, and the whole order is saved.
    fireEvent.keyDown(grip, { key: 'ArrowUp' });
    expect(names()).toEqual(['Maya Lin', 'Lina Cooks', 'Omar Said']);
    expect(await screen.findByText('Lina Cooks is now 2nd in Mohab’s list.')).toBeTruthy();
    expect(writes()).toEqual([['PUT', `/api/admin/campaigns/${CAMPAIGN}/matches/order`, { order: ['a-1', 'a-3', 'a-2'] }]]);
    expect(within(list).getByRole('button', { name: 'Move Lina Cooks, 2nd of 3' })).toBeTruthy();
    // The first can go no higher, and the last no lower.
    fireEvent.keyDown(within(list).getByRole('button', { name: 'Move Maya Lin, 1st of 3' }), { key: 'ArrowUp' });
    fireEvent.keyDown(within(list).getByRole('button', { name: 'Move Omar Said, 3rd of 3' }), { key: 'ArrowDown' });
    expect(writes()).toHaveLength(1);
    expect(names()).toEqual(['Maya Lin', 'Lina Cooks', 'Omar Said']);
  });

  it('puts the order back as it is kept when saving it is refused', async () => {
    view = { matches: [match(), match({ associationId: 'a-2', prospectId: 'p-3', name: 'Omar Said', handle: '@omarbuilds' })], pool: [] };
    refusal = { status: 409, body: { error: 'conflict', title: 'That order could not be saved' } };
    renderBlock();
    const list = await screen.findByRole('region', { name: 'Affiliates set for Mohab' });
    const names = () => within(list).getAllByRole('heading', { level: 3 }).map(heading => heading.textContent);
    fireEvent.keyDown(within(list).getByRole('button', { name: 'Move Omar Said, 2nd of 2' }), { key: 'ArrowUp' });
    expect(await screen.findByRole('alert')).toHaveProperty('textContent', 'That order could not be saved');
    await waitFor(() => expect(names()).toEqual(['Maya Lin', 'Omar Said']));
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
    // A post still waiting says no status (2026-12-02, the owner: "remove the not checked yet status"); its two answers do.
    expect(within(posts).queryByText('Not checked yet')).toBeNull();
    expect(within(posts).getByRole('button', { name: 'Accept' })).toBeTruthy();
    expect(screen.getByText('Omar hands in posts here once both sides have accepted.')).toBeTruthy();
    const faces = document.querySelectorAll('.creator-record .affiliate-face');
    expect(faces[0]?.querySelector('img')?.getAttribute('src')).toBe(PHOTO);
    expect(faces[1]?.textContent).toBe('O');
  });

  /* ── Checking a post, and the dashboard sim (2026-11-19) ──────────────────── */

  /** An affiliate both sides accepted, with one post handed in and not checked yet. */
  const partnership = (over: Partial<AdminMatch> = {}): AdminMatch =>
    match({ state: 'matched', founderDecision: 'accept', affiliateDecision: 'accept', hasAccount: true, percent: 35, posts: [post()], ...over });

  it('accepts a post from its row, and the dashboard sim starts at Day 1', async () => {
    const user = userEvent.setup();
    view = { matches: [partnership()], pool: [] };
    renderBlock();
    const posts = await screen.findByRole('list', { name: 'Maya’s posts' });
    // Until a post is accepted there is no sim, so there is no day to move.
    expect(screen.getByText('The dashboard sim starts at Day 1 when a post is accepted.')).toBeTruthy();
    expect(screen.queryByRole('group', { name: 'Dashboard sim' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Back a day' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Forward a day' })).toBeNull();
    expect(screen.queryByRole('spinbutton')).toBeNull();
    // The post is the thing to open first.
    expect(screen.getByText('Open a post to check it, then accept it or ask for a change.')).toBeTruthy();
    const row = within(posts).getByRole('listitem');
    expect(row.firstElementChild).toBe(within(row).getByRole('link', { name: 'TikTok post (opens in a new tab)' }));
    expect(row.firstElementChild?.getAttribute('target')).toBe('_blank');

    // While it is being sent, neither answer can be pressed again.
    let send = () => {};
    hold = new Promise<void>((resolve) => { send = resolve; });
    await user.click(within(row).getByRole('button', { name: 'Accept' }));
    expect(within(row).getByRole('button', { name: 'Accept' })).toBeDisabled();
    expect(within(row).getByRole('button', { name: 'Ask for a change' })).toBeDisabled();
    send();

    expect(await within(posts).findByText('Accepted')).toBeTruthy();
    expect(writes()).toEqual([['POST', '/api/admin/post-submissions/s-1/decide', { outcome: 'accept' }]]);
    // Decided, there is nothing more to answer: an accepted post can only be removed.
    expect(within(posts).getAllByRole('button').map(button => button.textContent)).toEqual(['See it on the dashboard', 'Add a caption and description', 'Replace picture', 'Remove post']);
    expect(screen.queryByText('Open a post to check it, then accept it or ask for a change.')).toBeNull();
    expect(screen.getByRole('status').textContent).toBe('Maya’s TikTok post is accepted.');
    const sim = screen.getByRole('group', { name: 'Dashboard sim' });
    expect(within(sim).getByText('Dashboard sim: Day 1 of 14')).toBeTruthy();
    expect(within(sim).getByText('The Founder’s and the affiliate’s dashboards show this day.')).toBeTruthy();
    expect(screen.queryByText('The dashboard sim starts at Day 1 when a post is accepted.')).toBeNull();
  });

  it('asks for a change in the post’s own row, and needs words before it is sent', async () => {
    const user = userEvent.setup();
    view = { matches: [partnership()], pool: [] };
    renderBlock();
    const posts = await screen.findByRole('list', { name: 'Maya’s posts' });
    await user.click(within(posts).getByRole('button', { name: 'Ask for a change' }));
    // A field in the row, not a dialog.
    expect(screen.queryByRole('dialog')).toBeNull();
    const field = within(posts).getByRole('textbox', { name: 'What should Maya change?' });
    expect(document.activeElement).toBe(field);
    expect(field).toBeRequired();
    expect(field.getAttribute('maxlength')).toBe('600');
    expect(within(posts).getByRole('button', { name: 'Send' })).toBeDisabled();
    // Spaces are not words.
    await user.type(field, '   ');
    expect(within(posts).getByRole('button', { name: 'Send' })).toBeDisabled();

    // Cancel sends nothing, and hands the cursor back to the button that opened the field.
    await user.click(within(posts).getByRole('button', { name: 'Cancel' }));
    expect(within(posts).queryByRole('textbox')).toBeNull();
    expect(document.activeElement).toBe(within(posts).getByRole('button', { name: 'Ask for a change' }));
    expect(writes()).toEqual([]);

    await user.click(within(posts).getByRole('button', { name: 'Ask for a change' }));
    await user.type(within(posts).getByRole('textbox', { name: 'What should Maya change?' }), ' Say it is a paid partnership in the first line. ');
    expect(within(posts).getByText('49 of 600 characters')).toBeTruthy();
    await user.click(within(posts).getByRole('button', { name: 'Send' }));
    expect(await within(posts).findByText('Needs a correction')).toBeTruthy();
    expect(writes()).toEqual([
      ['POST', '/api/admin/post-submissions/s-1/decide', { outcome: 'ask_for_change', detail: 'Say it is a paid partnership in the first line.' }],
    ]);
    expect(within(posts).getAllByRole('button').map(button => button.textContent)).toEqual(['See it on the dashboard', 'Add a caption and description', 'Replace picture']);
    expect(within(posts).queryByRole('textbox')).toBeNull();
    expect(screen.getByRole('status').textContent).toBe('Maya was asked to change their TikTok post.');
    // Nothing was accepted, so no sim starts.
    expect(screen.getByText('The dashboard sim starts at Day 1 when a post is accepted.')).toBeTruthy();
  });

  it('says a refused decision in the server’s words, keeps what was typed, and catches the row up', async () => {
    const user = userEvent.setup();
    view = { matches: [partnership()], pool: [] };
    renderBlock();
    const posts = await screen.findByRole('list', { name: 'Maya’s posts' });
    refusal = { status: 400, body: { error: 'invalid_value', title: 'That could not be sent', whatHappened: 'Say what to change in 600 characters or fewer.', next: 'Shorten it and send it again.' } };
    await user.click(within(posts).getByRole('button', { name: 'Ask for a change' }));
    await user.type(within(posts).getByRole('textbox', { name: 'What should Maya change?' }), 'Name the product.');
    await user.click(within(posts).getByRole('button', { name: 'Send' }));
    expect((await screen.findByRole('alert')).textContent).toBe('That could not be sent — Say what to change in 600 characters or fewer. — Shorten it and send it again.');
    expect((within(posts).getByRole('textbox', { name: 'What should Maya change?' }) as HTMLTextAreaElement).value).toBe('Name the product.');
    await user.click(within(posts).getByRole('button', { name: 'Cancel' }));

    // Somebody else accepted it meanwhile: the server says so, and the row is read again under its words.
    view = { matches: [partnership({ posts: [post({ status: 'passed' })], simDay: 3 })], pool: [] };
    refusal = { status: 409, body: { error: 'already_decided', title: 'That post was already decided', whatHappened: 'It was accepted a moment ago.', next: 'Nothing more is needed.' } };
    await user.click(within(posts).getByRole('button', { name: 'Accept' }));
    await waitFor(() => expect(screen.getByRole('alert').textContent).toBe('That post was already decided — It was accepted a moment ago. — Nothing more is needed.'));
    expect(await within(posts).findByText('Accepted')).toBeTruthy();
    expect(within(posts).queryByRole('button', { name: 'Accept' })).toBeNull();
    expect(within(posts).queryByRole('button', { name: 'Ask for a change' })).toBeNull();
    expect(within(screen.getByRole('group', { name: 'Dashboard sim' })).getByText('Dashboard sim: Day 3 of 14')).toBeTruthy();
    expect(screen.getByRole('alert').textContent).toContain('That post was already decided');
  });

  it('gives a decided post nothing to answer, and only an accepted one a way to remove it', async () => {
    view = {
      matches: [partnership({
        simDay: 2,
        posts: [post({ status: 'passed' }), post({ id: 's-2', status: 'correction_needed' }), post({ id: 's-3', status: 'rejected' }), post({ id: 's-4', status: 'removed' })],
      })],
      pool: [],
    };
    renderBlock();
    const posts = await screen.findByRole('list', { name: 'Maya’s posts' });
    const rows = within(posts).getAllByRole('listitem');
    expect(rows.map(item => item.querySelector('[data-status]')?.textContent)).toEqual(['Accepted', 'Needs a correction', 'Rejected', 'Removed']);
    // The accepted one can be removed; one sent back, rejected or removed already only reads.
    expect(rows.map(item => within(item).queryAllByRole('button').map(button => button.textContent))).toEqual([['See it on the dashboard', 'Add a caption and description', 'Replace picture', 'Remove post'], ['See it on the dashboard', 'Add a caption and description', 'Replace picture'], ['See it on the dashboard', 'Add a caption and description', 'Replace picture'], ['See it on the dashboard']]);
    expect(screen.queryByText('Open a post to check it, then accept it or ask for a change.')).toBeNull();
    // Each still opens where it went up.
    expect(within(posts).getAllByRole('link', { name: 'TikTok post (opens in a new tab)' })).toHaveLength(4);
  });

  /* ── Removing an accepted post (2026-11-20) ───────────────────────────────── */

  it('removes an accepted post from its row, after saying what that does, and leaves the sim on its day', async () => {
    const user = userEvent.setup();
    view = { matches: [partnership({ simDay: 4, posts: [post({ status: 'passed' })] })], pool: [] };
    renderBlock();
    const posts = await screen.findByRole('list', { name: 'Maya’s posts' });

    // The button sends nothing: it opens what removing does, in the row, with the cursor on the answer that keeps it.
    await user.click(within(posts).getByRole('button', { name: 'Remove post' }));
    expect(writes()).toEqual([]);
    expect(screen.queryByRole('dialog')).toBeNull();
    const question = within(posts).getByRole('group', { name: 'Remove this post?' });
    expect(question.querySelector('p')?.textContent?.replace(/\s+/g, ' ')).toBe(
      'It comes off the Founder’s dashboard and stops counting as an accepted post. The affiliate sees that Proovd removed it. The dashboard sim stays on the day it is on. A removed post cannot be put back.',
    );
    expect(within(posts).queryByRole('button', { name: 'Remove post' })).toBeNull();
    expect(document.activeElement).toBe(within(question).getByRole('button', { name: 'Keep it' }));

    // Keeping it sends nothing, and hands the cursor back to the button that opened the question.
    await user.click(within(question).getByRole('button', { name: 'Keep it' }));
    expect(within(posts).queryByRole('group', { name: 'Remove this post?' })).toBeNull();
    expect(document.activeElement).toBe(within(posts).getByRole('button', { name: 'Remove post' }));
    // So does Escape.
    await user.click(within(posts).getByRole('button', { name: 'Remove post' }));
    await user.keyboard('{Escape}');
    expect(within(posts).queryByRole('group', { name: 'Remove this post?' })).toBeNull();
    expect(writes()).toEqual([]);
    expect(within(posts).getByText('Accepted')).toBeTruthy();

    // Yes removes it. While it is being sent, neither answer can be pressed again.
    await user.click(within(posts).getByRole('button', { name: 'Remove post' }));
    let send = () => {};
    hold = new Promise<void>((resolve) => { send = resolve; });
    await user.click(within(posts).getByRole('button', { name: 'Yes, remove this post' }));
    expect(within(posts).getByRole('button', { name: 'Yes, remove this post' })).toBeDisabled();
    expect(within(posts).getByRole('button', { name: 'Keep it' })).toBeDisabled();
    send();

    expect(await within(posts).findByText('Removed')).toBeTruthy();
    expect(writes()).toEqual([['POST', '/api/admin/post-submissions/s-1/remove', {}]]);
    // Removed, it stays in the list and only reads.
    expect(within(posts).getAllByRole('button').map(button => button.textContent)).toEqual(['See it on the dashboard']);
    expect(within(posts).queryByRole('group', { name: 'Remove this post?' })).toBeNull();
    expect(within(posts).getByRole('link', { name: 'TikTok post (opens in a new tab)' })).toBeTruthy();
    expect(screen.getByRole('status').textContent).toBe('Maya’s TikTok post is removed. It no longer shows on Mohab’s dashboard.');
    // The sim is where it was, and still Admin's to move.
    const sim = screen.getByRole('group', { name: 'Dashboard sim' });
    expect(within(sim).getByText('Dashboard sim: Day 4 of 14')).toBeTruthy();
    expect(within(sim).getByRole('button', { name: 'Back a day' })).toBeEnabled();
  });

  it('says a refused removal in the server’s words, keeps the question open, and catches the row up', async () => {
    const user = userEvent.setup();
    view = { matches: [partnership({ simDay: 1, posts: [post({ status: 'passed' })] })], pool: [] };
    renderBlock();
    const posts = await screen.findByRole('list', { name: 'Maya’s posts' });

    // Refused for a reason that leaves the post accepted: the question is still there to answer again.
    refusal = { status: 403, body: { error: 'reauthentication_required', title: 'Sign in again', whatHappened: 'This change needs a recent sign-in.', next: 'Sign in again, then remove the post.' } };
    await user.click(within(posts).getByRole('button', { name: 'Remove post' }));
    await user.click(within(posts).getByRole('button', { name: 'Yes, remove this post' }));
    expect((await screen.findByRole('alert')).textContent).toBe('Sign in again — This change needs a recent sign-in. — Sign in again, then remove the post.');
    expect(within(posts).getByRole('group', { name: 'Remove this post?' })).toBeTruthy();
    expect(within(posts).getByText('Accepted')).toBeTruthy();

    // Somebody else removed it meanwhile: the server says so, and the row is read again under its words.
    view = { matches: [partnership({ simDay: 1, posts: [post({ status: 'removed' })] })], pool: [] };
    refusal = { status: 409, body: { error: 'already_removed', title: 'This post is already removed', whatHappened: 'This post has already been removed.', next: 'Reload the affiliate to see where it stands. Nothing has changed.' } };
    await user.click(within(posts).getByRole('button', { name: 'Yes, remove this post' }));
    await waitFor(() => expect(screen.getByRole('alert').textContent).toBe('This post is already removed — This post has already been removed. — Reload the affiliate to see where it stands. Nothing has changed.'));
    expect(await within(posts).findByText('Removed')).toBeTruthy();
    expect(within(posts).getAllByRole('button').map(button => button.textContent)).toEqual(['See it on the dashboard']);
    expect(writes()).toEqual([
      ['POST', '/api/admin/post-submissions/s-1/remove', {}],
      ['POST', '/api/admin/post-submissions/s-1/remove', {}],
    ]);
  });

  /* ── Framing a post's picture (2026-11-20, the crop editor since 2026-12-01) ── */

  const STILL = 'https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg';
  const CROP = '/api/admin/post-submissions/s-1/still-crop';
  /** An accepted post with its picture, as Admin's rows carry it. */
  const pictured = (over: Partial<MatchPost> = {}): MatchPost => post({ status: 'passed', still: STILL, stillX: null, ...over });
  /** A slider moved: the frame follows it, and nothing is sent. */
  const slide = (slider: HTMLElement, to: number) => fireEvent.change(slider, { target: { value: String(to) } });
  /** Let go, which is also what a step from the keyboard ends with: then it is sent. */
  const letGo = (slider: HTMLElement) => fireEvent.keyUp(slider, { key: 'ArrowRight' });
  const cover = (over: Partial<{ x: number; y: number; zoom: number }> = {}) => ({ fit: 'cover', x: 50, y: 50, zoom: 100, ...over });
  const frameOf = (picture: HTMLElement) => picture.querySelector('.picture-crop__frame .picture-crop__picture') as HTMLImageElement;

  it('frames a post’s picture as the dashboard draws it, and keeps it each time a change is let go (2026-12-01)', async () => {
    const user = userEvent.setup();
    view = { matches: [partnership({ simDay: 2, posts: [pictured()] })], pool: [] };
    renderBlock();
    const posts = await screen.findByRole('list', { name: 'Maya’s posts' });
    const picture = within(posts).getByRole('group', { name: 'TikTok post as the Founder’s dashboard shows it' });
    expect(within(picture).getByText('On the Founder’s dashboard')).toBeTruthy();
    const frame = frameOf(picture);
    expect(frame.getAttribute('src')).toBe(STILL);
    // In Live Posts' own card frame, on the picture's middle, filling it, with nothing set to reset.
    expect(picture.querySelector('.picture-crop__frame--card')).toBeTruthy();
    expect([frame.style.objectPosition, frame.style.transform]).toEqual(['50% 50%', 'scale(1)']);
    const across = within(picture).getByRole('slider', { name: 'Move left or right' }) as HTMLInputElement;
    const zoom = within(picture).getByRole('slider', { name: 'Zoom' }) as HTMLInputElement;
    expect([zoom.value, across.value, (within(picture).getByRole('slider', { name: 'Move up or down' }) as HTMLInputElement).value]).toEqual(['100', '50', '50']);
    expect(within(picture).getByRole('button', { name: 'Reset' })).toBeDisabled();
    // It sits in the same row as Remove post.
    expect(within(picture.closest('li') as HTMLElement).getByRole('button', { name: 'Remove post' })).toBeTruthy();

    // On its way the frame follows it, and nothing is sent.
    slide(across, 30);
    expect(frame.style.objectPosition).toBe('30% 50%');
    expect(writes()).toEqual([]);
    expect(within(picture).queryByRole('status')).toBeNull();

    // Let go, it is kept, and one quiet word says so beside it: not in the screen's own line.
    letGo(across);
    expect((await within(picture).findByRole('status')).textContent).toBe('Saved');
    expect(writes()).toEqual([['PUT', CROP, { crop: cover({ x: 30 }) }]]);
    expect(document.querySelector('.match-line')).toBeNull();
    // The list was not read again for it, and nothing else on the screen was held.
    expect(requests.filter(request => request.method === 'GET')).toHaveLength(1);
    expect(within(picture).getByRole('button', { name: 'Reset' })).toBeEnabled();

    // Zoomed in, it is drawn bigger; let go where it already is, nothing more is sent.
    slide(zoom, 180);
    expect(frame.style.transform).toBe('scale(1.8)');
    letGo(zoom);
    await waitFor(() => expect(writes()).toHaveLength(2));
    expect(writes()[1]).toEqual(['PUT', CROP, { crop: cover({ x: 30, zoom: 180 }) }]);
    await within(picture).findByRole('status');
    letGo(zoom);

    // Shown whole, the sliders go; Reset takes the framing off altogether.
    await user.click(within(picture).getByRole('button', { name: 'Show it whole' }));
    await waitFor(() => expect(writes()).toHaveLength(3));
    expect(writes()[2]).toEqual(['PUT', CROP, { crop: { fit: 'contain', x: 30, y: 50, zoom: 180 } }]);
    expect(within(picture).queryByRole('slider')).toBeNull();
    await waitFor(() => expect(within(picture).getByRole('status').textContent).toBe('Saved'));

    // Around it (2026-12-04, the owner: "for show it whole I wanna decide the background color or make me be able to
    // choose a gradient soft smooth blurred version of the pic"): the frame's own colour until one is chosen.
    const around = within(picture).getByRole('group', { name: 'Around the picture' });
    expect(within(around).getAllByRole('button').map(button => [button.textContent, button.getAttribute('aria-pressed')])).toEqual([['Blurred picture', 'false'], ['Colour', 'false']]);
    expect(within(picture).getByText('The whole picture shows, with the frame\'s colour around it.')).toBeTruthy();
    // A colour: white first, drawn around the picture at once, and kept.
    await user.click(within(around).getByRole('button', { name: 'Colour' }));
    await waitFor(() => expect(writes()).toHaveLength(4));
    expect(writes()[3]).toEqual(['PUT', CROP, { crop: { fit: 'contain', x: 30, y: 50, zoom: 180, backdrop: '#ffffff' } }]);
    expect(frame.style.backgroundColor).toBe('rgb(255, 255, 255)');
    // Another from the picker: the frame follows it as it moves, and it is kept once the picker closes.
    const colour = within(picture).getByLabelText('Colour around the picture') as HTMLInputElement;
    fireEvent.input(colour, { target: { value: '#ff7a1a' } });
    expect(frame.style.backgroundColor).toBe('rgb(255, 122, 26)');
    expect(within(picture).getByText('#FF7A1A')).toBeTruthy();
    fireEvent.change(colour, { target: { value: '#ff7a1a' } });
    await waitFor(() => expect(writes()).toHaveLength(5));
    expect(writes()[4]).toEqual(['PUT', CROP, { crop: { fit: 'contain', x: 30, y: 50, zoom: 180, backdrop: '#ff7a1a' } }]);
    // The blurred picture: blurred here at once, then the copy the server made is what the frame draws, as the
    // dashboard does.
    await user.click(within(around).getByRole('button', { name: 'Blurred picture' }));
    await waitFor(() => expect(writes()).toHaveLength(6));
    expect(writes()[5]).toEqual(['PUT', CROP, { crop: { fit: 'contain', x: 30, y: 50, zoom: 180, backdrop: 'blur' } }]);
    expect(within(picture).queryByLabelText('Colour around the picture')).toBeNull();
    await waitFor(() => expect(frameOf(picture).style.backgroundImage).toBe(`url("${BLUR_COPY}")`));
    expect(picture.querySelector('.picture-crop__backdrop')).toBeNull();
    expect(within(picture).getByText('A soft, blurred copy of the picture fills the frame around it.')).toBeTruthy();

    await user.click(within(picture).getByRole('button', { name: 'Reset' }));
    await waitFor(() => expect(writes()).toHaveLength(7));
    expect(writes()[6]).toEqual(['PUT', CROP, { crop: null }]);
    expect([frameOf(picture).style.objectPosition, frameOf(picture).style.transform, frameOf(picture).style.backgroundImage]).toEqual(['50% 50%', 'scale(1)', '']);
    await waitFor(() => expect(within(picture).getByRole('button', { name: 'Reset' })).toBeDisabled());
  });

  it('opens a picture as it was framed, or where it was slid, and sends only the latest of changes made in a row', async () => {
    view = {
      matches: [partnership({ simDay: 2, posts: [
        pictured({ stillX: 72, still: '/api/admin/post-submissions/s-1/still' }),
        pictured({ id: 's-2', stillCrop: { fit: 'cover', x: 20, y: 80, zoom: 150 } }),
      ] })],
      pool: [],
    };
    renderBlock();
    const posts = await screen.findByRole('list', { name: 'Maya’s posts' });
    const [picture, framed] = within(posts).getAllByRole('group', { name: 'TikTok post as the Founder’s dashboard shows it' });
    // One Proovd holds loads from Admin's own route; one slid before the crop editor starts from where it was slid.
    expect(frameOf(picture!).getAttribute('src')).toBe('/api/admin/post-submissions/s-1/still');
    expect(frameOf(picture!).style.objectPosition).toBe('72% 50%');
    const across = within(picture!).getByRole('slider', { name: 'Move left or right' }) as HTMLInputElement;
    expect(across.value).toBe('72');
    expect(within(picture!).getByRole('button', { name: 'Reset' })).toBeEnabled();
    // One framed before opens framed so.
    expect([frameOf(framed!).style.objectPosition, frameOf(framed!).style.transform]).toEqual(['20% 80%', 'scale(1.5)']);

    // Three steps from the keyboard while the first is still being sent: the first, then only the last.
    let send = () => {};
    hold = new Promise<void>((resolve) => { send = resolve; });
    for (const step of [73, 74, 75]) {
      slide(across, step);
      letGo(across);
    }
    expect(frameOf(picture!).style.objectPosition).toBe('75% 50%');
    send();
    await waitFor(() => expect(writes()).toEqual([['PUT', CROP, { crop: cover({ x: 73 }) }], ['PUT', CROP, { crop: cover({ x: 75 }) }]]));
    expect((await within(picture!).findByRole('status')).textContent).toBe('Saved');
    expect(across.value).toBe('75');
  });

  it('says a framing that was not kept in the server’s words, and puts the frame back as it is kept', async () => {
    const user = userEvent.setup();
    view = { matches: [partnership({ simDay: 2, posts: [pictured({ stillX: 40 })] })], pool: [] };
    renderBlock();
    const posts = await screen.findByRole('list', { name: 'Maya’s posts' });
    const picture = within(posts).getByRole('group', { name: 'TikTok post as the Founder’s dashboard shows it' });
    const across = within(picture).getByRole('slider', { name: 'Move left or right' }) as HTMLInputElement;

    refusal = { status: 403, body: { error: 'reauthentication_required', title: 'Sign in again', whatHappened: 'This change needs a recent sign-in.', next: 'Sign in again, then frame it.' } };
    slide(across, 85);
    letGo(across);
    expect((await within(picture).findByRole('alert')).textContent).toBe('Sign in again — This change needs a recent sign-in. — Sign in again, then frame it.');
    expect(writes()).toEqual([['PUT', CROP, { crop: cover({ x: 85 }) }]]);
    // What is drawn here is what the dashboard draws: it was not kept, so it is back at 40.
    expect(frameOf(picture).style.objectPosition).toBe('40% 50%');
    expect(across.value).toBe('40');
    expect(within(picture).queryByRole('status')).toBeNull();

    // Kept the next time.
    refusal = null;
    slide(across, 85);
    letGo(across);
    expect((await within(picture).findByRole('status')).textContent).toBe('Saved');
    expect(within(picture).queryByRole('alert')).toBeNull();

    // While another write is being sent the editor waits with every other control; removed, the picture goes.
    let send = () => {};
    hold = new Promise<void>((resolve) => { send = resolve; });
    await user.click(within(posts).getByRole('button', { name: 'Remove post' }));
    await user.click(within(posts).getByRole('button', { name: 'Yes, remove this post' }));
    expect(across).toBeDisabled();
    expect(within(picture).getByRole('button', { name: 'Show it whole' })).toBeDisabled();
    send();
    expect(await within(posts).findByText('Removed')).toBeTruthy();
    expect(within(posts).queryByRole('slider')).toBeNull();
    expect(document.querySelector('.post-still')).toBeNull();
  });

  it('frames a picture handed in as a file, and one its affiliate chose, before either is accepted', async () => {
    const file = '/api/post-media/0b0b0b0b-0000-4000-8000-000000000001/' + 'c'.repeat(64) + '.png';
    view = {
      matches: [partnership({ simDay: null, posts: [
        post({ id: 's-1', channel: 'student', url: file }),
        // A newsletter's picture its affiliate chose from its page, held by Proovd: drawn in a written card's band.
        post({ id: 's-2', channel: 'newsletter', url: 'https://letters.example.com/issue-12', still: '/api/admin/post-submissions/s-2/still' }),
      ] })],
      pool: [],
    };
    renderBlock();
    const posts = await screen.findByRole('list', { name: 'Maya’s posts' });
    const [club, letter] = within(posts).getAllByRole('group', { name: /as the Founder’s dashboard shows it$/ });
    expect(frameOf(club!).getAttribute('src')).toBe(file);
    expect(club!.querySelector('.picture-crop__frame--card')).toBeTruthy();
    expect(frameOf(letter!).getAttribute('src')).toBe('/api/admin/post-submissions/s-2/still');
    expect(letter!.querySelector('.picture-crop__frame--strip')).toBeTruthy();
  });

  it('frames a post’s picture for Active posts apart from Live Posts, each in its own frame (2026-12-02)', async () => {
    // The owner: "its not in the correct aspect ratio for the dashboard also add a crop editor in the admin for both layouts".
    const user = userEvent.setup();
    view = { matches: [partnership({ simDay: 2, posts: [pictured({ channel: 'newsletter', url: 'https://letters.example.com/issue-12', stillCrop: { fit: 'cover', x: 30, y: 50, zoom: 120 } })] })], pool: [] };
    renderBlock();
    const posts = await screen.findByRole('list', { name: 'Maya’s posts' });
    const picture = within(posts).getByRole('group', { name: /as the Founder’s dashboard shows it$/ });
    // Live Posts first, in its wide band, as it was framed.
    expect(within(picture).getByRole('button', { name: 'Live Posts' }).getAttribute('aria-pressed')).toBe('true');
    expect(picture.querySelector('.picture-crop__frame--strip')).toBeTruthy();
    expect(frameOf(picture).style.objectPosition).toBe('30% 50%');
    // Active posts: its tall strip, framed on its own, from the middle.
    await user.click(within(picture).getByRole('button', { name: 'Active posts' }));
    expect(picture.querySelector('.picture-crop__frame--side')).toBeTruthy();
    expect(frameOf(picture).style.objectPosition).toBe('50% 50%');
    const across = within(picture).getByRole('slider', { name: 'Move left or right' });
    slide(across, 80);
    letGo(across);
    expect((await within(picture).findByRole('status')).textContent).toBe('Saved');
    expect(writes()).toEqual([['PUT', CROP, { crop: cover({ x: 80 }), layout: 'tile' }]]);
    // Live Posts' framing is as it was.
    await user.click(within(picture).getByRole('button', { name: 'Live Posts' }));
    expect(frameOf(picture).style.objectPosition).toBe('30% 50%');
  });

  it('draws a club’s Active posts frame wide and a video’s tall', async () => {
    const user = userEvent.setup();
    const file = '/api/post-media/0b0b0b0b-0000-4000-8000-000000000001/' + 'c'.repeat(64) + '.png';
    view = { matches: [partnership({ simDay: 2, posts: [post({ id: 's-1', channel: 'student', url: file }), pictured({ id: 's-2' })] })], pool: [] };
    renderBlock();
    const posts = await screen.findByRole('list', { name: 'Maya’s posts' });
    const [club, video] = within(posts).getAllByRole('group', { name: /as the Founder’s dashboard shows it$/ });
    await user.click(within(club!).getByRole('button', { name: 'Active posts' }));
    expect(club!.querySelector('.picture-crop__frame--wide')).toBeTruthy();
    await user.click(within(video!).getByRole('button', { name: 'Active posts' }));
    expect(video!.querySelector('.picture-crop__frame--tall')).toBeTruthy();
  });

  it('frames a community’s post in its message card’s own frames, and says when a way has no room (2026-12-04)', async () => {
    // The owner: "the crop editor up and down doesn't move and in active posts doesn't show active posts preview".
    const user = userEvent.setup();
    view = { matches: [partnership({ simDay: 2, posts: [pictured({ id: 's-1', channel: 'community' }), pictured({ id: 's-2', channel: 'community', caption: 'Our meetup is tonight' })] })], pool: [] };
    renderBlock();
    const posts = await screen.findByRole('list', { name: 'Maya’s posts' });
    const [bare, worded] = within(posts).getAllByRole('group', { name: /as the Founder’s dashboard shows it$/ });
    // Live Posts: the picture panel, or the room under its words; Active posts: the room under its band.
    expect(bare!.querySelector('.picture-crop__frame--panel')).toBeTruthy();
    expect(worded!.querySelector('.picture-crop__frame--under')).toBeTruthy();
    await user.click(within(bare!).getByRole('button', { name: 'Active posts' }));
    expect(bare!.querySelector('.picture-crop__frame--band')).toBeTruthy();

    // A wide picture already fits the band from side to side: moving it left or right waits for a zoom, and says so.
    const picture = bare!.querySelector('.picture-crop__picture') as HTMLImageElement;
    Object.defineProperties(picture, { naturalWidth: { value: 900 }, naturalHeight: { value: 900 } });
    fireEvent.load(picture);
    const across = within(bare!).getByRole('slider', { name: 'Move left or right' }) as HTMLInputElement;
    const down = within(bare!).getByRole('slider', { name: 'Move up or down' }) as HTMLInputElement;
    expect([across.disabled, down.disabled]).toEqual([true, false]);
    expect(across.getAttribute('aria-valuetext')).toBe('It fits the frame this way: zoom in to move it');
    expect(within(bare!).getByText('Zoom in to move it')).toBeTruthy();
    // Zoomed in, it has room both ways.
    fireEvent.change(within(bare!).getByRole('slider', { name: 'Zoom' }), { target: { value: '150' } });
    expect([across.disabled, down.disabled]).toEqual([false, false]);
  });

  it('shows nothing to frame for a post with no picture, or one that is removed', async () => {
    view = {
      matches: [partnership({
        simDay: 2,
        posts: [
          post({ status: 'passed', still: null, stillX: null }),
          // An older reply carries neither.
          post({ id: 's-2', status: 'passed' }),
          post({ id: 's-3', status: 'submitted', still: null, stillX: null }),
          post({ id: 's-4', status: 'removed', still: STILL, stillX: null }),
        ],
      })],
      pool: [],
    };
    renderBlock();
    const posts = await screen.findByRole('list', { name: 'Maya’s posts' });
    expect(within(posts).getAllByRole('listitem')).toHaveLength(4);
    expect(within(posts).queryByRole('slider')).toBeNull();
    expect(document.querySelector('.post-still')).toBeNull();
    expect(posts.querySelector('img')).toBeNull();
  });

  it('takes the picture away again when it does not load', async () => {
    view = { matches: [partnership({ simDay: 2, posts: [pictured()] })], pool: [] };
    renderBlock();
    const posts = await screen.findByRole('list', { name: 'Maya’s posts' });
    fireEvent.error(posts.querySelector('.picture-crop__frame img') as HTMLImageElement);
    expect(within(posts).queryByRole('slider')).toBeNull();
    expect(document.querySelector('.post-still')).toBeNull();
    // The post itself is as it was.
    expect(within(posts).getByRole('button', { name: 'Remove post' })).toBeTruthy();
  });

  it('moves the dashboard sim back a day, forward a day and straight to a day, from 1 to 14', async () => {
    const user = userEvent.setup();
    view = {
      matches: [
        partnership({ simDay: 1, posts: [post({ status: 'passed' })] }),
        partnership({ associationId: 'a-2', prospectId: 'p-3', name: 'Omar Said', handle: '@omarbuilds', simDay: 1, posts: [] }),
      ],
      pool: [],
    };
    renderBlock();
    // One campaign has one sim: it is shown once, however many affiliates are set.
    const sim = await screen.findByRole('group', { name: 'Dashboard sim' });
    expect(screen.getAllByText(/^Dashboard sim: Day/)).toHaveLength(1);
    const back = within(sim).getByRole('button', { name: 'Back a day' });
    const forward = within(sim).getByRole('button', { name: 'Forward a day' });
    const go = within(sim).getByRole('button', { name: 'Go' });
    const jump = within(sim).getByRole('spinbutton', { name: 'Jump to day' });
    expect(within(sim).getByText('Dashboard sim: Day 1 of 14')).toBeTruthy();
    expect(back).toBeDisabled();
    expect(forward).toBeEnabled();
    expect(go).toBeDisabled();

    await user.click(forward);
    expect(await within(sim).findByText('Dashboard sim: Day 2 of 14')).toBeTruthy();
    expect(back).toBeEnabled();
    expect(screen.getByRole('status').textContent).toBe('The dashboard sim for Mohab is on Day 2.');

    // Only a whole day from 1 to 14, and not the day it is already on.
    for (const [typed, note] of [['0', 'Days run from 1 to 14.'], ['15', 'Days run from 1 to 14.'], ['2', 'The sim is already on Day 2.']] as const) {
      await user.clear(jump);
      await user.type(jump, typed);
      expect(go).toBeDisabled();
      expect(within(sim).getByText(`${note} The Founder’s and the affiliate’s dashboards show this day.`)).toBeTruthy();
    }
    await user.clear(jump);
    await user.type(jump, '14');
    await user.click(go);
    expect(await within(sim).findByText('Dashboard sim: Day 14 of 14')).toBeTruthy();
    expect(forward).toBeDisabled();
    expect(back).toBeEnabled();
    // The field is cleared once the sim is there.
    await waitFor(() => expect((jump as HTMLInputElement).value).toBe(''));

    await user.click(back);
    expect(await within(sim).findByText('Dashboard sim: Day 13 of 14')).toBeTruthy();
    expect(writes()).toEqual([
      ['POST', `/api/admin/campaigns/${CAMPAIGN}/sim-day`, { day: 2 }],
      ['POST', `/api/admin/campaigns/${CAMPAIGN}/sim-day`, { day: 14 }],
      ['POST', `/api/admin/campaigns/${CAMPAIGN}/sim-day`, { day: 13 }],
    ]);
    expect(screen.getByRole('status').textContent).toBe('The dashboard sim for Mohab is on Day 13.');
  });

  it('holds the sim’s buttons while a move is being saved, and says a refusal in the server’s words', async () => {
    const user = userEvent.setup();
    view = { matches: [partnership({ simDay: 4, posts: [post({ status: 'passed' })] })], pool: [] };
    renderBlock();
    const sim = await screen.findByRole('group', { name: 'Dashboard sim' });
    await user.type(within(sim).getByRole('spinbutton', { name: 'Jump to day' }), '9');
    expect(within(sim).getByRole('button', { name: 'Go' })).toBeEnabled();

    let send = () => {};
    hold = new Promise<void>((resolve) => { send = resolve; });
    refusal = { status: 422, body: { error: 'not_started', title: 'The sim has not started', whatHappened: 'No post has been accepted for this campaign yet.', next: 'Accept a post first.' } };
    await user.click(within(sim).getByRole('button', { name: 'Forward a day' }));
    for (const name of ['Back a day', 'Forward a day', 'Go']) expect(within(sim).getByRole('button', { name })).toBeDisabled();
    send();

    expect((await screen.findByRole('alert')).textContent).toBe('The sim has not started — No post has been accepted for this campaign yet. — Accept a post first.');
    expect(writes()).toEqual([['POST', `/api/admin/campaigns/${CAMPAIGN}/sim-day`, { day: 5 }]]);
    // Nothing moved, and the buttons are back.
    expect(within(sim).getByText('Dashboard sim: Day 4 of 14')).toBeTruthy();
    expect(within(sim).getByRole('button', { name: 'Forward a day' })).toBeEnabled();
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
    // The same two steps as on the Affiliates tab: where they post, then who they are.
    await user.click(within(dialog).getByRole('checkbox', { name: 'Instagram' }));
    await user.click(within(dialog).getByRole('button', { name: 'Next' }));
    await user.type(within(dialog).getByRole('textbox', { name: 'Name' }), 'Lina Farouk');
    await user.type(within(dialog).getByRole('textbox', { name: 'Email' }), 'lina@example.com');
    await user.type(within(dialog).getByRole('textbox', { name: 'Handle' }), '@linacooks');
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
      // Settings, with the keys for the services Proovd runs on, since 2026-11-30.
      .toEqual([['Founders', '/admin/founders'], ['Affiliates', '/admin/creators'], ['Settings', '/admin/settings']]);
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
    // Step 1 asks where they post and nothing else: the channel choices, no field to type in, and no way on yet.
    const where = within(dialog).getByRole('group', { name: 'Where do they post?' });
    expect(within(where).getAllByRole('checkbox').map(box => box.closest('label')?.textContent))
      .toEqual(['YouTube', 'TikTok', 'Instagram', 'X', 'Newsletter or blog', 'Podcast', 'Community', 'Course', 'Student club', 'Niche marketer']);
    expect(within(dialog).queryByRole('textbox')).toBeNull();
    expect(within(dialog).queryByRole('button', { name: 'Add affiliate' })).toBeNull();
    expect((within(dialog).getByRole('button', { name: 'Next' }) as HTMLButtonElement).disabled).toBe(true);
    await user.click(within(where).getByRole('checkbox', { name: 'Instagram' }));
    await user.click(within(dialog).getByRole('button', { name: 'Next' }));
    // Pressing "Next" asks for the rest. It sends nothing.
    expect(writes()).toEqual([]);

    // Name, handle and a real email are needed before anything is sent.
    await user.type(within(dialog).getByRole('textbox', { name: 'Name' }), 'Lina Farouk');
    await user.click(within(dialog).getByRole('button', { name: 'Add affiliate' }));
    expect(within(dialog).getByRole('alert').textContent).toBe('Name, handle and a valid email are needed.');
    expect(writes()).toEqual([]);
    await user.type(within(dialog).getByRole('textbox', { name: 'Email' }), 'lina@example.com');
    await user.type(within(dialog).getByRole('textbox', { name: 'Handle' }), '@linacooks');
    // Put right, it is no longer said.
    expect(within(dialog).queryByRole('alert')).toBeNull();
    await user.type(within(dialog).getByRole('textbox', { name: 'Audience size' }), '40K followers');
    await user.click(within(dialog).getByRole('button', { name: 'Add affiliate' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/admin/creators/p-9'));
    // The place ticked is their platform, and its audience their audience size.
    expect(writes()).toEqual([['POST', '/api/admin/creators', { legalName: 'Lina Farouk', publicHandle: '@linacooks', email: 'lina@example.com', platform: 'instagram', audienceSize: '40K followers' }]]);
  });

  it('shows one affiliate’s Founders, and sets them for another from their own record', async () => {
    const user = userEvent.setup();
    record = {
      prospectId: 'p-1', name: 'Maya Lin', handle: '@mayaspeaks', email: 'maya@example.com', platform: 'youtube', audience: '250K subscribers',
      niche: 'Finance for students', bio: null, hasAccount: false, photo: null,
      campaigns: [{ associationId: 'a-1', campaignId: 'c-1', campaignName: 'Datalink', founderName: 'Mohab Ali', founderProspectId: 'f-1', percent: 30, founderDecision: 'accept', affiliateDecision: null, state: 'waiting', addedAt: '2026-11-16T10:00:00.000Z', posts: [], simDay: null }],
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

  it('sends a test invitation from the affiliate record and copies its link', async () => {
    const user = userEvent.setup();
    record = { prospectId: 'p-1', name: 'Maya', handle: '@maya', email: 'maya@example.com', platform: 'x',
      audience: null, niche: null, bio: null, hasAccount: false, photo: null, open: [],
      campaigns: [{ associationId: 'a-1', campaignId: CAMPAIGN, campaignName: 'Datalink', founderName: 'Mohab',
        founderProspectId: 'f-1', percent: 35, founderDecision: null, affiliateDecision: null, state: 'waiting',
        addedAt: '2026-11-16T10:00:00.000Z', posts: [], simDay: null }] };
    renderPanel('/admin/creators/p-1');
    const panel = await screen.findByRole('region', { name: 'Copy and send it directly' });
    const send = screen.getByRole('button', { name: 'Send invite email' });
    expect(panel).toHaveClass('invite-link-panel');
    expect(panel.parentElement).toHaveClass('workspace-inner');
    expect(panel.nextElementSibling).toBe(panel.parentElement?.lastElementChild);
    expect(send.closest('.actionbar')).toBe(panel.nextElementSibling);
    expect(send).toHaveClass('primary');
    await user.click(send);
    expect(await screen.findByText('Test invitation simulated. No email was sent.')).toBeTruthy();
    await user.click(within(panel).getByRole('button', { name: 'Copy link' }));
    expect(within(panel).getByRole('textbox', { name: 'Active invite link' })).toHaveValue(await navigator.clipboard.readText());
    expect(writes().map(([method, path]) => [method, path])).toEqual([
      ['POST', '/api/admin/creators/p-1/send-invitation'], ['POST', '/api/admin/creators/p-1/invitation-link'],
    ]);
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

  it('pastes and replaces the affiliate profile picture while the gallery is also open', async () => {
    const user = userEvent.setup();
    record = { prospectId: 'p-1', name: 'Maya Lin', handle: '@maya', email: null, platform: 'youtube', audience: null,
      niche: null, bio: null, hasAccount: false, photo: null, campaigns: [], open: [] };
    renderPanel('/admin/creators/p-1');
    const profile = within(await screen.findByRole('region', { name: 'Profile picture' }));
    await user.click(screen.getByRole('button', { name: 'Add their videos and numbers' }));
    const gallery = within(screen.getByRole('region', { name: 'Pictures' }));
    const target = profile.getByRole('textbox', { name: 'Paste a profile picture here' });
    const put = ['PUT', '/api/admin/creators/p-1/photo', { photo: PHOTO }];
    const file = new File(['screenshot'], 'screenshot.png', { type: 'image/png' });
    await user.click(target);
    expect(fireEvent.paste(target, { clipboardData: { files: [], items: [{ kind: 'file', getAsFile: () => file }] } })).toBe(false);
    const avatar = await profile.findByRole('img', { name: 'Maya’s profile picture' });
    expect(avatar.querySelector('img')).toHaveAttribute('src', PHOTO);
    expect(writes()).toEqual([put]);
    expect(fireEvent.paste(avatar, { clipboardData: { files: [file] } })).toBe(false);
    await waitFor(() => expect(writes()).toEqual([put, put]));
    expect(gallery.queryByRole('img', { name: 'Picture 1' })).toBeNull();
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
          simDay: 1,
        },
        {
          associationId: 'a-2', campaignId: 'c-2', campaignName: 'Benchkit', founderName: 'Ada Reyes', founderProspectId: 'f-2', percent: 20,
          founderDecision: null, affiliateDecision: 'accept', state: 'waiting', addedAt: '2026-11-16T10:00:00.000Z', posts: [], simDay: null,
        },
      ],
      open: [],
    };
    renderPanel('/admin/creators/p-1');
    const posts = await screen.findByRole('list', { name: 'Maya’s posts' });
    // The one accepted can only be removed; the one not checked yet carries its two answers.
    expect(within(posts).getAllByRole('listitem').map(item => item.textContent?.replace(/\s+/g, ' ').replace(/Handed in .*? ago|Handed in .*?(?=Accept|Add a caption)/, 'Handed in when'))).toEqual([
      'Instagram post (opens in a new tab)See it on the dashboardHanded in whenAcceptedAdd a caption and descriptionReplace pictureRemove post',
      'TikTok post (opens in a new tab)See it on the dashboardHanded in whenAdd a caption and descriptionReplace pictureAcceptAsk for a change',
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

  // 2026-11-19: posts are accepted, and each Founder's dashboard sim moved, from the affiliate's own record too.
  it('accepts a post and moves each Founder’s dashboard sim from the affiliate’s own record', async () => {
    const user = userEvent.setup();
    const campaign = (over: Partial<AffiliateCampaign> = {}): AffiliateCampaign => ({
      associationId: 'a-1', campaignId: 'c-1', campaignName: 'Datalink', founderName: 'Mohab Ali', founderProspectId: 'f-1', percent: 35,
      founderDecision: 'accept', affiliateDecision: 'accept', state: 'matched', addedAt: '2026-11-16T10:00:00.000Z', posts: [post()], simDay: null, ...over,
    });
    record = {
      prospectId: 'p-1', name: 'Maya Lin', handle: '@mayaspeaks', email: 'maya@example.com', platform: 'youtube', audience: '250K subscribers',
      niche: 'Finance for students', bio: null, hasAccount: true, photo: null,
      campaigns: [
        campaign(),
        campaign({ associationId: 'a-2', campaignId: 'c-2', campaignName: 'Benchkit', founderName: 'Ada Reyes', founderProspectId: 'f-2', posts: [post({ id: 's-9', status: 'passed' })], simDay: 5 }),
      ],
      open: [],
    };
    renderPanel('/admin/creators/p-1');
    const datalink = (await screen.findByRole('heading', { level: 3, name: 'Datalink' })).closest('article') as HTMLElement;
    const benchkit = screen.getByRole('heading', { level: 3, name: 'Benchkit' }).closest('article') as HTMLElement;
    // Each Founder has their own sim: Mohab's has not started, Ada's is on Day 5.
    expect(within(datalink).getByText('The dashboard sim starts at Day 1 when a post is accepted.')).toBeTruthy();
    expect(within(datalink).queryByRole('button', { name: /a day$/ })).toBeNull();
    expect(within(datalink).queryByRole('spinbutton')).toBeNull();
    expect(within(benchkit).getByText('Dashboard sim: Day 5 of 14')).toBeTruthy();
    // Ada's post is decided already, so there is nothing to answer there.
    expect(within(benchkit).queryByRole('button', { name: 'Accept' })).toBeNull();
    expect(within(benchkit).queryByRole('button', { name: 'Ask for a change' })).toBeNull();

    await user.click(within(datalink).getByRole('button', { name: 'Accept' }));
    expect(await within(datalink).findByText('Dashboard sim: Day 1 of 14')).toBeTruthy();
    expect(within(within(datalink).getByRole('list', { name: 'Maya’s posts' })).getByText('Accepted')).toBeTruthy();
    expect(within(datalink).queryByRole('button', { name: 'Accept' })).toBeNull();
    expect((await screen.findByRole('status')).textContent).toBe('Maya’s TikTok post for Mohab is accepted.');

    await user.click(within(screen.getByRole('group', { name: 'Dashboard sim for Benchkit' })).getByRole('button', { name: 'Forward a day' }));
    expect(await within(benchkit).findByText('Dashboard sim: Day 6 of 14')).toBeTruthy();
    // Mohab's sim did not move with Ada's.
    expect(within(screen.getByRole('group', { name: 'Dashboard sim for Datalink' })).getByText('Dashboard sim: Day 1 of 14')).toBeTruthy();
    expect(writes()).toEqual([
      ['POST', '/api/admin/post-submissions/s-1/decide', { outcome: 'accept' }],
      ['POST', '/api/admin/campaigns/c-2/sim-day', { day: 6 }],
    ]);
    expect((await screen.findByRole('status')).textContent).toBe('The dashboard sim for Ada is on Day 6.');

    // Straight to a day, and a refusal said in the server's words with the day left where it was.
    refusal = { status: 400, body: { error: 'invalid_value', title: 'That day could not be set', whatHappened: 'A campaign runs for 14 days.', next: 'Choose a day from 1 to 14.' } };
    await user.type(within(benchkit).getByRole('spinbutton', { name: 'Jump to day' }), '12');
    await user.click(within(benchkit).getByRole('button', { name: 'Go' }));
    expect((await screen.findByRole('alert')).textContent).toBe('That day could not be set — A campaign runs for 14 days. — Choose a day from 1 to 14.');
    expect(writes().at(-1)).toEqual(['POST', '/api/admin/campaigns/c-2/sim-day', { day: 12 }]);
    expect(within(benchkit).getByText('Dashboard sim: Day 6 of 14')).toBeTruthy();
  });

  it('asks for a change from the affiliate’s own record, in Admin’s own words', async () => {
    const user = userEvent.setup();
    record = {
      prospectId: 'p-1', name: 'Maya Lin', handle: '@mayaspeaks', email: 'maya@example.com', platform: 'youtube', audience: '250K subscribers',
      niche: 'Finance for students', bio: null, hasAccount: true, photo: null,
      campaigns: [{
        associationId: 'a-1', campaignId: 'c-1', campaignName: 'Datalink', founderName: 'Mohab Ali', founderProspectId: 'f-1', percent: 35,
        founderDecision: 'accept', affiliateDecision: 'accept', state: 'matched', addedAt: '2026-11-16T10:00:00.000Z', posts: [post()], simDay: null,
      }],
      open: [],
    };
    renderPanel('/admin/creators/p-1');
    const posts = await screen.findByRole('list', { name: 'Maya’s posts' });
    await user.click(within(posts).getByRole('button', { name: 'Ask for a change' }));
    expect(within(posts).getByRole('button', { name: 'Send' })).toBeDisabled();
    await user.type(within(posts).getByRole('textbox', { name: 'What should Maya change?' }), 'Show the product in the first five seconds.');
    await user.click(within(posts).getByRole('button', { name: 'Send' }));
    expect(await within(posts).findByText('Needs a correction')).toBeTruthy();
    expect(writes()).toEqual([
      ['POST', '/api/admin/post-submissions/s-1/decide', { outcome: 'ask_for_change', detail: 'Show the product in the first five seconds.' }],
    ]);
    expect(within(posts).getAllByRole('button').map(button => button.textContent)).toEqual(['See it on the dashboard', 'Add a caption and description', 'Replace picture']);
    expect((await screen.findByRole('status')).textContent).toBe('Maya was asked to change their TikTok post for Mohab.');
    expect(screen.getByText('The dashboard sim starts at Day 1 when a post is accepted.')).toBeTruthy();
  });

  // 2026-11-20: an accepted post is removed from the affiliate's own record too, for the Founder it was handed in for.
  it('removes an accepted post from the affiliate’s own record, and leaves that Founder’s sim on its day', async () => {
    const user = userEvent.setup();
    const campaign = (over: Partial<AffiliateCampaign> = {}): AffiliateCampaign => ({
      associationId: 'a-1', campaignId: 'c-1', campaignName: 'Datalink', founderName: 'Mohab Ali', founderProspectId: 'f-1', percent: 35,
      founderDecision: 'accept', affiliateDecision: 'accept', state: 'matched', addedAt: '2026-11-16T10:00:00.000Z', posts: [post({ status: 'passed' })], simDay: 3, ...over,
    });
    record = {
      prospectId: 'p-1', name: 'Maya Lin', handle: '@mayaspeaks', email: 'maya@example.com', platform: 'youtube', audience: '250K subscribers',
      niche: 'Finance for students', bio: null, hasAccount: true, photo: null,
      campaigns: [
        campaign(),
        campaign({ associationId: 'a-2', campaignId: 'c-2', campaignName: 'Benchkit', founderName: 'Ada Reyes', founderProspectId: 'f-2', posts: [post({ id: 's-9', status: 'passed' })], simDay: 5 }),
      ],
      open: [],
    };
    renderPanel('/admin/creators/p-1');
    const datalink = (await screen.findByRole('heading', { level: 3, name: 'Datalink' })).closest('article') as HTMLElement;
    const benchkit = screen.getByRole('heading', { level: 3, name: 'Benchkit' }).closest('article') as HTMLElement;

    await user.click(within(datalink).getByRole('button', { name: 'Remove post' }));
    expect(writes()).toEqual([]);
    await user.click(within(within(datalink).getByRole('group', { name: 'Remove this post?' })).getByRole('button', { name: 'Yes, remove this post' }));
    expect(await within(within(datalink).getByRole('list', { name: 'Maya’s posts' })).findByText('Removed')).toBeTruthy();
    expect(writes()).toEqual([['POST', '/api/admin/post-submissions/s-1/remove', {}]]);
    expect(within(datalink).queryByRole('button', { name: 'Remove post' })).toBeNull();
    expect((await screen.findByRole('status')).textContent).toBe('Maya’s TikTok post for Mohab is removed. It no longer shows on Mohab’s dashboard.');
    // Mohab's sim stays on its day, and Ada's post is untouched.
    expect(within(screen.getByRole('group', { name: 'Dashboard sim for Datalink' })).getByText('Dashboard sim: Day 3 of 14')).toBeTruthy();
    expect(within(within(benchkit).getByRole('list', { name: 'Maya’s posts' })).getByText('Accepted')).toBeTruthy();
    expect(within(benchkit).getByRole('button', { name: 'Remove post' })).toBeEnabled();
  });

  // 2026-11-20: an accepted post's picture is slid left or right from the affiliate's own record too.
  it('frames an accepted post’s picture from the affiliate’s own record, for the Founder it was handed in for', async () => {
    const pictured = (id: string, stillX: number | null) => post({ id, status: 'passed', still: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`, stillX });
    const campaign = (over: Partial<AffiliateCampaign> = {}): AffiliateCampaign => ({
      associationId: 'a-1', campaignId: 'c-1', campaignName: 'Datalink', founderName: 'Mohab Ali', founderProspectId: 'f-1', percent: 35,
      founderDecision: 'accept', affiliateDecision: 'accept', state: 'matched', addedAt: '2026-11-16T10:00:00.000Z', posts: [pictured('s-1', 10)], simDay: 3, ...over,
    });
    record = {
      prospectId: 'p-1', name: 'Maya Lin', handle: '@mayaspeaks', email: 'maya@example.com', platform: 'youtube', audience: '250K subscribers',
      niche: 'Finance for students', bio: null, hasAccount: true, photo: null,
      campaigns: [
        campaign(),
        campaign({ associationId: 'a-2', campaignId: 'c-2', campaignName: 'Benchkit', founderName: 'Ada Reyes', founderProspectId: 'f-2', posts: [pictured('s-9', null)], simDay: 5 }),
      ],
      open: [],
    };
    renderPanel('/admin/creators/p-1');
    const datalink = (await screen.findByRole('heading', { level: 3, name: 'Datalink' })).closest('article') as HTMLElement;
    const benchkit = screen.getByRole('heading', { level: 3, name: 'Benchkit' }).closest('article') as HTMLElement;
    const picture = within(datalink).getByRole('group', { name: 'TikTok post as the Founder’s dashboard shows it' });
    const frame = picture.querySelector('.picture-crop__frame img') as HTMLImageElement;
    const slider = within(picture).getByRole('slider', { name: 'Move left or right' }) as HTMLInputElement;
    // Each Founder's post has its own picture, where it was left.
    expect([frame.getAttribute('src'), frame.style.objectPosition, slider.value]).toEqual(['https://i.ytimg.com/vi/s-1/hqdefault.jpg', '10% 50%', '10']);
    expect((benchkit.querySelector('.picture-crop__frame img') as HTMLImageElement).style.objectPosition).toBe('50% 50%');

    fireEvent.change(slider, { target: { value: '64' } });
    expect(frame.style.objectPosition).toBe('64% 50%');
    expect(writes()).toEqual([]);
    fireEvent.keyUp(slider, { key: 'ArrowRight' });
    expect((await within(picture).findByRole('status')).textContent).toBe('Saved');
    expect(writes()).toEqual([['PUT', '/api/admin/post-submissions/s-1/still-crop', { crop: { fit: 'cover', x: 64, y: 50, zoom: 100 } }]]);
    // Ada's is untouched.
    expect((within(benchkit).getByRole('slider', { name: 'Move left or right' }) as HTMLInputElement).value).toBe('50');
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

  /**
   * Opens "Add affiliate", ticks where they post (the first is their main one) and goes on to step 2. There, unless
   * told to leave them, it types who they are.
   */
  const openAdd = async (user: ReturnType<typeof userEvent.setup>, places: string[] = ['YouTube'], who: 'typed' | 'left' = 'typed') => {
    await user.click(await screen.findByRole('button', { name: 'Add affiliate' }));
    const dialog = screen.getByRole('dialog', { name: 'Add affiliate' });
    for (const place of places) await user.click(within(dialog).getByRole('checkbox', { name: place }));
    await user.click(within(dialog).getByRole('button', { name: 'Next' }));
    if (who === 'typed') {
      await user.type(within(dialog).getByRole('textbox', { name: 'Name' }), 'Lina Farouk');
      await user.type(within(dialog).getByRole('textbox', { name: 'Email' }), 'lina@example.com');
      await user.type(within(dialog).getByRole('textbox', { name: 'Handle' }), '@linacooks');
    }
    return dialog;
  };
  const LINA = { legalName: 'Lina Farouk', publicHandle: '@linacooks', email: 'lina@example.com' };
  /** The parts of what they show that are drawn now, by their headings. */
  const partsShown = (dialog: HTMLElement) =>
    ['Their videos or episodes', 'Their posts', 'Community messages', 'Pictures', 'Their numbers', 'Their other platforms'].filter(name => within(dialog).queryByRole('region', { name }) !== null);
  const value = (field: HTMLElement) => (field as HTMLInputElement).value;

  it('takes a whole copied Instagram grid and saves lifetime figures alongside the other channels', async () => {
    const user = userEvent.setup();
    const router = renderPanel();
    const dialog = within(await openAdd(user, ['YouTube', 'Instagram']));
    const fill = (name: string, value: string) => fireEvent.change(dialog.getByRole('textbox', { name }), { target: { value } });
    fill('Channel link', 'https://www.youtube.com/@linacooks');
    fill('YouTube lifetime views', '9,174,741');
    fill('Audience size', '250000 subscribers');
    fill('Instagram link', 'https://www.instagram.com/linacooks/');
    fill('Instagram lifetime views', '800,000');
    fill('Instagram audience', '54,295 followers');
    const group = within(dialog.getByRole('group', { name: 'Instagram' }));
    await user.click(group.getByText('Import up to 30 posts from this profile'));
    const html = Array.from({ length: 36 }, (_, i) => '<a href="/linacooks/reel/Clip' + String(i).padStart(3, '0') +
      '/"><img alt="Post ' + i + '" src="https://images.cdninstagram.com/' + i + '.jpg"></a>').join('');
    fireEvent.paste(group.getByLabelText('Paste the profile grid'), { clipboardData: { getData: (type: string) => type === 'text/html' ? html : '' } });
    expect(await group.findByRole('button', { name: 'View 30 videos' })).toBeEnabled();
    await user.click(dialog.getByText('Choose stats'));
    const totals = within(dialog.getByRole('group', { name: 'Statistics shown to the founder' }));
    // Move the last statistic directly to the top, then drag the views above it.
    await user.selectOptions(totals.getByRole('combobox', { name: 'Position for Their share' }), '1');
    expect(lastFounderView().showcase?.reach?.statOrder?.[0]).toBe('share');
    const transfer = { setData: vi.fn(), effectAllowed: '', dropEffect: '' };
    const viewsRow = totals.getByRole('button', { name: 'Total all-time views' }).closest('li')!;
    const shareRow = totals.getByRole('button', { name: 'Their share' }).closest('li')!;
    fireEvent.dragStart(within(viewsRow).getByTitle('Drag to reorder'), { dataTransfer: transfer });
    fireEvent.dragOver(shareRow, { dataTransfer: transfer });
    fireEvent.drop(shareRow, { dataTransfer: transfer });
    const savedOrder = lastFounderView().showcase?.reach?.statOrder;
    expect(savedOrder?.slice(0, 2)).toEqual(['showViews', 'share']);
    expect(totals.getByRole('combobox', { name: 'Position for Total all-time views' })).toHaveValue('1');

    await user.click(totals.getByRole('button', { name: 'YouTube subscribers' }));
    await user.click(totals.getByRole('button', { name: 'Instagram followers' }));
    await user.click(totals.getByRole('button', { name: 'Their share' }));
    const followers = totals.getByRole('button', { name: 'Total followers' });
    const views = totals.getByRole('button', { name: 'Total all-time views' });
    expect(followers).toHaveAttribute('aria-pressed', 'true');
    await user.click(views);
    expect(views).toHaveAttribute('aria-pressed', 'false');
    await user.click(followers);
    expect(lastFounderView().showcase?.reach).toMatchObject({ showFollowers: false, showViews: false });
    await user.click(followers);
    expect(followers).toHaveAttribute('aria-pressed', 'true');
    expect(lastFounderView()).toMatchObject({ audience: '250000 subscribers', showcase: {
      reach: { lifetimeViews: 9174741 }, channels: [{ audience: '54,295 followers', lifetimeViews: 800000 }] } });
    await user.click(dialog.getByRole('button', { name: 'Add affiliate' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/admin/creators/p-9'));
    expect(writes().find(([, url]) => url === '/api/admin/creators/p-9/showcase')?.[2]).toMatchObject({
      reach: { lifetimeViews: 9174741, showViews: false, hiddenStats: ['audience', 'channel:instagram', 'share'], statOrder: savedOrder }, channels: [{ lifetimeViews: 800000, audience: '54,295 followers' }] });
  });

  it('reads a YouTube channel in Add affiliate, takes three of its videos and its numbers, and saves them with the new affiliate', async () => {
    const user = userEvent.setup();
    const router = renderPanel();
    const dialog = await openAdd(user, ['YouTube']);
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
    expect(within(dialog).getByRole('button', { name: 'Edit video covers and crops (3)' })).toHaveAttribute('aria-expanded', 'true');
    expect(within(within(dialog).getByRole('list', { name: 'Chosen videos' })).getAllByRole('link').map(link => link.getAttribute('href'))).toEqual([kept(1).url, kept(2).url, kept(4).url]);
    await user.click(within(dialog).getAllByRole('button', { name: 'Adjust thumbnail crop' })[1]!);
    const framing = within(dialog).getByRole('group', { name: 'Thumbnail framing' });
    fireEvent.change(within(framing).getByRole('slider', { name: 'Horizontal position' }), { target: { value: '83' } });
    fireEvent.change(within(framing).getByRole('slider', { name: 'Zoom' }), { target: { value: '125' } });
    const crop = { fit: 'cover', x: 83, y: 50, zoom: 125 };
    expect(lastFounderView().showcase?.videos[1]?.crop).toEqual(crop);
    await user.selectOptions(within(framing).getByRole('combobox', { name: 'Framing' }), 'contain');
    expect(dialog.querySelector('.thumbnail-crop__frame img')).toHaveStyle({ objectFit: 'contain', transform: 'scale(1)' });
    await user.selectOptions(within(framing).getByRole('combobox', { name: 'Framing' }), 'cover');
    expect(dialog.querySelector('.thumbnail-crop__frame img')).toHaveStyle({ objectPosition: '83% 50%', transform: 'scale(1.25)' });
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
      ['PUT', '/api/admin/creators/p-9/showcase', { posts: [], messages: [], channels: [], videos: [kept(1), { ...kept(2), crop }, kept(4)], pictures: [], stats: [{ label: 'Average views', value: '5K' }, { label: 'Engagement rate', value: '4%' }] }],
      // And the channel's picture, as their profile picture.
      ['PUT', '/api/admin/creators/p-9/photo', { photo: PHOTO }],
    ]);
  });

  it('fills the handle from their channel where it was left empty, and leaves its picture out when told to', async () => {
    const user = userEvent.setup();
    const router = renderPanel();
    const dialog = await openAdd(user, ['YouTube'], 'left');
    await user.type(within(dialog).getByRole('textbox', { name: 'Name' }), 'Lina Farouk');
    await user.type(within(dialog).getByRole('textbox', { name: 'Email' }), 'lina@example.com');
    await user.type(within(dialog).getByRole('textbox', { name: 'Channel link' }), 'https://www.youtube.com/@linacooksyt');
    await user.click(within(dialog).getByRole('button', { name: 'Find their videos' }));
    await within(dialog).findByRole('list', { name: 'Videos on their channel' });
    // What the channel says of itself, where nothing was typed.
    expect((within(dialog).getByRole('textbox', { name: 'Handle' }) as HTMLInputElement).value).toBe('@linacooksyt');
    // The place ticked was YouTube, so the numbers are a social channel's four.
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

  it('lets admin review a public YouTube alternative and save chosen videos under their own platform', async () => {
    const user = userEvent.setup();
    const router = renderPanel();
    const dialog = within(await openAdd(user, ['Instagram']));
    const ig = 'https://www.instagram.com/linacooks/';
    fireEvent.change(dialog.getByRole('textbox', { name: 'Channel link' }), { target: { value: ig } });
    await user.click(dialog.getByRole('button', { name: 'Find their videos' }));
    await user.click(await dialog.findByRole('button', { name: 'Find @linacooks on YouTube' }));
    const attach = await dialog.findByRole('button', { name: 'Use YouTube channel (4 videos)' });
    expect(dialog.queryByRole('textbox', { name: 'YouTube link' })).toBeNull();
    await user.click(attach);
    expect(dialog.getByRole('textbox', { name: 'Channel link' })).toHaveValue(ig);
    expect(dialog.getByRole('textbox', { name: 'YouTube link' })).toHaveValue('https://www.youtube.com/@linacooks');
    const choices = await dialog.findByRole('list', { name: /Videos from YouTube/ });
    await user.click(within(choices).getAllByRole('button')[0]!);
    await user.click(dialog.getByRole('button', { name: 'Add affiliate' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/admin/creators/p-9'));
    expect(writes().find(([, url]) => url === '/api/admin/creators')?.[2]).toMatchObject({ platform: 'instagram', channelReference: ig });
    expect(writes().find(([, url]) => url === '/api/admin/creators/p-9/showcase')?.[2]).toMatchObject({
      videos: [{ platform: 'youtube' }], channels: [{ platform: 'youtube', url: 'https://www.youtube.com/@linacooks' }]
    });
  });

  it('says so when a channel cannot be read, and takes a video by its own link, pictures and a number of their own', async () => {
    const user = userEvent.setup();
    const router = renderPanel();
    const dialog = await openAdd(user, ['Instagram']);
    await user.type(within(dialog).getByRole('textbox', { name: 'Channel link' }), 'https://www.instagram.com/linacooks/');
    await user.click(within(dialog).getByRole('button', { name: 'Find their videos' }));
    expect((await within(dialog).findByText(/viewers aged 24 and over/)).getAttribute('role')).toBe('status');
    expect(within(dialog).queryByRole('link', { name: 'Open profile on Instagram' })).toBeNull();
    await user.click(within(dialog).getByRole('button', { name: 'Continue with profile' }));
    expect(within(dialog).getByRole('heading', { name: 'About them' })).toHaveFocus();
    expect(within(dialog).queryByRole('list', { name: 'Videos on their channel' })).toBeNull();

    // By its own link, with the tracking left off; a video with no still of its own can be given a cover.
    await user.type(within(dialog).getByRole('textbox', { name: 'Or add one video by its link' }), 'https://www.tiktok.com/@linacooks/video/7137423965982592302?lang=en');
    await user.click(within(dialog).getByRole('button', { name: 'Add video' }));
    const chosen = await within(dialog).findByRole('list', { name: 'Chosen videos' });
    expect(within(chosen).getByRole('link').getAttribute('href')).toBe('https://www.tiktok.com/@linacooks/video/7137423965982592302');
    await user.upload(within(chosen).getByLabelText('Cover picture for video 1'), new File(['x'], 'cover.png', { type: 'image/png' }));
    expect(await within(chosen).findByText('Change its cover')).toBeTruthy();
    expect(within(chosen).queryByRole('button', { name: 'Adjust thumbnail crop' })).toBeNull();
    // A channel's own address is not a video, and says so beside the field.
    await user.type(within(dialog).getByRole('textbox', { name: 'Or add one video by its link' }), 'https://www.tiktok.com/@linacooks');
    await user.click(within(dialog).getByRole('button', { name: 'Add video' }));
    expect((await within(dialog).findByRole('alert')).textContent).toContain('That is not the address of a video.');

    await user.upload(within(dialog).getByLabelText('Upload pictures'), new File(['x'], 'club.png', { type: 'image/png' }));
    expect(await within(dialog).findByRole('img', { name: 'Picture 1' })).toBeTruthy();
    // The place ticked was Instagram, so the rows are a social channel's: the first is renamed to a number of their own.
    const counted = within(dialog).getByRole('textbox', { name: 'What number 1 counts' });
    await user.clear(counted);
    await user.type(counted, 'Reels a week');
    await user.type(within(dialog).getByRole('textbox', { name: 'Reels a week' }), '4');

    await user.click(within(dialog).getByRole('button', { name: 'Add affiliate' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/admin/creators/p-9'));
    expect(writes().slice(-2)).toEqual([
      // Their platform is the place ticked, though nothing of it could be read.
      ['POST', '/api/admin/creators', { ...LINA, platform: 'instagram', channelReference: 'https://www.instagram.com/linacooks/' }],
      ['PUT', '/api/admin/creators/p-9/showcase', { posts: [], messages: [], channels: [],
        videos: [{ url: 'https://www.tiktok.com/@linacooks/video/7137423965982592302', platform: 'tiktok', title: null, thumbnail: PHOTO }],
        pictures: [PHOTO],
        stats: [{ label: 'Reels a week', value: '4' }],
      }],
    ]);
  });

  it('jumps to post order, mixes a course and videos, restores a removal and saves the final selection', async () => {
    const user = userEvent.setup();
    const router = renderPanel();
    const dialog = within(await openAdd(user, ['YouTube', 'Course']));
    await user.type(dialog.getByRole('textbox', { name: 'Channel link' }), 'https://www.youtube.com/@linacooks');
    await user.click(dialog.getByRole('button', { name: 'Find their videos' }));
    const picks = within(await dialog.findByRole('list', { name: 'Videos on their channel' })).getAllByRole('button');
    await user.click(picks[0]!);
    await user.click(picks[1]!);
    await user.upload(dialog.getByLabelText('Cover picture for the course'), new File(['course'], 'course.png', { type: 'image/png' }));
    await user.click(await dialog.findByRole('button', { name: 'Post order (3)' }));
    expect(dialog.getByRole('heading', { name: 'Post order (3)' })).toHaveFocus();
    const list = within(dialog.getByRole('list', { name: 'Posts in founder viewing order' }));
    await user.selectOptions(list.getByRole('combobox', { name: 'Position for Course cover' }), '1');
    await user.selectOptions(list.getByRole('combobox', { name: 'Position for Video 2' }), '2');
    expect(lastFounderView()?.showcase).toMatchObject({ displayOrder: ['course', 'video', 'video'], videos: [kept(2), kept(1)] });
    await user.click(list.getByRole('button', { name: 'Remove Course cover from post order' }));
    expect(dialog.queryByAltText('Selected course cover')).toBeNull();
    await user.click(dialog.getByRole('button', { name: 'Undo removal' }));
    expect(list.getByRole('combobox', { name: 'Position for Course cover' })).toHaveValue('1');
    await user.click(list.getByRole('button', { name: 'Remove Video 1 from post order' }));
    expect(picks[0]).toHaveAttribute('aria-pressed', 'false');
    await user.click(picks[2]!);
    await user.click(dialog.getByRole('button', { name: 'Profile' }));
    expect(dialog.getByRole('heading', { name: 'About them' })).toHaveFocus();
    await user.click(dialog.getByRole('button', { name: 'Add affiliate' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/admin/creators/p-9'));
    expect(writes().find(([, url]) => url === '/api/admin/creators/p-9/showcase')?.[2]).toMatchObject({
      displayOrder: ['course', 'video', 'video'], videos: [kept(2), kept(3)], course: { cover: PHOTO },
    });
  });

  it('gives a course its own cover from its website, clipboard or file without changing the gallery or profile', async () => {
    const user = userEvent.setup();
    const router = renderPanel();
    const dialog = within(await openAdd(user, ['Course']));
    const course = within(dialog.getByRole('region', { name: 'Course cover' }));
    // Manual entry works before any site has been read.
    fireEvent.paste(course.getByRole('textbox', { name: /Paste a cover image/ }), {
      clipboardData: { files: [new File(['cover'], 'clipboard.png', { type: 'image/png' })] },
    });
    expect(await course.findByAltText('Selected course cover')).toHaveAttribute('src', PHOTO);
    await user.click(course.getByRole('button', { name: 'Remove course cover' }));
    await user.upload(course.getByLabelText('Cover picture for the course'), new File(['cover'], 'cover.png', { type: 'image/png' }));
    expect(await course.findByAltText('Selected course cover')).toHaveAttribute('src', PHOTO);
    const link = 'https://financesoc.example/about';
    await user.type(dialog.getByRole('textbox', { name: 'Channel link' }), link);
    await user.click(dialog.getByRole('button', { name: 'Read their site' }));
    const picks = within(await dialog.findByRole('list', { name: 'Pictures on their site' }));
    await user.click(picks.getByRole('button', { name: 'Use picture 1 as course cover' }));
    await waitFor(() => expect(course.getByRole('textbox', { name: 'Course name (optional)' })).toHaveValue('Finance Society'));
    expect(picks.getByRole('button', { name: 'Use picture 1 as course cover', pressed: true })).toHaveTextContent('Course cover selected');
    expect(picks.getByRole('button', { name: 'Picture 1 on their site' })).toHaveAttribute('aria-pressed', 'false');
    expect(lastFounderView()).toMatchObject({ photo: null, showcase: { pictures: [], course: { cover: PHOTO, title: 'Finance Society', url: link } } });
    await user.click(dialog.getByRole('button', { name: 'Add affiliate' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/admin/creators/p-9'));
    expect(writes().find(([, url]) => url === '/api/admin/creators/p-9/showcase')?.[2]).toMatchObject({
      pictures: [], course: { cover: PHOTO, title: 'Finance Society', url: link },
    });
  });

  it('explains a blocked course read and keeps its link when a cover is pasted', async () => {
    const user = userEvent.setup();
    renderPanel();
    const dialog = within(await openAdd(user, ['Course']));
    const url = 'https://course.example/promotion/';
    await user.type(dialog.getByRole('textbox', { name: 'Channel link' }), url);
    await user.click(dialog.getByRole('button', { name: 'Read their site' }));
    expect(await dialog.findByText(/requires browser verification/)).toBeVisible();
    expect(dialog.queryByText(/No course pictures were found/)).toBeNull();
    const paste = dialog.getByRole('textbox', { name: 'Paste a cover image or image link for the course' });
    expect(dialog.getByRole('link', { name: 'Paste or upload a course cover' })).toHaveAttribute('href', `#${paste.id}`);
    fireEvent.paste(paste, { clipboardData: { files: [new File(['cover'], 'cover.png', { type: 'image/png' })] } });
    expect(await dialog.findByAltText('Selected course cover')).toHaveAttribute('src', PHOTO);
    expect(lastFounderView()).toMatchObject({ showcase: { course: { cover: PHOTO, url } } });
  });

  it('opens all 30 reels in Instagram tab order with the pinned reels first', async () => {
    const user = userEvent.setup();
    renderPanel();
    const dialog = within(await openAdd(user, ['Instagram']));
    await user.click(dialog.getByRole('textbox', { name: 'Channel link' }));
    await user.paste('https://www.instagram.com/gridartist/reels/');
    const grid = within(await dialog.findByRole('list', { name: 'Videos on their channel' }));
    await waitFor(() => expect(grid.getAllByRole('button')).toHaveLength(30));
    expect(grid.getAllByRole('button').slice(0, 3).map(button => button.title)).toEqual(
      ['PinnedA', 'PinnedB', 'PinnedC'].map(id => 'https://www.instagram.com/reel/' + id + '/'));
    expect(dialog.getByRole('combobox', { name: 'Sort videos' })).toHaveDisplayValue('Reels tab order');
  });

  it('imports three Instagram posts and stores their covers from a single pasted profile', async () => {
    const user = userEvent.setup();
    const router = renderPanel();
    const dialog = within(await openAdd(user, ['Instagram']));
    await user.click(dialog.getByRole('textbox', { name: 'Channel link' }));
    await user.paste('https://www.instagram.com/publicartist/');
    await user.click(await dialog.findByRole('button', { name: 'Use first 3 posts with covers' }));
    expect(await dialog.findByText('3 Instagram posts selected.')).toBeVisible();
    expect(lastFounderView().showcase?.videos.map(item => item.thumbnail)).toEqual([PHOTO, PHOTO, PHOTO]);
    const picks = within(dialog.getByRole('list', { name: 'Videos on their channel' }));
    expect(picks.getAllByRole('button', { pressed: true })).toHaveLength(3);
    await user.click(dialog.getByRole('button', { name: 'Add affiliate' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/admin/creators/p-9'));
    expect(writes().find(([, url]) => url === '/api/admin/creators/p-9/showcase')?.[2]).toMatchObject({
      videos: [1, 2, 3].map(n => ({ title: `Clip ${n}`, thumbnail: PHOTO })),
    });
  });

  it('saves views from the entire pasted grid even with no showcase posts selected', async () => {
    const user = userEvent.setup();
    const router = renderPanel();
    const dialog = within(await openAdd(user, ['Instagram']));
    fireEvent.change(dialog.getByRole('textbox', { name: 'Channel link' }), { target: { value: 'https://www.instagram.com/linacooks/' } });
    await user.click(dialog.getByText('Import up to 30 posts from this profile'));
    const grid = Array.from({ length: 38 }, (_, i) => '<a href="/linacooks/reel/Clip' + String(i).padStart(3, '0') + '/">1.2K views</a>').join('');
    fireEvent.paste(dialog.getByRole('textbox', { name: 'Paste the profile grid' }), {
      clipboardData: { getData: (type: string) => type === 'text/html' ? grid : '' },
    });
    await dialog.findByRole('button', { name: 'View 30 videos' });
    expect(dialog.getByRole('textbox', { name: 'Instagram lifetime views' })).toHaveValue('45,600');
    expect(lastFounderView().showcase?.videos).toEqual([]);
    await user.click(dialog.getByRole('button', { name: 'Add affiliate' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/admin/creators/p-9'));
    expect(writes().find(([, path]) => path === '/api/admin/creators/p-9/showcase')?.[2]).toMatchObject({
      reach: { postViews: { Clip000: 1200, Clip037: 1200 } }, videos: [],
    });
  });

  it('automatically saves covers from individual links in the founder preview and the affiliate record', async () => {
    const user = userEvent.setup();
    const router = renderPanel();
    const dialog = within(await openAdd(user, ['Instagram']));
    const link = dialog.getByRole('textbox', { name: 'Or add one video by its link' });
    await user.click(link);
    await user.paste('https://www.instagram.com/reel/LargeCover/');
    await waitFor(() => expect(lastFounderView().showcase?.videos[0]?.thumbnail).toBe(PHOTO));

    await user.click(dialog.getByRole('textbox', { name: 'Channel link' }));
    await user.paste('https://www.instagram.com/publicartist/');
    await dialog.findByRole('button', { name: 'Use first 2 posts with covers' });
    await user.click(link);
    await user.paste('https://www.instagram.com/publicartist/p/Clip001/?igsh=shared');
    await waitFor(() => expect(lastFounderView().showcase?.videos[1]).toMatchObject({ title: 'Clip 1', thumbnail: PHOTO }));
    expect(writes().filter(([, path]) => path === '/api/admin/affiliate-channel/video')).toHaveLength(1);
    await user.click(dialog.getByRole('button', { name: 'Add affiliate' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/admin/creators/p-9'));
    expect(writes().find(([, path]) => path === '/api/admin/creators/p-9/showcase')?.[2]).toMatchObject({
      videos: [{ thumbnail: PHOTO }, { thumbnail: PHOTO }],
    });
  });

  it('pastes a copied cover or its image link onto the intended Reel and saves both covers', async () => {
    const user = userEvent.setup();
    const router = renderPanel();
    const dialog = within(await openAdd(user, ['Instagram']));
    const reels = ['https://www.instagram.com/reel/Df7Y3GTylGG/', 'https://www.instagram.com/reel/SecondReel/'];
    for (const [at, url] of reels.entries()) {
      await user.type(dialog.getByRole('textbox', { name: 'Or add one video by its link' }), url);
      await user.click(dialog.getByRole('button', { name: 'Add video' }));
      await dialog.findByRole('button', { name: `Post order (${at + 1})` });
    }
    expect(dialog.getByRole('button', { name: 'Edit video covers and crops (2)' })).toHaveAttribute('aria-expanded', 'true');
    const second = dialog.getByRole('textbox', { name: 'Paste a cover image or image link for video 2' });
    fireEvent.paste(second, { clipboardData: { files: [new File(['cover'], 'clipboard.png', { type: 'image/png' })] } });
    await waitFor(() => expect(lastFounderView().showcase?.videos.map(v => v.thumbnail)).toEqual([null, PHOTO]));
    const first = dialog.getByRole('textbox', { name: 'Paste a cover image or image link for video 1' });
    await user.click(first);
    await user.paste('https://images.example/cover.jpg');
    await waitFor(() => expect(lastFounderView().showcase?.videos.map(v => v.thumbnail)).toEqual([PHOTO, PHOTO]));
    expect(first).toHaveValue('');
    await user.click(dialog.getByRole('button', { name: 'Add affiliate' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/admin/creators/p-9'));
    expect(writes().find(([, url]) => url === '/api/admin/creators/p-9/showcase')?.[2]).toMatchObject({
      videos: reels.map(url => ({ url, thumbnail: PHOTO })),
    });
  });

  it('replaces a nine-post creator with the new creator’s picker and clears the previous account total', async () => {
    const user = userEvent.setup();
    const original = globalThis.fetch;
    vi.stubGlobal('fetch', async (input: string, init?: RequestInit) => {
      if (String(input) !== '/api/admin/affiliate-channel/videos') return original(input, init);
      const url = JSON.parse(String(init?.body)).url as string;
      const handle = new URL(url).pathname.slice(1);
      const small = handle === '@small.studio';
      const videos = Array.from({ length: small ? 9 : 30 }, (_, i) => ({ url: url + '/video/' + String(7100000000000000000n + BigInt(i)),
        platform: 'tiktok', title: handle + ' ' + i, views: 10, likes: null, thumbnail: null, publishedAt: null }));
      return respond(200, { platform: 'tiktok', listed: true, counting: false, tiktokAccountId: small ? '101' : '202',
        totalPosts: small ? 9 : 5000, videos, audience: null, suggested: [], sitePictures: [], note: null,
        profile: { handle, name: null, photo: null } });
    });
    renderPanel();
    const dialog = within(await openAdd(user, ['TikTok']));
    const link = dialog.getByRole('textbox', { name: 'Channel link' });
    const views = dialog.getByRole('textbox', { name: 'TikTok lifetime views' });
    fireEvent.paste(link, { clipboardData: { getData: () => '@small.studio' } });
    expect(await dialog.findByRole('button', { name: 'View 9 videos' })).toBeVisible();
    fireEvent.change(views, { target: { value: '85021' } });
    fireEvent.change(link, { target: { value: '@large_studio' } });
    expect(views).toHaveValue('');
    await user.click(dialog.getByRole('button', { name: 'Find their videos' }));
    expect(await dialog.findByRole('button', { name: 'View 30 videos' })).toBeVisible();
    expect(dialog.queryByText(/Their latest 9 videos/)).toBeNull();
    expect(dialog.getAllByRole('list', { name: 'Videos on their channel' })).toHaveLength(1);
  });

  it('reads a TikTok channel: its videos, its followers and its likes in all, and takes a full-size picture by its link', async () => {
    const user = userEvent.setup();
    const router = renderPanel();
    const dialog = await openAdd(user, ['TikTok'], 'left');
    await user.type(within(dialog).getByRole('textbox', { name: 'Name' }), 'Lina Farouk');
    await user.type(within(dialog).getByRole('textbox', { name: 'Email' }), 'lina@example.com');
    await user.type(within(dialog).getByRole('textbox', { name: 'Channel link' }), '@linacooks');
    await user.click(within(dialog).getByRole('button', { name: 'Find their videos' }));
    const picks = within(await within(dialog).findByRole('list', { name: 'Videos on their channel' })).getAllByRole('button');
    expect(within(dialog).getByRole('textbox', { name: 'Channel link' })).toHaveValue('https://www.tiktok.com/@linacooks');
    expect(within(dialog).getByRole('textbox', { name: 'TikTok lifetime views' })).toHaveValue('');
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
        reach: { postViews: { '7137423965982592301': 1000, '7137423965982592302': 2000 } },
        stats: [{ label: 'Average views', value: '31K' }, { label: 'Total likes', value: '108M' }, { label: 'Posts a week', value: '5.4' }],
      }],
      ['PUT', '/api/admin/creators/p-9/photo', { photo: PHOTO }],
    ]);
  });

  it('fills Spotify listeners on a pasted show link and saves an audience total copied from the host', async () => {
    const user = userEvent.setup();
    const router = renderPanel();
    const dialog = within(await openAdd(user, ['Podcast']));
    await user.click(dialog.getByRole('textbox', { name: 'Channel link' }));
    const url = 'https://open.spotify.com/show/0PublishedExample00001';
    await user.paste(url);
    const listeners = await dialog.findByRole('textbox', { name: 'Spotify listeners' });
    await waitFor(() => expect(listeners).toHaveValue('14K monthly listeners'));
    expect(lastFounderView()).toMatchObject({ audience: '14K monthly listeners' });
    await user.click(listeners);
    await user.paste('90,000 episode plays');
    expect(listeners).toHaveValue('14K monthly listeners');
    expect(dialog.getByText('Copy the Spotify audience total for one reporting period.')).toBeVisible();
    await user.paste('Spotify audience\n21,045');
    expect(listeners).toHaveValue('21,045 listeners');
    await user.click(dialog.getByRole('button', { name: 'Find their episodes' }));
    await waitFor(() => expect(dialog.getByRole('button', { name: 'Find their episodes' })).toBeEnabled());
    expect(listeners).toHaveValue('21,045 listeners');
    await user.click(dialog.getByRole('button', { name: 'Add affiliate' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/admin/creators/p-9'));
    expect(writes().find(([, path]) => path === '/api/admin/creators')?.[2]).toMatchObject({ audienceSize: '21,045 listeners' });
  });

  it('reads a podcast from its show on Spotify: the latest episode, more by their links, and the show’s art', async () => {
    const user = userEvent.setup();
    const router = renderPanel();
    const dialog = await openAdd(user, ['Podcast']);
    // A podcast's link is read for its episodes, and says so before anything is typed in it.
    expect(within(dialog).getByRole('button', { name: 'Find their episodes' })).toBeTruthy();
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
    expect(await within(dialog).findByRole('button', { name: 'Edit video covers and crops (2)' })).toHaveAttribute('aria-expanded', 'true');
    await waitFor(() => expect(within(within(dialog).getByRole('list', { name: 'Chosen videos' })).getAllByRole('link')).toHaveLength(2));
    // The show's art is their picture.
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

  it('pastes a clipboard image into Pictures and saves it with its pasted caption', async () => {
    const user = userEvent.setup();
    const router = renderPanel();
    const dialog = within(await openAdd(user, ['Student club']));
    await user.type(dialog.getByRole('textbox', { name: 'Channel link' }), 'https://financesoc.example/about');
    const gallery = within(dialog.getByRole('region', { name: 'Pictures' }));
    const field = gallery.getByRole('textbox', { name: 'Paste a picture here' });
    await user.click(field);
    const file = new File(['clipboard'], 'screenshot.png', { type: 'image/png' });
    const clipboardData = { files: [], items: [{ kind: 'file', getAsFile: () => file }], getData: () => '' };
    expect(fireEvent.paste(field, { clipboardData })).toBe(false);
    expect(await gallery.findByRole('img', { name: 'Picture 1' })).toHaveAttribute('src', PHOTO);
    fireEvent.paste(field, { clipboardData: { files: [file] } });
    expect(await gallery.findByRole('alert')).toHaveTextContent('That picture is already in the gallery.');
    expect(gallery.queryByRole('img', { name: 'Picture 2' })).toBeNull();
    await user.click(gallery.getByRole('button', { name: 'Edit crop' }));
    fireEvent.change(gallery.getByRole('slider', { name: 'Zoom' }), { target: { value: '150' } });
    expect(gallery.getByRole('img', { name: 'Picture 1' })).toHaveStyle({ transform: 'scale(1.5)' });
    await user.click(gallery.getByRole('textbox', { name: 'Caption for picture 1' }));
    await user.paste('Our first meeting');
    await user.click(dialog.getByRole('button', { name: 'Add affiliate' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/admin/creators/p-9'));
    expect(writes()).toContainEqual(['PUT', '/api/admin/creators/p-9/showcase',
      expect.objectContaining({ pictures: [PHOTO], captions: ['Our first meeting'], pictureCrops: [{ fit: 'cover', x: 50, y: 50, zoom: 150 }] })]);
  });

  it('shows a club’s own website’s pictures to choose from, for their pictures and their profile picture', async () => {
    const user = userEvent.setup();
    const router = renderPanel();
    const dialog = await openAdd(user, ['Student club']);
    // A club is asked for its pictures and its numbers, and nothing about videos, posts or messages.
    expect(partsShown(dialog)).toEqual(['Their videos or episodes', 'Pictures', 'Their numbers']);
    await user.type(within(dialog).getByRole('textbox', { name: 'Channel link' }), 'https://financesoc.example/about');
    await user.click(within(dialog).getByRole('button', { name: 'Read their site' }));
    const site = await within(dialog).findByRole('list', { name: 'Pictures on their site' });
    expect(within(dialog).getByText('Finance Society: pictures found on their site. Choose from them under Pictures below.')).toBeTruthy();
    // Each is drawn through Proovd's own server, never from the site itself.
    expect(Array.from(site.querySelectorAll('img')).map(image => image.getAttribute('src'))).toEqual([
      `/api/admin/affiliate-channel/site-picture?url=${encodeURIComponent('https://financesoc.example/photos/fair.jpg')}`,
      `/api/admin/affiliate-channel/site-picture?url=${encodeURIComponent('https://financesoc.example/photos/team.png')}`,
    ]);
    // A website has no videos to list.
    expect(within(dialog).queryByRole('list', { name: 'Videos on their channel' })).toBeNull();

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
      // The place ticked is their platform; their site is its link.
      ['POST', '/api/admin/creators', { ...LINA, platform: 'student', channelReference: 'https://financesoc.example/about' }],
      ['PUT', '/api/admin/creators/p-9/showcase', { posts: [], messages: [], channels: [], videos: [], pictures: [PHOTO], stats: [] }],
      ['PUT', '/api/admin/creators/p-9/photo', { photo: PHOTO }],
    ]);
  });

  it('lists a Spotify show’s episodes from Apple, searched by title, and keeps one as an Apple episode', async () => {
    const user = userEvent.setup();
    const router = renderPanel();
    const dialog = await openAdd(user, ['Podcast']);
    await user.type(within(dialog).getByRole('textbox', { name: 'Channel link' }), 'https://open.spotify.com/show/1Ii04MZEAoxLdHnjRtd5cG?si=c1c3fc3eed32446c');
    await user.click(within(dialog).getByRole('button', { name: 'Find their episodes' }));
    const grid = await within(dialog).findByRole('list', { name: 'Videos on their channel' });
    expect(within(grid).getAllByRole('button')).toHaveLength(6);
    await user.click(within(dialog).getByRole('button', { name: 'Show 6 more' }));
    expect(within(grid).getAllByRole('button')).toHaveLength(12);
    await user.click(within(dialog).getByRole('button', { name: 'Show fewer' }));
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
    // The show's numbers are offered.
    expect(within(dialog).getByText('Read from their channel: episodes 441, episodes a week 2.8.')).toBeTruthy();

    await user.click(within(dialog).getByRole('button', { name: 'Add affiliate' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/admin/creators/p-9'));
    const saved = writes().find(([method, url]) => method === 'PUT' && url === '/api/admin/creators/p-9/showcase')?.[2] as { videos: unknown[] };
    expect(saved.videos).toEqual([{ url: 'https://podcasts.apple.com/us/podcast/id1691595080?i=1099', platform: 'apple', title: 'Financial Audit’s Marriage From Hell', thumbnail: PHOTO }]);
  });

  it('saves a listed article and its date when the publisher blocks its body', async () => {
    const user = userEvent.setup();
    const router = renderPanel();
    const dialog = await openAdd(user, ['Newsletter or blog']);
    await user.type(within(dialog).getByRole('textbox', { name: 'Channel link' }), 'https://mayaspeaks.example/');
    await user.click(within(dialog).getByRole('button', { name: 'Read their site' }));
    const list = await within(dialog).findByRole('list', { name: 'Posts on their blog' });
    await user.click(within(list).getByRole('button', { name: /Older and wiser/ }));
    await within(dialog).findByRole('list', { name: 'Chosen posts' });
    await user.click(within(dialog).getByRole('button', { name: 'Add affiliate' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/admin/creators/p-9'));
    expect(writes().find(([method, url]) => method === 'PUT' && url === '/api/admin/creators/p-9/showcase')?.[2]).toMatchObject({
      posts: [{ title: 'Older and wiser', publishedAt: '2026-10-18T09:00:00.000Z', body: [], cut: true }],
    });
  });

  it('lists a blog’s posts, reads a chosen one whole, and keeps it with its picture shrunk', async () => {
    const user = userEvent.setup();
    const router = renderPanel();
    const dialog = await openAdd(user, ['Newsletter or blog']);
    await user.type(within(dialog).getByRole('textbox', { name: 'Channel link' }), 'https://mayaspeaks.example/');
    await user.click(within(dialog).getByRole('button', { name: 'Read their site' }));
    const grid = await within(dialog).findByRole('list', { name: 'Posts on their blog' });
    expect(within(dialog).getByText('Their latest 2 posts on Maya Speaks. 0 of 3 chosen.')).toBeTruthy();
    // Each with its picture drawn through Proovd's own server, its opening and its date.
    expect(grid.querySelector('img')?.getAttribute('src')).toBe(`/api/admin/affiliate-channel/site-picture?url=${encodeURIComponent('https://mayaspeaks.example/wallet.jpg')}`);
    const first = within(grid).getByRole('button', { name: /Budgeting on a student loan/ });
    expect(first.textContent).toContain('Rent comes first.');
    // A writer is asked for their posts and their numbers.
    expect(partsShown(dialog)).toEqual(['Their posts', 'Their numbers']);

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
    expect(await within(dialog).findByRole('button', { name: 'Read selected articles (2)' })).toHaveAttribute('aria-expanded', 'true');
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
    // A community starts with one empty number of its own.
    const dialog = await openAdd(user, ['Community']);
    // A figure with no word for what it counts is caught before anything is sent.
    await user.type(within(dialog).getByRole('textbox', { name: 'Number 1' }), '12');
    await user.click(within(dialog).getByRole('button', { name: 'Add affiliate' }));
    expect(within(dialog).getByRole('alert').textContent).toBe('One of their numbers has no word for what it counts. Name it, or clear the row.');
    expect(writes()).toEqual([]);
    await user.type(within(dialog).getByRole('textbox', { name: 'What number 1 counts' }), 'Events a year');

    refuseShowcase = { status: 500, body: { error: 'server', title: 'That was not saved', whatHappened: 'Something went wrong on our side.' } };
    await user.click(within(dialog).getByRole('button', { name: 'Add affiliate' }));
    expect((await within(dialog).findByRole('alert')).textContent).toContain('Lina Farouk is on the list, but their picture, videos and numbers were not all saved.');
    // The way on is to try that one write again, or to finish on their record. They are made, so there is no going
    // back to change where they post.
    expect(within(dialog).getByRole('button', { name: 'Open their record' })).toBeTruthy();
    expect((within(dialog).getByRole('button', { name: 'Back' }) as HTMLButtonElement).disabled).toBe(true);
    refuseShowcase = null;
    await user.click(within(dialog).getByRole('button', { name: 'Try saving again' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/admin/creators/p-9'));
    // Only what failed is sent again: they are not added twice.
    const shown = { videos: [], posts: [], messages: [], pictures: [], channels: [], stats: [{ label: 'Events a year', value: '12' }] };
    expect(writes()).toEqual([
      ['POST', '/api/admin/creators', { ...LINA, platform: 'community' }],
      ['PUT', '/api/admin/creators/p-9/showcase', shown],
      ['PUT', '/api/admin/creators/p-9/showcase', shown],
    ]);
  });

  /* ── Two steps: where they post, then only what that calls for (2026-11-20) ── */

  it('takes several places, makes another their main one, and sends it as their platform with the rest as their other platforms', async () => {
    const user = userEvent.setup();
    const router = renderPanel();
    await user.click(await screen.findByRole('button', { name: 'Add affiliate' }));
    const dialog = screen.getByRole('dialog', { name: 'Add affiliate' });
    const main = () => within(dialog).getByText('Main').closest('li')?.querySelector('label')?.textContent;
    await user.click(within(dialog).getByRole('checkbox', { name: 'YouTube' }));
    await user.click(within(dialog).getByRole('checkbox', { name: 'TikTok' }));
    await user.click(within(dialog).getByRole('checkbox', { name: 'Podcast' }));
    // The first one ticked is their main one, until another is made it.
    expect(main()).toBe('YouTube');
    expect(within(dialog).queryByRole('button', { name: 'Make YouTube their main one' })).toBeNull();
    await user.click(within(dialog).getByRole('button', { name: 'Make TikTok their main one' }));
    expect(main()).toBe('TikTok');
    await user.click(within(dialog).getByRole('button', { name: 'Next' }));

    // One block for each place, their main one first, and nothing for a place not ticked.
    expect(Array.from(dialog.querySelectorAll('[data-place]')).map(block => block.getAttribute('aria-label'))).toEqual(['TikTok', 'YouTube', 'Podcast']);
    const tiktok = within(dialog).getByRole('group', { name: 'TikTok' });
    expect(tiktok.textContent).toContain('Main');
    await user.type(within(tiktok).getByRole('textbox', { name: 'Channel link' }), 'https://www.tiktok.com/@linacooks');
    await user.type(within(tiktok).getByRole('textbox', { name: 'Audience size' }), '9M followers');
    const youtube = within(dialog).getByRole('group', { name: 'YouTube' });
    await user.type(within(youtube).getByRole('textbox', { name: 'YouTube link' }), 'https://www.youtube.com/@linacooks');
    await user.type(within(youtube).getByRole('textbox', { name: 'YouTube audience' }), '12.4K subscribers');
    // A place with a link and no audience typed is a platform all the same.
    await user.type(within(within(dialog).getByRole('group', { name: 'Podcast' })).getByRole('textbox', { name: 'Podcast link' }), 'https://open.spotify.com/show/2MAi0BvDc6GTFvKFPXnkCL');
    // "Their other platforms" is not asked again: the places ticked are it.
    expect(partsShown(dialog)).toEqual(['Their videos or episodes', 'Pictures', 'Their numbers']);
    await user.type(within(dialog).getByRole('textbox', { name: 'Name' }), 'Lina Farouk');
    await user.type(within(dialog).getByRole('textbox', { name: 'Email' }), 'lina@example.com');
    await user.type(within(dialog).getByRole('textbox', { name: 'Handle' }), '@linacooks');

    await user.click(within(dialog).getByRole('button', { name: 'Add affiliate' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/admin/creators/p-9'));
    expect(writes()).toEqual([
      // Their main place, with its link and their audience there.
      ['POST', '/api/admin/creators', { ...LINA, platform: 'tiktok', channelReference: 'https://www.tiktok.com/@linacooks', audienceSize: '9M followers' }],
      // Every other place, as a row of what they show: its link says which platform it is.
      ['PUT', '/api/admin/creators/p-9/showcase', { videos: [], posts: [], messages: [], pictures: [], stats: [], channels: [
        { platform: 'youtube', url: 'https://www.youtube.com/@linacooks', handle: null, audience: '12.4K subscribers' },
        { platform: 'podcast', url: 'https://open.spotify.com/show/2MAi0BvDc6GTFvKFPXnkCL', handle: null, audience: null },
      ] }],
    ]);
  });

  it('adds platforms from Their links and saves more than nine additional accounts', async () => {
    const user = userEvent.setup();
    const router = renderPanel();
    const dialog = await openAdd(user, ['Community']);
    const links = within(dialog).getByRole('region', { name: 'Their links' });
    const add = within(links).getByRole('button', { name: 'Add platform' });
    const mainLink = 'https://discord.gg/lina';
    fireEvent.change(within(links).getByRole('textbox', { name: 'Channel link' }), { target: { value: mainLink } });
    const urls: string[] = [];
    for (let i = 0; i < 12; i++) {
      const label = i < 2 ? 'YouTube' : 'Other platform';
      fireEvent.click(add);
      fireEvent.click(within(within(links).getByRole('group', { name: 'Choose a platform to add' })).getByRole('button', { name: label }));
      const row = within(links).getAllByRole('group', { name: label }).at(-1)!;
      const url = i < 2 ? `https://www.youtube.com/@lina${i}` : `https://lina${i}.example/`;
      fireEvent.change(within(row).getByRole('textbox', { name: label + ' link' }), { target: { value: url } });
      urls.push(url);
    }
    fireEvent.click(within(links).getAllByRole('button', { name: 'Remove Other platform' }).at(-1)!);
    urls.pop();
    expect(lastFounderView().showcase?.channels.map(row => row.url)).toEqual(urls);
    fireEvent.click(within(dialog).getByRole('button', { name: 'Add affiliate' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/admin/creators/p-9'));
    expect(writes()).toContainEqual(['POST', '/api/admin/creators', { ...LINA, platform: 'community', channelReference: mainLink }]);
    expect(writes()).toContainEqual(['PUT', '/api/admin/creators/p-9/showcase', expect.objectContaining({
      channels: urls.map(url => expect.objectContaining({ url })),
    })]);
  });

  it('offers both file uploads when adding a community', async () => {
    const user = userEvent.setup();
    renderPanel();
    const dialog = within(await openAdd(user, ['Community']));
    expect(dialog.getByLabelText('Upload pictures')).toHaveAttribute('type', 'file');
    expect(dialog.getByLabelText(/Upload a video/)).toHaveAttribute('type', 'file');
  });

  it('shows only the parts the places ticked call for, and brings in the rest with "Add something else"', async () => {
    const user = userEvent.setup();
    renderPanel();
    const dialog = await openAdd(user, ['Newsletter or blog'], 'left');
    expect(partsShown(dialog)).toEqual(['Their posts', 'Their numbers']);
    // The rest is one press away, each part once.
    await user.click(within(dialog).getByRole('button', { name: 'Add something else' }));
    const more = within(dialog).getByRole('group', { name: 'Something else to add' });
    expect(within(more).getAllByRole('button').map(button => button.textContent)).toEqual(['Videos or episodes', 'X posts', 'Community messages', 'Course cover', 'Pictures']);
    await user.click(within(more).getByRole('button', { name: 'Community messages' }));
    expect(partsShown(dialog)).toEqual(['Their posts', 'Community messages', 'Their numbers']);

    // Another place ticked brings its own part, and takes none away.
    await user.click(within(dialog).getByRole('button', { name: 'Back' }));
    await user.click(within(dialog).getByRole('checkbox', { name: 'Course' }));
    await user.click(within(dialog).getByRole('button', { name: 'Next' }));
    expect(partsShown(dialog)).toEqual(['Their videos or episodes', 'Their posts', 'Community messages', 'Pictures', 'Their numbers']);
    await user.click(within(dialog).getByRole('button', { name: 'Add something else' }));
    await user.click(within(dialog).getByRole('button', { name: 'X posts' }));
    expect(within(dialog).getByRole('region', { name: 'X posts' })).toBeTruthy();
    // With every part drawn there is nothing else to add.
    expect(within(dialog).queryByRole('button', { name: 'Add something else' })).toBeNull();
  });

  it('keeps what was typed when going back to where they post', async () => {
    const user = userEvent.setup();
    const router = renderPanel();
    const dialog = await openAdd(user, ['YouTube', 'TikTok']);
    await user.type(within(dialog).getByRole('textbox', { name: 'Channel link' }), 'https://www.youtube.com/@linacooks');
    await user.type(within(dialog).getByRole('textbox', { name: 'TikTok link' }), 'https://www.tiktok.com/@linacooks');
    await user.type(within(dialog).getByRole('textbox', { name: 'TikTok audience' }), '9M followers');
    await user.type(within(dialog).getByRole('textbox', { name: 'Average views' }), '5K');
    await user.type(within(dialog).getByRole('textbox', { name: 'Bio' }), 'Weeknight dinners.');

    await user.click(within(dialog).getByRole('button', { name: 'Back' }));
    // Step 1 again, as it was left: nothing to type in, the same two places ticked.
    expect(within(dialog).queryByRole('textbox')).toBeNull();
    expect(within(dialog).getAllByRole('checkbox').filter(box => (box as HTMLInputElement).checked).map(box => box.closest('label')?.textContent)).toEqual(['YouTube', 'TikTok']);
    // A place unticked and ticked again still has its link.
    await user.click(within(dialog).getByRole('checkbox', { name: 'TikTok' }));
    await user.click(within(dialog).getByRole('checkbox', { name: 'TikTok' }));
    await user.click(within(dialog).getByRole('button', { name: 'Next' }));

    expect(value(within(dialog).getByRole('textbox', { name: 'Name' }))).toBe('Lina Farouk');
    expect(value(within(dialog).getByRole('textbox', { name: 'Channel link' }))).toBe('https://www.youtube.com/@linacooks');
    expect(value(within(dialog).getByRole('textbox', { name: 'TikTok link' }))).toBe('https://www.tiktok.com/@linacooks');
    expect(value(within(dialog).getByRole('textbox', { name: 'TikTok audience' }))).toBe('9M followers');
    expect(value(within(dialog).getByRole('textbox', { name: 'Average views' }))).toBe('5K');
    expect(value(within(dialog).getByRole('textbox', { name: 'Bio' }))).toBe('Weeknight dinners.');

    await user.click(within(dialog).getByRole('button', { name: 'Add affiliate' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/admin/creators/p-9'));
    expect(writes()).toEqual([
      ['POST', '/api/admin/creators', { ...LINA, platform: 'youtube', channelReference: 'https://www.youtube.com/@linacooks', bio: 'Weeknight dinners.' }],
      ['PUT', '/api/admin/creators/p-9/showcase', { videos: [], posts: [], messages: [], pictures: [],
        stats: [{ label: 'Average views', value: '5K' }],
        channels: [{ platform: 'tiktok', url: 'https://www.tiktok.com/@linacooks', handle: null, audience: '9M followers' }],
      }],
    ]);
  });

  it('says when a link is for another place than the one it is under, and changes nothing by itself', async () => {
    const user = userEvent.setup();
    const router = renderPanel();
    const dialog = await openAdd(user, ['YouTube']);
    await user.type(within(dialog).getByRole('textbox', { name: 'Channel link' }), 'https://www.tiktok.com/@linacooks');
    // Said in one line, as soon as the link says so. It stops nothing.
    expect(within(dialog).getByText('This link looks like TikTok, not YouTube. Check the link, or go back and change where they post.').getAttribute('role')).toBe('status');
    await user.click(within(dialog).getByRole('button', { name: 'Find their videos' }));
    await within(dialog).findByRole('list', { name: 'Videos on their channel' });
    // Reading it ticks nothing: there is still the one place, and it is still YouTube.
    expect(Array.from(dialog.querySelectorAll('[data-place]')).map(block => block.getAttribute('aria-label'))).toEqual(['YouTube']);
    await user.click(within(dialog).getByRole('button', { name: 'Add affiliate' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/admin/creators/p-9'));
    expect(writes().find(([, url]) => url === '/api/admin/creators')?.[2]).toEqual({ ...LINA, platform: 'youtube', channelReference: 'https://www.tiktok.com/@linacooks', audienceSize: '9M followers' });
  });

  /* ── Nothing twice (2026-11-20) ── */

  it('saves a manually entered Followers figure when adding an affiliate with a different audience on file', async () => {
    const user = userEvent.setup();
    const router = renderPanel();
    const dialog = await openAdd(user, ['Community']);
    await user.type(within(dialog).getByRole('textbox', { name: 'What number 1 counts' }), 'Followers');
    await user.type(within(dialog).getByRole('textbox', { name: 'Followers' }), '268.7K');
    expect(within(dialog).queryByRole('alert')).toBeNull();
    await user.type(within(dialog).getByRole('textbox', { name: 'Audience size' }), '61.9K followers');
    await user.click(within(dialog).getByRole('button', { name: 'Add affiliate' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/admin/creators/p-9'));
    expect(writes()).toEqual([
      ['POST', '/api/admin/creators', { ...LINA, platform: 'community', audienceSize: '61.9K followers' }],
      ['PUT', '/api/admin/creators/p-9/showcase', { videos: [], posts: [], messages: [], pictures: [], stats: [{ label: 'Followers', value: '268.7K' }], channels: [] }],
    ]);
  });

  it('takes a channel’s numbers without its followers, which are their audience already', async () => {
    const user = userEvent.setup();
    renderPanel();
    const dialog = await openAdd(user, ['YouTube']);
    await user.type(within(dialog).getByRole('textbox', { name: 'Channel link' }), 'https://www.youtube.com/@countsfollowers');
    await user.click(within(dialog).getByRole('button', { name: 'Find their videos' }));
    await within(dialog).findByRole('list', { name: 'Videos on their channel' });
    // Its followers are said once, as its audience, and fill the audience size.
    expect(within(dialog).getByText('Read from their channel: 61.9K followers, average views 5K.')).toBeTruthy();
    expect(value(within(dialog).getByRole('textbox', { name: 'Audience size' }))).toBe('61.9K followers');
    await user.click(within(dialog).getByRole('button', { name: 'Use these numbers' }));
    // No row for followers comes of it.
    expect(within(dialog).getAllByRole('textbox', { name: /^What number \d counts$/ }).map(value)).toEqual(['Average views', 'Average likes', 'Engagement rate', 'Posts a week']);
    expect(value(within(dialog).getByRole('textbox', { name: 'Average views' }))).toBe('5K');
    expect(within(dialog).queryByRole('alert')).toBeNull();
  });

  it('refuses one link under two places', async () => {
    const user = userEvent.setup();
    const router = renderPanel();
    const dialog = await openAdd(user, ['YouTube', 'Community']);
    await user.type(within(dialog).getByRole('textbox', { name: 'Channel link' }), 'https://www.youtube.com/@linacooks');
    const second = within(dialog).getByRole('textbox', { name: 'Community link' });
    // The same link, however it is typed.
    await user.type(second, 'youtube.com/@linacooks/');
    const said = 'This is the same link as YouTube above. Change it, or clear it.';
    expect(within(within(dialog).getByRole('group', { name: 'Community' })).getByRole('alert').textContent).toBe(said);
    await user.click(within(dialog).getByRole('button', { name: 'Add affiliate' }));
    expect(within(dialog).getAllByRole('alert').map(alert => alert.textContent)).toEqual([said, said]);
    expect(writes()).toEqual([]);

    await user.clear(second);
    await user.type(second, 'https://discord.gg/linacooks');
    expect(within(dialog).queryByRole('alert')).toBeNull();
    await user.click(within(dialog).getByRole('button', { name: 'Add affiliate' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/admin/creators/p-9'));
    expect(writes()).toEqual([
      ['POST', '/api/admin/creators', { ...LINA, platform: 'youtube', channelReference: 'https://www.youtube.com/@linacooks' }],
      ['PUT', '/api/admin/creators/p-9/showcase', { videos: [], posts: [], messages: [], pictures: [], stats: [], channels: [{ platform: 'discord', kind: 'community', url: 'https://discord.gg/linacooks', handle: null, audience: null }] }],
    ]);
  });

  it('edits a saved follower figure on their record while still catching repeated platform links', async () => {
    const user = userEvent.setup();
    record = {
      prospectId: 'p-1', name: 'Maya Lin', handle: '@mayaspeaks', email: 'maya@example.com', platform: 'youtube', audience: '61.9K followers',
      niche: 'Finance for students', bio: null, hasAccount: false, photo: null, channelLink: 'https://www.youtube.com/@mayaspeaks',
      showcase: { videos: [], posts: [], messages: [], channels: [], pictures: [], stats: [{ label: 'Followers', value: '61.9K' }, { label: 'Average views', value: '320K' }] },
      campaigns: [], open: [],
    };
    renderPanel('/admin/creators/p-1');
    const section = await screen.findByRole('region', { name: 'What a Founder sees of Maya' });
    await user.click(within(section).getByRole('button', { name: 'Change these' }));
    const followers = within(section).getByRole('textbox', { name: 'Followers' });
    await user.clear(followers);
    await user.type(followers, '268.7K');
    expect(within(section).queryByRole('alert')).toBeNull();

    // Their main link again among their other platforms, however it is typed.
    await user.click(within(section).getByRole('button', { name: 'Add another platform' }));
    const first = within(section).getByRole('textbox', { name: 'Link to platform 1' });
    await user.type(first, 'youtube.com/@mayaspeaks/');
    const mainAgain = 'This is their main link again, which a Founder already has. Change it, or remove this row.';
    expect(within(section).getByRole('alert').textContent).toBe(mainAgain);
    await user.click(within(section).getByRole('button', { name: 'Save' }));
    expect(writes()).toEqual([]);
    await user.clear(first);
    await user.type(first, 'https://www.tiktok.com/@maya');
    // And one link on two rows.
    await user.click(within(section).getByRole('button', { name: 'Add one more' }));
    await user.type(within(section).getByRole('textbox', { name: 'Link to platform 2' }), 'https://www.tiktok.com/@maya');
    expect(within(section).getByRole('alert').textContent).toBe('This link is on a row above already. Change it, or remove this row.');
    await user.click(within(section).getByRole('button', { name: 'Save' }));
    expect(writes()).toEqual([]);
    await user.click(within(section).getByRole('button', { name: 'Remove platform 2' }));

    await user.click(within(section).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(writes()).toEqual([['PUT', '/api/admin/creators/p-1/showcase', {
      videos: [], posts: [], messages: [], pictures: [],
      stats: [{ label: 'Followers', value: '268.7K' }, { label: 'Average views', value: '320K' }],
      channels: [{ platform: 'tiktok', url: 'https://www.tiktok.com/@maya', handle: null, audience: null }],
    }]]));
  });

  /* ── The Founder's own view, beside what is set (2026-11-20) ── */

  it('keeps both channel catalogs, allows three posts per platform and saves all six selections', async () => {
    const user = userEvent.setup();
    const router = renderPanel();
    const dialog = within(await openAdd(user, ['YouTube', 'TikTok']));
    const find = (platform: string) => within(dialog.getByRole('group', { name: platform })).getByRole('button', { name: 'Find their videos' });
    await user.type(dialog.getByRole('textbox', { name: 'Channel link' }), 'https://www.youtube.com/@linacooks');
    await user.click(find('YouTube'));
    const original = within(await dialog.findByRole('list', { name: 'Videos on their channel' })).getAllByRole('button');
    await user.click(original[0]!);
    const minimum = dialog.getByRole('spinbutton', { name: 'Minimum views' });
    await user.type(minimum, '3000');
    await user.selectOptions(dialog.getByRole('combobox', { name: 'Sort videos' }), 'views');
    const filtered = within(dialog.getByRole('list', { name: 'Videos on their channel' })).getAllByRole('button');
    expect(filtered).toEqual([original[3], original[2]]);
    await user.clear(minimum);
    await user.selectOptions(dialog.getByRole('combobox', { name: 'Sort videos' }), 'recent');
    expect(original[0]).toHaveAttribute('aria-pressed', 'true');
    await user.type(dialog.getByRole('textbox', { name: 'TikTok link' }), 'https://www.tiktok.com/@linacooks');
    await user.click(find('TikTok'));
    const clips = within(await dialog.findByRole('list', { name: /Videos from TikTok/ })).getAllByRole('button');
    const youtube = () => within(dialog.getByRole('list', { name: /Videos from YouTube/ })).getAllByRole('button');
    expect(youtube()[0]).toHaveAttribute('aria-pressed', 'true');
    await user.click(youtube()[1]!);
    await user.click(youtube()[2]!);
    expect(youtube()[3]).toBeDisabled();
    for (const clip of clips) await user.click(clip);

    const manual = dialog.getByRole('textbox', { name: 'Or add one video by its link' });
    await user.type(manual, 'https://www.tiktok.com/@linacooks/video/7137423965982592303');
    await user.click(dialog.getByRole('button', { name: 'Add video' }));
    expect(await dialog.findByText('Their latest 2 videos on TikTok. 3 of 3 chosen.')).toBeTruthy();
    await user.type(manual, 'https://www.tiktok.com/@linacooks/video/7137423965982592304');
    await user.click(dialog.getByRole('button', { name: 'Add video' }));
    expect(await dialog.findByText(/Three posts from TikTok are already chosen/)).toBeTruthy();
    await user.clear(manual);
    await user.click(find('YouTube'));
    expect(await dialog.findByText('Their latest 4 videos on YouTube. 3 of 3 chosen.')).toBeTruthy();
    expect(dialog.getAllByRole('list', { name: /Videos from/ })).toHaveLength(2);
    expect(within(dialog.getByRole('list', { name: /Videos from TikTok/ })).getAllByRole('button', { pressed: true })).toHaveLength(2);
    const picked = lastFounderView().showcase!.videos;
    expect(picked.map(video => video.platform)).toEqual(['youtube', 'youtube', 'youtube', 'tiktok', 'tiktok', 'tiktok']);
    await user.click(dialog.getByRole('button', { name: 'Add affiliate' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/admin/creators/p-9'));
    expect(writes().find(([, url]) => url === '/api/admin/creators/p-9/showcase')?.[2]).toMatchObject({ videos: picked });
  });

  it('draws the Founder’s view from the form as it is filled', async () => {
    const user = userEvent.setup();
    renderPanel();
    const dialog = await openAdd(user, ['YouTube', 'TikTok']);
    const view = within(dialog).getByRole('complementary', { name: 'What the Founder sees' });
    expect(within(view).getByTestId('founder-view')).toBeTruthy();
    // With nothing else typed: their handle, their main place, the fixed share, and no answer from either side.
    expect(lastFounderView()).toEqual({
      associationId: 'preview', handle: '@linacooks', photo: null, platform: 'youtube', profileUrl: null, audience: null, niche: null, bio: null,
      percent: 35, decision: null, affiliateDecision: null, state: 'waiting',
      showcase: { videos: [], posts: [], messages: [], pictures: [], stats: [], channels: [] },
    });

    await user.type(within(dialog).getByRole('textbox', { name: 'Channel link' }), 'https://www.youtube.com/@linacooks');
    // Each place has its own link to read: this is their main one's.
    await user.click(within(within(dialog).getByRole('group', { name: 'YouTube' })).getByRole('button', { name: 'Find their videos' }));
    await user.click(within(await within(dialog).findByRole('list', { name: 'Videos on their channel' })).getAllByRole('button')[0]!);
    await user.click(within(dialog).getByRole('button', { name: 'Use these numbers' }));
    await user.type(within(dialog).getByRole('textbox', { name: 'TikTok link' }), 'https://www.tiktok.com/@linacooks');
    await user.type(within(dialog).getByRole('textbox', { name: 'TikTok audience' }), '9M followers');
    await user.type(within(dialog).getByRole('textbox', { name: 'Audience niche' }), 'Home cooking');
    await user.type(within(dialog).getByRole('textbox', { name: 'Bio' }), 'Weeknight dinners.');
    // What a Founder would be shown now, with nothing saved: what was read, picked and typed, trimmed as it would
    // be sent, their other place a row of it.
    expect(lastFounderView()).toEqual({
      associationId: 'preview', handle: '@linacooks', photo: PHOTO, platform: 'youtube', profileUrl: 'https://www.youtube.com/@linacooks',
      audience: '12.4K subscribers', niche: 'Home cooking', bio: 'Weeknight dinners.',
      percent: 35, decision: null, affiliateDecision: null, state: 'waiting',
      showcase: {
        videos: [kept(1)], posts: [], messages: [], pictures: [],
        stats: [{ label: 'Average views', value: '5K' }, { label: 'Engagement rate', value: '4%' }],
        channels: [{ platform: 'tiktok', url: 'https://www.tiktok.com/@linacooks', handle: null, audience: '9M followers' }],
      },
    });
    expect(writes().filter(([, url]) => String(url).startsWith('/api/admin/creators'))).toEqual([]);
  });

  it('adds X as the main channel and edits its posts independently of Facebook messages', async () => {
    const user = userEvent.setup();
    const router = renderPanel();
    const dialog = within(await openAdd(user, ['X', 'Community']));
    const x = within(dialog.getByRole('region', { name: 'X posts' }));
    const community = within(dialog.getByRole('region', { name: 'Community messages' }));
    await user.type(dialog.getByRole('textbox', { name: 'Channel link' }), 'https://x.com/linacooks');
    await user.type(x.getByRole('textbox', { name: 'Its words' }), 'First post');
    await user.click(x.getByRole('button', { name: 'Add X post' }));
    await user.click(community.getByRole('radio', { name: 'Facebook' }));
    await user.type(community.getByRole('textbox', { name: 'Message' }), 'Community meetup');
    await user.click(community.getByRole('button', { name: 'Add the message' }));
    await user.type(x.getByRole('textbox', { name: 'Its words' }), 'Second post');
    await user.click(x.getByRole('button', { name: 'Add X post' }));
    await user.click(x.getByRole('button', { name: 'Take X post 1 off' }));
    expect(community.getByText('Community meetup')).toBeTruthy();
    await user.click(dialog.getByRole('button', { name: 'Add affiliate' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/admin/creators/p-9'));
    expect(writes().find(([, url]) => url === '/api/admin/creators')?.[2]).toMatchObject({ platform: 'x' });
    expect(writes().find(([, url]) => url === '/api/admin/creators/p-9/showcase')?.[2]).toMatchObject({ messages: [
      { community: 'facebook', text: 'Community meetup' }, { community: 'x', text: 'Second post' },
    ] });
  });

  it('imports a pasted X post and saves its photo even when it has no caption', async () => {
    const user = userEvent.setup();
    const router = renderPanel();
    const dialog = within(await openAdd(user, ['X']));
    const x = within(dialog.getByRole('region', { name: 'X posts' }));
    await user.type(dialog.getByRole('textbox', { name: 'Channel link' }), 'https://x.com/linacooks');
    await user.click(x.getByRole('textbox', { name: 'Link to the post on X' }));
    const url = 'https://x.com/linacooks/status/321';
    await user.paste(url);
    expect(await x.findByAltText('Lunch on the table')).toHaveAttribute('src', 'https://pbs.twimg.com/media/lunch.jpg');
    expect(x.getByAltText('Their picture')).toHaveAttribute('src', 'https://pbs.twimg.com/profile_images/lina.jpg');
    await user.click(x.getByRole('button', { name: 'Add X post' }));
    await user.click(dialog.getByRole('button', { name: 'Add affiliate' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/admin/creators/p-9'));
    expect(writes().find(([, path]) => path === '/api/admin/creators/p-9/showcase')?.[2]).toMatchObject({ messages: [{
      url, text: '', photo: 'https://pbs.twimg.com/profile_images/lina.jpg', media: [{ type: 'photo', url: 'https://pbs.twimg.com/media/lunch.jpg' }],
    }] });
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
    expect(within(section).getAllByRole('radio').map((mark) => mark.getAttribute('aria-label'))).toEqual(['Discord', 'Reddit', 'Twitch', 'YouTube', 'TikTok', 'Kick', 'Instagram', 'Facebook']);
    expect((within(section).getByRole('button', { name: 'Add the message' }) as HTMLButtonElement).disabled).toBe(true);
    await user.click(within(section).getByRole('radio', { name: 'Reddit' }));
    await user.type(within(section).getByRole('textbox', { name: 'Message' }), 'Budget template is up');
    await user.type(within(section).getByRole('textbox', { name: 'Username' }), 'u/maya');
    await user.click(within(section).getByRole('button', { name: 'Add the message' }));
    const chosen = within(section).getByRole('list', { name: 'Chosen messages' });
    expect(within(chosen).getByText('Budget template is up')).toBeTruthy();
    expect(within(chosen).getByText('Reddit · u/maya')).toBeTruthy();
    // X asks for the post's link, to read it from.
    expect(within(section).queryByRole('radio', { name: 'X' })).toBeNull();
    expect(within(section).getByRole('region', { name: 'X posts' })).toBeTruthy();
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
      displayOrder: ['video', 'picture', 'message'],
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
    expect(within(section).getByText('Average views', { selector: 'dt' }).nextElementSibling?.textContent).toBe('320K');
    // Beside it, the Founder's own view, drawn from what is on file.
    expect(within(within(section).getByRole('complementary', { name: 'On a Founder’s screen' })).getByTestId('founder-view')).toBeTruthy();
    expect(lastFounderView()).toEqual({
      associationId: 'preview', handle: '@mayaspeaks', photo: null, platform: 'youtube', profileUrl: 'https://www.youtube.com/@mayaspeaks',
      audience: '250K subscribers', niche: 'Finance for students', bio: null,
      percent: 35, decision: null, affiliateDecision: null, state: 'waiting',
      showcase: { videos: [kept(1)], posts: [], messages: [], channels: [], pictures: [], stats: [{ label: 'Average views', value: '320K' }] },
    });

    await user.click(within(section).getByRole('button', { name: 'Change these' }));
    // The channel link on file is there to read their videos from.
    expect((within(section).getByRole('textbox', { name: 'Maya’s channel link' }) as HTMLInputElement).value).toBe('https://www.youtube.com/@mayaspeaks');
    await user.click(within(section).getByRole('button', { name: 'Take video 1 off' }));
    const views = within(section).getByRole('textbox', { name: 'Average views' });
    await user.clear(views);
    await user.type(views, '410K');
    // While it is being changed, the view is of the edit, with nothing saved yet.
    expect(lastFounderView().showcase).toEqual({ videos: [], posts: [], messages: [], channels: [], pictures: [], stats: [{ label: 'Average views', value: '410K' }] });
    expect(writes()).toEqual([]);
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
    expect(within(after).getByText('Average views', { selector: 'dt' }).nextElementSibling?.textContent).toBe('410K');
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

describe('an affiliate’s posts, where nothing can be decided', () => {
  it('only lists the posts when it is passed no way to decide, and says nothing of a sim', () => {
    render(<MatchPosts posts={[post(), post({ id: 's-2', status: 'passed' })]} who="Maya" state="matched" />);
    const posts = screen.getByRole('list', { name: 'Maya’s posts' });
    expect(within(posts).getAllByRole('link', { name: 'TikTok post (opens in a new tab)' })).toHaveLength(2);
    expect(within(posts).queryByText('Not checked yet')).toBeNull();
    expect(within(posts).getByText('Accepted')).toBeTruthy();
    // Passed no way to decide or to remove, neither is offered: not even on the accepted one. Without who handed them
    // in, there is no dashboard to see them on either.
    expect(within(posts).queryAllByRole('button')).toEqual([]);
    expect(screen.queryByText(/dashboard sim/i)).toBeNull();
    expect(screen.queryByText('Open a post to check it, then accept it or ask for a change.')).toBeNull();
  });

  it('shows no picture to slide when it is passed no way to keep where it is slid to', () => {
    render(<MatchPosts posts={[post({ status: 'passed', still: 'https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg', stillX: 20 })]} who="Maya" state="matched" />);
    expect(within(screen.getByRole('list', { name: 'Maya’s posts' })).getByText('Accepted')).toBeTruthy();
    expect(screen.queryByRole('slider')).toBeNull();
    expect(document.querySelector('.post-still')).toBeNull();
  });

  it('shows a post as its Founder’s dashboard will draw it, before it is accepted (2026-12-01)', async () => {
    // The owner: "make sure the admin can see how it will look like in the founder dashboard if accepted". A student
    // club's picture, handed in as a file with a caption and a description, is the dashboard's club card.
    const flyer = post({
      channel: 'student',
      url: '/api/post-media/0b0b0b0b-0000-4000-8000-000000000001/' + 'b'.repeat(64) + '.jpg',
      caption: 'Our first meeting',
      description: 'Shown to 140 members on the big screen.',
    });
    const user = userEvent.setup();
    render(<MatchPosts posts={[flyer]} who="Maya" maker={{ name: 'Maya Chen', handle: '@mayaclub', platform: 'student_affiliate', photo: null }} state="matched" />);
    await user.click(screen.getByRole('button', { name: 'See it on the dashboard' }));
    const look = await screen.findByRole('dialog', { name: '@mayaclub’s Post on the Founder’s dashboard' });
    // Live Posts' card: the picture with the caption as its title over it.
    expect(look.querySelector('.home-preview__card .home-live__club-title')?.textContent).toBe('Our first meeting');
    expect(look.querySelector('.home-preview__card img')?.getAttribute('src')).toBe(flyer.url);
    // Active posts' card: the club's wide card.
    expect(look.querySelector('.home-preview__list .home-post')?.className).toContain('home-post--club');
    // A file is its own picture, so there is nothing still to be read once it is accepted.
    expect(look.querySelector('.home-preview__note')).toBeNull();
    // Opened as the Founder would, the description stands beside it.
    await user.click(within(look).getByRole('button', { name: 'Open it as the Founder would' }));
    const opened = await screen.findByRole('dialog', { name: '@mayaclub’s Post' });
    expect(opened.querySelector('.home-stage__description')?.textContent).toBe('Shown to 140 members on the big screen.');
  });

  it('says a linked post’s picture and title are being read while its page has given neither', async () => {
    const user = userEvent.setup();
    render(<MatchPosts posts={[post()]} who="Maya" maker={{ name: 'Maya Chen', handle: '@mayaspeaks', platform: 'tiktok', photo: null }} state="matched" />);
    await user.click(screen.getByRole('button', { name: 'See it on the dashboard' }));
    const look = await screen.findByRole('dialog', { name: '@mayaspeaks’s Tiktok on the Founder’s dashboard' });
    expect(look.querySelector('.home-preview__list .home-post--tall')).toBeTruthy();
    expect(look.querySelector('.home-preview__note')?.textContent).toMatch(/^Proovd reads its picture, and a newsletter’s title, from where it was posted/);
  });

  it('shows a sim’s day with nothing to press when it is passed no way to move it', () => {
    render(<MatchPosts posts={[]} who="Maya" state="matched" sim={{ day: 3 }} />);
    expect(within(screen.getByRole('group', { name: 'Dashboard sim' })).getByText('Dashboard sim: Day 3 of 14')).toBeTruthy();
    expect(screen.queryByRole('button')).toBeNull();
    expect(screen.queryByRole('spinbutton')).toBeNull();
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
