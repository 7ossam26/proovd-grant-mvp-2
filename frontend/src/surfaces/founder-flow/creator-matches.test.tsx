import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { CreatorMatchesScreen, matchCreator } from './CreatorMatchesStep.js';
import { paradeLines } from './AffiliatesParadeStep.js';
import { REFERENCE_CREATOR_MATCHES, readCreatorDecisions } from './creator-matches-reference.js';
import { requestMeeting, type FounderMatch } from '../founder/api.js';

vi.mock('../founder/api.js', async (original) => ({
  ...await original<typeof import('../founder/api.js')>(),
  requestMeeting: vi.fn(),
}));

beforeEach(() => { sessionStorage.clear(); vi.clearAllMocks(); });
afterEach(cleanup);

const match = (over: Partial<FounderMatch> = {}): FounderMatch => ({
  associationId: 'assoc-1', handle: '@mayaspeaks', photo: null, platform: 'youtube', audience: '250K subscribers',
  niche: 'Finance for students', bio: 'Short videos about money for students.', percent: 30,
  decision: null, affiliateDecision: null, state: 'waiting', ...over,
});

describe('creator matches: their channel', () => {
  it('shows each affiliate’s channel logo and username, opening their profile where Proovd has its address', async () => {
    const user = userEvent.setup();
    const creators = [
      matchCreator(match({ associationId: 'ig', handle: 'aff5', platform: 'instagram', profileUrl: 'https://www.instagram.com/aff5/' }), 0),
      matchCreator(match({ associationId: 'st', handle: '@aff3', platform: 'student', profileUrl: null }), 1),
    ];
    render(<CreatorMatchesScreen campaignId="real" creators={creators} demo={false} onDecide={vi.fn()} onFinalize={vi.fn()} />);
    const link = screen.getByRole('link', { name: '@aff5 on Instagram, opens in a new tab' });
    expect(link.getAttribute('href')).toBe('https://www.instagram.com/aff5/');
    expect(link.getAttribute('target')).toBe('_blank');
    expect(link.querySelector('img')?.getAttribute('src')).toBe('/assets/social-instagram.svg');

    // No address on file: the logo and their username, with nothing to open.
    await user.click(screen.getByRole('button', { name: 'View @aff3' }));
    expect(screen.queryByRole('link', { name: /@aff3/ })).toBeNull();
    expect(screen.getByLabelText('@aff3 on Student').textContent).toContain('@aff3');
  });
});

describe('creator matches: the last accept', () => {
  it('goes on by itself once the last affiliate waiting is accepted, and not before', async () => {
    const user = userEvent.setup();
    const onDecide = vi.fn().mockResolvedValue(undefined);
    const onFinalize = vi.fn();
    const creators = [matchCreator(match(), 0), matchCreator(match({ associationId: 'assoc-2', handle: '@second' }), 1)];
    render(<CreatorMatchesScreen campaignId="real" creators={creators} demo={false} onDecide={onDecide} onFinalize={onFinalize} />);

    await user.click(screen.getByRole('button', { name: 'Accept' }));
    await user.click(screen.getByRole('button', { name: 'Accept these terms' }));
    await waitFor(() => expect(screen.getByText('1 / 2 Creators Accepted')).toBeVisible());
    await new Promise(resolve => setTimeout(resolve, 1000));
    expect(onFinalize).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'Accept' }));
    await user.click(screen.getByRole('button', { name: 'Accept these terms' }));
    await waitFor(() => expect(onFinalize).toHaveBeenCalledTimes(1), { timeout: 2000 });
  });
});

