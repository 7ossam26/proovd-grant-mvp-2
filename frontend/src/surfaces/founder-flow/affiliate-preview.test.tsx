import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AffiliatePreview, metricRows, repeatsAudience } from './AffiliatePreview.js';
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
    expect(rowsOf({ platform: 'youtube', audience: '250K subscribers', profileUrl: null })).toEqual([['Subscribers', '250K'], ['Their share', '30%']]);
  });

  it('leaves out a recorded number that names their audience again', () => {
    // The first row's own word, in any dress.
    expect(rowsOf({ showcase: { ...none, stats: [stat(' followers '), stat('Average views', '320K')] } })).toEqual([['Followers', '61.9K'], ['Average views', '320K'], ['Their share', '30%']]);
    // Any general word for an audience, whichever the first row is under.
    expect(rowsOf({ platform: 'youtube', showcase: { ...none, stats: [stat('Followers'), stat('Members'), stat('Total subscribers'), stat('Listener count'), stat('Readers'), stat('Students')] } }))
      .toEqual([['Subscribers', '61.9K'], ['Their share', '30%']]);
    // One of those words after the name of their own platform. Another platform's is a number of its own.
    expect(rowsOf({ showcase: { ...none, stats: [stat('TikTok followers'), stat('Total TikTok followers'), stat('tiktok follower count'), stat('Instagram followers', '8K')] } }))
      .toEqual([['Followers', '61.9K'], ['Instagram followers', '8K'], ['Their share', '30%']]);
    // Where Proovd recorded a type and not a platform, their link says which platform is theirs.
    expect(rowsOf({ platform: 'social_creator', showcase: { ...none, stats: [stat('TikTok followers'), stat('YouTube subscribers', '9K')] } }))
      .toEqual([['Followers', '61.9K'], ['YouTube subscribers', '9K'], ['Their share', '30%']]);
    // One left out takes no place from the rest: all four of the others show.
    expect(rowsOf({ showcase: { ...none, stats: [stat('Followers'), stat('A'), stat('B'), stat('C'), stat('D')] } }).map(row => row[0]))
      .toEqual(['Followers', 'A', 'B', 'C', 'D', 'Their share']);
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
      .toEqual([{ label: 'Followers', value: '96K' }, { label: 'Reach', value: '410K' }, { label: 'Engagement', value: '9.2%' }]);
  });
});

describe('AffiliatePreview', () => {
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
    expect(terms()).toEqual([['Followers', '61.9K'], ['YouTube subscribers', '12K'], ['Average views', '320K'], ['Engagement rate', '4.1%'], ['Their share', '30%']]);
    // Their work, one card at a time, in the dashboard's own card, with the dots to go through it.
    const dots = screen.getByRole('group', { name: '@mayaspeaks’s work' });
    expect(within(dots).getAllByRole('button').map(dot => dot.getAttribute('aria-label')))
      .toEqual(['Show the one before', 'Show video 1 of 2', 'Show video 2 of 2', 'Show message 1', 'Show picture 1', 'Show the next one']);
    expect(screen.getByRole('button', { name: 'Play How I budget' }).classList.contains('home-live__media')).toBe(true);
    await user.click(within(dots).getByRole('button', { name: 'Show message 1' }));
    expect(screen.getByRole('group', { name: 'Message on Discord' }).textContent).toBe('@maya“New finance tool just released.”');
    await user.click(within(dots).getByRole('button', { name: 'Show the next one' }));
    expect(screen.getByRole('img', { name: '@mayaspeaks, picture 1' })).toBeTruthy();
    expect(screen.getByText('The club’s 1st meeting')).toBeTruthy();
    // A video still plays in place.
    await user.click(within(dots).getByRole('button', { name: 'Show video 1 of 2' }));
    await user.click(screen.getByRole('button', { name: 'Play How I budget' }));
    expect(screen.getByTitle('How I budget').tagName).toBe('IFRAME');
  });

  it('has nothing to answer, call or leave by', () => {
    for (const answers of [{}, { decision: 'accept' as const, affiliateDecision: 'pass' as const, state: 'passed' as const }]) {
      cleanup();
      render(<AffiliatePreview match={match({ showcase, ...answers })} />);
      for (const name of ['Accept', 'Accepted', 'Pass', 'Passed', 'Schedule a call', 'Finalize', 'Back', 'Previous', 'Next', 'Continue to dashboard']) {
        expect([name, screen.queryByRole('button', { name })]).toEqual([name, null]);
      }
      expect(screen.queryByRole('button', { name: /^View / })).toBeNull();
      expect(screen.queryByRole('navigation')).toBeNull();
      expect(screen.queryByText(/Creators Accepted/)).toBeNull();
      // Nothing is said under buttons that are not there, whatever either side has answered.
      expect(document.querySelector('.creator-matches__notice, .creator-matches__notices, .creator-matches__actions, .creator-matches__call, .creator-matches__back, .creator-matches__nav, .creator-matches__finish')).toBeNull();
      expect(screen.queryByText(/passed on this campaign|accepted your pitch/)).toBeNull();
      // Every button left is the card's own: the dots and arrows, and the card itself.
      expect(screen.getAllByRole('button').map(button => button.getAttribute('aria-label')))
        .toEqual(['Play How I budget', 'Show the one before', 'Show video 1 of 2', 'Show video 2 of 2', 'Show message 1', 'Show picture 1', 'Show the next one']);
    }
  });

  it('draws a match with nothing to show: the name, their share and the screen’s own placeholders', () => {
    render(<AffiliatePreview match={match({ handle: null, photo: null, platform: null, profileUrl: null, audience: null, niche: null, bio: null })} />);
    expect(screen.getByText('Affiliate 1').className).toBe('creator-matches__name');
    expect(terms()).toEqual([['Followers', '—'], ['Their share', '30%']]);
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
    expect(terms()).toEqual([['Followers', '62K'], ['YouTube subscribers', '12K'], ['Average views', '321K'], ['Their share', '30%']]);
    // The message that was showing still is, and takes the words typed into it.
    expect(showing()).toEqual([false, false, true, false]);
    view.rerender(<AffiliatePreview match={match({ showcase: { ...showcase, messages: [{ ...showcase.messages[0]!, text: 'New finance tool, out today.' }], captions: ['Our first meeting'] } })} />);
    expect(showing()).toEqual([false, false, true, false]);
    expect(screen.getByRole('group', { name: 'Message on Discord' }).textContent).toBe('@maya“New finance tool, out today.”');

    // A video that is playing goes on playing while something else is typed.
    await user.click(screen.getByRole('button', { name: 'Show video 1 of 2' }));
    await user.click(screen.getByRole('button', { name: 'Play How I budget' }));
    const player = screen.getByTitle('How I budget');
    view.rerender(<AffiliatePreview match={match({ bio: 'Typing on.', showcase: { ...showcase } })} />);
    expect(screen.getByTitle('How I budget')).toBe(player);

    // The pieces themselves changed: it starts again from the first of them, not playing.
    await user.click(screen.getByRole('button', { name: 'Show picture 1' }));
    view.rerender(<AffiliatePreview match={match({ showcase: { ...showcase, videos: [showcase.videos[1]!] } })} />);
    expect(showing()).toEqual([true, false, false]);
    expect(screen.getByRole('button', { name: 'Play TikTok video 1' })).toBeTruthy();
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
