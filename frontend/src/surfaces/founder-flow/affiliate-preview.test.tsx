import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AffiliatePreview, metricRows } from './AffiliatePreview.js';
import { repeatsAudience } from '../../lib/audienceStats.js';
import { matchCreator } from './CreatorMatchesStep.js';
import type { FounderMatch } from '../founder/api.js';

afterEach(cleanup);

const match = (over: Partial<FounderMatch> = {}): FounderMatch => ({
  associationId: 'preview', handle: '@mayaspeaks', photo: null, platform: 'tiktok', profileUrl: 'https://www.tiktok.com/@mayaspeaks',
  audience: '61.9K followers', niche: 'Finance for students', bio: 'Short videos about money for students.', percent: 30,
  decision: null, affiliateDecision: null, state: 'waiting', ...over,
});

const showcase = {
  videos: [
    { url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ', platform: 'youtube' as const, title: 'How I budget', thumbnail: 'https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg' },
    { url: 'https://www.tiktok.com/@mayaspeaks/video/7137423965982592302', platform: 'tiktok' as const, title: null, thumbnail: null },
  ],
  posts: [],
  messages: [{ community: 'discord' as const, text: 'New finance tool just released.', username: '@maya', photo: null, url: null }],
  pictures: ['data:image/png;base64,AAAA'],
  captions: ['The club’s 1st meeting'],
  stats: [{ label: 'Average views', value: '320K' }, { label: 'Engagement rate', value: '4.1%' }],
  channels: [
    { platform: 'youtube' as const, url: 'https://www.youtube.com/@mayaspeaks', handle: null, audience: '12K subscribers' },
    { platform: 'x' as const, url: 'https://x.com/maya', handle: null, audience: null },
  ],
};

const rowsOf = (over: Partial<FounderMatch>) => metricRows(matchCreator(match(over), 0)).map(row => [row.label, row.value]);
const stat = (label: string, value = '1') => ({ label, value });
const none = { videos: [], posts: [], messages: [], pictures: [], stats: [], channels: [] };

describe('repeatsAudience', () => {
  it('knows a general word for an audience, however it is dressed', () => {
    for (const label of ['Followers', ' followers ', 'SUBSCRIBERS', 'Listeners', 'Readers', 'Members', 'Students', 'Follower', 'Total followers', 'Follower count', 'Followers count', 'total  Subscribers  count']) {
      expect([label, repeatsAudience(label)]).toEqual([label, true]);
    }
  });

  it('leaves every other number be', () => {
    for (const label of ['', 'Average views', 'Engagement rate', 'Posts a week', 'New followers', 'TikTok followers', 'Members who post', 'Count', 'Total']) {
      expect([label, repeatsAudience(label)]).toEqual([label, false]);
    }
  });
});

describe('metricRows', () => {
  it('is their audience and their share, with what Admin recorded between them', () => {
    expect(rowsOf({})).toEqual([['Followers', '61.9K'], ['Their share', '30%']]);
    expect(rowsOf({ showcase })).toEqual([['Followers', '61.9K'], ['YouTube subscribers', '12K'], ['Average views', '320K'], ['Engagement rate', '4.1%'], ['Their share', '30%']]);
    // An audience is under its channel's own word.
    expect(rowsOf({ platform: 'youtube', audience: '250K subscribers', profileUrl: null })).toEqual([['YouTube subscribers', '250K'], ['Their share', '30%']]);
  });

  it('shows the period for Spotify listeners on a main or additional podcast', () => {
    const url = 'https://open.spotify.com/show/2MAi0BvDc6GTFvKFPXnkCL';
    const preview = render(<AffiliatePreview match={match({ platform: 'podcast', profileUrl: url })} />);
    expect(preview.container.querySelector(`a[href="${url}"] img`)).toHaveAttribute('src', '/assets/social-spotify.svg');
    const audience = '12,500+ monthly listeners';
    expect(rowsOf({ platform: 'podcast', profileUrl: url, audience })).toContainEqual(['Spotify monthly listeners', '12.5K+']);
    expect(rowsOf({ showcase: { ...none, channels: [{ platform: 'podcast', handle: null, url, audience }] } }))
      .toContainEqual(['Spotify monthly listeners', '12.5K+']);
  });

  it('shows the manual audience once and keeps separate figures for other audiences', () => {
    expect(rowsOf({ showcase: { ...none, stats: [stat(' Followers ', '268.7K'), stat('Average views', '320K')] } }))
      .toEqual([['Followers', '268.7K'], ['Average views', '320K'], ['Their share', '30%']]);
    expect(rowsOf({ platform: 'youtube', showcase: { ...none, stats: [stat('Subscribers', '268,700'), stat('Members', '500')] } }))
      .toEqual([['Subscribers', '268,700'], ['Members', '500'], ['Their share', '30%']]);
    expect(rowsOf({ platform: 'social_creator', showcase: { ...none, stats: [stat('TikTok followers', '0'), stat('YouTube subscribers', '9K')] } }))
      .toEqual([['TikTok followers', '0'], ['YouTube subscribers', '9K'], ['Their share', '30%']]);
  });

  it('leaves out another platform that is their own channel again, and keeps one that is not', () => {
    const channel = (url: string, audience: string | null = '61.9K followers', platform: 'tiktok' | 'youtube' = 'tiktok') => ({ platform, url, handle: null, audience });
    // The same link, whatever its protocol, `www.`, closing slash, capitals or tracking.
    for (const url of ['https://www.tiktok.com/@mayaspeaks', 'http://tiktok.com/@MayaSpeaks/', 'tiktok.com/@mayaspeaks?lang=en', 'HTTPS://WWW.TIKTOK.COM/@mayaspeaks#top']) {
      expect([url, rowsOf({ showcase: { ...none, channels: [channel(url)] } })]).toEqual([url, [['Followers', '61.9K'], ['Their share', '30%']]]);
    }
    // A second account on the same platform is not their own channel again.
    expect(rowsOf({ showcase: { ...none, channels: [channel('https://www.tiktok.com/@mayaclips', '8K followers')] } })).toEqual([['Followers', '61.9K'], ['TikTok followers', '8K'], ['Their share', '30%']]);
    // One with no audience recorded has no number to show.
    expect(rowsOf({ showcase: { ...none, channels: [channel('https://www.youtube.com/@maya', null, 'youtube')] } })).toEqual([['Followers', '61.9K'], ['Their share', '30%']]);
  });

  it('never has one label on two rows: the first to say it keeps it, and the last row is their share', () => {
    const rows = rowsOf({
      showcase: {
        ...none,
        channels: [
          { platform: 'youtube', url: 'https://www.youtube.com/@maya', handle: null, audience: '12K subscribers' },
          { platform: 'youtube', url: 'https://www.youtube.com/@mayatwo', handle: null, audience: '3K subscribers' },
        ],
        stats: [stat('Average views', '320K'), stat('AVERAGE  views ', '2'), stat('YouTube subscribers', '99'), stat('Their share', '99%'), stat('Posts a week', '3')],
      },
    });
    expect(rows).toEqual([['Followers', '61.9K'], ['YouTube subscribers', '12K'], ['Average views', '320K'], ['Posts a week', '3'], ['Their share', '30%']]);
    expect(new Set(rows.map(row => row[0])).size).toBe(rows.length);
    // A number with half of it missing, as one is while it is being typed, is not a row.
    expect(rowsOf({ showcase: { ...none, stats: [stat('', '5'), stat('Posts a week', ' '), stat('Average likes', '18K')] } })).toEqual([['Followers', '61.9K'], ['Average likes', '18K'], ['Their share', '30%']]);
  });

  it('holds six rows at most, their other platforms before what Admin recorded', () => {
    const channels = (['youtube', 'instagram', 'x', 'twitch'] as const).map(platform => ({ platform, url: `https://example.com/${platform}`, handle: null, audience: '1K' }));
    const stats = [stat('A'), stat('B'), stat('C'), stat('D')];
    expect(rowsOf({ showcase: { ...none, channels, stats } }).map(row => row[0])).toEqual(['Followers', 'YouTube subscribers', 'Instagram followers', 'X followers', 'Twitch followers', 'Their share']);
    expect(rowsOf({ showcase: { ...none, channels: channels.slice(0, 2), stats } }).map(row => row[0])).toEqual(['Followers', 'YouTube subscribers', 'Instagram followers', 'A', 'B', 'Their share']);
  });

  it('keeps a sample profile’s own three', () => {
    expect(metricRows({ id: 'sample', name: 'David', handle: '@dave', avatar: '', portrait: '', followers: '96K', reach: '410K', engagement: '9.2%', bio: '', socials: [] }))
      .toEqual([{ key: 'audience', label: 'Followers', value: '96K' }, { key: 'stat:reach', label: 'Reach', value: '410K' }, { key: 'stat:engagement', label: 'Engagement', value: '9.2%' }]);
  });
});

describe('AffiliatePreview', () => {
  it('counts a manual follower figure once, respects an explicit total and restores the imported count when cleared', () => {
    const profile = (stats: { label: string; value: string }[]) => match({ showcase: { ...none, stats,
      reach: { audience: '61.9K followers' }, channels: [{ platform: 'youtube', url: 'https://www.youtube.com/@maya', handle: null, audience: '12K subscribers' }] } });
    const manual = stat('Followers', '268.7K');
    const preview = render(<AffiliatePreview match={profile([manual])} />);
    const rows = within(screen.getByLabelText('Affiliate statistics'));
    expect(rows.getAllByText('Followers')).toHaveLength(1);
    expect(rows.getByText('Followers').nextElementSibling).toHaveTextContent('268.7K');
    expect(rows.getByText('Total followers').nextElementSibling).toHaveTextContent('≈ 280.7K');
    preview.rerender(<AffiliatePreview match={profile([manual, stat('Total followers', '300K')])} />);
    expect(rows.getByText('Total followers').nextElementSibling).toHaveTextContent('300K');
    preview.rerender(<AffiliatePreview match={profile([])} />);
    expect(rows.getByText('Followers').nextElementSibling).toHaveTextContent('61.9K');
    expect(rows.getByText('Total followers').nextElementSibling).toHaveTextContent('≈ 73.9K');
  });

  it('hides each card statistic independently while the channel figures still count toward totals', () => {
    const card = render(<AffiliatePreview match={match({ showcase })} />);
    const keys = ['audience', 'channel:youtube', 'stat:average views', 'stat:engagement rate', 'share'];
    const labels = ['Followers', 'YouTube subscribers', 'Average views', 'Engagement rate', 'Their share'];
    for (const [idx, key] of keys.entries()) {
      card.rerender(<AffiliatePreview match={match({ showcase: { ...showcase, reach: { hiddenStats: [key] } } })} />);
      const stats = within(screen.getByLabelText('Affiliate statistics'));
      expect(stats.queryByText(labels[idx]!)).toBeNull();
      for (const other of labels.filter(label => label !== labels[idx])) expect(stats.getByText(other)).toBeVisible();
      expect(stats.getByText('Total followers')).toBeVisible();
    }
    card.rerender(<AffiliatePreview match={match({ showcase: { ...showcase, reach: { hiddenStats: keys, showViews: false, showFollowers: false } } })} />);
    expect(screen.queryByLabelText('Affiliate statistics')).toBeNull();
  });

  it('combines views from pasted posts with other accounts and prefers a known lifetime count', () => {
    const channels = [{ platform: 'youtube' as const, url: 'https://www.youtube.com/@other', handle: null, audience: null, lifetimeViews: 2_000_000 }];
    const views = { Reel001: 1_200_000, Reel002: 400 };
    const card = render(<AffiliatePreview match={match({ showcase: { ...none, channels, reach: { postViews: views } } })} />);
    expect(screen.getByText('3.2M+')).toBeVisible();
    expect(screen.getByText('Known views')).toBeVisible();
    card.rerender(<AffiliatePreview match={match({ showcase: { ...none, channels, reach: { postViews: views, lifetimeViews: 2_500_000 } } })} />);
    expect(screen.getByText('4.5M')).toBeVisible();
    expect(screen.getByText('Total all-time views')).toBeVisible();
  });

  it('labels partial TikTok coverage on the founder card', () => {
    const postViews = Object.fromEntries(Array.from({ length: 10 }, (_, i) => [String(7100000000000000000n + BigInt(i)), 1000]));
    render(<AffiliatePreview match={match({ platform: 'tiktok', showcase: { ...none, reach: { postViews } } })} />);
    expect(screen.getByText('Known views').nextElementSibling).toHaveTextContent('10K+');
    expect(screen.queryByText('Total all-time views')).toBeNull();
  });

  it('keeps a previously entered total in the same switchable row', () => {
    const saved = { ...none, stats: [{ label: 'Total all-time views', value: '8,400' }] };
    const card = render(<AffiliatePreview match={match({ showcase: saved })} />);
    expect(screen.getAllByText('Total all-time views')).toHaveLength(1);
    expect(screen.getByText('8.4K')).toBeVisible();
    card.rerender(<AffiliatePreview match={match({ showcase: { ...saved, reach: { showViews: false } } })} />);
    expect(screen.queryByText('Total all-time views')).toBeNull();
    expect(screen.queryByText('8.4K')).toBeNull();
  });

  it('fills missing lifetime views on a saved affiliate from the account profile', async () => {
    const fetcher = vi.fn(async () => new Response(JSON.stringify({ lifetimeViews: 9174741 })));
    vi.stubGlobal('fetch', fetcher);
    try {
      render(<AffiliatePreview match={match({ platform: 'youtube', profileUrl: 'https://www.youtube.com/@legacy',
        showcase: { ...none } })} />);
      const stats = within(screen.getByLabelText('Affiliate statistics'));
      expect(await stats.findByText('9.17M')).toBeVisible();
      expect(fetcher).toHaveBeenCalledWith('/api/affiliate-channel/metrics?url=' + encodeURIComponent('https://www.youtube.com/@legacy'),
        expect.objectContaining({ credentials: 'same-origin' }));
    } finally { vi.unstubAllGlobals(); }
  });

  it('distinguishes a missing channel total from a reported zero', () => {
    const other = { platform: 'youtube' as const, url: 'https://www.youtube.com/@maya', handle: null, audience: '250K subscribers' };
    const profile = (views?: number) => match({ audience: '1,444 followers', showcase: { ...none,
      reach: { lifetimeViews: 1234567 }, channels: [{ ...other, lifetimeViews: views },
        { platform: 'tiktok', url: 'https://www.tiktok.com/@mayaspeaks/', handle: null, audience: '1,444 followers', lifetimeViews: 1234567 }] } });
    const ui = render(<AffiliatePreview match={profile()} />);
    const totals = within(screen.getByLabelText('Affiliate statistics'));
    expect(totals.getByText('Known views')).toBeVisible();
    expect(totals.getByText('Total followers')).toBeVisible();
    expect(totals.queryByText(/of \d+ channels/)).toBeNull();
    expect(totals.getByText('1.23M+')).toBeVisible();
    expect(totals.getByText('≈ 251.4K')).toBeVisible();
    ui.rerender(<AffiliatePreview match={profile(0)} />);
    expect(totals.getByText('Total all-time views')).toBeVisible();
    expect(totals.getByText('1.23M')).toBeVisible();
    ui.rerender(<AffiliatePreview match={profile(2000)} />);
    expect(totals.getByText('1.24M')).toBeVisible();
    const hidden = profile(2000);
    hidden.showcase!.reach = { ...hidden.showcase!.reach, showViews: false };
    ui.rerender(<AffiliatePreview match={hidden} />);
    expect(totals.queryByText('Total all-time views')).toBeNull();
    expect(totals.getByText('Total followers')).toBeVisible();
    hidden.showcase!.reach = { ...hidden.showcase!.reach, showFollowers: false };
    ui.rerender(<AffiliatePreview match={{ ...hidden }} />);
    expect(totals.queryByText('Total followers')).toBeNull();
  });

  it('shows a standalone X post with its author and original link, followed by a Facebook community card', async () => {
    const user = userEvent.setup();
    render(<AffiliatePreview match={match({ platform: 'x', showcase: { ...none, messages: [
      { community: 'x', text: 'A first look', username: '@maya', photo: null, url: 'https://x.com/maya/status/123' },
      { community: 'facebook', text: 'Next meetup', username: 'Maya', photo: null, url: null },
    ] } })} />);
    // X's own dark post, as the dashboard draws one; opened, the way to it on X is under it.
    const post = screen.getByRole('button', { name: 'Open @maya’s post on X' });
    expect(post.querySelector('.home-x__name-text')?.textContent).toBe('@maya');
    await user.click(post);
    expect(within(screen.getByRole('dialog', { name: '@maya’s post on X' })).getByRole('link', { name: 'Open on X' })).toHaveAttribute('href', 'https://x.com/maya/status/123');
    await user.keyboard('{Escape}');
    await user.click(screen.getByRole('button', { name: 'Show the next one' }));
    const facebook = screen.getByRole('button', { name: 'Open the message on Facebook' });
    expect(facebook.classList.contains('home-live__media--community-facebook')).toBe(true);
    expect(within(facebook).getByText(/Next meetup/)).toBeTruthy();
  });

  it('loads attachments for an older X post, preserves its edited text, and shows the next post’s own media', async () => {
    const user = userEvent.setup();
    const url = 'https://x.com/maya/status/123';
    const media = [
      { type: 'photo', url: 'https://pbs.twimg.com/media/photo.jpg', alt: 'The stage' },
      { type: 'video', url: 'https://video.twimg.com/clip.mp4', poster: 'https://pbs.twimg.com/media/still.jpg' },
      { type: 'gif', url: 'https://video.twimg.com/loop.mp4' },
    ];
    const fetcher = vi.fn(async (_input: RequestInfo | URL) => new Response(JSON.stringify({ media, photo: 'https://pbs.twimg.com/profile_images/maya.jpg' })));
    vi.stubGlobal('fetch', fetcher);
    try {
      render(<AffiliatePreview match={match({ platform: 'x', profileUrl: null, showcase: { ...none, messages: [
        { community: 'x', text: 'My edited caption', username: '@maya', photo: null, url },
        { community: 'x', text: 'Another post', username: '@maya', photo: null, url: 'https://x.com/maya/status/456', media: [] },
      ] } })} />);
      const card = screen.getByRole('button', { name: 'Open @maya’s post on X' });
      const post = within(card);
      // On the card: the photo, and the video's still under X's play mark, as the dashboard's card draws them.
      expect(await post.findByAltText('The stage')).toHaveAttribute('src', media[0]!.url);
      expect(card.querySelector(`img[src="${media[1]!.poster}"] + .home-x__play`)).toBeTruthy();
      expect(post.getByText('My edited caption')).toBeVisible();
      expect(card.querySelector('.home-x__face')).toHaveAttribute('src', 'https://pbs.twimg.com/profile_images/maya.jpg');
      // Opened big, its videos play there with their controls, and the GIF loops.
      await user.click(card);
      const opened = screen.getByRole('dialog', { name: '@maya’s post on X' });
      const video = opened.querySelector(`video[src="${media[1]!.url}"]`);
      expect(video).toHaveAttribute('poster', media[1]!.poster);
      expect(video).toHaveAttribute('controls');
      expect(opened.querySelector(`video[src="${media[2]!.url}"]`)).toHaveAttribute('loop');
      await user.keyboard('{Escape}');
      await user.click(screen.getByRole('button', { name: 'Show the next one' }));
      expect(screen.queryByAltText('The stage')).toBeNull();
      expect(screen.getByText('Another post')).toBeVisible();
      // Each post is read from X once, for who posted it, when, and its counts, as the dashboard's card shows them.
      expect(fetcher.mock.calls.filter(([path]) => String(path).includes('/x-post?')).map(([path]) => path)).toEqual([
        '/api/affiliate-channel/x-post?url=' + encodeURIComponent(url),
        '/api/affiliate-channel/x-post?url=' + encodeURIComponent('https://x.com/maya/status/456'),
      ]);
    } finally { vi.unstubAllGlobals(); }
  });

  it('opens the same original in the preview, fits it, zooms to its native pixels and keeps the caption', async () => {
    const user = userEvent.setup();
    render(<AffiliatePreview match={match({ showcase: { ...showcase, videos: [], messages: [] } })} />);
    await user.click(screen.getByRole('button', { name: 'View picture full screen' }));
    const viewer = within(screen.getByRole('dialog', { name: 'Picture 1' }));
    expect(viewer.getByRole('heading', { name: 'Picture 1' })).toHaveClass('showcase-viewer__accessible-title');
    const area = viewer.getByRole('region', { name: 'Image area' });
    Object.defineProperties(area, { clientWidth: { value: 800 }, clientHeight: { value: 600 } });
    fireEvent.resize(window);
    const img = viewer.getByRole('img');
    Object.defineProperties(img, { naturalWidth: { value: 1600 }, naturalHeight: { value: 900 } });
    fireEvent.load(img);
    expect(img).toHaveAttribute('src', showcase.pictures[0]);
    expect(img).toHaveStyle({ width: '800px' });
    expect(viewer.getByText(showcase.captions[0]!)).toBeVisible();
    await user.click(viewer.getByRole('button', { name: 'Original size' }));
    expect(img).toHaveStyle({ width: '1600px' });
    await user.click(viewer.getByRole('button', { name: 'Zoom in' }));
    expect(img).toHaveStyle({ width: '2400px' });
    await user.click(viewer.getByRole('button', { name: 'Zoom out' }));
    expect(img).toHaveStyle({ width: '1600px' });
    await user.click(viewer.getByRole('button', { name: 'Fit' }));
    expect(img).toHaveStyle({ width: '800px' });
    await user.click(viewer.getByRole('button', { name: 'Close full-screen image' }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });
  const terms = () => screen.getAllByRole('term').map(term => [term.textContent, term.nextElementSibling?.textContent]);

  it('is the Founder screen’s own profile: their name, where they are found, their numbers and their work', async () => {
    const user = userEvent.setup();
    const { container } = render(<AffiliatePreview match={match({ showcase })} />);
    // The screen's own window and canvas, in a box of the preview's: what its stylesheet stands in the page.
    expect(container.querySelector('.affiliate-preview > .creator-matches > .creator-matches__canvas > .creator-matches__profile')).toBeTruthy();
    // Their name, as words rather than a heading in Admin's page, set by the screen's own rule for it.
    const name = screen.getByText('@mayaspeaks');
    expect([name.tagName, name.className]).toEqual(['P', 'creator-matches__name']);
    expect(screen.queryByRole('heading')).toBeNull();
    expect(screen.getByRole('article', { name: '@mayaspeaks' })).toBeTruthy();
    expect(screen.getByText('Short videos about money for students.').className).toBe('creator-matches__bio');
    // Their own channel's mark, then each other platform's.
    expect(screen.getAllByRole('link', { name: /opens in a new tab/ }).map(link => [link.getAttribute('aria-label'), link.getAttribute('href'), link.getAttribute('target')])).toEqual([
      ['@mayaspeaks on TikTok, opens in a new tab', 'https://www.tiktok.com/@mayaspeaks', '_blank'],
      ['@mayaspeaks on YouTube, opens in a new tab', 'https://www.youtube.com/@mayaspeaks', '_blank'],
      ['@mayaspeaks on X, opens in a new tab', 'https://x.com/maya', '_blank'],
    ]);
    // The numbers `metricRows` gives.
    expect(terms()).toEqual([['Followers', '61.9K'], ['YouTube subscribers', '12K'], ['Average views', '320K'], ['Engagement rate', '4.1%'], ['Total followers', '≈ 73.9K'], ['Total all-time views', '—'], ['Their share', '30%']]);
    // Their work, one card at a time, in the dashboard's own card, with the dots to go through it.
    const dots = screen.getByRole('group', { name: '@mayaspeaks’s work' });
    expect(within(dots).getAllByRole('button').map(dot => dot.getAttribute('aria-label')))
      .toEqual(['Show the one before', 'Show video 1 of 2', 'Show video 2 of 2', 'Show message 1', 'Show picture 1', 'Show the next one']);
    expect(screen.getByRole('button', { name: 'Play How I budget' }).classList.contains('home-live__media')).toBe(true);
    await user.click(within(dots).getByRole('button', { name: 'Show message 1' }));
    expect(screen.getByRole('button', { name: 'Open the message on Discord' }).textContent).toBe('“New finance tool just released.”');
    await user.click(within(dots).getByRole('button', { name: 'Show the next one' }));
    expect(screen.getByRole('group', { name: '@mayaspeaks, picture 1' })).toBeTruthy();
    expect(screen.getByText('The club’s 1st meeting')).toBeTruthy();
    // A video still plays in place.
    await user.click(within(dots).getByRole('button', { name: 'Show video 1 of 2' }));
    await user.click(screen.getByRole('button', { name: 'Play How I budget' }));
    expect(screen.getByTitle('How I budget').tagName).toBe('IFRAME');
  });

  it('lets Admin try both founder choices locally while editing', async () => {
    const user = userEvent.setup();
    const ui = render(<AffiliatePreview match={match({ showcase })} />);
    const group = within(screen.getByRole('group', { name: 'Preview founder decision' }));
    await user.click(group.getByRole('button', { name: 'Accept' }));
    expect(group.getByRole('button', { name: 'Accepted' })).toHaveAttribute('aria-pressed', 'true');
    ui.rerender(<AffiliatePreview match={match({ showcase, bio: 'Edited bio' })} />);
    expect(group.getByRole('button', { name: 'Accepted' })).toHaveAttribute('aria-pressed', 'true');
    await user.click(group.getByRole('button', { name: 'Decline' }));
    expect(group.getByRole('button', { name: 'Declined' })).toHaveAttribute('aria-pressed', 'true');
    expect(group.getByRole('button', { name: 'Accept' })).toHaveAttribute('aria-pressed', 'false');
    ui.rerender(<AffiliatePreview match={match({ associationId: 'another' })} />);
    expect(screen.getByRole('button', { name: 'Decline' })).toHaveAttribute('aria-pressed', 'false');
    expect(screen.queryByRole('button', { name: 'Finalize' })).toBeNull();
  });

  it('draws a match with nothing to show: the name, their share and the screen’s own placeholders', () => {
    render(<AffiliatePreview match={match({ handle: null, photo: null, platform: null, profileUrl: null, audience: null, niche: null, bio: null })} />);
    expect(screen.getByText('Affiliate 1').className).toBe('creator-matches__name');
    expect(terms()).toEqual([['Followers', '—'], ['Total followers', '—'], ['Total all-time views', '—'], ['Their share', '30%']]);
    expect(screen.getByLabelText('No photo available for Affiliate 1').textContent).toBe('AF');
    expect(screen.getByText('This affiliate has not added a bio yet.')).toBeTruthy();
    expect(screen.queryByRole('group', { name: /’s work/ })).toBeNull();
    expect(screen.queryByRole('link')).toBeNull();
    // One with a picture and nothing else shows it in the card, as the screen does.
    cleanup();
    render(<AffiliatePreview match={match({ photo: 'data:image/png;base64,BBBB' })} />);
    expect(screen.getByRole('img', { name: '@mayaspeaks' }).closest('.home-live__media')).toBeTruthy();
  });

  it('follows the match as it is typed, and keeps the piece that is showing unless the pieces themselves change', async () => {
    const user = userEvent.setup();
    const view = render(<AffiliatePreview match={match({ showcase })} />);
    const showing = () => [...document.querySelectorAll('.creator-matches__dot')].map(dot => dot.getAttribute('aria-current') === 'true');
    await user.click(screen.getByRole('button', { name: 'Show message 1' }));
    expect(showing()).toEqual([false, false, true, false]);

    // A new object on every keystroke: their name, their words and their numbers follow it.
    view.rerender(<AffiliatePreview match={match({ handle: '@mayamoney', audience: '62K followers', bio: 'Money, for students.', showcase: { ...showcase, stats: [{ label: 'Average views', value: '321K' }, { label: 'Followers', value: '62K' }] } })} />);
    expect(screen.getByText('@mayamoney').className).toBe('creator-matches__name');
    expect(screen.getByText('Money, for students.')).toBeTruthy();
    expect(terms()).toEqual([['Followers', '62K'], ['YouTube subscribers', '12K'], ['Average views', '321K'], ['Total followers', '≈ 74K'], ['Total all-time views', '—'], ['Their share', '30%']]);
    // The message that was showing still is, and takes the words typed into it.
    expect(showing()).toEqual([false, false, true, false]);
    view.rerender(<AffiliatePreview match={match({ showcase: { ...showcase, messages: [{ ...showcase.messages[0]!, text: 'New finance tool, out today.' }], captions: ['Our first meeting'] } })} />);
    expect(showing()).toEqual([false, false, true, false]);
    expect(screen.getByRole('button', { name: 'Open the message on Discord' }).textContent).toBe('“New finance tool, out today.”');

    // A video that is playing goes on playing while something else is typed.
    await user.click(screen.getByRole('button', { name: 'Show video 1 of 2' }));
    await user.click(screen.getByRole('button', { name: 'Play How I budget' }));
    const player = screen.getByTitle('How I budget');
    view.rerender(<AffiliatePreview match={match({ bio: 'Typing on.', showcase: { ...showcase } })} />);
    expect(screen.getByTitle('How I budget')).toBe(player);

    // Removing a different piece keeps the current picture in view.
    await user.click(screen.getByRole('button', { name: 'Show picture 1' }));
    view.rerender(<AffiliatePreview match={match({ showcase: { ...showcase, videos: [showcase.videos[1]!] } })} />);
    expect(showing()).toEqual([false, false, true]);
    expect(screen.getByRole('button', { name: 'View picture full screen' })).toBeTruthy();
    expect(document.querySelector('iframe')).toBeNull();
    // Down to nothing, and back: their picture's place, then their work again.
    view.rerender(<AffiliatePreview match={match({})} />);
    expect(screen.getByLabelText('No photo available for @mayaspeaks')).toBeTruthy();
    view.rerender(<AffiliatePreview match={match({ showcase })} />);
    expect(showing()).toEqual([true, false, false, false]);
  });
});

describe('the preview’s stylesheet', () => {
  const read = (name: string) => readFileSync(path.resolve(fileURLToPath(import.meta.url), '..', name), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  const own = read('affiliate-preview.css');

  it('styles nothing outside the preview: every rule is under its root', () => {
    const selectors = [...own.matchAll(/(?:^|[{}])\s*([^@{}\s][^{}]*)\{/g)].flatMap(found => found[1]!.split(',')).map(selector => selector.trim());
    expect(selectors.length).toBeGreaterThan(4);
    expect(selectors.filter(selector => !selector.startsWith('.affiliate-preview'))).toEqual([]);
  });

  it('never covers the window, and is sized from the screen’s own measures', () => {
    expect(own).not.toMatch(/position\s*:\s*fixed/);
    const screenSheet = read('creator-matches.css');
    const borrowed = [...new Set([...own.matchAll(/var\((--match-[\w-]+)/g)].map(found => found[1]!))];
    expect(borrowed).toEqual(expect.arrayContaining(['--match-numbers', '--match-card', '--match-card-tall', '--match-words', '--match-between']));
    // Each measure it borrows is one the screen declares, so a renamed one fails here and not on a page.
    expect(borrowed.filter(name => !new RegExp(`${name}\\s*:`).test(screenSheet))).toEqual([]);
    // The screen's two arrangements are asked of its own window, which is what lets the preview stand it in a box.
    expect(screenSheet).toMatch(/container\s*:\s*creator-matches\s*\/\s*inline-size/);
    expect(screenSheet).not.toMatch(/@media\s*\(\s*(?:max|min)-width[^)]*\)\s*\{\s*\.creator-matches(?!-)/);
  });
});
