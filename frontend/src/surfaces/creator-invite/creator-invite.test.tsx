/**
 * The Creator invitation flow, rebuilt 2026-11-10: the sky intro, the profile
 * on file, the email, code and password copies of the founder invite's, and
 * the match, and the founder pitches. The real route table in a memory router, with `fetch` stubbed at
 * the network boundary.
 *
 * Since 2026-11-16 the password step makes the account, and every screen after
 * it runs on the signed-in account's own matches at `/creator-invitation/me`.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { appRoutes } from '../../routes.js';
import { invalidateSession } from '../../lib/session.js';
import type { AccountMatches, AccountPayouts, AccountPitch, CreatorInvitationState } from '../creator/api.js';
import { YOU, assetFiles, campaignBoard, campaignRaised, hooksFor, hooksText, scriptsFor, standingLine } from './campaign-manage-data.js';
import { ALL_CAMPAIGNS, creatorKit, creatorSeriesFor, pickedCampaigns } from './creator-home-data.js';
import { audienceFigure, audienceWord, forgetAccount, platformLabel, type Invite } from './invite.js';
import { pitchSpan } from './PitchCard.js';
import { SAMPLE_PITCHES, SAMPLE_RUNNING, aboutFor, goalAcross, platformOfLink, progressAt, stagesOf, takeHeldDecisions, takeHeldPosts, type Pitch } from './pitches.js';
import { CREATOR_GUIDES, guideRows, guidesCsv } from './creator-guides.js';
import { campaignWindow, suggestedPlan, weeksCovering, withPlan } from './content-calendar.js';
import { crc32, saveFile, zipBytes } from './zip.js';

/** Submit, once the link typed in has been read: until then it is grey and waits (2026-12-02). */
const submitReady = (scope: Pick<typeof screen, 'getByRole'> = screen) => waitFor(() => {
  const button = scope.getByRole('button', { name: 'Submit post' }) as HTMLButtonElement;
  expect(button.disabled).toBe(false);
  return button;
});

// A download is a file the browser saves: here, what was asked to be saved.
vi.mock('./zip.js', async importOriginal => ({ ...(await importOriginal<typeof import('./zip.js')>()), saveFile: vi.fn() }));

const TOKEN = 'invite-token-value';
const field = (value: string | null) => ({ value, supplier: value ? 'proovd' as const : null, prefilled: value, editedAt: null });

function invitation(fields: Record<string, string | null> = {}): CreatorInvitationState {
  return {
    landing: { recipientName: 'Wren Castillo', publicHandle: '@solderandsawdust', photo: null, founderName: 'Ada', productName: 'Benchkit', whyRecruited: null, reviewedPresence: null, senderName: 'Proovd Team', reference: 'PVD-1' },
    profile: {
      associationId: 'a-1',
      campaignId: 'c-1',
      fields: Object.fromEntries(Object.entries({
        legalName: 'Wren Castillo', publicHandle: '@solderandsawdust', email: 'wren@example.com', channelType: 'youtube',
        audienceSize: '48000', bio: 'Weekly bench-build videos.', nicheDescription: null, ...fields,
      }).map(([key, value]) => [key, field(value)])),
      channelSubtype: 'social_creator',
      phoneVerified: false,
      confirmations: { age18Plus: false, usBased: false, actualOperator: false, noDuplicateAccounts: false, sanctionsEligible: false },
      payout: { status: 'not_started', connectedAccountId: null, requirements: null, updatedAt: null },
      lastSavedAt: null,
      claimedAt: null,
    },
    conditional: { state: 'not_signed_up', campaignId: 'c-1', productName: 'Benchkit', founderClaimedAt: null, listingPaidAt: null, payoutStatus: 'not_started', reviewAvailable: false },
    policies: [],
    voice: { tones: [], customTones: [], flexible: false, recordedAt: null },
    metrics: { values: {}, recordedAt: null },
    metricsAsked: [],
    uploads: { available: false },
  };
}

let state = invitation();
/** Whether the invitation has been used to make an account: a used link no longer opens. */
let claimed = false;
/** The signed-in account's matches, or null while nobody is signed in. */
let account: AccountMatches | null = null;
/** Who the next sign-in is: the account the password step just made. */
let made: AccountMatches | null = null;
/** What the account, an answer, an ending or the homepage read is refused with, when a test wants one refused. */
let refuseAccount: { status: number; body: unknown } | null = null;
let refusal: { status: number; body: unknown } | null = null;
let accountRefusal: { status: number; body: unknown } | null = null;
let payouts: AccountPayouts = { state: 'not_started', missingRequirements: [], canResume: false, onboardingAvailable: false };
/** Holds the homepage's read open until released, to see what is on screen while it is still out. */
let hold: Promise<void> | null = null;
let requests: Array<{ url: string; method: string; body: unknown }> = [];
/** The pictures Proovd reads off the page of a post being handed in (2026-12-01). */
let pagePictures: string[] = [];
/** The videos on a community's page (2026-12-02). */
let pageVideos: Array<{ url: string; poster: string | null; platform: 'youtube' | 'vimeo' | 'file' }> = [];
const respond = (status: number, body: unknown) => ({ ok: status >= 200 && status < 300, status, json: async () => body }) as Response;

/** One Founder pitch Proovd set this account for, as the server composes it. */
const pitch = (over: Partial<AccountPitch> = {}): AccountPitch => ({
  id: 'assoc-1', campaignId: 'c-1', product: 'Benchkit', founder: 'Ada', founderPhoto: null,
  tagline: 'A bench that never wobbles.', problem: 'Workbenches wobble on uneven floors.', solution: 'Benchkit levels itself with four bolts.',
  story: null, competition: null, commission: 30, shots: [], logo: null, colors: [], tones: [], socials: {},
  decision: null, founderDecision: null, state: 'waiting', link: null, running: null, posts: [], ...over,
});
const signedIn = (...pitches: AccountPitch[]): AccountMatches => ({
  profile: { firstName: 'Wren', handle: '@solderandsawdust', platform: 'youtube', audience: '48000', bio: 'Weekly bench-build videos.', email: 'wren@example.com', photo: null },
  pitches,
});
const stateAfter = (row: AccountPitch, decision: 'accept' | 'pass'): AccountPitch['state'] =>
  decision === 'pass' || row.founderDecision === 'pass' ? 'passed' : row.founderDecision === 'accept' ? 'matched' : 'waiting';

beforeEach(() => {
  state = invitation();
  claimed = false;
  account = null;
  made = null;
  refuseAccount = null;
  refusal = null;
  accountRefusal = null;
  hold = null;
  payouts = { state: 'not_started', missingRequirements: [], canResume: false, onboardingAvailable: false };
  requests = [];
  pagePictures = [];
  pageVideos = [];
  vi.stubGlobal('fetch', async (input: string, init?: RequestInit) => {
    const url = String(input);
    const method = init?.method ?? 'GET';
    const body = init?.body ? JSON.parse(String(init.body)) as Record<string, string | null> : null;
    requests.push({ url, method, body });

    // Who is signed in, and what their account holds.
    if (url === '/api/affiliate-invitation/a-used-invitation/claimed-account' && account) return respond(200, { claimed: true });
    if (url === '/api/account/me') return account ? respond(200, { account: { role: 'affiliate', email: account.profile.email, name: 'Wren Castillo' } }) : respond(401, {});
    if (url === '/api/auth/sign-in/email') { account = made ?? account; return respond(200, {}); }
    if (url === '/api/creator/matches') {
      if (hold) await hold;
      if (accountRefusal) return respond(accountRefusal.status, accountRefusal.body);
      return account ? respond(200, account) : respond(401, { error: 'unauthenticated' });
    }
    // The pictures on a newsletter's page, read for the affiliate to choose its picture from.
    if (/^\/api\/creator\/matches\/[^/]+\/page-pictures\?url=/.test(url) && account) return respond(200, { pictures: pagePictures, videos: pageVideos });
    // A post handed in: recorded on the account's pitch, as the server keeps it.
    const handed = /^\/api\/creator\/matches\/([^/]+)\/posts$/.exec(url);
    if (handed && account && method === 'POST') {
      if (refusal) return respond(refusal.status, refusal.body);
      const [, id] = handed;
      const existing = account.pitches.find(row => row.id === id)?.posts.find(item => item.url === body?.['url']);
      const saved = existing ?? { id: `s-${requests.length}`, url: String(body?.['url']), channel: (body?.['channel'] as string | null) ?? null, submittedAt: '2026-11-16T12:00:00.000Z', status: 'submitted' };
      account = { ...account, pitches: account.pitches.map(row => (row.id !== id || existing ? row : { ...row, posts: [saved, ...row.posts] })) };
      return respond(existing ? 200 : 201, { post: saved });
    }
    const answered = /^\/api\/creator\/matches\/([^/]+)\/(decision|end)$/.exec(url);
    if (answered && account) {
      if (refusal) return respond(refusal.status, refusal.body);
      const [, id, act] = answered;
      const decision = body?.['decision'] === 'pass' ? 'pass' as const : 'accept' as const;
      account = {
        ...account,
        pitches: account.pitches.map(row => (row.id !== id ? row : act === 'end' ? { ...row, state: 'ended' as const } : { ...row, decision, state: stateAfter(row, decision) })),
      };
      const row = account.pitches.find(item => item.id === id)!;
      return respond(200, act === 'end' ? { ended: true } : { state: row.state });
    }
    // Their settings: what they change is kept on their profile, and comes back as who they now are.
    if (url === '/api/creator/details' && account && method === 'PUT') {
      if (refusal) return respond(refusal.status, refusal.body);
      account = { ...account, profile: { ...account.profile, ...(body as Partial<AccountMatches['profile']>) } };
      return respond(200, { profile: account.profile });
    }
    if (url === '/api/auth/sign-out') {
      if (refusal) return respond(refusal.status, refusal.body);
      account = null;
      return respond(200, {});
    }
    if (url === '/api/creator/payouts') return respond(200, { payouts });
    if (url === '/api/creator/payouts/link') {
      return respond(503, { error: 'unavailable', title: 'Payout setup could not be opened', whatHappened: 'Payout setup is not switched on in this environment.', next: 'Contact Proovd and a person will help.' });
    }

    // The invitation link: one association, no session.
    if (!url.startsWith(`/api/affiliate-invitation/${TOKEN}`) || claimed) return respond(404, { error: 'not_found' });
    if (url === `/api/affiliate-invitation/${TOKEN}/account`) {
      if (refuseAccount) return respond(refuseAccount.status, refuseAccount.body);
      claimed = true;
      made = signedIn(pitch());
      return respond(201, { userId: 'u-1', email: 'wren@example.com' });
    }
    if (method === 'PATCH' && body) {
      const named: Record<string, string> = { publicHandle: 'publicHandle', channelType: 'channelType', audienceSize: 'audienceSize', bio: 'bio', email: 'email' };
      const next = { ...Object.fromEntries(Object.entries(state.profile.fields).map(([key, value]) => [key, value.value])) };
      for (const [key, value] of Object.entries(body)) if (named[key]) next[named[key]!] = value;
      state = invitation(next);
      return respond(200, { profile: state.profile });
    }
    return respond(200, state);
  });
});
afterEach(() => { vi.unstubAllGlobals(); forgetAccount(); takeHeldDecisions(); takeHeldPosts(); });

