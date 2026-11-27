import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { CreatorMatchesScreen, matchCreator } from './CreatorMatchesStep.js';
import type { FounderMatch } from '../founder/api.js';

/* Choose your affiliates on a phone (2026-11-27): one affiliate a screen, their work in a row, no Finalize and no Back;
   the bar's middle says which of them this is and opens all of them; an answer goes on to the next, the last one
   closes the matches; "more" holds their words and Schedule a call. */

const PHONE = '(max-width: 600px)';
let restore = () => {};
beforeEach(() => {
  sessionStorage.clear();
  const original = window.matchMedia;
  window.matchMedia = ((query: string) => ({
    matches: query === PHONE, media: query, onchange: null,
    addEventListener: () => {}, removeEventListener: () => {}, addListener: () => {}, removeListener: () => {}, dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia;
  restore = () => { window.matchMedia = original; };
});
afterEach(() => { cleanup(); restore(); });

const match = (over: Partial<FounderMatch> = {}): FounderMatch => ({
  associationId: 'assoc-1', handle: '@mayaspeaks', photo: null, platform: 'youtube', audience: '250K subscribers',
  niche: 'Finance for students', bio: 'Short videos about money for students.', percent: 30,
  decision: null, affiliateDecision: null, state: 'waiting', ...over,
});
const showcase = {
  videos: [
    { url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ', platform: 'youtube' as const, title: 'How I budget', thumbnail: 'https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg' },
    { url: 'https://www.tiktok.com/@mayaspeaks/video/7137423965982592302', platform: 'tiktok' as const, title: null, thumbnail: null },
  ],
  posts: [], messages: [], channels: [], captions: [],
  pictures: ['data:image/png;base64,AAAA'],
  stats: [{ label: 'Average views', value: '320K' }],
};

describe('creator matches on a phone', () => {
  it('sets one affiliate out on the screen, with their words and Schedule a call in "more"', async () => {
    const user = userEvent.setup();
    const creators = [matchCreator(match({ showcase }), 0), matchCreator(match({ associationId: 'assoc-2', handle: '@second' }), 1)];
    const { container } = render(<CreatorMatchesScreen campaignId="real" creators={creators} demo={false} onDecide={vi.fn()} onFinalize={vi.fn()} />);
    expect(screen.getByRole('heading', { name: '@mayaspeaks' })).toBeTruthy();
    expect(screen.getByText('Finance for students')).toBeTruthy();
    // Every piece at once, in a row to swipe through, not one at a time behind dots.
    const shelf = screen.getByRole('list', { name: '@mayaspeaks’s work' });
    expect(within(shelf).getAllByRole('listitem').map(item => item.getAttribute('aria-label'))).toEqual(['Video 1 of 2', 'Video 2 of 2', 'Picture 1']);
    expect(container.querySelector('.creator-matches__dots')).toBeNull();
    expect(within(screen.getByLabelText('Affiliate statistics')).getByText('320K')).toBeTruthy();
    // No Finalize, no Back, and no Schedule a call on the screen itself (owner).
    expect(screen.queryByRole('button', { name: 'Finalize' })).toBeNull();
    expect(screen.queryByRole('button', { name: /^Back/ })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Schedule a call' })).toBeNull();
    // The bar's middle: which of them this is.
    expect(screen.getByRole('button', { name: 'Your matches: 1 of 2' }).textContent).toContain('1/2');

    // "More": their words whole, and the way to ask for a call.
    await user.click(screen.getByRole('button', { name: 'More about @mayaspeaks, and Schedule a call' }));
    const about = screen.getByRole('dialog', { name: '@mayaspeaks' });
    expect(within(about).getByText('Short videos about money for students.')).toBeTruthy();
    await user.click(within(about).getByRole('button', { name: 'Schedule a call' }));
    expect(screen.getByRole('dialog', { name: 'Schedule a call' })).toBeTruthy();
  });

  it('goes on after an answer, back to any of them from the bar, and closes after the last', async () => {
    const user = userEvent.setup();
    const onDecide = vi.fn().mockResolvedValue(undefined);
    const onFinalize = vi.fn();
    const creators = [matchCreator(match(), 0), matchCreator(match({ associationId: 'assoc-2', handle: '@second', niche: 'Budgeting' }), 1)];
    render(<CreatorMatchesScreen campaignId="real" creators={creators} demo={false} onDecide={onDecide} onFinalize={onFinalize} onBack={vi.fn()} />);

    await user.click(screen.getByRole('button', { name: 'Accept' }));
    expect(onDecide).toHaveBeenLastCalledWith(creators[0], 'accepted');
    expect(screen.getByRole('button', { name: 'Accepted' }).getAttribute('aria-pressed')).toBe('true');
    await waitFor(() => expect(screen.getByRole('heading', { name: '@second' })).toBeTruthy(), { timeout: 2000 });
    expect(screen.getByRole('button', { name: 'Your matches: 2 of 2' })).toBeTruthy();
    expect(onFinalize).not.toHaveBeenCalled();

    // The bar opens all of them, by your answer; one opens their profile.
    await user.click(screen.getByRole('button', { name: 'Your matches: 2 of 2' }));
    const list = screen.getByRole('dialog', { name: '2 affiliates' });
    expect(within(list).getByText('1 accepted · 0 passed · 1 left')).toBeTruthy();
    expect(within(within(list).getByRole('region', { name: 'Accepted' })).getByText('@mayaspeaks')).toBeTruthy();
    expect(within(within(list).getByRole('region', { name: 'Still to answer' })).getByText('@second')).toBeTruthy();
    await user.click(within(list).getByRole('button', { name: /@mayaspeaks/ }));
    await waitFor(() => expect(screen.getByRole('heading', { name: '@mayaspeaks' })).toBeTruthy());
    expect(screen.getByRole('button', { name: 'Accepted' }).getAttribute('aria-pressed')).toBe('true');

    // The answer given, tapped again, keeps it and goes on without saving anything.
    await user.click(screen.getByRole('button', { name: 'Accepted' }));
    expect(onDecide).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(screen.getByRole('heading', { name: '@second' })).toBeTruthy());

    // The last one answered, with everyone answered, the matches close by themselves.
    await user.click(screen.getByRole('button', { name: 'Pass' }));
    expect(onDecide).toHaveBeenLastCalledWith(creators[1], 'passed');
    await waitFor(() => expect(onFinalize).toHaveBeenCalledTimes(1), { timeout: 2000 });
  });
});
