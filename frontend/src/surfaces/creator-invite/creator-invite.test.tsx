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
import { audienceFigure, takeHeldPassword } from './invite.js';
import { SAMPLE_PITCHES, progressAt, stagesOf, takeHeldDecisions } from './pitches.js';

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
afterEach(() => { vi.unstubAllGlobals(); takeHeldPassword(); takeHeldDecisions(); });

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
    // Before an account exists the invitation carries no problem, solution or terms, so those beats are left out.
    await user.click(screen.getByRole('button', { name: 'Show the next part of Benchkit’s pitch' }));
    expect(await screen.findByRole('heading', { name: 'Quick heads up' })).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Open the founder’s application' }));
    expect(await screen.findByRole('heading', { name: 'Meet your potential partner...' })).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'The problem' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Schedule Meeting' })).toBeNull();
  });

  it('takes an accepted pitch to Active on the homepage, held for the walk', async () => {
    const user = userEvent.setup();
    const router = renderAt(`/creator-invitation/${TOKEN}/pitch/1/application`);
    await user.click(await screen.findByRole('button', { name: 'Accept Benchkit’s pitch' }));
    await waitFor(() => expect(router.state.location.pathname).toBe(`/creator-invitation/${TOKEN}/home`));
    expect(router.state.location.search).toBe('?tab=active');
    expect(await screen.findByText('Accepted')).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Benchkit by Ada' })).toBeTruthy();
    expect(requests.every(request => request.method === 'GET')).toBe(true);
    // Opened again, the application shows the answer, which can be changed.
    await user.click(screen.getByRole('button', { name: 'Benchkit’s application' }));
    expect((await screen.findByRole('status')).textContent).toContain('You accepted Benchkit’s pitch.');
    await user.click(screen.getByRole('button', { name: 'Change my answer' }));
    await user.click(screen.getByRole('button', { name: 'Pass on Benchkit’s pitch' }));
    await waitFor(() => expect(router.state.location.search).toBe('?tab=pitches'));
    expect(takeHeldDecisions()).toEqual({ invitation: 'pass' });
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
  it('opens on Active, empty, pointing at the pitches waiting', async () => {
    const user = userEvent.setup();
    const router = renderAt(`/creator-invitation/${TOKEN}/home`);
    expect(await screen.findByText(/There are no active campaigns right now/)).toBeTruthy();
    const tabs = screen.getAllByRole('tab');
    expect(tabs.map(tab => tab.textContent)).toEqual(['Active', 'Pitches1']);
    expect(tabs[0]!.getAttribute('aria-selected')).toBe('true');
    await user.click(tabs[1]!);
    expect(screen.getByRole('heading', { name: 'Benchkit by Ada' })).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'See Benchkit’s pitch' }));
    await waitFor(() => expect(router.state.location.pathname).toBe(`/creator-invitation/${TOKEN}/pitch/1`));
  });

  it('lists the creator’s four sections in the menu', async () => {
    const user = userEvent.setup();
    renderAt(`/creator-invitation/${TOKEN}/home`);
    await user.click(await screen.findByRole('button', { name: 'Open menu' }));
    const menu = await screen.findByRole('dialog', { name: 'Menu' });
    expect(within(menu).getAllByRole('button').map(item => item.textContent).filter(Boolean)).toEqual(['Matching / Management', 'Money made', 'Resources', 'Payouts']);
  });

  it('says plainly that nothing is made, and that resources come with an accepted pitch', async () => {
    renderAt(`/creator-invitation/${TOKEN}/home/money`);
    expect(await screen.findByText(/Nothing made yet/)).toBeTruthy();
  });

  it('keeps Resources for once a pitch is accepted', async () => {
    renderAt(`/creator-invitation/${TOKEN}/home/resources`);
    expect(await screen.findByText(/Resources open once you accept a pitch/)).toBeTruthy();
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