describe('creator matches', () => {
  it('draws a real match from what the affiliate shows publicly, with their share and no invented photo', () => {
    const creator = matchCreator(match(), 0);
    expect(creator).toMatchObject({
      id: 'assoc-1', name: '@mayaspeaks', handle: 'YouTube', followers: '250K', audienceWord: 'Subscribers',
      bio: 'Short videos about money for students.', share: 30, theirAnswer: null, avatar: '', portrait: '',
    });
    expect(creator.decision).toBeUndefined();
    expect(matchCreator(match({ decision: 'pass' }), 0).decision).toBe('passed');
    expect(matchCreator(match({ decision: 'accept', affiliateDecision: 'accept' }), 0)).toMatchObject({ decision: 'accepted', theirAnswer: 'accept' });
    // A type Proovd recorded, with no handle or bio on file yet.
    expect(matchCreator(match({ handle: null, platform: 'podcast_host', bio: null, niche: null, audience: null }), 2))
      .toMatchObject({ name: 'Affiliate 3', handle: 'Podcast host', followers: '—', audienceWord: 'Listeners', bio: 'This affiliate has not added a bio yet.' });
    // The picture Admin set for them is their face on the card and in the row.
    const photo = 'data:image/webp;base64,UklGRhIAAABXRUJQVlA4IAYAAAAwAQCdASoBAAEAAkA0JaQAA3AA/vuUAAA=';
    expect(matchCreator(match({ photo }), 0)).toMatchObject({ avatar: photo, portrait: photo });
  });

  it('shows the share and the affiliate’s answer, and saves an accept only after the terms are confirmed', async () => {
    const user = userEvent.setup();
    const onDecide = vi.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValue(undefined);
    const creators = [matchCreator(match(), 0)];
    render(<CreatorMatchesScreen campaignId="real" creators={creators} demo={false} onDecide={onDecide} onFinalize={vi.fn()} />);
    expect(screen.getByText('Their share').parentElement).toHaveTextContent('30%');
    expect(screen.getByText('Subscribers').parentElement).toHaveTextContent('250K');
    expect(screen.getByText('@mayaspeaks has not answered your pitch yet.')).toBeVisible();

    await user.click(screen.getByRole('button', { name: 'Accept' }));
    expect(onDecide).not.toHaveBeenCalled();
    expect(screen.getByRole('dialog')).toHaveTextContent('Accept @mayaspeaks');
    expect(screen.getByRole('dialog')).not.toHaveTextContent('of each sale made through their link');
    expect(screen.getByRole('dialog')).not.toHaveTextContent('The partnership starts once');
    await user.click(screen.getByRole('button', { name: 'Accept these terms' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('couldn’t save your choice');
    await user.click(screen.getByRole('button', { name: 'Accept these terms' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(screen.getByText('1 / 1 Creators Accepted')).toBeVisible();
    expect(onDecide).toHaveBeenLastCalledWith(creators[0], 'accepted');
    expect(screen.getByRole('status')).toHaveTextContent('You accepted @mayaspeaks.');
    // A real answer lives on the server, never in this browser.
    expect(sessionStorage.getItem('proovd:creator-matches:real')).toBeNull();
  });

  it('lets a Founder change an answer, and says when the affiliate has already accepted', async () => {
    const user = userEvent.setup();
    const onDecide = vi.fn().mockResolvedValue(undefined);
    const creators = [matchCreator(match({ decision: 'accept', affiliateDecision: 'accept', state: 'matched' }), 0)];
    render(<CreatorMatchesScreen campaignId="real" creators={creators} demo={false} onDecide={onDecide} onFinalize={vi.fn()} />);
    expect(screen.getByText('@mayaspeaks has accepted your pitch.')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Accepted' })).toHaveAttribute('aria-pressed', 'true');
    // Accepting again is nothing to save.
    await user.click(screen.getByRole('button', { name: 'Accepted' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(onDecide).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'Pass' }));
    await waitFor(() => expect(onDecide).toHaveBeenCalledWith(creators[0], 'passed'));
    expect(screen.getByRole('button', { name: 'Passed' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText('0 / 1 Creators Accepted')).toBeVisible();
  });

  it('keeps independent decisions while browsing all six profiles and revisiting the screen', async () => {
    const user = userEvent.setup();
    const finalize = vi.fn();
    const view = render(<CreatorMatchesScreen campaignId="a" creators={REFERENCE_CREATOR_MATCHES} demo onFinalize={finalize} />);
    expect(screen.getByRole('button', { name: 'Previous' })).toBeDisabled();
    expect(screen.getByText('2 / 6 Creators Accepted')).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Accept' }));
    expect(screen.getByRole('heading', { name: 'Creator 2' })).toBeVisible();
    expect(screen.getByText('3 / 6 Creators Accepted')).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'View David warhul' }));
    expect(screen.getByRole('button', { name: 'Accepted' })).toHaveAttribute('aria-pressed', 'true');
    await user.click(screen.getByRole('button', { name: 'Pass' }));
    expect(screen.getByText('2 / 6 Creators Accepted')).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'View Creator 6' }));
    expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'Finalize' }));
    expect(finalize).toHaveBeenCalledOnce();
    expect(readCreatorDecisions('a')['reference-david']).toBe('passed');
    expect(readCreatorDecisions('b')).toEqual({});
    view.unmount();
    render(<CreatorMatchesScreen campaignId="a" creators={REFERENCE_CREATOR_MATCHES} demo onFinalize={finalize} />);
    expect(screen.getByRole('button', { name: 'Passed' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('never sends sample selections or call requests anywhere', async () => {
    const user = userEvent.setup();
    const onDecide = vi.fn();
    render(<CreatorMatchesScreen campaignId="reference" creators={REFERENCE_CREATOR_MATCHES} demo onDecide={onDecide} onFinalize={vi.fn()} />);
    // The sample profiles keep the reference's own three metrics.
    expect(screen.getByText('Reach')).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Accept' }));
    await user.click(screen.getByRole('button', { name: 'View David warhul' }));
    await user.click(screen.getByRole('button', { name: 'Schedule a call' }));
    expect(screen.getByRole('dialog')).toHaveTextContent('This reference profile has no booking link');
    expect(screen.queryByRole('button', { name: 'Request a call' })).not.toBeInTheDocument();
    expect(requestMeeting).not.toHaveBeenCalled();
    expect(onDecide).not.toHaveBeenCalled();
  });

  it('sends a real call request with the entered message, and is read-only with no way to save an answer', async () => {
    const user = userEvent.setup();
    vi.mocked(requestMeeting).mockResolvedValue({ meetingRequest: {} as never });
    render(<CreatorMatchesScreen campaignId="real" creators={[matchCreator(match(), 0)]} demo={false} onFinalize={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'Accept' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Pass' })).toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'Schedule a call' }));
    await user.type(screen.getByRole('textbox', { name: 'Message' }), 'Discuss launch timing.');
    await user.click(screen.getByRole('button', { name: 'Request a call' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(requestMeeting).toHaveBeenCalledWith('real', 'assoc-1', 'Discuss launch timing.');
    expect(screen.getByRole('status')).toHaveTextContent('Your call request has been sent.');
  });
});

describe('affiliate parade', () => {
  it('counts the affiliates Proovd actually set', () => {
    expect(paradeLines(6)).toEqual(['You’re about to choose from', 'your 6 affiliates!']);
    expect(paradeLines(2)[1]).toBe('your 2 affiliates!');
    expect(paradeLines(1)).toEqual(['You’re about to meet', 'your affiliate!']);
    // Nobody set yet: no number is promised.
    expect(paradeLines(0).join(' ')).toBe('Your affiliates are on their way!');
  });
});
