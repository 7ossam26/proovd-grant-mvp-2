/**
 * The Founder's homepage before there is anything to count (2026-11-17): the
 * "Your creators are …" screen until an affiliate hands in a post, read from
 * the campaign's real posts and matches; and the Founder's own picture beside
 * their shop's name.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import * as api from './api.js';
import { FounderHome, waitingGroups } from './FounderHome.js';

vi.mock('../founder-flow/referenceWalkthrough.js', async original => ({ ...(await original<Record<string, unknown>>()), PITCH_DEMO: true }));

afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); window.sessionStorage.clear(); window.localStorage.clear(); });

const match = (id: string, platform: string, photo: string | null = `/x/${id}.webp`): api.FounderMatch => ({
  associationId: id, handle: `@${id}`, photo, platform, audience: null, niche: null, bio: null, percent: 35,
  decision: 'accept', affiliateDecision: 'accept', state: 'matched',
});

function home(posts: number, avatar: string | null, status = 'passed') {
  vi.spyOn(api, 'fetchWorkspace').mockResolvedValue({ workspace: { businessName: 'Maya Labs' } } as never);
  vi.spyOn(api, 'fetchFounderDetails').mockResolvedValue({ details: { name: 'Maya', username: 'maya', phone: null, dateOfBirth: null, avatar, avatarSuggestion: null } } as never);
  vi.spyOn(api, 'fetchCreatorPosts').mockResolvedValue({ posts: Array.from({ length: posts }, (_, i) => ({ submissionId: `s${i}`, status })) } as never);
  // Not live yet: only the Founder can see their page.
  vi.spyOn(api, 'listCampaigns').mockResolvedValue({ campaigns: [{ campaignId: 'c-1', status: 'ready_to_launch', type: 'pre_build', listingPaid: true, highEffort: null }] } as never);
  vi.spyOn(api, 'fetchMatches').mockResolvedValue({ matches: [match('cam', 'youtube'), match('tess', 'tiktok'), match('nora', 'newsletter'), match('gone', 'instagram')].map(m => (m.associationId === 'gone' ? { ...m, state: 'ended' } : m)) } as never);
  const router = createMemoryRouter([{ path: 'campaigns/:campaignId/home', element: <FounderHome /> }], { initialEntries: ['/campaigns/c-1/home'] });
  render(<RouterProvider router={router} />);
}

describe('the homepage with nothing to count yet', () => {
  it('says who is at work until a post is in, with the Founder’s own picture', async () => {
    home(0, 'preset:03');
    const title = await screen.findByRole('heading', { name: /Your creators are/ });
    expect(title.textContent).toContain('Posting');
    expect(screen.getByText('once you have any views, clicks, or backers your dashboard will be available')).toBeTruthy();
    expect(document.querySelectorAll('.home-wait__photo')).toHaveLength(2);
    expect(document.querySelector('.home__avatar')?.getAttribute('src')).toBe('/assets/avatars/avatar-03.webp');
    expect(document.querySelector('.home__shop-name')?.textContent).toBe('Maya Labs’s Shop');
    // The link under it opens the campaign page as a backer sees it, in a tab of its own.
    const link = screen.getByRole('link', { name: 'Open your campaign page as a backer sees it' });
    expect([link.getAttribute('href'), link.getAttribute('target')]).toEqual(['/campaigns/c-1/page', '_blank']);
  });

  it('keeps waiting while a post is only handed in: it is Proovd’s to approve first', async () => {
    home(1, null, 'submitted');
    expect((await screen.findByRole('heading', { name: /Your creators are/ })).textContent).toContain('Posting');
  });

  it('says what opens Money Raised and Backers Feedback, each in its own words', async () => {
    window.sessionStorage.setItem('proovd:founder-home:c-1:page', 'money');
    home(0, null);
    // Read as the sentence it is, with the word in the box as one word.
    expect(await screen.findByRole('heading', { name: 'Your money is Warming up' })).toBeTruthy();
    expect(screen.getByText('once a post is approved and your first backer comes in, the money you’ve raised will show here')).toBeTruthy();
    // Joined to Proovd's own stickers, never to pictures of backers nobody has yet.
    expect([...document.querySelectorAll('.home-wait__photo')].map(photo => [photo.getAttribute('src'), photo.hasAttribute('data-sticker')])).toEqual([['/assets/piggy-mint.webp', true], ['/assets/dollar-sticker.webp', true]]);
  });

  it('opens the dashboard once Proovd has approved an affiliate’s post', async () => {
    home(1, null);
    await screen.findByRole('img', { name: /total/ });
    expect(document.querySelector('.home-wait')).toBeNull();
    // No picture of their own: a neutral one, never the sample's diver.
    expect(document.querySelector('.home__avatar')?.getAttribute('src')).toBe('/assets/avatar.webp');
  });

  // 2026-11-20: Admin can remove a post it had accepted. With none left there is nothing to count again.
  it('says who is at work again when the only accepted post is removed while the page is open', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    home(1, null);
    await screen.findByRole('img', { name: /total/ });
    expect(document.querySelector('.home-wait')).toBeNull();
    // A removed post is no longer in the Founder's list at all, and the sim's day is where Admin left it.
    vi.spyOn(api, 'fetchCreatorPosts').mockResolvedValue({ posts: [], simDay: 3 } as never);
    await act(() => vi.advanceTimersByTimeAsync(8_500));
    expect((await screen.findByRole('heading', { name: /Your creators are/ })).textContent).toContain('Posting');
    expect(screen.queryByRole('img', { name: /total/ })).toBeNull();
  });

  it('groups the affiliates by what they are doing, leaving out partnerships that ended', () => {
    const groups = waitingGroups([match('cam', 'youtube'), match('pod', 'podcast_host', null), match('nora', 'newsletter'), { ...match('x', 'tiktok'), state: 'ended' }]);
    expect(groups.map(group => [group.word, group.photos.length])).toEqual([['Posting', 1], ['Writing', 1], ['Recording', 1]]);
    expect(groups[2]!.photos[0]!.src).toBe('/assets/avatar.webp');
    expect(waitingGroups([]).map(group => group.word)).toEqual(['Posting', 'Writing']);
  });
});