const renderAt = (path: string) => {
  const router = createMemoryRouter(appRoutes, { initialEntries: [path] });
  render(<RouterProvider router={router} />);
  return router;
};

describe('the creator invitation flow', () => {
  it('greets the creator by the whole name Admin wrote, then says what comes first, then shows their profile', async () => {
    const user = userEvent.setup();
    renderAt(`/creator-invitation/${TOKEN}`);
    expect(await screen.findByRole('heading', { name: 'But first we need to setup' })).toBeTruthy();
    // The whole name as Admin wrote it (2026-11-29): Admin writes a first name alone when that is all they want said.
    expect(screen.getByRole('heading', { level: 1 }).textContent).toContain('Wren Castillo, we’re excited to have you on as a creator...');
    await user.click(screen.getByRole('button', { name: 'Skip to the next part' }));
    await user.click(screen.getByRole('button', { name: 'Skip to the next part' }));
    expect(await screen.findByRole('heading', { name: 'This is how we have you on file' })).toBeTruthy();
  });

  it('shows how we have them on file, with the audience in the platform’s own word', async () => {
    renderAt(`/creator-invitation/${TOKEN}/you`);
    await screen.findByRole('heading', { name: 'This is how we have you on file' });
    expect(screen.getByText('@solderandsawdust')).toBeTruthy();
    // No picture on file: their initial stands in.
    expect(document.querySelector('.ci-photo__initial')?.textContent).toBe('W');
    expect(screen.getByText('Youtuber')).toBeTruthy();
    expect(screen.getByText('48K Subscribers')).toBeTruthy();
    expect(screen.getByText('Weekly bench-build videos.')).toBeTruthy();
  });

  it('shows the picture Proovd has for them on the "on file" screen', async () => {
    const photo = 'data:image/webp;base64,UklGRhIAAABXRUJQVlA4IAYAAAAwAQCdASoBAAEAAkA0JaQAA3AA/vuUAAA=';
    state = { ...invitation(), landing: { ...invitation().landing, photo } };
    renderAt(`/creator-invitation/${TOKEN}/you`);
    await screen.findByRole('heading', { name: 'This is how we have you on file' });
    expect(document.querySelector('.ci-photo img')?.getAttribute('src')).toBe(photo);
  });

  it('saves only what was changed when they edit, and shows it back', async () => {
    const user = userEvent.setup();
    renderAt(`/creator-invitation/${TOKEN}/you`);
    await user.click(await screen.findByRole('button', { name: 'edit' }));
    expect(screen.getByRole('heading', { name: 'Tell us what we got wrong' })).toBeTruthy();
    const count = screen.getByRole('textbox', { name: 'Your subscribers' });
    await user.clear(count);
    await user.type(count, '52k');
    await user.click(screen.getByRole('button', { name: 'Done editing' }));
    await screen.findByText('52K Subscribers');
    expect(requests.filter(request => request.method === 'PATCH').map(request => request.body)).toEqual([{ audienceSize: '52K subscribers' }]);
  });

  it('moves the audience to the new platform’s word when the platform changes', async () => {
    const user = userEvent.setup();
    renderAt(`/creator-invitation/${TOKEN}/you`);
    await user.click(await screen.findByRole('button', { name: 'edit' }));
    await user.selectOptions(screen.getByRole('combobox', { name: 'Where you post' }), 'tiktok');
    await user.click(screen.getByRole('button', { name: 'Done editing' }));
    await screen.findByText('48K Followers');
    expect(requests.find(request => request.method === 'PATCH')?.body).toEqual({ channelType: 'tiktok', audienceSize: '48K followers' });
  });

  it('saves a changed email before asking for a code, and says plainly that codes are not on yet', async () => {
    const user = userEvent.setup();
    renderAt(`/creator-invitation/${TOKEN}/email`);
    const address = await screen.findByRole('textbox', { name: 'Your email address' });
    await user.clear(address);
    await user.type(address, 'wren@bench.example');
    await user.click(screen.getByRole('button', { name: 'Confirm email' }));
    expect((await screen.findByRole('alert')).textContent).toBe('Email codes for creator invitations are not switched on yet.');
    expect(requests.find(request => request.method === 'PATCH')?.body).toEqual({ email: 'wren@bench.example' });
  });

  it('requires the six-digit local test code before password setup', async () => {
    state.localEmailTesting = true;
    const user = userEvent.setup();
    renderAt(`/creator-invitation/${TOKEN}/email`);
    await user.click(await screen.findByRole('button', { name: 'Confirm email' }));
    const digit = await screen.findByLabelText('Digit 1 of 6');
    await user.click(digit);
    await user.paste('111111');
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    await user.click(digit);
    await user.paste('000000');
    await screen.findByLabelText('New Password');
    expect(requests.some(request => request.url.includes('/email-code'))).toBe(false);
  });

  it('makes the account at the password step, signs in, and goes from the match straight to the first pitch', async () => {
    const user = userEvent.setup();
    const router = renderAt(`/creator-invitation/${TOKEN}/password`);
    const password = await screen.findByLabelText('New Password');
    expect(screen.queryByRole('button', { name: 'Continue' })).toBeNull();
    await user.type(password, 'Bench-builds-2026');
    await user.type(screen.getByLabelText('One more time'), 'Bench-builds-2026');
    await user.click(screen.getByRole('button', { name: 'Continue' }));
    expect(await screen.findByRole('img', { name: "It's a match!" })).toBeTruthy();
    // No count of the pitches waiting in between (2026-11-29).
    expect(screen.queryByText(/waiting/)).toBeNull();
    // The flow carries on as the account, not on the invitation link it has now used up.
    expect(router.state.location.pathname).toBe('/creator-invitation/me/match');
    // The password went to the account and to the sign-in after it, and nowhere else.
    const carrying = requests.filter(request => JSON.stringify(request.body ?? '').includes('Bench-builds-2026'));
    expect(carrying.map(request => [request.method, request.url, request.body])).toEqual([
      ['POST', `/api/affiliate-invitation/${TOKEN}/account`, { password: 'Bench-builds-2026' }],
      ['POST', '/api/auth/sign-in/email', { email: 'wren@example.com', password: 'Bench-builds-2026' }],
    ]);
    // The sticker gives way to the first pitch itself (here by its keyboard skip).
    await user.click(screen.getByRole('button', { name: 'See the first founder’s pitch' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/creator-invitation/me/pitch/1'));
  });

  it('says why when the account was not made, and keeps them on the password step', async () => {
    const user = userEvent.setup();
    refuseAccount = { status: 400, body: { error: 'email_in_use', title: 'Your account was not created', whatHappened: 'That email already has a Proovd account.', next: 'Go back and use a different email.' } };
    const router = renderAt(`/creator-invitation/${TOKEN}/password`);
    await user.type(await screen.findByLabelText('New Password'), 'Bench-builds-2026');
    await user.type(screen.getByLabelText('One more time'), 'Bench-builds-2026');
    await user.click(screen.getByRole('button', { name: 'Continue' }));
    expect((await screen.findByRole('alert')).textContent).toBe('That email already has a Proovd account. Go back and use a different email.');
    expect(router.state.location.pathname).toBe(`/creator-invitation/${TOKEN}/password`);
    // No account, so nothing to sign in to.
    expect(requests.some(request => request.url === '/api/auth/sign-in/email')).toBe(false);
  });

  it('gives a link that does not open the one unavailable page', async () => {
    renderAt('/creator-invitation/not-a-real-token/you');
    await waitFor(() => expect(document.body.textContent).toContain('the link seems to have broken'));
  });
});

describe('the founder pitches', () => {
  it('walks an account’s pitch from the founder’s name to the application, with what the founder wrote', async () => {
    const user = userEvent.setup();
    // What backers pay (2026-12-01): the campaign's plans, a beat of their own after what Proovd made ready.
    account = signedIn(pitch({ plans: [{ id: 'r-1', title: 'Early bird', priceCents: '4900', afterLaunchPriceCents: '6900', billingPeriod: 'month', features: ['One bench', 'Levelling feet'], description: 'For one workshop.' }] }));
    renderAt('/creator-invitation/me/pitch/1');
    expect(await screen.findByRole('heading', { name: 'Benchkit by Ada' })).toBeTruthy();
    expect(screen.getByText('1/1 Pitches')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Show the next part of Benchkit’s pitch' }));
    expect(await screen.findByRole('heading', { name: 'The Problem' })).toBeTruthy();
    expect(screen.getByText('Workbenches wobble on uneven floors.')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Show the next part of Benchkit’s pitch' }));
    expect(await screen.findByRole('heading', { name: 'What Benchkit does' })).toBeTruthy();
    // The cut is the share Proovd set for this affiliate on this campaign, not one figure for everyone.
    await user.click(screen.getByRole('button', { name: 'Show the next part of Benchkit’s pitch' }));
    expect(await screen.findByRole('heading', { name: 'Your piece of the cake...' })).toBeTruthy();
    expect(screen.getByText('30%')).toBeTruthy();
    // What Proovd made ready for it (2026-11-30): the campaign page's script and kit cards, and the creator library.
    await user.click(screen.getByRole('button', { name: 'Show the next part of Benchkit’s pitch' }));
    expect(await screen.findByRole('heading', { name: 'Ready for you from Proovd' })).toBeTruthy();
    // On one screen (2026-12-01): each script's buttons say just Copy and Download, and in full to a screen reader.
    expect(screen.getAllByRole('button', { name: /^Copy\s*, the \d+ second script$/ })).toHaveLength(3);
    expect(screen.getByRole('button', { name: 'Download the hooks' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Open Edit your first cut' })).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Show the next part of Benchkit’s pitch' }));
    expect(await screen.findByRole('heading', { name: 'What backers pay' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Early bird' })).toBeTruthy();
    expect(screen.getByText('$49')).toBeTruthy();
    expect(screen.getByText('One bench')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Show the next part of Benchkit’s pitch' }));
    expect(await screen.findByRole('heading', { name: 'Quick heads up' })).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Open the founder’s application' }));
    expect(await screen.findByRole('heading', { name: 'Meet your potential partner...' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Earn 30% Per Sale' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'The problem' })).toBeTruthy();
    // The plans again, with the rest of the application.
    expect(screen.getByRole('heading', { name: 'What backers pay' })).toBeTruthy();
    // No meeting is booked from here for a real founder.
    expect(screen.queryByRole('button', { name: 'Schedule Meeting' })).toBeNull();
  });

  it('plays the founder’s material where it sits on the head start, with nothing opening over the page', async () => {
    const user = userEvent.setup();
    account = signedIn(pitch({ media: {
      visuals: [{ src: '/fixture/demo.mp4', kind: 'video', label: 'Leveling the bench', caption: 'Watch the feet adjust.' }],
      audio: { src: '/fixture/founder.mp3', contentType: 'audio/mpeg' }, transcript: 'I built it in my garage.',
    } }));
    renderAt('/creator-invitation/me/pitch/1');
    for (let step = 0; step < 4; step++) await user.click(await screen.findByRole('button', { name: /Show the next part/ }));
    expect(await screen.findByRole('heading', { name: 'You’ve got a head start' })).toBeTruthy();
    // The video plays where it sits, and downloads.
    expect(screen.getByLabelText('Leveling the bench').getAttribute('src')).toBe('/fixture/demo.mp4');
    expect(screen.getByRole('button', { name: 'Play Leveling the bench' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Download Leveling the bench' }).getAttribute('href')).toBe('/fixture/demo.mp4');
    expect(screen.queryByRole('dialog')).toBeNull();
    // The story beat (2026-11-29): the interview plays from its own tile, and what they said is there to read.
    await user.click(screen.getByRole('button', { name: /Show the next part/ }));
    expect(document.querySelector('.ci-kit__interview audio')?.getAttribute('src')).toBe('/fixture/founder.mp3');
    expect(screen.getByRole('button', { name: /^Play .+’s interview$/ })).toHaveAccessibleDescription('I built it in my garage.');
    expect(document.querySelector('.ci-kit__transcript')?.textContent).toContain('I built it in my garage.');
    await user.click(screen.getByRole('button', { name: /Show the next part/ }));
    expect(await screen.findByRole('heading', { name: 'Ready for you from Proovd' })).toBeTruthy();
    await user.click(screen.getByRole('button', { name: /Show the next part/ }));
    expect(await screen.findByRole('heading', { name: 'Quick heads up' })).toBeTruthy();
    // With no effort and nothing from the founder, there is no head start to show.
    expect(stagesOf({ ...SAMPLE_PITCHES[0]!, effort: null, media: { visuals: [], audio: null, transcript: null }, interview: null, logo: null, shots: [], colors: [], tones: [] })).not.toContain('headstart');
  });

  it('saves an accepted pitch to the account and takes it to Management, where it waits on the founder', async () => {
    const user = userEvent.setup();
    account = signedIn(pitch());
    const router = renderAt('/creator-invitation/me/pitch/1/application');
    await user.click(await screen.findByRole('button', { name: 'Accept Benchkit’s pitch' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/creator-invitation/me/home/management'));
    expect(requests.filter(request => request.method === 'POST').map(request => [request.url, request.body]))
      .toEqual([['/api/creator/matches/assoc-1/decision', { decision: 'accept' }]]);
    expect(await screen.findByRole('heading', { level: 2, name: 'Benchkit' })).toBeTruthy();
    // Accepted, but Ada hasn't answered: no link yet, nothing made up in its place, and nothing to hand in.
    expect(screen.getByText('Waiting for Ada')).toBeTruthy();
    expect(screen.getByText('Your affiliate link arrives once Ada accepts too.')).toBeTruthy();
    expect(screen.getAllByRole('definition').map(figure => figure.textContent)).toEqual(['0', '0', '$0']);
    expect(screen.queryByRole('button', { name: /^Copy your/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /Submit a post/ })).toBeNull();
  });

  it('shows the link once the founder accepts too, with no note that it isn’t counting yet (2026-11-29)', async () => {
    account = signedIn(pitch({ decision: 'accept', founderDecision: 'accept', state: 'matched', link: { url: 'https://proovd.test/c/abc123', active: false } }));
    renderAt('/creator-invitation/me/home/management');
    expect(await screen.findByRole('heading', { level: 2, name: 'Benchkit' })).toBeTruthy();
    expect(screen.getByText('Starting soon')).toBeTruthy();
    expect(screen.getByText('proovd.test/c/abc123')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Copy your Benchkit link' })).toBeTruthy();
    expect(screen.queryByText(/Not counting clicks yet/)).toBeNull();
  });

  it('shows a live campaign’s own clicks, sales and earnings, as the server counted them', async () => {
    account = signedIn(pitch({
      decision: 'accept', founderDecision: 'accept', state: 'matched', link: { url: 'https://proovd.test/c/abc123', active: true },
      running: { day: 3, days: 14, raised: 40, clicks: 120, sales: 250, orders: 5, rank: null },
    }));
    renderAt('/creator-invitation/me/home/management');
    expect(await screen.findByText('Live')).toBeTruthy();
    // 30% of $250 in sales.
    expect(screen.getAllByRole('definition').map(figure => figure.textContent)).toEqual(['120', '5', '$75']);
    expect(screen.queryByText(/Not counting clicks yet/)).toBeNull();
  });

  it('counts a bonus the founder gifted in what they earn and in their share (2026-11-29)', async () => {
    account = signedIn(pitch({
      decision: 'accept', founderDecision: 'accept', state: 'matched', link: { url: 'https://proovd.test/c/abc123', active: true },
      running: { day: 3, days: 14, raised: 40, clicks: 120, sales: 250, orders: 5, rank: null }, bonus: 5,
    }));
    renderAt('/creator-invitation/me/home/management');
    expect(await screen.findByText('Live')).toBeTruthy();
    // 30% and the 5% bonus, of $250 in sales: $87.50, which the card shows to the dollar (it was $75 without).
    expect(screen.getAllByRole('definition').map(figure => figure.textContent)).toEqual(['120', '5', '$88']);
    cleanup();
    renderAt('/creator-invitation/me/home/management/assoc-1');
    expect(await screen.findByText('35%')).toBeTruthy();
    expect(screen.getByText(/30% \+ a 5% bonus from Ada, until the campaign ends/)).toBeTruthy();
    // The founder dash's chart, for this one campaign and them alone.
    expect(screen.getByRole('heading', { name: 'Your performance' })).toBeTruthy();
  });

  it('keeps them on the application and says why when an answer is refused', async () => {
    const user = userEvent.setup();
    account = signedIn(pitch());
    refusal = { status: 422, body: { error: 'ended', title: 'Your answer was not saved', whatHappened: 'This partnership has ended.', next: 'Nothing has changed.' } };
    const router = renderAt('/creator-invitation/me/pitch/1/application');
    await user.click(await screen.findByRole('button', { name: 'Pass on Benchkit’s pitch' }));
    expect((await screen.findByRole('alert')).textContent).toBe('This partnership has ended. Nothing has changed.');
    expect(router.state.location.pathname).toBe('/creator-invitation/me/pitch/1/application');
    expect(screen.getByRole('button', { name: 'Accept Benchkit’s pitch' })).toBeTruthy();
  });

  it('reads where a post went up off its link', () => {
    expect(platformOfLink('https://www.tiktok.com/@maya/video/1')).toBe('tiktok');
    expect(platformOfLink('https://instagram.com/reel/abc')).toBe('instagram');
    expect(platformOfLink('https://youtu.be/abc')).toBe('youtube');
    expect(platformOfLink('https://m.youtube.com/watch?v=abc')).toBe('youtube');
    expect(platformOfLink('https://mayaspeaks.substack.com/p/budget')).toBe('other');
    expect(platformOfLink('not a link')).toBeNull();
    expect(platformOfLink('ftp://files.example.com/a')).toBeNull();
  });

  it('goes back to the pitches from the back button where the wordmark was, by click or by key', async () => {
    const user = userEvent.setup();
    account = signedIn(pitch());
    const router = renderAt('/creator-invitation/me/pitch/1');
    const back = await screen.findByRole('button', { name: 'Back to your pitches' });
    expect(screen.queryByRole('img', { name: 'Proovd' })).toBeNull();
    // Enter on the back button goes back; it doesn't move the pitch on.
    back.focus();
    await user.keyboard('{Enter}');
    await waitFor(() => expect(router.state.location.pathname).toBe('/creator-invitation/me/home/pitches'));
  });

  it('steps back one beat from the back button past the first, and opens on the last beat back from the application (2026-12-02)', async () => {
    // The owner: "make the back button go to the step before it not outside".
    const user = userEvent.setup();
    account = signedIn(pitch());
    const router = renderAt('/creator-invitation/me/pitch/1');
    expect(await screen.findByRole('heading', { name: 'Benchkit by Ada' })).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Show the next part of Benchkit’s pitch' }));
    expect(await screen.findByRole('heading', { name: 'The Problem' })).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Back to the step before' }));
    expect(await screen.findByRole('heading', { name: 'Benchkit by Ada' })).toBeTruthy();
    expect(router.state.location.pathname).toBe('/creator-invitation/me/pitch/1');
    expect(screen.getByRole('button', { name: 'Back to your pitches' })).toBeTruthy();

    // Back from the application (its back button sends { beat: 'last' }), the pitch opens on the beat before it.
    cleanup();
    render(<RouterProvider router={createMemoryRouter(appRoutes, { initialEntries: [{ pathname: '/creator-invitation/me/pitch/1', state: { beat: 'last' } }] })} />);
    expect(await screen.findByRole('button', { name: 'Open the founder’s application' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Back to the step before' })).toBeTruthy();
  });

  it('gives a full pitch every beat, with the bar at the design’s stops', () => {
    const clipzy = SAMPLE_PITCHES[0]!;
    const stages = stagesOf(clipzy);
    // Everything the founder gave, grouped (2026-11-29): the brand and product on the head start, then the story and
    // interview; then what Proovd made ready (2026-11-30), and what backers pay (2026-12-01).
    expect(stages).toEqual(['intro', 'problem', 'solution', 'cake', 'headstart', 'story', 'ready', 'pricing', 'headsup']);
    expect(stages.map((_, at) => progressAt(stages, at))).toEqual([0.02, 1 / 8, 2 / 8, 3 / 8, 4 / 8, 5 / 8, 6 / 8, 7 / 8, 1]);
    // The design's six beats keep its own stops, with the two beats it didn't have sharing the stretch between the
    // last two evenly; with no plans, Proovd's beat alone sits halfway.
    const six = stagesOf({ ...clipzy, story: null, interview: null, media: { ...clipzy.media!, audio: null, transcript: null } });
    expect(six).toEqual(['intro', 'problem', 'solution', 'cake', 'headstart', 'ready', 'pricing', 'headsup']);
    expect(six.map((_, at) => Math.round(progressAt(six, at) * 1000) / 1000)).toEqual([0.02, 0.25, 0.425, 0.595, 0.89, 0.927, 0.963, 1]);
    const unpriced = stagesOf({ ...clipzy, story: null, interview: null, media: { ...clipzy.media!, audio: null, transcript: null }, plans: [] });
    expect(unpriced).toEqual(['intro', 'problem', 'solution', 'cake', 'headstart', 'ready', 'headsup']);
    expect(unpriced.map((_, at) => Math.round(progressAt(unpriced, at) * 1000) / 1000)).toEqual([0.02, 0.25, 0.425, 0.595, 0.89, 0.945, 1]);
    expect(stagesOf({ ...clipzy, problem: null, commission: null })).toEqual(['intro', 'solution', 'headstart', 'story', 'ready', 'pricing', 'headsup']);
  });

  it('says who the goal is across: them and the other creators on it (2026-11-30)', () => {
    expect(goalAcross({ backers: 40, days: 14, creators: 4 })).toBe('The goal across you and 4 creators');
    expect(goalAcross({ backers: 40, days: 14, creators: 1 })).toBe('The goal across you and 1 creator');
    // No one else on it yet: just the goal.
    expect(goalAcross({ backers: 40, days: 14, creators: 0 })).toBe('The goal');
    expect(goalAcross({ backers: 40, days: 14 })).toBe('The goal');
  });
});

describe('the creator’s homepage', () => {
  beforeEach(() => { account = signedIn(pitch()); });

  it('opens on the pitches waiting, each one opening its click-through', async () => {
    const user = userEvent.setup();
    const router = renderAt(`/creator-invitation/me/home`);
    expect(await screen.findByRole('heading', { level: 1, name: 'Pitches' })).toBeTruthy();
    expect(screen.queryByRole('tab')).toBeNull();
    expect(screen.getByRole('heading', { level: 2, name: 'Benchkit' })).toBeTruthy();
    expect(screen.getByText('Ada')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'View Benchkit’s pitch' }));
    await waitFor(() => expect(router.state.location.pathname).toBe(`/creator-invitation/me/pitch/1`));
  });

  it('has stand-in pitches with everything, with only product visuals, and with only the problem, solution and colours', () => {
    const byId = (id: string) => SAMPLE_PITCHES.find(pitch => pitch.id === id)!;
    const everything = byId('reelup');
    const visuals = byId('hypecut');
    const words = byId('loopcap');
    expect(stagesOf(everything)).toEqual(['intro', 'problem', 'solution', 'cake', 'headstart', 'story', 'ready', 'pricing', 'headsup']);
    // The interview photo, product shots and logo were Clipzy's own pictures, gone since 2026-11-30: those are things
    // a Founder uploads. The fullest stand-in still has the recording, its transcript, the story and the competition.
    expect([everything.media?.audio, everything.media?.transcript, everything.story, everything.competition].every(Boolean)).toBe(true);
    expect([everything.interview, everything.logo, everything.shots.length]).toEqual([null, null, 0]);
    expect(everything.solution).toContain('Reelup');
    // Its product shots were Clipzy's sample pictures (gone 2026-11-30), so only its one line is left.
    expect(stagesOf(visuals)).toEqual(['intro', 'cake', 'ready', 'pricing', 'headsup']);
    expect([visuals.problem, visuals.solution, visuals.interview, visuals.logo]).toEqual([null, null, null, null]);
    expect(visuals.colors).toEqual([]);
    // Its colours are something the founder gave, so they're shown too (2026-11-29).
    expect(stagesOf(words)).toEqual(['intro', 'problem', 'solution', 'cake', 'headstart', 'ready', 'pricing', 'headsup']);
    expect([words.shots.length, words.interview, words.logo]).toEqual([0, null, null]);
    // Each card says what the startup does: its one-liner, else the first sentence of its solution, cut short when long.
    expect(aboutFor(visuals)).toBe(visuals.tagline);
    expect(aboutFor(words)).toBe('Loopcap turns Twitch clips into captioned vertical videos.');
    // Clipzy's founder photo was a sample picture (gone 2026-11-30): they show their initial. Every other one has a photo.
    expect(SAMPLE_PITCHES.filter(pitch => !pitch.founderPhoto).map(pitch => pitch.id)).toEqual(['clipzy']);
  });

  it('opens their settings from their picture, keeps what they change there, and signs them out', async () => {
    const user = userEvent.setup();
    const router = renderAt('/creator-invitation/me/home');
    await user.click(await screen.findByRole('button', { name: 'Settings' }));
    const panel = await screen.findByRole('dialog', { name: 'Settings' });
    // Who they are, and what a Founder reads about them, as it is on file.
    expect(within(panel).getByText('Wren')).toBeTruthy();
    expect(within(panel).getByText('wren@example.com')).toBeTruthy();
    const handle = within(panel).getByLabelText('Handle') as HTMLInputElement;
    expect(handle.value).toBe('@solderandsawdust');
    expect((within(panel).getByLabelText('Subscribers') as HTMLInputElement).value).toBe('48K');
    const bio = within(panel).getByLabelText('Bio') as HTMLTextAreaElement;
    expect(bio.value).toBe('Weekly bench-build videos.');
    const kept = () => requests.filter(request => request.url === '/api/creator/details');

    // Kept as it is changed: leaving the field saves it, and only it.
    await user.clear(handle);
    await user.type(handle, '@wrenbuilds');
    await user.tab();
    expect(await within(panel).findByText('Saved')).toBeTruthy();
    expect(kept()).toEqual([{ url: '/api/creator/details', method: 'PUT', body: { handle: '@wrenbuilds' } }]);
    expect(handle.value).toBe('@wrenbuilds');

    // The audience is kept as the invitation keeps it: the figure, then what the platform calls them.
    const audience = within(panel).getByLabelText('Subscribers') as HTMLInputElement;
    await user.clear(audience);
    await user.type(audience, '52K');
    await user.tab();
    await waitFor(() => expect(kept().at(-1)?.body).toEqual({ audience: '52K subscribers' }));
    await waitFor(() => expect(audience.value).toBe('52K'));

    // Nothing a Founder reads is left blank: the field goes back to what is on file, and says why.
    await user.clear(bio);
    await user.tab();
    expect(within(panel).getByRole('alert').textContent).toBe('Your bio can’t be left empty.');
    expect(bio.value).toBe('Weekly bench-build videos.');
    expect(kept()).toHaveLength(2);

    // What Proovd refuses is said in its own words.
    refusal = { status: 400, body: { error: 'invalid_value', title: 'Your details were not saved', whatHappened: 'Your handle can be 64 characters at most.', next: 'Nothing has changed.' } };
    await user.clear(handle);
    await user.type(handle, '@another');
    await user.tab();
    expect(await within(panel).findByText('Your handle can be 64 characters at most. Nothing has changed.')).toBeTruthy();
    refusal = null;

    await user.click(within(panel).getByRole('button', { name: 'Sign out' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/signin'));
    expect(requests.some(request => request.url === '/api/auth/sign-out' && request.method === 'POST')).toBe(true);
  });

  it('lets a creator leave their dashboard and sign into admin in the same tab', async () => {
    const user = userEvent.setup();
    const creatorFetch = fetch;
    let adminSignedIn = false;
    vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
      if (url === '/api/auth/sign-in/email') {
        expect(account).toBeNull();
        expect(JSON.parse(String(init?.body)).email).toBe('admin@example.com');
        adminSignedIn = true;
        return respond(200, {});
      }
      if (adminSignedIn && url === '/api/account/me') {
        return respond(200, { account: { role: 'admin', name: 'Admin', email: 'admin@example.com' } });
      }
      if (adminSignedIn && url === '/api/admin/me') {
        return respond(200, { id: 'admin-1', name: 'Admin', email: 'admin@example.com', prerequisiteKeys: [] });
      }
      if (adminSignedIn && url === '/api/admin/founders') return respond(200, { founders: [] });
      return creatorFetch(url, init);
    });
    const router = renderAt('/admin');
    await user.click(await screen.findByRole('button', { name: 'Go to my account' }));
    await user.click(await screen.findByRole('button', { name: 'Settings' }));
    const panel = await screen.findByRole('dialog', { name: 'Settings' });
    refusal = { status: 503, body: {} };
    await user.click(within(panel).getByRole('button', { name: 'Sign out' }));
    expect((await within(panel).findByRole('alert')).textContent).toContain('Try again');
    expect(router.state.location.pathname).toBe('/creator-invitation/me/home');
    refusal = null;
    await user.click(within(panel).getByRole('button', { name: 'Sign out' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/signin'));
    await act(() => router.navigate('/admin'));
    await user.type(await screen.findByLabelText(/email address/i), 'admin@example.com');
    await user.type(screen.getByLabelText(/^password$/i), 'test-password');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/admin/founders'));
    const stylesheet = await waitFor(() => {
      const link = document.querySelector('link[href="/admin-founders.css"]');
      if (!link) throw new Error('Waiting for the admin panel stylesheet');
      return link;
    });
    fireEvent.load(stylesheet);
    expect(await screen.findByRole('heading', { name: 'All Founders' })).toBeTruthy();
  });

  it('rechecks an open admin tab after the creator signed out elsewhere', async () => {
    const router = renderAt('/admin/founders');
    await screen.findByText('This area is not available to your account');
    account = null;
    fireEvent.focus(window);
    await waitFor(() => expect(router.state.location.pathname).toBe('/admin/signin'));
    expect(router.state.location.search).toBe('?next=%2Fadmin%2Ffounders');
  });

  it('can switch accounts directly from a refused admin page', async () => {
    const user = userEvent.setup();
    const router = renderAt('/admin/founders');
    await user.click(await screen.findByRole('button', { name: 'Sign out and switch accounts' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/admin/signin'));
    expect(router.state.location.search).toBe('?next=%2Fadmin%2Ffounders');
    expect(account).toBeNull();
  });

  it('has the settings on every page of the homepage, with the picture they show', async () => {
    const user = userEvent.setup();
    account = { ...signedIn(pitch()), profile: { ...signedIn().profile, photo: 'data:image/png;base64,AAAA' } };
    renderAt('/creator-invitation/me/home/resources');
    const picture = await screen.findByRole('button', { name: 'Settings' });
    expect(picture.querySelector('img')?.getAttribute('src')).toBe('data:image/png;base64,AAAA');
    await user.click(picture);
    const panel = await screen.findByRole('dialog', { name: 'Settings' });
    // The same picture again on the panel, over the button it opened from.
    expect(within(panel).getByRole('button', { name: 'Close settings' }).querySelector('img')?.getAttribute('src')).toBe('data:image/png;base64,AAAA');
    expect(within(panel).queryByText('Example details')).toBeNull();
  });

  it('says on Management that nothing is running yet, and to look at the pitches', async () => {
    renderAt(`/creator-invitation/me/home/management`);
    expect(await screen.findByRole('heading', { level: 1, name: 'Management' })).toBeTruthy();
    expect(screen.getByText(/There are no active campaigns right now/)).toBeTruthy();
  });

  it('lists the creator’s five sections in the menu', async () => {
    const user = userEvent.setup();
    renderAt(`/creator-invitation/me/home`);
    await user.click(await screen.findByRole('button', { name: 'Open menu' }));
    const menu = await screen.findByRole('dialog', { name: 'Menu' });
    expect(within(menu).getAllByRole('button').map(item => item.textContent).filter(Boolean)).toEqual(['Pitches1, 1 waiting', 'Management', 'Money made', 'Resources', 'Payouts']);
    // The blue count beside Pitches is the pitches still waiting; screen readers hear it as words.
    expect(menu.querySelector('.home-menu__count')?.textContent).toBe('1');
  });

  it('says plainly that nothing is made, and that resources come with an accepted pitch', async () => {
    renderAt(`/creator-invitation/me/home/money`);
    expect(await screen.findByText(/Nothing made yet/)).toBeTruthy();
  });

  it('opens Resources on how to sell a pre-order, with guides for every campaign, before any pitch is accepted', async () => {
    const user = userEvent.setup();
    renderAt(`/creator-invitation/me/home/resources`);
    expect(await screen.findByRole('heading', { level: 2, name: 'How to sell a Proovd campaign to your viewers' })).toBeTruthy();
    // The four beats, each with what to say; then the questions viewers ask, answered as the creator.
    expect(within(screen.getByRole('list', { name: 'Four beats, about thirty seconds' })).getAllByRole('heading', { level: 3 }).map(heading => heading.textContent))
      .toEqual(['Introduce your partner', 'Show what they’re building', 'Say what it costs', 'Make it easy']);
    expect(screen.getByText('wait do i pay now??')).toBeTruthy();
    expect(screen.getAllByText('Creator')).toHaveLength(4);
    // The library: a book for each guide, nothing per campaign, no hooks or scripts to copy and no content ideas.
    const library = screen.getByRole('region', { name: 'The creator library' });
    expect(within(library).getAllByRole('button', { name: /^Open / }).map(button => button.getAttribute('aria-label')))
      .toEqual(['Open Hooks that stop the scroll', 'Open Scripts that sell', 'Open Emails that get opened', 'Open Captions and copy', 'Open Frame it so it sells', 'Open Edit your first cut']);
    // Each guide downloads as a CSV from under it, saying so for a moment; all of them download as one.
    await user.click(within(library).getByRole('button', { name: 'Download Scripts that sell as CSV' }));
    expect(saveFile).toHaveBeenLastCalledWith('proovd-scripts-that-sell.csv', expect.any(Blob));
    expect(within(library).getByRole('button', { name: 'Scripts that sell downloaded' })).toBeTruthy();
    await user.click(within(library).getByRole('button', { name: 'Download all as CSV' }));
    expect(saveFile).toHaveBeenLastCalledWith('proovd-creator-guides.csv', expect.any(Blob));
    expect(within(library).getByRole('button', { name: 'Downloaded' })).toBeTruthy();
    expect(screen.queryByRole('tablist')).toBeNull();
    expect(screen.queryByRole('button', { name: /^Copy/ })).toBeNull();
    expect(screen.queryByText(/Content ideas/)).toBeNull();
  });
});

describe('Money made, by campaign', () => {
  const invite = {
    token: 'reference', sample: true, pitches: 3, campaign: { productName: null, founderName: null }, testCode: true,
    profile: { firstName: 'Maya', handle: '@Mayaspeaks', platform: 'youtube', photo: null },
  } as unknown as Invite;
  it('covers every running campaign by default, and one when it is picked', () => {
    const all = creatorKit(invite, SAMPLE_RUNNING).money;
    expect(all.total).toBe(4662.37);
    expect(all.cut).toBe(1631.83);
    expect(all.dayLine).toBe('Across your 2 campaigns');
    expect(all.shares.map(share => share.label)).toEqual(['You', 'Founders', 'Proovd']);
    expect(all.progress[all.progressShown].note).toBe('Notely is behind, a post from you can change that');

    const one = creatorKit(invite, SAMPLE_RUNNING, 'notely').money;
    expect(one.total).toBe(1749.71);
    expect(one.cut).toBe(612.4);
    expect(one.dayLine).toBe('Day 6 of Notely’s campaign');
    expect(one.shares.map(share => share.label)).toEqual(['You', 'David', 'Proovd']);
    expect(one.progressShown).toBe('under');
    expect(one.tasks[0]!.label).toBe('Post your first Notely video');
    // Payouts is the Creator's whole balance whichever campaign Money made shows.
    expect(creatorKit(invite, SAMPLE_RUNNING, 'notely').payouts.balance).toEqual(creatorKit(invite, SAMPLE_RUNNING).payouts.balance);
  });

  it('falls back to every campaign when the one picked isn’t running', () => {
    expect(pickedCampaigns(SAMPLE_RUNNING, ALL_CAMPAIGNS)).toBe(SAMPLE_RUNNING);
    expect(pickedCampaigns(SAMPLE_RUNNING, 'nothing-picked')).toBe(SAMPLE_RUNNING);
    expect(pickedCampaigns(SAMPLE_RUNNING, 'stackd').map(pitch => pitch.id)).toEqual(['stackd']);
  });
});

describe('a campaign’s own page', () => {
  const matched = () => pitch({ decision: 'accept', founderDecision: 'accept', state: 'matched', link: { url: 'https://proovd.test/c/abc123', active: false } });

  it('shows a real account only what the server knows, with nothing ranked, charted or booked', async () => {
    account = signedIn(matched());
    renderAt('/creator-invitation/me/home/management/assoc-1');
    expect(await screen.findByRole('heading', { level: 1, name: 'Benchkit' })).toBeTruthy();
    // Ada has no picture yet, so hers is her initial (hidden from screen readers) beside her name.
    expect(document.querySelector('.ci-manage__meta')?.textContent).toMatch(/^Starting soon, .?Ada’s campaign$/);
    const rail = screen.getByRole('complementary', { name: 'Your link and partnership' });
    // No leaderboard, and no performance chart before the campaign runs: nothing ranks a real campaign's creators
    // or records their days yet. At its foot, the way to write to the founder (2026-11-29).
    expect(screen.getAllByRole('heading', { level: 2 }).filter(heading => !rail.contains(heading)).map(heading => heading.textContent))
      .toEqual(['Your posts', 'Content calendar', 'Total raised', 'Campaign assets', 'Ask Ada']);
    // Both accepted: posts are handed in here, for Proovd to see and check.
    expect(screen.getByText('Hand in each post as it goes up, so Proovd can see it and check it.')).toBeTruthy();
    expect(screen.getByRole('textbox', { name: 'Link to your post' })).toBeTruthy();
    expect(screen.getByText('Benchkit hasn’t started raising yet. Its money shows up here once it does.')).toBeTruthy();
    // The link is Proovd's own for this partnership; a call is asked of Proovd, not booked here.
    expect(within(rail).getByRole('button', { name: 'Copy your link, https://proovd.test/c/abc123' }).textContent).toBe('proovd.test/c/abc123');
    expect(within(rail).queryByText(/Not counting clicks yet/)).toBeNull();
    expect(within(rail).getByRole('link', { name: 'Ask Proovd for a call' }).getAttribute('href')).toMatch(/^mailto:/);
    expect(within(rail).queryByRole('button', { name: 'Schedule Meeting' })).toBeNull();
  });

  it('hands a post in to the server from the campaign’s page, and shows where Proovd’s check of it stands', async () => {
    const user = userEvent.setup();
    account = signedIn(matched());
    renderAt('/creator-invitation/me/home/management/assoc-1');
    expect(await screen.findByText('Nothing handed in yet. Submit your first post above.')).toBeTruthy();
    await user.type(screen.getByRole('textbox', { name: 'Link to your post' }), 'https://www.tiktok.com/@solderandsawdust/video/7');
    await user.click(await submitReady());
    expect(await screen.findByText(/Your TikTok post is in/)).toBeTruthy();
    expect(requests.filter(request => request.method === 'POST' && request.url.endsWith('/posts')).map(request => [request.url, request.body])).toEqual([
      ['/api/creator/matches/assoc-1/posts', { url: 'https://www.tiktok.com/@solderandsawdust/video/7', channel: 'tiktok' }],
    ]);
    const posts = screen.getByRole('list', { name: 'Posts you’ve handed in' });
    expect(posts.children).toHaveLength(1);
    expect(posts.children[0]!.textContent).toContain('TikTok post');
    expect(posts.children[0]!.textContent).toContain('Awaiting approval');
  });

  it('hands a newsletter in with a picture chosen from its page, framed, and no caption or description (2026-12-01)', async () => {
    // The owner: "when its a newsletter I want it to not have a caption or description instead I want you to scrape
    // for all pics on that wesbite and let the affiliate choose a pic".
    const user = userEvent.setup();
    account = { ...signedIn(matched()), profile: { ...signedIn().profile, platform: 'newsletter_blog_operator' } };
    pagePictures = ['https://letters.example.com/cover.jpg', 'https://letters.example.com/chart.png'];
    renderAt('/creator-invitation/me/home/management/assoc-1');
    await user.type(await screen.findByRole('textbox', { name: 'Link to your post' }), 'https://letters.example.com/issue-12');
    // The page's pictures, read through Proovd; the one it chose to be shown by is picked to begin with.
    expect(await screen.findByText('Choose the picture Ada sees with your post.')).toBeTruthy();
    const choices = screen.getByRole('radiogroup', { name: 'Its picture' });
    const options = within(choices).getAllByRole('radio');
    expect(options.map(option => option.getAttribute('aria-label') ?? option.textContent)).toEqual(['Picture 1 from the page', 'Picture 2 from the page', 'Upload a picture', 'No picture']);
    expect(options[0]!.querySelector('img')?.getAttribute('src')).toBe(`/api/creator/matches/assoc-1/page-picture?url=${encodeURIComponent(pagePictures[0]!)}`);
    expect(options[0]!.getAttribute('aria-checked')).toBe('true');
    // A newsletter has no caption or description: its picture stands for it.
    expect(screen.queryByRole('textbox', { name: 'Caption' })).toBeNull();
    expect(screen.queryByRole('textbox', { name: 'Description' })).toBeNull();

    // Another picked, and framed as Active posts draws it, in its tall strip: the affiliate frames that place alone
    // (2026-12-02, the owner: "make the affiliate see only active posts"), with no Live Posts to switch to.
    await user.click(options[1]!);
    expect(options[1]!.getAttribute('aria-checked')).toBe('true');
    const tile = screen.getByRole('group', { name: 'Frame its picture for Active posts' });
    expect(tile.querySelector('.picture-crop__frame--side img')?.getAttribute('src')).toBe(`/api/creator/matches/assoc-1/page-picture?url=${encodeURIComponent(pagePictures[1]!)}`);
    expect(screen.queryByRole('button', { name: 'Live Posts' })).toBeNull();
    expect(screen.queryByRole('group', { name: 'Where it shows' })).toBeNull();
    fireEvent.change(within(tile).getByRole('slider', { name: 'Zoom' }), { target: { value: '140' } });
    fireEvent.change(within(tile).getByRole('slider', { name: 'Move left or right' }), { target: { value: '70' } });
    // Submit waits under the picture, the card's width, and not in the bar above it (2026-12-02).
    const card = screen.getByRole('region', { name: 'Its picture' });
    expect(within(card).getByRole('button', { name: 'Submit post' }).classList.contains('ci-ccard__send--wide')).toBe(true);
    expect(document.querySelector('.ci-ccard__bar .ci-ccard__send')).toBeNull();
    await user.click(await submitReady(within(card)));
    expect(await screen.findByText(/post is in/)).toBeTruthy();
    expect(requests.filter(request => request.method === 'POST' && request.url.endsWith('/posts')).map(request => request.body)).toEqual([
      { url: 'https://letters.example.com/issue-12', channel: 'newsletter', picture: pagePictures[1], pictureCropTile: { fit: 'cover', x: 70, y: 50, zoom: 140 } },
    ]);
  });

  it('hands a community’s post in with a picture or a video from its page: a picture captioned, a video not (2026-12-02)', async () => {
    // The owner: "for communities make it so they aren't like blogs or newsletters but they make you choose a pic or
    // video on the page and put captions on them or videos no caption".
    const user = userEvent.setup();
    account = { ...signedIn(matched()), profile: { ...signedIn().profile, platform: 'community_owner' } };
    pagePictures = ['https://club.example.com/meetup.jpg'];
    pageVideos = [{ url: 'https://www.youtube.com/watch?v=ijWwIQhJNiA', poster: 'https://i.ytimg.com/vi/ijWwIQhJNiA/hqdefault.jpg', platform: 'youtube' }];
    renderAt('/creator-invitation/me/home/management/assoc-1');
    await user.click(await screen.findByRole('radio', { name: 'Community' }));
    await user.type(screen.getByRole('textbox', { name: 'Link to your post' }), 'https://club.example.com/labs/');
    expect(await screen.findByText('Choose the picture or video Ada sees with your post. A picture gets a caption.')).toBeTruthy();
    const options = within(screen.getByRole('radiogroup', { name: 'Its picture or video' })).getAllByRole('radio');
    // Its pictures, then its videos, then an upload: never "no picture". Not written about as a blog is, and no preview.
    expect(options.map(option => option.getAttribute('aria-label') ?? option.textContent)).toEqual(['Picture 1 from the page', 'Video 1 from the page', 'Upload a picture']);
    expect(screen.queryByRole('textbox', { name: 'Description' })).toBeNull();
    expect(document.querySelector('.submitted-post')).toBeNull();
    // A picture is captioned.
    expect(options[0]!.getAttribute('aria-checked')).toBe('true');
    const card = screen.getByRole('region', { name: 'Its picture' });
    await user.type(within(card).getByRole('textbox', { name: 'Caption' }), 'Demo night at the lab');
    // A video is not, and has nothing to frame.
    await user.click(options[1]!);
    expect(within(card).queryByRole('textbox', { name: 'Caption' })).toBeNull();
    expect(screen.queryByRole('group', { name: /^Frame its picture/ })).toBeNull();
    await user.click(await submitReady(within(card)));
    expect(await screen.findByText(/post is in/)).toBeTruthy();
    expect(requests.filter(request => request.method === 'POST' && request.url.endsWith('/posts')).map(request => request.body)).toEqual([
      { url: 'https://club.example.com/labs/', channel: 'community', picture: pageVideos[0]!.poster, video: pageVideos[0] },
    ]);
  });

  it('hands a newsletter in with the placeholder where its page has no picture to read and none is uploaded', async () => {
    const user = userEvent.setup();
    account = { ...signedIn(matched()), profile: { ...signedIn().profile, platform: 'newsletter_blog_operator' } };
    renderAt('/creator-invitation/me/home/management/assoc-1');
    await user.type(await screen.findByRole('textbox', { name: 'Link to your post' }), 'https://letters.example.com/issue-13');
    // Nothing to read: it says so, offers an upload, and starts on no picture, with nothing to frame.
    expect(await screen.findByText('We couldn’t find a picture on that page. Upload one, or it shows with our placeholder.')).toBeTruthy();
    await waitFor(() => expect(screen.getByRole('radio', { name: 'No picture' }).getAttribute('aria-checked')).toBe('true'));
    expect(screen.getByRole('radio', { name: /Upload a picture/ })).toBeTruthy();
    expect(screen.queryByRole('group', { name: /^Frame its picture/ })).toBeNull();
    await user.click(await submitReady());
    expect(await screen.findByText(/post is in/)).toBeTruthy();
    expect(requests.filter(request => request.method === 'POST' && request.url.endsWith('/posts')).map(request => request.body)).toEqual([
      { url: 'https://letters.example.com/issue-13', channel: 'newsletter', picture: null },
    ]);
  });

  // 2026-11-20: Admin can remove a post it had accepted. It does not vanish from their list: it says where it stands.
  it('keeps a post Proovd removed in their list, and says it was removed', async () => {
    account = signedIn({
      ...matched(),
      posts: [
        { id: 's-2', url: 'https://www.tiktok.com/@solderandsawdust/video/9', channel: 'tiktok', submittedAt: '2026-11-17T12:00:00.000Z', status: 'removed' },
        { id: 's-1', url: 'https://www.youtube.com/watch?v=bench-1', channel: 'youtube', submittedAt: '2026-11-16T12:00:00.000Z', status: 'passed' },
      ],
    });
    renderAt('/creator-invitation/me/home/management/assoc-1');
    const posts = await screen.findByRole('list', { name: 'Posts you’ve handed in' });
    expect(posts.children).toHaveLength(2);
    expect(posts.children[0]!.textContent).toContain('TikTok post');
    expect(posts.children[0]!.textContent).toContain('Removed by Proovd');
    expect(posts.children[1]!.textContent).toContain('YouTube post');
    expect(posts.children[1]!.textContent).toContain('Approved & live');
    // It still opens where it went up.
    expect(within(posts.children[0] as HTMLElement).getByRole('link', { name: /TikTok post/ }).getAttribute('href')).toBe('https://www.tiktok.com/@solderandsawdust/video/9');
  });

  it('says where each post stands above it, and what Proovd asked to change (2026-12-02)', async () => {
    // The owner: "make the pills not be ontop of something and make the status' awaiting approval, approved & live,
    // and change requested: [The change]".
    account = signedIn({
      ...matched(),
      posts: [
        { id: 's-3', url: 'https://letters.example.com/issue-3', channel: 'newsletter', submittedAt: '2026-11-18T12:00:00.000Z', status: 'correction_needed', correction: 'Add the #ad disclosure in the first line.' },
        { id: 's-2', url: 'https://letters.example.com/issue-2', channel: 'newsletter', submittedAt: '2026-11-17T12:00:00.000Z', status: 'submitted' },
        { id: 's-1', url: 'https://letters.example.com/issue-1', channel: 'newsletter', submittedAt: '2026-11-16T12:00:00.000Z', status: 'passed' },
      ],
    });
    renderAt('/creator-invitation/me/home/management/assoc-1');
    const posts = await screen.findByRole('list', { name: 'Posts you’ve handed in' });
    const status = (item: Element) => item.querySelector('.ci-manage__post-status');
    expect(Array.from(posts.children, item => status(item)?.textContent)).toEqual([
      'Change requested: Add the #ad disclosure in the first line.',
      'Awaiting approval',
      'Approved & live',
    ]);
    // Each in a row of its own before the post, not laid over it.
    for (const item of Array.from(posts.children)) {
      expect(status(item)?.nextElementSibling?.classList.contains('ci-manage__post-thumb')).toBe(true);
      expect(item.querySelector('.ci-manage__post-thumb .ci-manage__post-status')).toBeNull();
    }
    expect(status(posts.children[0]!)?.classList.contains('is-change')).toBe(true);
  });

  it('says why a post was not handed in, and keeps the link to try again', async () => {
    const user = userEvent.setup();
    account = signedIn(matched());
    renderAt('/creator-invitation/me/home/management/assoc-1');
    await user.type(await screen.findByRole('textbox', { name: 'Link to your post' }), 'https://www.tiktok.com/@solderandsawdust/video/8');
    refusal = { status: 422, body: { error: 'not_matched', title: 'Your post was not handed in', whatHappened: 'Posts are handed in once you and the founder have both accepted.', next: 'Nothing was handed in.' } };
    await user.click(await submitReady());
    expect((await screen.findByRole('alert')).textContent).toBe('Posts are handed in once you and the founder have both accepted. Nothing was handed in.');
    expect((screen.getByRole('textbox', { name: 'Link to your post' }) as HTMLInputElement).value).toBe('https://www.tiktok.com/@solderandsawdust/video/8');
  });

  it('hands posts in from the Management card once both sides accept, and not before', async () => {
    const user = userEvent.setup();
    account = signedIn(pitch({ decision: 'accept', founderDecision: null, state: 'waiting' }));
    const first = renderAt('/creator-invitation/me/home/management');
    expect(await screen.findByRole('heading', { level: 2, name: 'Benchkit' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Submit a post/ })).toBeNull();
    first.dispose();
    cleanup();

    account = signedIn(matched());
    renderAt('/creator-invitation/me/home/management');
    await user.click(await screen.findByRole('button', { name: 'Submit a post for Benchkit' }));
    await user.type(await screen.findByRole('textbox', { name: 'Link to your post' }), 'https://www.instagram.com/reel/xyz/');
    await user.click(await submitReady());
    expect(await screen.findByText(/Your Instagram post is in/)).toBeTruthy();
    expect(document.querySelector('.ci-ccard__live')?.textContent).toBe('Starting soon · 1 post');
  });

  it('shows the picture Proovd has for them on their homepage', async () => {
    const photo = 'data:image/webp;base64,UklGRhIAAABXRUJQVlA4IAYAAAAwAQCdASoBAAEAAkA0JaQAA3AA/vuUAAA=';
    account = { ...signedIn(matched()), profile: { ...signedIn().profile, photo } };
    renderAt('/creator-invitation/me/home/management');
    expect(await screen.findByRole('heading', { level: 2, name: 'Benchkit' })).toBeTruthy();
    expect(Array.from(document.querySelectorAll('.home__pins img'), image => image.getAttribute('src'))).toContain(photo);
  });

  it('ends a partnership on the server, and Management says so', async () => {
    const user = userEvent.setup();
    account = signedIn(matched());
    const router = renderAt('/creator-invitation/me/home/management/assoc-1');
    await user.click(await screen.findByRole('button', { name: 'End partnership' }));
    await user.click(screen.getByRole('button', { name: 'End partnership' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/creator-invitation/me/home/management'));
    expect(requests.filter(request => request.method === 'POST').map(request => request.url)).toEqual(['/api/creator/matches/assoc-1/end']);
    expect(await screen.findByText('Your partnership with Benchkit has ended.')).toBeTruthy();
    expect(screen.queryByRole('heading', { level: 2, name: 'Benchkit' })).toBeNull();
  });

  it('keeps the partnership, and says so, when ending it is refused', async () => {
    const user = userEvent.setup();
    account = signedIn(matched());
    refusal = { status: 422, body: { error: 'not_found', title: 'The partnership was not ended', whatHappened: 'That pitch is not one of yours.' } };
    const router = renderAt('/creator-invitation/me/home/management/assoc-1');
    await user.click(await screen.findByRole('button', { name: 'End partnership' }));
    await user.click(screen.getByRole('button', { name: 'End partnership' }));
    expect((await screen.findByRole('alert')).textContent).toBe('The partnership wasn’t ended. Nothing changed; try again.');
    expect(router.state.location.pathname).toBe('/creator-invitation/me/home/management/assoc-1');
  });
});

describe('an account and its invitation link', () => {
  it('sends an invitation with no account yet to the password step from the screens that come after it', async () => {
    const router = renderAt(`/creator-invitation/${TOKEN}/home`);
    await waitFor(() => expect(router.state.location.pathname).toBe(`/creator-invitation/${TOKEN}/password`));
    expect(await screen.findByLabelText('New Password')).toBeTruthy();
  });

  it('carries a used invitation on as the account that is signed in', async () => {
    account = signedIn(pitch());
    const router = renderAt('/creator-invitation/a-used-invitation/home/pitches');
    await waitFor(() => expect(router.state.location.pathname).toBe('/creator-invitation/me/home/pitches'));
    expect(await screen.findByRole('heading', { level: 2, name: 'Benchkit' })).toBeTruthy();
  });

  it('sends an account that opens a screen from before it to its homepage', async () => {
    account = signedIn(pitch());
    const router = renderAt('/creator-invitation/me/you');
    await waitFor(() => expect(router.state.location.pathname).toBe('/creator-invitation/me/home'));
  });

  it('sends a signed-out visitor to sign in, and back to where they were going', async () => {
    const router = renderAt('/creator-invitation/me/home/management');
    await waitFor(() => expect(router.state.location.pathname).toBe('/signin'));
    expect(router.state.location.search).toBe('?next=%2Fcreator-invitation%2Fme%2Fhome%2Fmanagement');
  });

  it('says a refusal in the server’s words rather than looping through sign-in', async () => {
    account = signedIn(pitch());
    accountRefusal = { status: 403, body: { error: 'access_suspended', title: 'Your access is paused', whatHappened: 'Proovd is reviewing this account.', next: 'Contact support and a person will check.' } };
    const router = renderAt('/creator-invitation/me/home');
    expect(await screen.findByRole('heading', { name: 'Your access is paused' })).toBeTruthy();
    expect(screen.getByText('Proovd is reviewing this account. Contact support and a person will check.')).toBeTruthy();
    expect(router.state.location.pathname).toBe('/creator-invitation/me/home');
  });

  it('keeps an account’s pitches between its own screens, and never shows them to another account', async () => {
    account = signedIn(pitch());
    renderAt('/creator-invitation/me/home/pitches');
    expect(await screen.findByRole('heading', { level: 2, name: 'Benchkit' })).toBeTruthy();
    cleanup();

    // The same account opens another screen: what was kept shows at once, while it is read again.
    let release!: () => void;
    hold = new Promise<void>(resolve => { release = resolve; });
    renderAt('/creator-invitation/me/home/pitches');
    expect(await screen.findByRole('heading', { level: 2, name: 'Benchkit' })).toBeTruthy();
    release();
    await waitFor(() => expect(requests.filter(request => request.url === '/api/creator/matches')).toHaveLength(2));
    cleanup();

    // Somebody else signs in on this browser; every sign-in and sign-out says so.
    invalidateSession();
    account = signedIn(pitch({ id: 'assoc-9', product: 'Lampkit', founder: 'Noor' }));
    hold = new Promise<void>(resolve => { release = resolve; });
    renderAt('/creator-invitation/me/home/pitches');
    await waitFor(() => expect(requests.filter(request => request.url === '/api/creator/matches')).toHaveLength(3));
    // Until their own pitches arrive, nothing of the first account's is on screen.
    expect(screen.queryByText('Benchkit')).toBeNull();
    release();
    expect(await screen.findByRole('heading', { level: 2, name: 'Lampkit' })).toBeTruthy();
    expect(screen.queryByText('Benchkit')).toBeNull();
  });

  it('skips the match screen when every pitch is answered', async () => {
    account = signedIn(pitch({ decision: 'accept' }));
    const router = renderAt('/creator-invitation/me/match');
    await waitFor(() => expect(router.state.location.pathname).toBe('/creator-invitation/me/home'));
  });

  it('opens Payouts on the account’s own Stripe setup, and never says it is set up when it isn’t', async () => {
    const user = userEvent.setup();
    account = signedIn(pitch());
    renderAt('/creator-invitation/me/home/payouts');
    // The Founder's own setup card, its button opening the account's Stripe.
    const card = await screen.findByRole('dialog', { name: 'Setup payouts' });
    const setUp = within(card).getByRole('button', { name: 'Setup with Stripe' });
    // It waits on Stripe's answer before it can be pressed.
    await waitFor(() => expect(setUp).toBeEnabled());
    await user.click(setUp);
    expect((await screen.findByRole('alert')).textContent).toBe('Payout setup is not switched on in this environment. Contact Proovd and a person will help.');
    expect(requests.some(request => request.method === 'POST' && request.url === '/api/creator/payouts/link')).toBe(true);
    expect(screen.queryByText(/all set/i)).toBeNull();
  });

  it('sends each Money made task where it is done, never to the invitation (2026-11-29)', () => {
    const real = {
      token: 'me', sample: false, pitches: 0, campaign: { productName: null, founderName: null }, testCode: false, account: { pitches: [] },
      profile: { firstName: 'Wren', handle: '@solderandsawdust', platform: 'youtube', photo: null },
    } as unknown as Invite;
    const running = { ...SAMPLE_RUNNING[0]!, socials: {} };
    const page = `/creator-invitation/me/home/management/${running.id}`;
    // One campaign: the part of its own page the task is about, and the answers for the comments in Resources.
    const one = creatorKit(real, [running], running.id).money;
    expect([...one.tasks, ...one.moreTasks].map(task => task.path?.(''))).toEqual([
      `${page}#assets`, `${page}#link`, `${page}#hooks`, `${page}#assets`, '/creator-invitation/me/home/resources#asks', `${page}#link`,
    ]);
    // All of them: Management, where each campaign's card has its link and its page.
    expect(creatorKit(real, SAMPLE_RUNNING).money.tasks.map(task => task.path?.(''))).toEqual(Array(3).fill('/creator-invitation/me/home/management'));
    // A product's community is the founder's own, opened where it is.
    const community = creatorKit(real, [{ ...running, socials: { discord: 'https://discord.gg/abc' } }], running.id).money.moreTasks[2]!;
    expect([community.path?.(''), community.external]).toEqual(['https://discord.gg/abc', true]);
  });

  it('shows no balance, payout or setup nobody made on a real account', () => {
    const real = {
      token: 'me', sample: false, pitches: 0, campaign: { productName: null, founderName: null }, testCode: false, account: { pitches: [] },
      profile: { firstName: 'Wren', handle: '@solderandsawdust', platform: 'youtube', photo: null },
    } as unknown as Invite;
    const running = { ...SAMPLE_RUNNING[0]!, match: { decision: 'accept', founderDecision: 'accept', state: 'matched', link: null, posts: [] } } satisfies Pitch;
    const kit = creatorKit(real, [running]).payouts;
    expect(kit.withdrawals).toEqual([]);
    expect(kit.alreadySetUp).toBe(false);
    expect(kit.balance.available).toBe(0);
    // The same campaign on the sample has the sample's stand-in payouts.
    const sample = { ...real, sample: true, account: null } as unknown as Invite;
    expect(creatorKit(sample, [running]).payouts.withdrawals.length).toBeGreaterThan(0);
  });
});

describe('a campaign’s figures', () => {
  const sample = {
    token: 'reference', sample: true, pitches: 3, campaign: { productName: null, founderName: null }, testCode: true,
    profile: { firstName: 'Maya', handle: '@Mayaspeaks', platform: 'youtube', photo: null },
  } as unknown as Invite;
  const clipzy = SAMPLE_PITCHES[0]!;

  it('puts the Creator on each leaderboard at their place, everyone above selling more and everyone below less', () => {
    for (const pitch of [clipzy, ...SAMPLE_RUNNING]) {
      const board = campaignBoard(sample, pitch)!;
      const at = board.findIndex(creator => creator.id === YOU);
      expect(at + 1).toBe(pitch.running!.rank);
      expect(board[at]!.sold).toBe(pitch.running!.orders);
      expect(board.slice(0, at).every(creator => creator.sold > board[at]!.sold)).toBe(true);
      expect(board.slice(at + 1).every(creator => creator.sold < board[at]!.sold)).toBe(true);
      expect(board.map(creator => creator.sold)).toEqual([...board.map(creator => creator.sold)].sort((a, b) => b - a));
    }
    expect(standingLine(campaignBoard(sample, clipzy), clipzy)).toMatch(/^You’re 5th of 9 creators\. 3 more sales and you pass @/);
    // Stackd's stand-in founder wears @bubblebudget's picture, so they aren't on its board.
    expect(campaignBoard(sample, SAMPLE_RUNNING[0]!)!.some(creator => creator.id === 'bubble')).toBe(false);
    expect(campaignBoard(sample, { ...clipzy, running: { ...clipzy.running!, rank: null } })).toBeNull();
  });

  it('raises what its creators sold, and nothing before it starts', () => {
    const raised = campaignRaised(clipzy, campaignBoard(sample, clipzy));
    expect(raised.week.total).toBe(10391);
    expect(raised.week.values.at(-1)).toBe(raised.week.total);
    expect(raised.week.step).toBe(2000);
    const none = campaignRaised({ ...clipzy, running: undefined }, null);
    expect([none.week.total, none.today.total, none['3day'].total]).toEqual([0, 0, 0]);
  });

  it('charts the Creator’s own sales and clicks, the share of each campaign’s days the range covers', () => {
    // Notely is on day 6, so the week is all of it; Stackd's week is 7 of its 13 days.
    expect(creatorSeriesFor(SAMPLE_RUNNING, 'notely')('sales', 'week').total).toBe(27);
    expect(creatorSeriesFor(SAMPLE_RUNNING, 'notely')('clicks', 'week').total).toBe(615);
    expect(creatorSeriesFor(SAMPLE_RUNNING, 'stackd')('sales', 'week').total).toBe(31);
    expect(creatorSeriesFor(SAMPLE_RUNNING, ALL_CAMPAIGNS)('sales', 'week').total).toBe(58);
  });

  it('writes a script for each length from the pitch, and zips the campaign’s files', () => {
    const scripts = scriptsFor(clipzy);
    expect(scripts.map(script => script.seconds)).toEqual([15, 30, 90]);
    expect(scripts[0]!.beats.map(beat => beat.at)).toEqual(['0–3s', '3–11s', '11–15s']);
    expect(scripts[0]!.beats[0]!.line).toBe('Hook: “I turned a 3-hour stream into 12 TikToks without opening an editor.”');
    // The hooks download: the founder's, numbered, or lines made from the pitch when there are none.
    expect(hooksText(clipzy, 'https://proovd.co/clipzy/mayaspeaks')).toContain('1. “I turned a 3-hour stream into 12 TikToks without opening an editor.”');
    expect(hooksFor({ ...clipzy, id: 'nothing-written', problem: null })).toEqual([clipzy.tagline, 'You need to see Clipzy.']);
    // Only what the sample pitch has: no interview photo, product shots or logo (Founder uploads, 2026-11-30).
    expect(assetFiles(sample, clipzy).map(file => file.name)).toEqual([
      'founder-interview/recording.mp3', 'founder-interview/transcript.txt',
      'brand/colours.txt',
      'scripts/15s-script.txt', 'scripts/30s-script.txt', 'scripts/90s-script.txt',
    ]);

    expect(crc32(new TextEncoder().encode('hello'))).toBe(0x3610a686);
    const bytes = zipBytes([{ name: 'a.txt', data: new TextEncoder().encode('hi') }, { name: 'b/c.txt', data: new Uint8Array(0) }]);
    const view = new DataView(bytes.buffer);
    const end = bytes.length - 22;
    expect(view.getUint32(0, true)).toBe(0x04034b50);
    expect(view.getUint32(end, true)).toBe(0x06054b50);
    expect(view.getUint16(end + 10, true)).toBe(2);
    // The directory sits right before the end record, where the record says.
    expect(view.getUint32(end + 16, true) + view.getUint32(end + 12, true)).toBe(end);
  });
});

describe('the content calendar', () => {
  const stackd = SAMPLE_RUNNING.find(pitch => pitch.id === 'stackd')!;

  it('draws a campaign’s run from how far in it is, in whole weeks Monday to Sunday', () => {
    // Stackd is on day 13 of 30.
    expect(campaignWindow(stackd, '2026-11-11')).toEqual({ start: '2026-10-30', close: '2026-11-28' });
    expect(campaignWindow({ ...stackd, running: undefined }, '2026-11-11')).toBeNull();
    // From this week to the close: Wednesday 11 to Saturday 28 November, as whole weeks.
    const days = weeksCovering('2026-11-11', '2026-11-28');
    expect([days[0], days.at(-1), days.length]).toEqual(['2026-11-09', '2026-11-29', 21]);
  });

  it('plans a post every three days, one two days before the close and one on the day, all on the Creator’s platform', () => {
    const plan = suggestedPlan(stackd, '2026-11-11', '2026-11-11', 'youtube');
    expect(plan.map(post => post.day)).toEqual(['2026-11-11', '2026-11-14', '2026-11-17', '2026-11-20', '2026-11-23', '2026-11-26', '2026-11-28']);
    expect(plan.every(post => post.time === '18:00' && post.platform === 'youtube' && !post.title)).toBe(true);
    // A second campaign starts a day later.
    expect(suggestedPlan(stackd, '2026-11-11', '2026-11-11', 'youtube', 1)[0]!.day).toBe('2026-11-12');
    // Planning again leaves the days a campaign already has a post on alone.
    const mine = { ...plan[0]!, id: 'mine', time: '09:00' };
    expect(withPlan([mine], plan).filter(post => post.day === '2026-11-11')).toEqual([mine]);
    expect(withPlan(plan.slice(0, 2), plan)).toHaveLength(plan.length);
  });
});

describe('the creator library as a spreadsheet', () => {
  it('puts every guide in one CSV: a row a line, under its heading, blanks in brackets, the email whole', () => {
    const csv = guidesCsv(CREATOR_GUIDES);
    const rows = csv.split('\r\n');
    expect(rows[0]).toBe('Guide,Section,Name,Text');
    expect(csv.endsWith('\r\n')).toBe(true);
    expect(rows).toContain('Hooks that stop the scroll,Three rules,Say it and show it,The first line and the first shot land together.');
    expect(rows).toContain('Hooks that stop the scroll,Five that work,The confession,“I didn’t think I needed [this] until [that happened].”');
    // Before the first heading is the overview; words with a comma are quoted.
    expect(rows).toContain('Hooks that stop the scroll,Overview,,"You get about three seconds before a thumb moves on. Spend them on your viewer: their problem, in their words."');
    expect(rows).toContain('Hooks that stop the scroll,Five that work,Tip,"Try two. Post the same video with different first lines, and keep the one people watch past three seconds."');
    // The email is one cell, its paragraphs on lines of their own.
    expect(csv).toContain('Emails that get opened,A note that works,Email,"Subject: Found something for you\n\nHi [first name],\n\nI’m partnered with [the founder] on [the product], and I wanted you to see it early.');
    // Every guide, in the shelf's order.
    expect([...new Set(rows.slice(1, -1).map(row => row.split(',')[0]))]).toEqual(CREATOR_GUIDES.map(guide => guide.title));
    expect(guideRows(CREATOR_GUIDES[4]!).map(row => row[1])).toEqual([...Array<string>(5).fill('Overview'), ...Array<string>(6).fill('Before you post')]);
    // A quote in the words is doubled.
    expect(guidesCsv([{ ...CREATOR_GUIDES[0]!, title: 'Say "hi", then go', left: [{ kind: 'text', text: 'x' }], right: [] }]))
      .toBe('Guide,Section,Name,Text\r\n"Say ""hi"", then go",Overview,,x\r\n');
  });
});

describe('how the pitches sit', () => {
  it('fills every row: three across, a short last row shared, one pitch alone in the middle', () => {
    const spans = (count: number) => Array.from({ length: count }, (_, index) => pitchSpan(index, count));
    expect(spans(1)).toEqual(['is-alone']);
    expect(spans(2)).toEqual(['is-wide', 'is-wide']);
    expect(spans(3)).toEqual(['', '', '']);
    expect(spans(4)).toEqual(['is-wide', 'is-wide', 'is-wide', 'is-wide']);
    expect(spans(5)).toEqual(['', '', '', 'is-wide', 'is-wide']);
    expect(spans(7)).toEqual(['', '', '', 'is-wide', 'is-wide', 'is-wide', 'is-wide']);
  });
});

describe('audience figures', () => {
  it('reads the figure out of what is stored, compacting plain counts', () => {
    expect(audienceFigure('184K followers')).toBe('184K');
    expect(audienceFigure('48000')).toBe('48K');
    expect(audienceFigure('2,400')).toBe('2.4K');
    expect(audienceFigure('1250000')).toBe('1.3M');
    expect(audienceFigure('950')).toBe('950');
    expect(audienceFigure(null)).toBe('');
  });

  it('names an affiliate by where they post, X included, and by the kind an older record names (2026-12-02)', () => {
    // The owner, of an X affiliate on file as plain "Creator": "this should say X creator".
    expect(platformLabel('x')).toBe('X creator');
    expect(audienceWord('x')).toBe('Followers');
    expect(platformLabel('course_instructor')).toBe('Course creator');
    expect(audienceWord('newsletter_blog_operator')).toBe('Readers');
    expect(platformLabel(null)).toBe('Creator');
  });
});
