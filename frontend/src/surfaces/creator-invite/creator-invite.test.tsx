/**
 * The Creator invitation flow, rebuilt 2026-11-10: the sky intro, the profile
 * on file, the email, code and password copies of the founder invite's, and
 * the match, and the founder pitches. The real route table in a memory router, with `fetch` stubbed at
 * the network boundary.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { appRoutes } from '../../routes.js';
import type { CreatorInvitationState } from '../creator/api.js';
import { YOU, assetFiles, campaignBoard, campaignRaised, hooksFor, hooksText, scriptsFor, standingLine } from './campaign-manage-data.js';
import { ALL_CAMPAIGNS, creatorKit, creatorSeriesFor, pickedCampaigns } from './creator-home-data.js';
import { audienceFigure, takeHeldPassword, type Invite } from './invite.js';
import { pitchSpan } from './PitchCard.js';
import { SAMPLE_PITCHES, SAMPLE_RUNNING, aboutFor, platformOfLink, progressAt, stagesOf, takeHeldDecisions, takeHeldPosts } from './pitches.js';
import { CREATOR_GUIDES, guideRows, guidesCsv } from './creator-guides.js';
import { campaignWindow, suggestedPlan, weeksCovering, withPlan } from './content-calendar.js';
import { crc32, saveFile, zipBytes } from './zip.js';

// A download is a file the browser saves: here, what was asked to be saved.
vi.mock('./zip.js', async importOriginal => ({ ...(await importOriginal<typeof import('./zip.js')>()), saveFile: vi.fn() }));

const TOKEN = 'invite-token-value';
const field = (value: string | null) => ({ value, supplier: value ? 'proovd' as const : null, prefilled: value, editedAt: null });

function invitation(fields: Record<string, string | null> = {}): CreatorInvitationState {
  return {
    landing: { recipientName: 'Wren Castillo', publicHandle: '@solderandsawdust', founderName: 'Ada', productName: 'Benchkit', whyRecruited: null, reviewedPresence: null, senderName: 'Proovd Team', reference: 'PVD-1' },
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
let requests: Array<{ url: string; method: string; body: unknown }> = [];
const respond = (status: number, body: unknown) => ({ ok: status >= 200 && status < 300, status, json: async () => body }) as Response;

beforeEach(() => {
  state = invitation();
  requests = [];
  vi.stubGlobal('fetch', async (input: string, init?: RequestInit) => {
    const url = String(input);
    const method = init?.method ?? 'GET';
    const body = init?.body ? JSON.parse(String(init.body)) as Record<string, string | null> : null;
    requests.push({ url, method, body });
    if (!url.startsWith(`/api/affiliate-invitation/${TOKEN}`)) return respond(404, { error: 'not_found' });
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
afterEach(() => { vi.unstubAllGlobals(); takeHeldPassword(); takeHeldDecisions(); takeHeldPosts(); });

const renderAt = (path: string) => {
  const router = createMemoryRouter(appRoutes, { initialEntries: [path] });
  render(<RouterProvider router={router} />);
  return router;
};

describe('the creator invitation flow', () => {
  it('greets the creator by first name, then says what comes first, then shows their profile', async () => {
    const user = userEvent.setup();
    renderAt(`/creator-invitation/${TOKEN}`);
    expect(await screen.findByRole('heading', { name: 'But first we need to setup' })).toBeTruthy();
    expect(screen.getByRole('heading', { level: 1 }).textContent).toContain('Wren, we’re excited to have you on as a creator...');
    await user.click(screen.getByRole('button', { name: 'Skip to the next part' }));
    await user.click(screen.getByRole('button', { name: 'Skip to the next part' }));
    expect(await screen.findByRole('heading', { name: 'This is how we have you on file' })).toBeTruthy();
  });

  it('shows how we have them on file, with the audience in the platform’s own word', async () => {
    renderAt(`/creator-invitation/${TOKEN}/you`);
    await screen.findByRole('heading', { name: 'This is how we have you on file' });
    expect(screen.getByText('@solderandsawdust')).toBeTruthy();
    expect(screen.getByText('Youtuber')).toBeTruthy();
    expect(screen.getByText('48K Subscribers')).toBeTruthy();
    expect(screen.getByText('Weekly bench-build videos.')).toBeTruthy();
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

  it('holds the password for the walk, then shows the founder pitches waiting', async () => {
    const user = userEvent.setup();
    renderAt(`/creator-invitation/${TOKEN}/password`);
    const password = await screen.findByLabelText('New Password');
    expect(screen.queryByRole('button', { name: 'Continue' })).toBeNull();
    await user.type(password, 'Bench-builds-2026');
    await user.type(screen.getByLabelText('One more time'), 'Bench-builds-2026');
    await user.click(screen.getByRole('button', { name: 'Continue' }));
    expect(await screen.findByRole('heading', { name: '1 Founder pitch waiting...' })).toBeTruthy();
    expect(screen.getByText('This pitch aligns with your style of content and audience')).toBeTruthy();
    expect(takeHeldPassword()).toBe('Bench-builds-2026');
    // Nothing about the password went over the network.
    expect(requests.every(request => !JSON.stringify(request.body ?? '').includes('Bench-builds-2026'))).toBe(true);
  });

  it('gives a link that does not open the one unavailable page', async () => {
    renderAt('/creator-invitation/not-a-real-token/you');
    await waitFor(() => expect(document.body.textContent).toContain('the link seems to have broken'));
  });
});

describe('the founder pitches', () => {
  it('walks a real invitation’s one pitch from the founder’s name to the application', async () => {
    const user = userEvent.setup();
    renderAt(`/creator-invitation/${TOKEN}/pitch/1`);
    expect(await screen.findByRole('heading', { name: 'Benchkit by Ada' })).toBeTruthy();
    expect(screen.getByText('1/1 Pitches')).toBeTruthy();
    // Before an account exists the invitation carries no problem or solution, so those beats are left out;
    // every affiliate's cut is the same 35%, so that one is always there.
    await user.click(screen.getByRole('button', { name: 'Show the next part of Benchkit’s pitch' }));
    expect(await screen.findByRole('heading', { name: 'Your piece of the cake...' })).toBeTruthy();
    expect(screen.getByText('35%')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Show the next part of Benchkit’s pitch' }));
    expect(await screen.findByRole('heading', { name: 'Quick heads up' })).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Open the founder’s application' }));
    expect(await screen.findByRole('heading', { name: 'Meet your potential partner...' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Earn 35% Per Sale' })).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'The problem' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Schedule Meeting' })).toBeNull();
  });

  it('takes an accepted pitch to Management, where a post can be handed in, all held for the walk', async () => {
    const user = userEvent.setup();
    const router = renderAt(`/creator-invitation/${TOKEN}/pitch/1/application`);
    await user.click(await screen.findByRole('button', { name: 'Accept Benchkit’s pitch' }));
    await waitFor(() => expect(router.state.location.pathname).toBe(`/creator-invitation/${TOKEN}/home/management`));
    expect(await screen.findByRole('heading', { level: 2, name: 'Benchkit' })).toBeTruthy();
    expect(screen.getByText('Starting soon')).toBeTruthy();
    // Too early to be on its creator leaderboard: the place is a dash, and said so for screen readers.
    expect(screen.getByText('–st on the creator leaderboard')).toBeTruthy();
    expect(screen.getByText('Not on Benchkit’s creator leaderboard yet')).toBeTruthy();
    expect(screen.getByText('proovd.co/benchkit/solderandsawdust')).toBeTruthy();
    expect(screen.getAllByRole('definition').map(figure => figure.textContent)).toEqual(['0', '0', '$0']);

    // A post: a link that isn't one is turned back; a TikTok link picks TikTok and goes in.
    await user.click(screen.getByRole('button', { name: 'Submit a post for Benchkit' }));
    const link = screen.getByRole('textbox', { name: 'Link to your post' });
    await user.type(link, 'my video');
    await user.click(screen.getByRole('button', { name: 'Submit post' }));
    expect(screen.getByRole('alert').textContent).toContain('Paste the whole link to your post');
    await user.clear(link);
    await user.type(link, 'https://www.tiktok.com/@solderandsawdust/video/1');
    expect((screen.getByRole('radio', { name: 'TikTok' }) as HTMLInputElement).checked).toBe(true);
    await user.click(screen.getByRole('button', { name: 'Submit post' }));
    expect(screen.getByRole('status').textContent).toContain('Your TikTok post is in.');
    expect(screen.getByText(/1 post/)).toBeTruthy();

    expect(requests.every(request => request.method === 'GET')).toBe(true);
    expect(takeHeldDecisions()).toEqual({ invitation: 'accept' });
    expect(takeHeldPosts().invitation?.map(post => [post.platform, post.url])).toEqual([['tiktok', 'https://www.tiktok.com/@solderandsawdust/video/1']]);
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
    const router = renderAt(`/creator-invitation/${TOKEN}/pitch/1`);
    const back = await screen.findByRole('button', { name: 'Back to your pitches' });
    expect(screen.queryByRole('img', { name: 'Proovd' })).toBeNull();
    // Enter on the back button goes back; it doesn't move the pitch on.
    back.focus();
    await user.keyboard('{Enter}');
    await waitFor(() => expect(router.state.location.pathname).toBe(`/creator-invitation/${TOKEN}/home/pitches`));
  });

  it('gives a full pitch every beat, with the bar at the design’s stops', () => {
    const clipzy = SAMPLE_PITCHES[0]!;
    const stages = stagesOf(clipzy);
    expect(stages).toEqual(['intro', 'problem', 'solution', 'cake', 'headstart', 'headsup']);
    expect(stages.map((_, at) => progressAt(stages, at))).toEqual([0.02, 0.25, 0.425, 0.595, 0.89, 1]);
    expect(stagesOf({ ...clipzy, problem: null, commission: null })).toEqual(['intro', 'solution', 'headstart', 'headsup']);
  });
});

describe('the creator’s homepage', () => {
  it('opens on the pitches waiting, each one opening its click-through', async () => {
    const user = userEvent.setup();
    const router = renderAt(`/creator-invitation/${TOKEN}/home`);
    expect(await screen.findByRole('heading', { level: 1, name: 'Pitches' })).toBeTruthy();
    expect(screen.queryByRole('tab')).toBeNull();
    expect(screen.getByRole('heading', { level: 2, name: 'Benchkit' })).toBeTruthy();
    expect(screen.getByText('Ada')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'View Benchkit’s pitch' }));
    await waitFor(() => expect(router.state.location.pathname).toBe(`/creator-invitation/${TOKEN}/pitch/1`));
  });

  it('has stand-in pitches with everything, with only product visuals, and with only the problem, solution and colours', () => {
    const byId = (id: string) => SAMPLE_PITCHES.find(pitch => pitch.id === id)!;
    const everything = byId('reelup');
    const visuals = byId('hypecut');
    const words = byId('loopcap');
    expect(stagesOf(everything)).toEqual(['intro', 'problem', 'solution', 'cake', 'headstart', 'headsup']);
    expect([everything.interview, everything.logo, everything.story, everything.competition].every(Boolean)).toBe(true);
    expect(everything.solution).toContain('Reelup');
    expect(stagesOf(visuals)).toEqual(['intro', 'cake', 'headstart', 'headsup']);
    expect([visuals.problem, visuals.solution, visuals.interview, visuals.logo]).toEqual([null, null, null, null]);
    expect(visuals.colors).toEqual([]);
    expect(stagesOf(words)).toEqual(['intro', 'problem', 'solution', 'cake', 'headsup']);
    expect([words.shots.length, words.interview, words.logo]).toEqual([0, null, null]);
    // Each card says what the startup does: its one-liner, else the first sentence of its solution, cut short when long.
    expect(aboutFor(visuals)).toBe(visuals.tagline);
    expect(aboutFor(words)).toBe('Loopcap turns Twitch clips into captioned vertical videos.');
    expect(SAMPLE_PITCHES.every(pitch => pitch.founderPhoto)).toBe(true);
  });

  it('says on Management that nothing is running yet, and to look at the pitches', async () => {
    renderAt(`/creator-invitation/${TOKEN}/home/management`);
    expect(await screen.findByRole('heading', { level: 1, name: 'Management' })).toBeTruthy();
    expect(screen.getByText(/There are no active campaigns right now/)).toBeTruthy();
  });

  it('lists the creator’s five sections in the menu', async () => {
    const user = userEvent.setup();
    renderAt(`/creator-invitation/${TOKEN}/home`);
    await user.click(await screen.findByRole('button', { name: 'Open menu' }));
    const menu = await screen.findByRole('dialog', { name: 'Menu' });
    expect(within(menu).getAllByRole('button').map(item => item.textContent).filter(Boolean)).toEqual(['Pitches1, 1 waiting', 'Management', 'Money made', 'Resources', 'Payouts']);
    // The blue count beside Pitches is the pitches still waiting; screen readers hear it as words.
    expect(menu.querySelector('.home-menu__count')?.textContent).toBe('1');
  });

  it('says plainly that nothing is made, and that resources come with an accepted pitch', async () => {
    renderAt(`/creator-invitation/${TOKEN}/home/money`);
    expect(await screen.findByText(/Nothing made yet/)).toBeTruthy();
  });

  it('opens Resources on how to sell Proovd, with guides for every campaign, before any pitch is accepted', async () => {
    const user = userEvent.setup();
    renderAt(`/creator-invitation/${TOKEN}/home/resources`);
    expect(await screen.findByRole('heading', { level: 2, name: 'How to sell Proovd campaigns to your viewers' })).toBeTruthy();
    // The four beats, each with what to say; then the questions viewers ask, answered as the creator.
    expect(within(screen.getByRole('list', { name: 'Four beats, about thirty seconds' })).getAllByRole('heading', { level: 3 }).map(heading => heading.textContent))
      .toEqual(['Open on the problem', 'Show it working', 'Explain Proovd in one breath', 'Point at your link']);
    expect(screen.getByText('wait do i pay now??')).toBeTruthy();
    expect(screen.getAllByText('Creator')).toHaveLength(4);
    // The library: a book for each guide, nothing per campaign, no hooks or scripts to copy and no content ideas.
    const library = screen.getByRole('region', { name: 'The creator library' });
    expect(within(library).getAllByRole('button', { name: /^Open / }).map(button => button.getAttribute('aria-label')))
      .toEqual(['Open Hooks that stop the scroll', 'Open Scripts that sell', 'Open Emails that get opened', 'Open Captions and copy', 'Open Frame it so it sells']);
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
  it('says it’s too early for the leaderboard and the money on a campaign that hasn’t started', async () => {
    const user = userEvent.setup();
    const router = renderAt(`/creator-invitation/${TOKEN}/pitch/1/application`);
    await user.click(await screen.findByRole('button', { name: 'Accept Benchkit’s pitch' }));
    await user.click(await screen.findByRole('button', { name: /^Manage campaign ?, Benchkit$/ }));
    await waitFor(() => expect(router.state.location.pathname).toBe(`/creator-invitation/${TOKEN}/home/management/invitation`));
    expect(await screen.findByRole('heading', { level: 1, name: 'Benchkit' })).toBeTruthy();
    // Ada has no picture yet, so hers is her initial (hidden from screen readers) beside her name.
    expect(document.querySelector('.ci-manage__meta')?.textContent).toMatch(/^Starting soon, .?Ada’s campaign$/);
    expect(screen.getByText('Too early to rank anyone yet. The leaderboard fills in as Benchkit’s first sales come in.')).toBeTruthy();
    expect(screen.getByText('Benchkit hasn’t started raising yet. Its money shows up here once it does.')).toBeTruthy();
    expect(screen.getByText(/Nothing handed in yet/)).toBeTruthy();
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
    expect(assetFiles(sample, clipzy).map(file => file.name)).toEqual([
      'founder-interview/interview.webp',
      'product-shots/shot-1.webp', 'product-shots/shot-2.webp', 'product-shots/shot-3.webp', 'product-shots/shot-4.webp',
      'brand/logo.png', 'brand/colours.txt',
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
});
