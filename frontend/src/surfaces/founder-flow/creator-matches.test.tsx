import { beforeEach, afterEach, describe, expect, it, onTestFinished, vi } from 'vitest';
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { AffiliateShowcase } from '@proovd/shared';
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
  it('shows each affiliate’s channel as its mark alone, opening their profile where Proovd has its address', async () => {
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
    // The mark and nothing written beside it: their name is the heading above (owner, 2026-11-19).
    expect(link.textContent).toBe('');
    expect(screen.getByRole('heading', { name: 'aff5' })).toBeTruthy();

    // No address on file: the mark, with nothing to open.
    await user.click(screen.getByRole('button', { name: 'View @aff3' }));
    expect(screen.queryByRole('link', { name: /@aff3/ })).toBeNull();
    expect(screen.getByLabelText('@aff3 on Student club').tagName).toBe('SPAN');
  });
});

describe('creator matches: the last answer', () => {
  it('goes on by itself once the last affiliate waiting has an answer, an accept or a pass, and not before', async () => {
    const user = userEvent.setup();
    const onDecide = vi.fn().mockResolvedValue(undefined);
    const onFinalize = vi.fn();
    const creators = [matchCreator(match(), 0), matchCreator(match({ associationId: 'assoc-2', handle: '@second' }), 1)];
    render(<CreatorMatchesScreen campaignId="real" creators={creators} demo={false} onDecide={onDecide} onFinalize={onFinalize} />);

    const face = (name: string) => screen.getByRole('button', { name: `View ${name}` });
    expect([face('@mayaspeaks').dataset['decision'], face('@second').dataset['decision']]).toEqual([undefined, undefined]);
    await user.click(screen.getByRole('button', { name: 'Accept' }));
    // Accept is the whole of accepting: nothing asks again.
    expect(screen.queryByRole('dialog')).toBeNull();
    await waitFor(() => expect(screen.getByText('1 / 2 Creators Accepted')).toBeVisible());
    expect(onDecide).toHaveBeenLastCalledWith(creators[0], 'accepted');
    await new Promise(resolve => setTimeout(resolve, 1000));
    expect(onFinalize).not.toHaveBeenCalled();
    // Their face in the row is tinted by the answer: green once accepted.
    expect(face('@mayaspeaks').dataset['decision']).toBe('accepted');
    expect(face('@mayaspeaks').getAttribute('aria-description')).toBe('Accepted');

    // A pass is an answer too: with nobody left waiting, who you accepted and who you passed on comes up by itself.
    await user.click(screen.getByRole('button', { name: 'Pass' }));
    expect(face('@second').dataset['decision']).toBe('passed');
    expect(face('@second').getAttribute('aria-description')).toBe('Passed');
    const sorted = await screen.findByRole('region', { name: 'Your matches, sorted' }, { timeout: 2000 });
    expect(within(sorted).getByRole('heading', { name: 'You accepted 1 of your 2 affiliates' })).toBeTruthy();
    expect(onFinalize).not.toHaveBeenCalled();
    await user.click(within(sorted).getByRole('button', { name: 'Finalize' }));
    expect(onFinalize).toHaveBeenCalledTimes(1);
  });

  it('sorts every face by your answer, and Change something goes back with every answer kept', async () => {
    const user = userEvent.setup();
    const onDecide = vi.fn().mockResolvedValue(undefined);
    const onFinalize = vi.fn();
    // The one answered last is in the middle of the list: where it is does not matter, only that none is left waiting.
    const creators = [
      matchCreator(match({ decision: 'accept' }), 0),
      matchCreator(match({ associationId: 'assoc-2', handle: '@second' }), 1),
      matchCreator(match({ associationId: 'assoc-3', handle: '@third', decision: 'pass' }), 2),
    ];
    render(<CreatorMatchesScreen campaignId="real" creators={creators} demo={false} onDecide={onDecide} onFinalize={onFinalize} />);
    await user.click(screen.getByRole('button', { name: 'View @second' }));
    await user.click(screen.getByRole('button', { name: 'Accept' }));
    const sorted = await screen.findByRole('region', { name: 'Your matches, sorted' }, { timeout: 2000 });
    expect(within(sorted).getByRole('heading', { name: 'You accepted 2 of your 3 affiliates' })).toBeTruthy();
    expect(within(sorted).getByText('You passed on 1. Each can still be changed before you go on.')).toBeTruthy();
    const names = (group: string) => within(within(sorted).getByRole('region', { name: group })).getAllByRole('listitem').map(item => item.querySelector('b')?.textContent);
    expect(names('Accepted')).toEqual(['@mayaspeaks', '@second']);
    expect(names('Passed')).toEqual(['@third']);
    // The two ways on, and nothing else to press.
    expect(within(sorted).getAllByRole('button').map(button => button.textContent)).toEqual(['Change something', 'Finalize']);

    // Change something: back on the one showing, every answer as it was.
    await user.click(within(sorted).getByRole('button', { name: 'Change something' }));
    await waitFor(() => expect(screen.queryByRole('region', { name: 'Your matches, sorted' })).toBeNull());
    expect(screen.getByRole('status')).toHaveTextContent('Back on your matches, every answer kept');
    expect(screen.getByRole('heading', { name: '@second' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Accepted' })).toHaveAttribute('aria-pressed', 'true');
    expect(onFinalize).not.toHaveBeenCalled();

    // A changed answer, with all of them answered, brings it back up, sorted again.
    await user.click(screen.getByRole('button', { name: 'View @third' }));
    await user.click(screen.getByRole('button', { name: 'Accept' }));
    expect(onDecide).toHaveBeenLastCalledWith(creators[2], 'accepted');
    const again = await screen.findByRole('region', { name: 'Your matches, sorted' }, { timeout: 2000 });
    expect(within(again).getByRole('heading', { name: 'You accepted 3 of your 3 affiliates' })).toBeTruthy();
    expect(within(again).queryByRole('region', { name: 'Passed' })).toBeNull();
    await user.click(within(again).getByRole('button', { name: 'Finalize' }));
    expect(onFinalize).toHaveBeenCalledTimes(1);
  });
});

describe('creator matches', () => {
  it('draws a real match from what the affiliate shows publicly, with their share and no invented photo', () => {
    const creator = matchCreator(match(), 0);
    expect(creator).toMatchObject({
      id: 'assoc-1', name: '@mayaspeaks', handle: 'YouTube', followers: '250K', audienceWord: 'YouTube subscribers',
      bio: 'Short videos about money for students.', share: 30, theirAnswer: null, avatar: '', portrait: '',
    });
    expect(creator.decision).toBeUndefined();
    expect(matchCreator(match({ decision: 'pass' }), 0).decision).toBe('passed');
    expect(matchCreator(match({ decision: 'accept', affiliateDecision: 'accept' }), 0)).toMatchObject({ decision: 'accepted', theirAnswer: 'accept' });
    // A type Proovd recorded, with no handle or bio on file yet.
    expect(matchCreator(match({ handle: null, platform: 'podcast_host', bio: null, niche: null, audience: null }), 2))
      .toMatchObject({ name: 'Creator 3', handle: 'Podcast host', followers: '—', audienceWord: 'Listeners', bio: 'This creator has not added a bio yet.' });
    // The picture Admin set for them is their face on the card and in the row.
    const photo = 'data:image/webp;base64,UklGRhIAAABXRUJQVlA4IAYAAAAwAQCdASoBAAEAAkA0JaQAA3AA/vuUAAA=';
    expect(matchCreator(match({ photo }), 0)).toMatchObject({ avatar: photo, portrait: photo });
  });

  it('shows the share and the affiliate’s answer, and saves an accept at once, saying so when it could not', async () => {
    const user = userEvent.setup();
    const onDecide = vi.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValue(undefined);
    const creators = [matchCreator(match(), 0)];
    render(<CreatorMatchesScreen campaignId="real" creators={creators} demo={false} onDecide={onDecide} onFinalize={vi.fn()} />);
    expect(screen.getByText('Their share').parentElement).toHaveTextContent('30%');
    expect(screen.getByText('YouTube subscribers').parentElement).toHaveTextContent('250K');
    // An affiliate who has not answered yet says nothing under the buttons (owner, 2026-11-19).
    expect(screen.queryByText(/has not answered your pitch yet/)).toBeNull();

    // The button is the whole of it: no dialog asks again (owner, 2026-11-19).
    await user.click(screen.getByRole('button', { name: 'Accept' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(onDecide).toHaveBeenCalledTimes(1);
    expect(await screen.findByRole('alert')).toHaveTextContent('couldn’t save your choice');
    expect(screen.getByText('0 / 1 Creators Accepted')).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Accept' }));
    await waitFor(() => expect(screen.getByText('1 / 1 Creators Accepted')).toBeVisible());
    expect(onDecide).toHaveBeenLastCalledWith(creators[0], 'accepted');
    expect(screen.getByRole('status')).toHaveTextContent('You accepted @mayaspeaks.');
    // A real answer lives on the server, never in this browser.
    expect(sessionStorage.getItem('proovd:creator-matches:real')).toBeNull();
  });

  it('lets a Founder change an answer, and says nothing of an affiliate who has accepted', async () => {
    const user = userEvent.setup();
    const onDecide = vi.fn().mockResolvedValue(undefined);
    const creators = [matchCreator(match({ decision: 'accept', affiliateDecision: 'accept', state: 'matched' }), 0)];
    render(<CreatorMatchesScreen campaignId="real" creators={creators} demo={false} onDecide={onDecide} onFinalize={vi.fn()} />);
    // That they accepted is not said under the buttons (owner, 2026-11-20).
    expect(screen.queryByText(/accepted your pitch/)).toBeNull();
    expect(document.querySelector('.creator-matches__notice')).toBeNull();
    expect(screen.getByRole('button', { name: 'Accepted' })).toHaveAttribute('aria-pressed', 'true');
    // Accepting again is nothing to save: with every one answered, it brings up the summary.
    await user.click(screen.getByRole('button', { name: 'Accepted' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(onDecide).not.toHaveBeenCalled();
    await user.click(within(screen.getByRole('region', { name: 'Your matches, sorted' })).getByRole('button', { name: 'Change something' }));

    await user.click(screen.getByRole('button', { name: 'Pass' }));
    await waitFor(() => expect(onDecide).toHaveBeenCalledWith(creators[0], 'passed'));
    expect(screen.getByRole('button', { name: 'Passed' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText('0 / 1 Creators Accepted')).toBeVisible();
  });

  it('still says when an affiliate has passed: that is news the Founder needs', () => {
    const creators = [matchCreator(match({ affiliateDecision: 'pass', state: 'passed' }), 0), matchCreator(match({ associationId: 'assoc-2', handle: '@waiting' }), 1)];
    render(<CreatorMatchesScreen campaignId="real" creators={creators} demo={false} onDecide={vi.fn()} onFinalize={vi.fn()} />);
    expect(screen.getByText('@mayaspeaks passed on this campaign.')).toBeVisible();
    expect(screen.queryByText(/accepted your pitch/)).toBeNull();
  });

  it('brings up the summary from any of them when every one already has an answer, kept by tapping it again', async () => {
    const user = userEvent.setup();
    const onDecide = vi.fn();
    const finalize = vi.fn();
    const creators = [matchCreator(match({ decision: 'accept' }), 0), matchCreator(match({ associationId: 'assoc-2', handle: '@second', decision: 'pass' }), 1)];
    render(<CreatorMatchesScreen campaignId="real" creators={creators} demo={false} onDecide={onDecide} onFinalize={finalize} />);
    expect(screen.queryByRole('region', { name: 'Your matches, sorted' })).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Accepted' }));
    const sorted = screen.getByRole('region', { name: 'Your matches, sorted' });
    expect(within(sorted).getByRole('heading', { name: 'You accepted 1 of your 2 affiliates' })).toBeTruthy();
    expect(onDecide).not.toHaveBeenCalled();
    expect(finalize).not.toHaveBeenCalled();
    await user.click(within(sorted).getByRole('button', { name: 'Finalize' }));
    expect(finalize).toHaveBeenCalledTimes(1);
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
    expect(screen.getByRole('button', { name: 'Next creator' })).toBeDisabled();
    // No Finalize (owner, 2026-11-27): with some still waiting, nothing closes the matches.
    expect(screen.queryByRole('button', { name: 'Finalize' })).toBeNull();
    expect(finalize).not.toHaveBeenCalled();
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

describe('creator matches: their work and their numbers', () => {
  const showcase = {
    videos: [
      { url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ', platform: 'youtube' as const, title: 'How I budget', thumbnail: 'https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg' },
      { url: 'https://www.tiktok.com/@mayaspeaks/video/7137423965982592302', platform: 'tiktok' as const, title: null, thumbnail: null },
      { url: 'https://club.example.org/talks/42', platform: 'other' as const, title: 'A talk', thumbnail: null },
    ],
    posts: [],
    messages: [],
    channels: [],
    pictures: ['data:image/png;base64,AAAA'],
    captions: ['The club’s 1st meeting'],
    stats: [{ label: 'Average views', value: '320K' }, { label: 'Engagement rate', value: '4.1%' }],
  };

  it('uses the saved stat order on the founder card and keeps a hidden statistic in its place when restored', () => {
    const reach = { statOrder: ['stat:missing', 'share', 'showViews', 'stat:engagement rate'] as import('@proovd/shared').CardStatKey[] };
    const creator = (hiddenStats: string[]) => matchCreator(match({ showcase: { ...showcase, reach: { ...reach, hiddenStats } } }), 0);
    const card = (hidden: string[]) => <CreatorMatchesScreen campaignId="real" creators={[creator(hidden)]} demo={false} onDecide={vi.fn()} onFinalize={vi.fn()} />;
    const seen = render(card(['share']));
    const labels = () => screen.getAllByRole('term').map(term => term.textContent);
    expect(labels()).toEqual(['Total all-time views', 'Engagement rate', 'YouTube subscribers', 'Average views', 'Total followers']);
    seen.rerender(card([]));
    expect(labels()[0]).toBe('Their share');
    expect(labels()[1]).toBe('Total all-time views');
  });

  it('puts the numbers Admin recorded beside the portrait, between their audience and their share', () => {
    render(<CreatorMatchesScreen campaignId="real" creators={[matchCreator(match({ showcase }), 0)]} demo={false} onDecide={vi.fn()} onFinalize={vi.fn()} />);
    expect(screen.getAllByRole('term').map(term => [term.textContent, term.nextElementSibling?.textContent]))
      .toEqual([['YouTube subscribers', '250K'], ['Average views', '320K'], ['Engagement rate', '4.1%'], ['Total followers', '≈ 250K'], ['Total all-time views', '—'], ['Their share', '30%']]);
    // A club's size is its own number: 240 members is 240.
    cleanup();
    render(<CreatorMatchesScreen campaignId="real" creators={[matchCreator(match({ platform: 'community', audience: '240 members' }), 0)]} demo={false} onDecide={vi.fn()} onFinalize={vi.fn()} />);
    expect(screen.getAllByRole('term').map(term => [term.textContent, term.nextElementSibling?.textContent])).toEqual([['Members', '240'], ['Total followers', '—'], ['Total all-time views', '—'], ['Their share', '30%']]);
  });

  it('shows a standalone linked course cover followed by the separate gallery picture', async () => {
    const user = userEvent.setup();
    const course = { cover: 'data:image/png;base64,AAAA', title: 'Design basics', description: 'Inside the first lesson.', url: 'https://classes.example/design' };
    const creator = matchCreator(match({ showcase: { ...showcase, videos: [], course } }), 0);
    render(<CreatorMatchesScreen campaignId="real" creators={[creator]} demo={false} onDecide={vi.fn()} onFinalize={vi.fn()} />);
    const card = screen.getByRole('link', { name: 'Open Design basics in a new tab' });
    expect(card).toHaveAttribute('href', course.url);
    // The dashboard's course card (2026-12-08): whose it is, its title, and its cover across the foot.
    expect(card.classList.contains('home-live__media--outlined')).toBe(true);
    expect(card.querySelector('.home-live__written-from')?.textContent).toBe('@mayaspeaks');
    expect(card.querySelector('.home-live__written-title')?.textContent).toBe('Design basics');
    expect(card.querySelector('img.home-live__written-picture')).toHaveAttribute('src', course.cover);
    const expand = screen.getByRole('button', { name: 'View course cover full screen' });
    await user.click(expand);
    const viewer = screen.getByRole('dialog', { name: 'Design basics' });
    expect(viewer).toHaveAccessibleDescription(course.description);
    expect(within(viewer).getByRole('img')).toHaveAttribute('src', course.cover);
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(expand).toHaveFocus();
    await user.click(screen.getByRole('button', { name: 'Show picture 1' }));
    expect(screen.queryByRole('link', { name: 'Open Design basics in a new tab' })).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Show course' }));
    expect(screen.getByText('Design basics')).toBeVisible();
  });

  it('opens on the first selected item and advances in the saved cross-platform order', async () => {
    const user = userEvent.setup();
    const creator = matchCreator(match({ showcase: {
      ...showcase, videos: [showcase.videos[0]!], course: { cover: showcase.pictures[0]!, title: 'Course first', url: 'https://classes.example/course' },
      displayOrder: ['course', 'picture', 'video'],
    } }), 0);
    render(<CreatorMatchesScreen campaignId="real" creators={[creator]} demo={false} onDecide={vi.fn()} onFinalize={vi.fn()} />);
    expect(screen.getByRole('link', { name: 'Open Course first in a new tab' })).toBeVisible();
    const dots = screen.getAllByRole('button', { name: /^Show (course|picture|video)/i });
    expect(dots.map(button => button.getAttribute('aria-label'))).toEqual(['Show course', 'Show picture 1', 'Show video 1']);
    await user.click(dots[1]!);
    expect(dots[1]).toHaveAttribute('aria-current', 'true');
  });

  it('reaches every video in a multi-platform showcase from the founder card', async () => {
    const user = userEvent.setup();
    const videos = ([0, 1, 2] as const).flatMap(platform => [1, 2, 3].map(n => {
      const video = showcase.videos[platform]!;
      return { ...video, url: video.url + `#${n}`, title: `${video.platform} piece ${n}` };
    }));
    const creator = matchCreator(match({ showcase: { ...showcase, videos, pictures: [] } }), 0);
    render(<CreatorMatchesScreen campaignId="real" creators={[creator]} demo={false} onDecide={vi.fn()} onFinalize={vi.fn()} />);
    await user.click(screen.getByRole('button', { name: 'Show the one before' }));
    expect(screen.getByRole('link', { name: 'Open other piece 3, in a new tab' })).toBeVisible();
    expect(screen.getByRole('button', { name: 'Show video 9 of 9' })).toHaveAttribute('aria-current', 'true');
    await user.click(screen.getByRole('button', { name: 'Show the next one' }));
    expect(screen.getByRole('button', { name: 'Play youtube piece 1' })).toBeVisible();
  });

  it('shows each video and picture as a card of one shape, opening on the first, and plays a video in place', async () => {
    const user = userEvent.setup();
    const framed = { ...showcase, videos: showcase.videos.map((video, index) => index === 0
      ? { ...video, crop: { fit: 'cover' as const, x: 92, y: 27, zoom: 150 } } : video) };
    const creators = [
      matchCreator(match({ showcase: framed, photo: 'data:image/png;base64,BBBB' }), 0),
      matchCreator(match({ associationId: 'assoc-2', handle: '@second', photo: 'data:image/png;base64,CCCC' }), 1),
      matchCreator(match({ associationId: 'assoc-3', handle: '@third' }), 2),
    ];
    render(<CreatorMatchesScreen campaignId="real" creators={creators} demo={false} onDecide={vi.fn()} onFinalize={vi.fn()} />);
    const dots = screen.getByRole('group', { name: '@mayaspeaks’s work' });
    // Their profile picture is not one of the pieces: only their work is.
    expect(within(dots).getAllByRole('button').map(dot => dot.getAttribute('aria-label')))
      .toEqual(['Show the one before', 'Show video 1 of 3', 'Show video 2 of 3', 'Show video 3 of 3', 'Show picture 1', 'Show the next one']);
    expect(screen.queryByRole('img', { name: '@mayaspeaks' })).toBeNull();
    // The control under the card is the campaign page's: a dot for each piece, the one showing drawn as a bar.
    const showing = () => [...dots.querySelectorAll('.creator-matches__dot')].map(dot => dot.getAttribute('aria-current') === 'true');
    expect(showing()).toEqual([true, false, false, false]);
    // Where nothing moves by itself (reduced motion, or no motion engine), it does not play, and offers no pause.
    expect(within(dots).queryByRole('button', { name: /slideshow/ })).toBeNull();

    // It opens on the first video: its still under the play mark until it is played.
    expect(within(dots).getByRole('button', { name: 'Show video 1 of 3' }).getAttribute('aria-current')).toBe('true');
    // Nothing is written under the dots (owner, 2026-11-20): not the video's title, which its card carries already.
    // Which piece is showing is said to a screen reader alone, by a line kept out of sight.
    expect(within(dots).queryByText('How I budget')).toBeNull();
    const said = within(dots).getByText('Video 1 of 3');
    expect([said.tagName, said.className, said.getAttribute('aria-live')]).toEqual(['P', 'sr-only', 'polite']);
    expect(dots.querySelectorAll('p')).toHaveLength(1);
    expect(document.querySelector('iframe')).toBeNull();
    const first = screen.getByRole('button', { name: 'Play How I budget' });
    // Every piece is the dashboard's Live Posts card, drawn with that card's own parts.
    expect(first.classList.contains('home-live__media')).toBe(true);
    expect(first.querySelector('svg.home-live__play')).toBeTruthy();
    // YouTube's larger still, without the small one's black bands, is tried first.
    expect(first.querySelector('img')?.getAttribute('src')).toBe('https://i.ytimg.com/vi/dQw4w9WgXcQ/hq720.jpg');
    expect(first.querySelector('img')).toHaveStyle({ objectFit: 'cover', objectPosition: '92% 27%', transform: 'scale(1.5)' });
    await user.click(first);
    expect(screen.getByTitle('How I budget').getAttribute('src')).toBe('https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?autoplay=1&rel=0&playsinline=1');
    expect(screen.getByTitle('How I budget').closest('.home-live__media')).toBeTruthy();

    // Moving on stops it: the next one is a still again, named by its platform where it has no title.
    await user.click(within(dots).getByRole('button', { name: 'Show video 2 of 3' }));
    expect(document.querySelector('iframe')).toBeNull();
    expect(within(dots).getByText('Video 2 of 3')).toBeTruthy();
    expect(showing()).toEqual([false, true, false, false]);
    await user.click(screen.getByRole('button', { name: 'Play TikTok video 2' }));
    const tiktok = document.querySelector('iframe')!;
    expect(tiktok.getAttribute('src')).toBe('https://www.tiktok.com/player/v1/7137423965982592302?autoplay=1&rel=0');
    // TikTok refusing to play it here (2026-12-08: "Too many requests" puts up its own "Watch now" and a way to its app):
    // its still comes back with a way to try again, and TikTok is the Founder's own choice.
    const say = (data: object, source: Window | null) => act(() => { window.dispatchEvent(new MessageEvent('message', { data: { ...data, 'x-tiktok-player': true }, source })); });
    // A page that is not this player, and a video that only would not start by itself, change nothing.
    say({ type: 'onPlayerError', value: { errorCode: 2005, errorType: 'TOO_MANY_REQUESTS' } }, window);
    say({ type: 'onPlayerError', value: { errorCode: 3002, errorType: 'AUTOPLAY_ERROR' } }, tiktok.contentWindow);
    expect(document.querySelector('iframe')).toBe(tiktok);
    say({ type: 'onPlayerError', value: { errorCode: 2005, errorType: 'TOO_MANY_REQUESTS' } }, tiktok.contentWindow);
    expect(document.querySelector('iframe')).toBeNull();
    const refused = screen.getByRole('group', { name: 'TikTok video 2' });
    expect(within(refused).getByText('TikTok won’t play this video here right now.')).toBeTruthy();
    expect(within(refused).getByRole('link', { name: 'Open on TikTok' })).toHaveAttribute('href', 'https://www.tiktok.com/@mayaspeaks/video/7137423965982592302');
    await user.click(within(refused).getByRole('button', { name: 'Try again' }));
    expect(document.querySelector('iframe')?.getAttribute('src')).toBe('https://www.tiktok.com/player/v1/7137423965982592302?autoplay=1&rel=0');

    // One that can only be opened is a link, never a player. With no still of its own, its name is on the card.
    await user.click(within(dots).getByRole('button', { name: 'Show video 3 of 3' }));
    expect(document.querySelector('iframe')).toBeNull();
    const open = screen.getByRole('link', { name: 'Open A talk, in a new tab' });
    expect([open.getAttribute('href'), open.getAttribute('target'), open.getAttribute('rel')]).toEqual(['https://club.example.org/talks/42', '_blank', 'noopener noreferrer']);
    expect(open.textContent).toBe('A talk');

    // A picture, in the same card, as the dashboard's club card; the arrow keys go round, back to the first video.
    await user.click(within(dots).getByRole('button', { name: 'Show picture 1' }));
    expect(screen.getByRole('group', { name: '@mayaspeaks, picture 1' }).classList.contains('home-live__media')).toBe(true);
    // What Admin wrote on it is across its top, as the dashboard's club card has its own.
    const written = screen.getByText('The club’s 1st meeting');
    expect([written.classList.contains('home-live__club-title'), written.classList.contains('home-live__on-photo')]).toEqual([true, true]);
    expect(written.previousElementSibling?.classList.contains('home-live__shade')).toBe(true);
    expect(within(dots).getByText('Picture 1')).toBeTruthy();
    await user.keyboard('{ArrowRight}');
    expect(screen.getByRole('button', { name: 'Play How I budget' })).toBeTruthy();
    expect(showing()).toEqual([true, false, false, false]);
    // The arrows at the control's ends go round the same way.
    await user.click(within(dots).getByRole('button', { name: 'Show the one before' }));
    expect(within(dots).getByText('Picture 1')).toBeTruthy();
    await user.click(within(dots).getByRole('button', { name: 'Show the next one' }));
    expect(screen.getByRole('button', { name: 'Play How I budget' })).toBeTruthy();

    // An affiliate with nothing to show yet: no dots, and their own picture stands in the same card.
    await user.click(screen.getByRole('button', { name: 'View @second' }));
    expect(screen.queryByRole('group', { name: /’s work/ })).toBeNull();
    expect(screen.getByRole('img', { name: '@second' }).closest('.home-live__media')).toBeTruthy();
    expect(screen.getAllByRole('term').map(term => term.textContent)).toEqual(['YouTube subscribers', 'Total followers', 'Total all-time views', 'Their share']);
    // One with no picture either: their initials.
    await user.click(screen.getByRole('button', { name: 'View @third' }));
    expect(screen.getByLabelText('No photo available for @third').textContent).toBe('TH');
  });

  it('draws an episode as the dashboard’s CD, and plays its whole sound in the page', async () => {
    const user = userEvent.setup();
    // What Proovd's server reads of the first episode: Spotify's words, and the whole sound from Apple's directory.
    const read = { title: '#12 Budgeting on a student loan', show: 'Maya Speaks Money', seconds: 1476, audio: 'https://feeds.example/ep12.mp3', art: 'https://i.scdn.co/image/ep12', releasedAt: null };
    const fetcher = vi.fn(async (input: RequestInfo | URL) => (String(input).includes(encodeURIComponent('7ywcdUyAXA3dNFKU4xjFeY'))
      ? new Response(JSON.stringify({ episode: read })) : new Response('{}', { status: 404 })));
    vi.stubGlobal('fetch', fetcher);
    const played = vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(() => Promise.resolve());
    vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});
    onTestFinished(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });
    const podcast = {
      videos: [
        { url: 'https://open.spotify.com/episode/7ywcdUyAXA3dNFKU4xjFeY', platform: 'spotify' as const, title: '#12 Budgeting on a student loan', thumbnail: 'data:image/png;base64,AAAA' },
        { url: 'https://open.spotify.com/episode/1AbcDefGhiJklMnoPqrStu', platform: 'spotify' as const, title: null, thumbnail: null },
      ],
      posts: [],
      messages: [],
      channels: [],
      pictures: [],
      stats: [],
    };
    render(<CreatorMatchesScreen campaignId="real" creators={[matchCreator(match({ platform: 'podcast', audience: '12K listeners', showcase: podcast }), 0)]} demo={false} onDecide={vi.fn()} onFinalize={vi.fn()} />);
    const dots = screen.getByRole('group', { name: '@mayaspeaks’s work' });
    expect(within(dots).getAllByRole('button').map(dot => dot.getAttribute('aria-label'))).toEqual(['Show the one before', 'Show episode 1 of 2', 'Show episode 2 of 2', 'Show the next one']);
    // It opens on the first episode: the dashboard's CD, its art printed on the disc. Its title is not written under the dots.
    expect(within(dots).queryByText('#12 Budgeting on a student loan')).toBeNull();
    expect(within(dots).getByText('Episode 1 of 2').className).toBe('sr-only');
    expect(fetcher).toHaveBeenCalledWith('/api/affiliate-channel/episode?url=' + encodeURIComponent(podcast.videos[0]!.url), expect.objectContaining({ credentials: 'same-origin' }));
    await waitFor(() => expect(document.querySelector('.home-disc audio')?.getAttribute('src')).toBe(read.audio));
    const play = screen.getByRole('button', { name: 'Play #12 Budgeting on a student loan' });
    const disc = play.closest('.home-disc')!;
    expect(disc.closest('.home-live__media')).toBeTruthy();
    expect(disc.querySelector('img.home-disc__print')?.getAttribute('src')).toBe('data:image/png;base64,AAAA');
    expect(disc.querySelector('.home-disc__by')?.textContent).toBe('Maya Speaks Money');
    expect(disc.querySelector('.home-disc__total')?.textContent).toBe(' / 24:36');
    // Pressed, it plays the whole episode itself, here: nothing of Spotify's is put in the page.
    await user.click(play);
    expect(played).toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Pause #12 Budgeting on a student loan' })).toHaveAttribute('aria-pressed', 'true');
    expect(document.querySelector('iframe')).toBeNull();
    // One with no title of its own is named for what it is; one whose sound was not found opens where it was posted.
    await user.click(within(dots).getByRole('button', { name: 'Show episode 2 of 2' }));
    expect(await screen.findByRole('link', { name: 'Open Spotify episode 2 where it was posted, in a new tab' })).toHaveAttribute('href', podcast.videos[1]!.url);
    expect(within(dots).getByText('Episode 2 of 2')).toBeTruthy();
    // A podcast has listeners.
    expect(screen.getAllByRole('term').map(term => [term.textContent, term.nextElementSibling?.textContent])).toEqual([['Listeners', '12K'], ['Total followers', '—'], ['Total all-time views', '—'], ['Their share', '30%']]);
  });

  it('draws an Apple Podcasts episode as the CD too, its show under its title', async () => {
    const read = { title: 'Marriage From Hell', show: 'Last Podcast on the Left', seconds: 3600, audio: 'https://feeds.example/marriage.mp3', art: null, releasedAt: null };
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ episode: read }))));
    vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});
    onTestFinished(() => { vi.unstubAllGlobals(); });
    const apple = { videos: [{ url: 'https://podcasts.apple.com/us/podcast/id1691595080?i=1000802299699', platform: 'apple' as const, title: 'Marriage From Hell', thumbnail: null }], posts: [], messages: [], channels: [], pictures: [], stats: [] };
    render(<CreatorMatchesScreen campaignId="real" creators={[matchCreator(match({ platform: 'podcast', showcase: apple }), 0)]} demo={false} onDecide={vi.fn()} onFinalize={vi.fn()} />);
    // One piece alone has no dots under it.
    expect(screen.queryByRole('group', { name: /’s work/ })).toBeNull();
    await waitFor(() => expect(document.querySelector('.home-disc audio')?.getAttribute('src')).toBe(read.audio));
    const disc = screen.getByRole('button', { name: 'Play Marriage From Hell' }).closest('.home-disc')!;
    expect([disc.querySelector('.home-disc__by')?.textContent, disc.querySelector('.home-disc__title')?.textContent]).toEqual(['Last Podcast on the Left', 'Marriage From Hell']);
    // No art read or kept: the disc's own blank print, never Apple's player.
    expect(disc.querySelector('.home-disc__print--none')).toBeTruthy();
    expect(document.querySelector('iframe')).toBeNull();
  });

  it('draws a post as the dashboard’s post card, and opens it whole to read', async () => {
    const user = userEvent.setup();
    const post = (over: object) => ({
      url: 'https://mayaspeaks.example/budgeting', title: 'Budgeting on a student loan', site: 'Maya Speaks', publishedAt: '2026-11-01T09:00:00.000Z', cover: 'data:image/png;base64,AAAA',
      body: [{ kind: 'heading' as const, text: 'Start with rent' }, { kind: 'paragraph' as const, text: 'Rent comes first, then food.' }, { kind: 'number' as const, text: 'Open a budget' }, { kind: 'quote' as const, text: 'Every pound has a job.' }],
      cut: false, ...over,
    });
    const writer = { videos: [], posts: [post({}), post({ url: 'https://mayaspeaks.example/long', title: 'A long one', cover: null, cut: true })], messages: [], channels: [], pictures: [], stats: [] };
    render(<CreatorMatchesScreen campaignId="real" creators={[matchCreator(match({ platform: 'newsletter', showcase: writer }), 0)]} demo={false} onDecide={vi.fn()} onFinalize={vi.fn()} />);
    const dots = screen.getByRole('group', { name: '@mayaspeaks’s work' });
    expect(within(dots).getAllByRole('button').map(dot => dot.getAttribute('aria-label'))).toEqual(['Show the one before', 'Show post 1 of 2', 'Show post 2 of 2', 'Show the next one']);
    // The dashboard's written card (2026-12-08): the blog it is from, its title, its date, and its own picture across the foot.
    const card = screen.getByRole('button', { name: 'Read Budgeting on a student loan' });
    expect(card.classList.contains('home-live__media--outlined')).toBe(true);
    expect(card.textContent).toBe('Maya SpeaksBudgeting on a student loanNov 1, 2026');
    expect(card.querySelector('img.home-live__written-picture')).toHaveAttribute('src', 'data:image/png;base64,AAAA');
    await user.click(card);
    const reader = screen.getByRole('dialog', { name: 'Budgeting on a student loan' });
    expect(within(reader).getByText('Maya Speaks · Nov 1, 2026 · 1 min read')).toBeTruthy();
    expect(within(reader).getByText('By @mayaspeaks')).toBeTruthy();
    expect(within(reader).getByRole('heading', { name: 'Start with rent' })).toBeTruthy();
    expect(within(reader).getByText('Rent comes first, then food.')).toBeTruthy();
    expect(within(reader).getByRole('listitem').textContent).toBe('Open a budget');
    expect(within(reader).getByText('Every pound has a job.').closest('blockquote')).toBeTruthy();
    expect(within(reader).getByRole('link', { name: 'Open it on their blog' }).getAttribute('href')).toBe('https://mayaspeaks.example/budgeting');
    await user.click(within(reader).getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    // A post kept only in part says where the rest is. One with no picture of its own has the dashboard's typewriter.
    await user.click(within(dots).getByRole('button', { name: 'Show post 2 of 2' }));
    expect(screen.getByRole('button', { name: 'Read A long one' }).querySelector('img.home-live__written-picture.is-none')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Read A long one' }));
    expect(within(screen.getByRole('dialog', { name: 'A long one' })).getByRole('link', { name: 'Read the rest on their blog' })).toBeTruthy();
  });

  it('draws a community message as the dashboard’s message card, and a mark for each platform they are on', async () => {
    const user = userEvent.setup();
    const community = {
      videos: [], posts: [], pictures: [], stats: [{ label: 'Average views', value: '320K' }],
      messages: [
        { community: 'discord' as const, text: 'New finance tool just released.\nYou all get a discount.', username: '@maya', photo: 'data:image/png;base64,AAAA', url: null },
        { community: 'x' as const, text: 'just setting up my twttr', username: '@jack', photo: null, url: 'https://x.com/jack/status/20' },
      ],
      channels: [
        { platform: 'tiktok' as const, url: 'https://www.tiktok.com/@maya', handle: null, audience: '1.2M followers' },
        { platform: 'x' as const, url: 'https://x.com/maya', handle: null, audience: null },
      ],
    };
    render(<CreatorMatchesScreen campaignId="real" creators={[matchCreator(match({ showcase: community, profileUrl: 'https://www.youtube.com/@mayaspeaks' }), 0)]} demo={false} onDecide={vi.fn()} onFinalize={vi.fn()} />);
    const dots = screen.getByRole('group', { name: '@mayaspeaks’s work' });
    expect(within(dots).getAllByRole('button').map(dot => dot.getAttribute('aria-label'))).toEqual(['Show the one before', 'Show message 1 of 2', 'Show message 2 of 2', 'Show the next one']);
    // A pasted message, as the dashboard's message card (2026-12-08): Discord's mark on Discord's colour, their picture
    // there and its words. Pressed, it opens big in the dashboard's post viewer.
    const first = screen.getByRole('button', { name: 'Open the message on Discord' });
    expect(['home-live__media--discord', 'home-live__media--community-discord'].every(look => first.classList.contains(look))).toBe(true);
    expect(first.textContent).toBe('“New finance tool just released.\nYou all get a discount.”');
    expect(first.querySelector('img.home-live__discord-avatar')?.getAttribute('src')).toBe('data:image/png;base64,AAAA');
    expect(first.querySelector('svg.home-live__discord-logo')).toBeTruthy();
    await user.click(first);
    expect(within(screen.getByRole('dialog', { name: '@maya’s message on Discord' })).getByText(/New finance tool/)).toBeTruthy();
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    // A post on X is X's own dark post; opened, the way to it on X is under it.
    await user.click(within(dots).getByRole('button', { name: 'Show message 2 of 2' }));
    const post = screen.getByRole('button', { name: 'Open @jack’s post on X' });
    expect(post.querySelector('.home-x .home-x__text')?.textContent).toBe('just setting up my twttr');
    await user.click(post);
    const opened = within(screen.getByRole('dialog', { name: '@jack’s post on X' })).getByRole('link', { name: 'Open on X' });
    expect([opened.getAttribute('href'), opened.getAttribute('target')]).toEqual(['https://x.com/jack/status/20', '_blank']);
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    // Under their name: a mark for their own channel and one for each other platform, with nothing written beside them.
    const own = screen.getByRole('link', { name: '@mayaspeaks on YouTube, opens in a new tab' });
    expect(own.textContent).toBe('');
    expect(screen.getByRole('link', { name: '@mayaspeaks on TikTok, opens in a new tab' }).getAttribute('href')).toBe('https://www.tiktok.com/@maya');
    expect(screen.getByRole('link', { name: '@mayaspeaks on X, opens in a new tab' }).getAttribute('href')).toBe('https://x.com/maya');
    // Their audience on another platform joins the numbers, after their own.
    expect(screen.getAllByRole('term').map(term => [term.textContent, term.nextElementSibling?.textContent]))
      .toEqual([['YouTube subscribers', '250K'], ['TikTok followers', '1.2M'], ['Average views', '320K'], ['Total followers', '≈ 1.45M'], ['Total all-time views', '—'], ['Their share', '30%']]);
  });

  it('says each of their numbers once, and draws each place they are found once (owner, 2026-11-20)', () => {
    const errors = vi.spyOn(console, 'error');
    const rows = () => screen.getAllByRole('term').map(term => [term.textContent, term.nextElementSibling?.textContent]);
    const onTikTok = { platform: 'tiktok', audience: '61.9K followers', profileUrl: 'https://www.tiktok.com/@mayaspeaks' };
    const draw = (over: Partial<AffiliateShowcase>) => {
      cleanup();
      render(<CreatorMatchesScreen campaignId="real" creators={[matchCreator(match({ ...onTikTok, showcase: { ...showcase, ...over } }), 0)]} demo={false} onDecide={vi.fn()} onFinalize={vi.fn()} />);
    };

    // What the Founder was shown: their audience, and under it a number somebody typed with the word Followers.
    draw({ stats: [{ label: 'Followers', value: '61.9K' }, { label: 'Average views', value: '320K' }] });
    expect(rows()).toEqual([['Followers', '61.9K'], ['Average views', '320K'], ['Total followers', '≈ 61.9K'], ['Total all-time views', '—'], ['Their share', '30%']]);

    // Their own channel again among their other platforms, however its link is written: not a second row, and not a
    // second mark under their name. Another platform beside it keeps both.
    draw({
      channels: [
        { platform: 'tiktok' as const, url: 'http://tiktok.com/@MayaSpeaks/?lang=en', handle: null, audience: '61.9K followers' },
        { platform: 'youtube' as const, url: 'https://www.youtube.com/@mayaspeaks', handle: null, audience: '12K subscribers' },
      ],
    });
    expect(rows()).toEqual([['Followers', '61.9K'], ['YouTube subscribers', '12K'], ['Average views', '320K'], ['Engagement rate', '4.1%'], ['Total followers', '≈ 73.9K'], ['Total all-time views', '—'], ['Their share', '30%']]);
    expect(screen.getAllByRole('link', { name: '@mayaspeaks on TikTok, opens in a new tab' })).toHaveLength(1);
    expect(screen.getAllByRole('link', { name: '@mayaspeaks on YouTube, opens in a new tab' })).toHaveLength(1);

    // No label twice, whatever was typed: the first to say it keeps it, and their share is always the last row's.
    draw({
      stats: [{ label: 'Average views', value: '320K' }, { label: ' average  views', value: '1' }, { label: 'Their share', value: '99%' }, { label: 'TikTok followers', value: '61.9K' }],
      channels: [
        { platform: 'youtube' as const, url: 'https://www.youtube.com/@mayaspeaks', handle: null, audience: '12K subscribers' },
        { platform: 'youtube' as const, url: 'https://www.youtube.com/@mayaspeaks/', handle: null, audience: '12K subscribers' },
      ],
    });
    expect(rows()).toEqual([['TikTok followers', '61.9K'], ['YouTube subscribers', '12K'], ['Average views', '320K'], ['Total followers', '≈ 73.9K'], ['Total all-time views', '—'], ['Their share', '30%']]);
    expect(screen.getAllByRole('link', { name: '@mayaspeaks on YouTube, opens in a new tab' })).toHaveLength(1);
    // So no two of them share a key.
    expect(errors.mock.calls.filter(call => String(call[0]).includes('same key'))).toEqual([]);
    errors.mockRestore();
  });

  it('opens each affiliate on their first piece again, whatever the last one was showing', async () => {
    const user = userEvent.setup();
    const creators = [matchCreator(match({ showcase }), 0), matchCreator(match({ associationId: 'assoc-2', handle: '@second', showcase }), 1)];
    render(<CreatorMatchesScreen campaignId="real" creators={creators} demo={false} onDecide={vi.fn()} onFinalize={vi.fn()} />);
    await user.click(screen.getByRole('button', { name: 'Show video 2 of 3' }));
    await user.click(screen.getByRole('button', { name: 'Play TikTok video 2' }));
    await user.click(screen.getByRole('button', { name: 'View @second' }));
    expect(document.querySelector('iframe')).toBeNull();
    expect(within(screen.getByRole('group', { name: '@second’s work' })).getByRole('button', { name: 'Show video 1 of 3' }).getAttribute('aria-current')).toBe('true');
  });
});

describe('affiliate parade', () => {
  it('counts the affiliates Proovd actually set', () => {
    expect(paradeLines(6)).toEqual(['You’re about to choose from', 'your 6 creators!']);
    expect(paradeLines(2)[1]).toBe('your 2 creators!');
    expect(paradeLines(1)).toEqual(['You’re about to meet', 'your creator!']);
    // Nobody set yet: no number is promised.
    expect(paradeLines(0).join(' ')).toBe('Your creators are on their way!');
  });
});
