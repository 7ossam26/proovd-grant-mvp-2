/**
 * The campaign's sim (2026-11-19): once Proovd has accepted an affiliate's
 * post the homepage shows a campaign under way on a day Admin moves by hand,
 * and every figure it counts is that day's. Day 14 is the sample as drawn.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import * as api from './api.js';
import { FounderHome, realKit } from './FounderHome.js';
import { FOUNDER_KIT, kitOnDay } from './home-kit.js';
import {
  CAMPAIGN_DAYS,
  LEADERBOARD,
  MONEY_MADE,
  MONEY_RAISED,
  QUICK_FACTS,
  creatorDetailsWith,
  creatorPartsFor,
  formatTotal,
  grown,
  leaderboardWith,
  livePostResult,
  moneyMadeAt,
  moneyProgressAt,
  moneyRaisedAt,
  quickFactsAt,
  raisedPointTime,
  seriesFor,
  stillLook,
  wholePartsFor,
  type Metric,
  type Range,
} from './founder-home-data.js';
import { pitchFromAccount, simRunning } from '../creator-invite/pitches.js';
import type { AccountPitch } from '../creator/api.js';

vi.mock('../founder-flow/referenceWalkthrough.js', async original => ({ ...(await original<Record<string, unknown>>()), PITCH_DEMO: true }));

afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); window.sessionStorage.clear(); window.localStorage.clear(); });

const METRICS: readonly Metric[] = ['views', 'clicks', 'sales'];
const RANGES: readonly Range[] = ['week', 'today', '3day'];
const DAYS = Array.from({ length: CAMPAIGN_DAYS }, (_, index) => index + 1);

describe('the sim’s figures, by day', () => {
  it('leaves the sample exactly as drawn when there is no day', () => {
    expect(seriesFor('views', 'week').labels).toEqual(['sep 6', 'sep 7', 'sep 8', 'sep 9', 'sep 10', 'sep 11', 'sep 12']);
    expect(seriesFor('views', 'week').total).toBe(2_840_000);
    expect(quickFactsAt(undefined)).toBe(QUICK_FACTS);
    expect(moneyRaisedAt(undefined)).toBe(MONEY_RAISED);
    expect(moneyMadeAt(undefined)).toBe(MONEY_MADE);
    expect(leaderboardWith([])[0]).toBe(LEADERBOARD[0]);
    expect(grown(undefined)).toBe(1);
    expect(raisedPointTime('week', 4)).toBe('sep 7, 12am');
  });

  it('is the sample to the number on the last day, under the campaign’s own days', () => {
    for (const metric of METRICS) {
      for (const range of RANGES) {
        const last = seriesFor(metric, range, CAMPAIGN_DAYS);
        const drawn = seriesFor(metric, range);
        expect(last.values).toEqual(drawn.values);
        expect(last.slots).toEqual(drawn.slots);
        expect(last.total).toBe(drawn.total);
      }
    }
    expect(seriesFor('views', 'week', CAMPAIGN_DAYS).labels).toEqual(['day 8', 'day 9', 'day 10', 'day 11', 'day 12', 'day 13', 'day 14']);
    expect(seriesFor('views', '3day', CAMPAIGN_DAYS).labels).toEqual(['day 12', 'day 13', 'day 14']);
    expect(quickFactsAt(CAMPAIGN_DAYS)).toEqual(QUICK_FACTS);
    expect(leaderboardWith([], CAMPAIGN_DAYS)).toEqual(leaderboardWith([]));
    expect(creatorDetailsWith([], CAMPAIGN_DAYS)).toEqual(creatorDetailsWith([]));
    expect(moneyMadeAt(CAMPAIGN_DAYS)).toEqual({ ...MONEY_MADE, day: CAMPAIGN_DAYS });
    for (const range of RANGES) {
      expect(moneyRaisedAt(CAMPAIGN_DAYS)[range].total).toBe(MONEY_RAISED[range].total);
      expect(moneyRaisedAt(CAMPAIGN_DAYS)[range].values).toEqual(MONEY_RAISED[range].values);
      expect(moneyRaisedAt(CAMPAIGN_DAYS)[range].step).toBe(MONEY_RAISED[range].step);
    }
    expect(livePostResult('wallet', 'week', CAMPAIGN_DAYS)).toEqual(livePostResult('wallet', 'week'));
    const selected = new Set(['night', 'portrait']);
    expect(creatorPartsFor('views', 'week', selected, CAMPAIGN_DAYS).map(part => part.values)).toEqual(creatorPartsFor('views', 'week', selected).map(part => part.values));
  });

  it('grows every day and never runs backwards', () => {
    for (const metric of METRICS) {
      const shares = DAYS.map(day => grown(day, metric));
      expect(shares[0]).toBeGreaterThan(0);
      expect(shares[CAMPAIGN_DAYS - 1]).toBe(1);
      shares.slice(1).forEach((share, index) => expect(share).toBeGreaterThan(shares[index]!));
    }
    const raised = DAYS.map(day => moneyMadeAt(day).raised);
    raised.slice(1).forEach((value, index) => expect(value).toBeGreaterThan(raised[index]!));
    const sold = DAYS.map(day => leaderboardWith([], day)[0]!.sold);
    sold.slice(1).forEach((value, index) => expect(value).toBeGreaterThanOrEqual(sold[index]!));
    // The places never move: the same creator leads on every day.
    for (const day of DAYS) expect(leaderboardWith([], day).map(creator => creator.id)).toEqual(leaderboardWith([]).map(creator => creator.id));
  });

  it('draws only the days there have been', () => {
    const third = seriesFor('views', 'week', 3);
    expect(third.labels).toEqual(['day 1', 'day 2', 'day 3']);
    expect(third.slots).toEqual([0, 1, 2]);
    expect(third.values).toHaveLength(3);
    expect(seriesFor('clicks', '3day', 1)).toMatchObject({ labels: ['day 1'], slots: [3] });
    expect(seriesFor('clicks', '3day', 2)).toMatchObject({ labels: ['day 1', 'day 2'], slots: [2, 4] });
    expect(seriesFor('sales', 'week', 9).labels).toEqual(['day 3', 'day 4', 'day 5', 'day 6', 'day 7', 'day 8', 'day 9']);
    // Today is the day's own, by the hour.
    const today = seriesFor('sales', 'today', 9);
    expect(today.labels).toEqual(seriesFor('sales', 'today').labels);
    expect(today.total).toBeLessThan(seriesFor('sales', 'today').total);
    // The slices of a day add up to no more than the day.
    const parts = creatorPartsFor('views', 'week', new Set(['night', 'portrait', 'locs']), 3);
    third.values.forEach((value, index) => expect(parts.reduce((sum, part) => sum + part.values[index]!, 0)).toBeLessThanOrEqual(value));
    // A day out of range is kept to the campaign's days.
    expect(seriesFor('views', 'week', 0).labels).toEqual(['day 1']);
    expect(seriesFor('views', 'week', 40).labels).toEqual(seriesFor('views', 'week', CAMPAIGN_DAYS).labels);
  });

  it('says the day, the days left and the pace on Money Raised', () => {
    const fifth = kitOnDay(FOUNDER_KIT, 5);
    expect(fifth.day).toBe(5);
    expect(fifth.money.dayLine).toBe('Day 5 of Campaign');
    expect(fifth.money.total).toBe(moneyMadeAt(5).raised);
    expect(fifth.money.total).toBeLessThan(FOUNDER_KIT.money.total);
    expect(fifth.money.cut).toBeLessThan(FOUNDER_KIT.money.cut);
    expect(fifth.money.progress['on-track'].note).toBe('With 9 days Left you’re likely to hit your target');
    expect(moneyProgressAt(13)['on-track'].note).toBe('With 1 day Left you’re likely to hit your target');
    expect(moneyProgressAt(14)['over'].note).toBe('On the last day you’ve hit your target');
    expect(fifth.money.series.week.labels).toEqual(['day 1', 'day 2', 'day 3', 'day 4', 'day 5']);
    expect(fifth.money.series.week.values[fifth.money.series.week.values.length - 1]).toBe(fifth.money.series.week.total);
    // Nothing has gone to a bank while the campaign is running, and the balance never asks for more than there is.
    expect(fifth.payouts.withdrawals).toEqual([]);
    expect(fifth.payouts.balance.withdrawn).toBe(0);
    expect(fifth.payouts.balance.projected).toBe(fifth.money.cut);
    expect(kitOnDay(FOUNDER_KIT, CAMPAIGN_DAYS).payouts.balance).toEqual(FOUNDER_KIT.payouts.balance);
    expect(raisedPointTime('week', 24, 5)).toBe('day 5, 12am');
    expect(raisedPointTime('week', 0, 1)).toBe('day 1, 12am');
    expect(raisedPointTime('week', 24, 14)).toBe('day 14, 12am');
  });

  it('gives the affiliate in a place the figures the Founder’s page shows for that place', () => {
    const first = simRunning({ day: CAMPAIGN_DAYS, days: CAMPAIGN_DAYS, place: 0 });
    const leader = leaderboardWith([])[0]!;
    expect(first).toMatchObject({ day: 14, days: 14, orders: leader.sold, clicks: leader.clicks, rank: 1 });
    // What Creator Management says they earned, at the share it says they keep.
    const detail = creatorDetailsWith([])[leader.id]!;
    expect(Math.round(first.sales * detail.cut) / 100).toBe(detail.earned);
    const early = simRunning({ day: 4, days: CAMPAIGN_DAYS, place: 1 });
    expect(early).toMatchObject({ day: 4, rank: 2, orders: leaderboardWith([], 4)[1]!.sold });
    expect(early.sales).toBeLessThan(simRunning({ day: 10, days: CAMPAIGN_DAYS, place: 1 }).sales);
    // More affiliates than the sample has places: the last place's figures, never nothing.
    expect(simRunning({ day: 14, days: 14, place: 40 }).rank).toBe(LEADERBOARD.length);
  });

  it('puts the sim’s run on an affiliate’s own campaign in place of its real one', () => {
    const row = {
      id: 'a1', campaignId: 'c1', product: 'Lumen', founder: 'Aya', founderPhoto: null, tagline: null, problem: null, solution: null, story: null,
      competition: null, commission: 30, shots: [], logo: null, colors: [], tones: [], socials: {}, decision: 'accept', founderDecision: 'accept',
      state: 'matched', link: null, posts: [],
      running: { day: 2, days: 14, raised: 1, clicks: 3, sales: 20, orders: 1, rank: null },
    } as unknown as AccountPitch;
    // No sim: what the campaign really has.
    expect(pitchFromAccount(row).running).toEqual(row.running);
    expect(pitchFromAccount({ ...row, running: null }).running).toBeUndefined();
    // A sim: its day and its figures, whether or not the campaign is really live.
    const sim = { day: 7, days: 14, place: 0 };
    expect(pitchFromAccount({ ...row, sim }).running).toEqual(simRunning(sim));
    expect(pitchFromAccount({ ...row, running: null, sim }).running).toMatchObject({ day: 7, days: 14, rank: 1 });
    expect(pitchFromAccount({ ...row, sim: null }).running).toEqual(row.running);
  });
});

const match = (id: string, platform: string): api.FounderMatch => ({
  associationId: id, handle: `@${id}`, photo: `/x/${id}.webp`, platform, audience: null, niche: null, bio: null, percent: 30,
  decision: 'accept', affiliateDecision: 'accept', state: 'matched',
});

/** A post handed in for `who`, accepted unless said otherwise, with its own still read unless told there is none. */
const post = (id: string, who: string, status = 'passed', still: string | null = `/stills/${id}.jpg`) => ({
  submissionId: id, associationId: who, publicHandle: `@${who}`, postUrl: `https://example.com/${id}`, channel: who === 'cam' ? 'youtube' : 'tiktok',
  submittedAt: '2026-11-19T10:00:00Z', status, acknowledgedAt: null, acknowledgeable: true, still,
});

function home(simDay: number | null | undefined, handedIn = [post('s1', 'cam')]) {
  vi.spyOn(api, 'fetchWorkspace').mockResolvedValue({ workspace: { businessName: 'Maya Labs' } } as never);
  vi.spyOn(api, 'fetchFounderDetails').mockResolvedValue({ details: { name: 'Maya', username: 'maya', phone: null, dateOfBirth: null, avatar: null, avatarSuggestion: null } } as never);
  const posts = vi.spyOn(api, 'fetchCreatorPosts').mockResolvedValue({ posts: handedIn, ...(simDay === undefined ? {} : { simDay }) } as never);
  vi.spyOn(api, 'fetchMatches').mockResolvedValue({ matches: [match('cam', 'youtube'), match('tess', 'tiktok'), { ...match('gone', 'instagram'), state: 'ended' }] } as never);
  vi.spyOn(api, 'listCampaigns').mockResolvedValue({ campaigns: [{ campaignId: 'c-1', status: 'live', type: 'pre_build', listingPaid: true, highEffort: null }] } as never);
  const router = createMemoryRouter([{ path: 'campaigns/:campaignId/home', element: <FounderHome /> }], { initialEntries: ['/campaigns/c-1/home'] });
  render(<RouterProvider router={router} />);
  return posts;
}

const chartTotal = async () => (await screen.findByRole('img', { name: /total/ })).getAttribute('aria-label') ?? '';

describe('the Founder’s homepage on a day of the sim', () => {
  it('shows the day’s figures, and only the creators and posts that are real', async () => {
    home(3, [post('s1', 'cam'), post('s2', 'tess'), post('s3', 'tess', 'submitted')]);
    expect(await chartTotal()).toContain(formatTotal(seriesFor('views', 'week', 3).total));
    expect(await chartTotal()).not.toContain(formatTotal(seriesFor('views', 'week').total));

    // Reach lists the accepted posts, each drawn with its own still (the owner, 2026-11-20: "the posts thumbnail
    // from the video not the creators profile pic"); none of the sample's, and not one still being checked.
    const tiles = Array.from(document.querySelectorAll('.home__list .home-post'));
    expect(tiles.map(tile => [tile.getAttribute('aria-label'), tile.querySelector('img')?.getAttribute('src')])).toEqual([['@cam’s Video', '/stills/s1.jpg'], ['@tess’s Tiktok', '/stills/s2.jpg']]);

    // Quick Facts: their best seller, the channel they post on, the posts that are up, and the first of those.
    expect(document.querySelector('.home-quick__who')?.textContent).toBe('@cam');
    expect(document.querySelector('.home-quick')?.getAttribute('data-posts')).toBe('2');
    expect(document.querySelector('.home-quick__chip')?.textContent).toContain('Social Media');
    expect(document.querySelector('.home-quick__link')?.textContent).toBe('Go to @cam’s Post');
    expect(document.querySelector('.home-quick__photo--post img')?.getAttribute('src')).toBe('/stills/s1.jpg');

    // Live Posts, the leaderboard and Creator Management: theirs, and nobody after them.
    expect(Array.from(document.querySelectorAll('.home-live__card'), card => card.getAttribute('aria-label'))).toEqual(['@cam’s Video', '@tess’s Tiktok']);
    expect(Array.from(document.querySelectorAll('.home-live__card .home-live__media img'), still => still.getAttribute('src'))).toEqual(['/stills/s1.jpg', '/stills/s2.jpg']);
    expect(Array.from(document.querySelectorAll('.home-board__row .home-board__name'), name => name.textContent)).toEqual(['@cam', '@tess']);
    expect(Array.from(document.querySelectorAll('.home-board__place'), place => place.getAttribute('aria-label')?.replace(/, \d+ sold$/, ''))).toEqual(['1. @cam', '2. @tess']);
    expect(Array.from(document.querySelectorAll('.home-manage__card-handle'), handle => handle.textContent)).toEqual(['@cam', '@tess']);
    // Their own cut, as agreed with them.
    expect(document.querySelector('.home-manage__cut')?.textContent).toBe('Creator cut is currently 30%');
    // Nothing of the sample's creators or posts is anywhere on the page.
    const page = document.body.textContent ?? '';
    for (const sample of ['@sofiasaves', '@angela_yang', '@Alan', 'Markov', 'NYU', 'Theanine', 'Financial Audit', 'The Blogpost']) expect(page).not.toContain(sample);
  });

  it('draws a post with no still to show as a plain frame, never with its creator’s picture', async () => {
    home(4, [post('s1', 'cam', 'passed', null), post('s2', 'tess')]);
    await chartTotal();
    const [first, second] = Array.from(document.querySelectorAll('.home__list .home-post'));
    expect(first!.querySelector('img')).toBeNull();
    expect(first!.querySelector('.home-post__blank')).toBeTruthy();
    expect(second!.querySelector('img')?.getAttribute('src')).toBe('/stills/s2.jpg');
    const [card] = Array.from(document.querySelectorAll('.home-live__card'));
    // Live Posts orders by what each post has brought, so the one with no still is looked up by its name.
    const blank = Array.from(document.querySelectorAll('.home-live__card')).find(item => item.getAttribute('aria-label') === '@cam’s Video')!;
    expect(card).toBeTruthy();
    expect(blank.querySelector('.home-live__media img')).toBeNull();
    expect(blank.querySelector('.home-live__blank')).toBeTruthy();
    const photo = document.querySelector('.home-quick__photo--post')!;
    expect(photo.querySelector('img')).toBeNull();
    expect(photo.classList.contains('is-blank')).toBe(true);
    // Nowhere among the posts is anybody's profile picture.
    for (const picture of document.querySelectorAll('.home__list .home-post img, .home-live__media img, .home-quick__photo--post img')) expect(picture.getAttribute('src')).not.toMatch(/^\/x\//);
  });

  it('plays a real post where it is drawn, and opens one with no player where it was posted', async () => {
    // The owner, 2026-11-20: "posts should be playable here as well", as an affiliate's videos are on the matches page.
    const tiktok = { ...post('s1', 'tess'), postUrl: 'https://www.tiktok.com/@tess/video/7300000000000000001?is_from_webapp=1' };
    const youtube = { ...post('s2', 'cam'), postUrl: 'https://youtu.be/dQw4w9WgXcQ?si=abc' };
    const elsewhere = { ...post('s3', 'cam'), channel: 'newsletter', postUrl: 'https://letters.example.com/issue-12' };
    home(4, [tiktok, youtube, elsewhere]);
    await chartTotal();
    const card = (name: string) => Array.from(document.querySelectorAll<HTMLElement>('.home-live__card')).find(item => item.getAttribute('aria-label') === name)!;

    // Pressed, the platform's own player fills the card and starts; the others are left as they are.
    fireEvent.click(within(card('@tess’s Tiktok')).getByRole('button', { name: 'Play @tess’s Tiktok' }));
    const player = card('@tess’s Tiktok').querySelector('iframe')!;
    expect([player.getAttribute('src'), player.getAttribute('title')]).toEqual(['https://www.tiktok.com/player/v1/7300000000000000001?autoplay=1&rel=0', '@tess’s Tiktok']);
    expect(card('@tess’s Tiktok').querySelector('button.home-live__playable')).toBeNull();
    expect(card('@cam’s Video').querySelector('iframe')).toBeNull();
    fireEvent.click(within(card('@cam’s Video')).getByRole('button', { name: 'Play @cam’s Video' }));
    expect(card('@cam’s Video').querySelector('iframe')?.getAttribute('src')).toBe('https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?autoplay=1&rel=0&playsinline=1');

    // Where it was posted is the link under the card (2026-11-29), with no arrow in the corner.
    const link = within(card('@cam’s Newsletter')).getByRole('link', { name: 'Open @cam’s Newsletter where it was posted, in a new tab' });
    expect([link.getAttribute('href'), link.getAttribute('target'), link.getAttribute('rel')]).toEqual(['https://letters.example.com/issue-12', '_blank', 'noopener noreferrer']);
    expect(link.classList.contains('home-live__icon')).toBe(true);
    expect(document.querySelector('.submitted-post-source')).toBeNull();

    // A creator's own Posts tab plays theirs the same way.
    const manage = screen.getByRole('region', { name: 'Creator management' });
    act(() => Array.from(manage.querySelectorAll<HTMLElement>('[role=tab]')).find(option => option.textContent === 'Posts')!.click());
    const first = within(manage).getAllByRole('button', { name: /^Play @cam’s / })[0]!;
    fireEvent.click(first);
    expect(manage.querySelector('.home-posts__thumb iframe')?.getAttribute('src')).toBe('https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?autoplay=1&rel=0&playsinline=1');
    // The sample's own posts have nothing to play: the sample campaign's cards stay as drawn (founder-home tests).
  });

  it('draws a club’s post as the club card, its caption its title, and opens it with its description at its upper right (2026-12-01)', async () => {
    const flyer = { ...post('s1', 'cam', 'passed', null), channel: 'student', postUrl: 'https://club.example.org/flyer.png', caption: 'Our coding club’s flyer', description: 'Pinned in the CS club chat. 300 members.' };
    home(4, [flyer, post('s2', 'tess')]);
    await chartTotal();
    const card = Array.from(document.querySelectorAll<HTMLElement>('.home-live__card')).find(item => item.getAttribute('aria-label') === '@cam’s Post')!;
    // The sample club's card: its picture filling it, the shade, and its caption as the title in white over it.
    expect(card.querySelector('.home-live__club-title.home-live__on-photo')?.textContent).toBe('Our coding club’s flyer');
    expect(card.querySelector('.home-live__shade')).toBeTruthy();
    expect(card.querySelector('.home-live__media img')?.getAttribute('src')).toBe('/api/post-preview/image?url=' + encodeURIComponent('https://club.example.org/flyer.png'));
    expect(card.textContent).toContain('Student Club');
    // In Active posts it is the club's wide card too, not a tall frame of its own.
    const tile = document.querySelector<HTMLElement>('.home__list .home-post[data-post="s1"]')!;
    expect(tile.classList.contains('home-post--club')).toBe(true);
    expect(tile.closest('.home-post-slot')?.classList.contains('home-post-slot--full')).toBe(true);
    expect(tile.querySelector('.home-post__title--flow')?.textContent).toBe('Our coding club’s flyer');
    // A post with a still keeps nothing written over it that its affiliate didn't write.
    const other = Array.from(document.querySelectorAll<HTMLElement>('.home-live__card')).find(item => item.getAttribute('aria-label') === '@tess’s Tiktok')!;
    expect(other.querySelector('.home-live__caption, .home-live__club-title')).toBeNull();
    // Opened, it stands big in Proovd's post viewer, and what the club wrote stands at its upper right: the
    // description, under who wrote it. The caption is the card's own title, so it is not said twice.
    fireEvent.click(within(card).getByRole('button', { name: 'View @cam’s Post' }));
    const sheet = await screen.findByRole('dialog', { name: '@cam’s Post' });
    const about = within(sheet).getByRole('complementary', { name: 'What @cam wrote about it' });
    expect(about.querySelector('.home-stage__by')?.textContent).toBe('From @cam');
    expect(about.querySelector('.home-stage__description')?.textContent).toBe('Pinned in the CS club chat. 300 members.');
    expect(about.querySelector('.home-stage__caption')).toBeNull();
    expect(sheet.classList.contains('has-about')).toBe(true);
    expect(sheet.querySelector('.home-live__club-title')?.textContent).toBe('Our coding club’s flyer');
    expect(within(sheet).getByRole('link', { name: 'Open where it was posted' }).getAttribute('href')).toBe('https://club.example.org/flyer.png');
  });

  it('draws each affiliate’s post as the sample’s card for their kind, never a frame of its own (2026-12-01)', async () => {
    // The owner: "make sure clubs is clubs and course is course etc". Each post handed in from an affiliate's
    // dashboard keeps the channel it went out on, and that picks its card.
    const course = { ...post('s1', 'cam', 'passed', null), channel: 'course', postUrl: '/api/post-media/0b0b0b0b-0000-4000-8000-000000000001/' + 'a'.repeat(64) + '.png', caption: 'Budgeting 101, lesson 4', submittedAt: '2026-11-21T10:00:00Z' };
    const message = { ...post('s2', 'cam', 'passed', null), channel: 'community', postUrl: 'https://discord.com/channels/1/2/3', caption: 'New tool for everyone here' };
    const episode = { ...post('s3', 'tess'), channel: 'podcast', postUrl: 'https://podcasts.example.com/ep-9', caption: 'Money on Mondays, ep 9' };
    const letter = { ...post('s4', 'tess', 'passed', null), channel: 'newsletter', postUrl: 'https://letters.example.com/issue-12', caption: 'Issue 12' };
    home(4, [course, message, episode, letter]);
    await chartTotal();
    const tile = (id: string) => document.querySelector<HTMLElement>(`.home__list .home-post[data-post="${id}"]`)!;
    const card = (id: string) => document.querySelector<HTMLElement>(`.home-live__card[data-post="${id}"]`)!;

    // A course handed in as a file: the course's written card, titled by its caption, dated when it was handed in,
    // its own file the picture.
    expect(tile('s1').className).toContain('home-post--written is-course');
    expect(tile('s1').querySelector('.home-post__written-title')?.textContent).toBe('Budgeting 101, lesson 4');
    expect(tile('s1').querySelector('.home-post__written-from')?.textContent).toBe('@cam');
    expect(card('s1').querySelector('.home-live__written-title')?.textContent).toBe('Budgeting 101, lesson 4');
    expect(card('s1').querySelector('.home-live__written-date')?.textContent).toBe('Nov 21, 2026');
    expect(card('s1').querySelector('.home-live__written-picture')?.getAttribute('src')).toBe(course.postUrl);
    // A community's post: the message card, its caption the message, Discord's mark for a Discord link.
    expect(tile('s2').classList.contains('home-post--discord')).toBe(true);
    expect(tile('s2').querySelector('.home-post__quote')?.textContent).toBe('“New tool for everyone here”');
    expect(card('s2').querySelector('.home-live__media')?.classList.contains('home-live__media--discord')).toBe(true);
    expect(card('s2').querySelector('.home-live__message')?.textContent).toBe('“New tool for everyone here”');
    // An episode is the CD, titled by its caption.
    expect(tile('s3').classList.contains('home-post--disc')).toBe(true);
    expect(card('s3').querySelector('.home-disc__title')?.textContent).toBe('Money on Mondays, ep 9');
    // A newsletter's issue with no page read yet is the written card all the same, the typewriter for its picture.
    expect(tile('s4').className).toContain('home-post--written');
    expect(tile('s4').className).not.toContain('is-course');
    expect(card('s4').querySelector('.home-live__written-picture')?.classList.contains('is-none')).toBe(true);
    // None of them is the plain tall frame a post with no card of its own gets.
    expect(document.querySelector('.home__list .home-post--real')).toBeNull();
  });

  it('shows a blog post as an article that opens to be read, and asks for its words once', async () => {
    // The owner, 2026-11-20: "the blog should show a readable scrollable blog format like we discussed".
    const blog = {
      ...post('s1', 'cam'), channel: 'other', postUrl: 'https://club.example.org/week-zero.html',
      article: { title: 'Week Zero', site: 'Believe in Zero', publishedAt: '2026-11-01T12:00:00.000Z', minutes: 3 },
    };
    const words = vi.spyOn(api, 'fetchPostArticle').mockResolvedValue({
      article: { url: blog.postUrl, title: 'Week Zero', site: 'Believe in Zero', publishedAt: '2026-11-01T12:00:00.000Z', cut: true, body: [{ kind: 'heading', text: 'Why zero' }, { kind: 'paragraph', text: 'One week at a time.' }] },
    });
    home(4, [blog, post('s2', 'tess')]);
    await chartTotal();
    const card = Array.from(document.querySelectorAll<HTMLElement>('.home-live__card')).find(item => item.querySelector('.home-live__written-title'))!;

    // Its card is the owner's written card (2026-12-01): where it is from, its title, when it went up, and the picture
    // its own page gave across the card's foot. No play mark, and nothing asked of Proovd until it is opened.
    expect(card.querySelector('.home-live__written-from')?.textContent).toBe('Believe in Zero');
    expect(card.querySelector('.home-live__written-title')?.textContent).toBe('Week Zero');
    expect(card.querySelector('.home-live__written-date')?.textContent).toBe('Nov 1, 2026');
    expect(card.querySelector('.home-live__media')?.classList.contains('home-live__media--outlined')).toBe(true);
    expect(card.querySelector('.home-live__written-picture')?.getAttribute('src')).toBe('/stills/s1.jpg');
    expect(card.querySelector('.home-live__play')).toBeNull();
    expect(words).not.toHaveBeenCalled();
    // Active posts draws it as the wide written card, with the same picture at its side.
    const tile = document.querySelector<HTMLElement>('.home__list .home-post[data-post="s1"]')!;
    expect(tile.classList.contains('home-post--written')).toBe(true);
    expect(tile.querySelector('.home-post__written-title')?.textContent).toBe('Week Zero');
    expect(tile.querySelector('.home-post__side')?.getAttribute('src')).toBe('/stills/s1.jpg');

    const open = within(card).getByRole('button', { name: /^Read @cam’s / });
    fireEvent.click(open);
    const sheet = await screen.findByRole('dialog', { name: 'Week Zero' });
    expect(words).toHaveBeenCalledWith('/api/founder/campaigns/c-1/home/posts/s1/article');
    // Only words: its headings and paragraphs, who wrote it, where it is from, and the way to the rest of it.
    expect(await within(sheet).findByText('One week at a time.')).toBeTruthy();
    expect(within(sheet).getByRole('heading', { level: 3, name: 'Why zero' })).toBeTruthy();
    expect(within(sheet).getByText('Believe in Zero · Nov 1, 2026 · 1 min read')).toBeTruthy();
    expect(within(sheet).getByText('By @cam')).toBeTruthy();
    const rest = within(sheet).getByRole('link', { name: 'Read the rest on their site' });
    expect([rest.getAttribute('href'), rest.getAttribute('target')]).toEqual(['https://club.example.org/week-zero.html', '_blank']);

    // Closed and opened again, it is read from what was brought the first time.
    fireEvent.click(within(sheet).getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Week Zero' })).toBeNull());
    fireEvent.click(open);
    expect(await within(await screen.findByRole('dialog', { name: 'Week Zero' })).findByText('One week at a time.')).toBeTruthy();
    expect(words).toHaveBeenCalledTimes(1);
  });

  it('says so in the sheet when a post’s words could not be brought, and keeps the way to it', async () => {
    const blog = { ...post('s1', 'cam', 'passed', null), channel: 'other', postUrl: 'https://club.example.org/week-zero.html', article: { title: 'Week Zero', site: null, publishedAt: null, minutes: 2 } };
    vi.spyOn(api, 'fetchPostArticle').mockRejectedValue(new Error('offline'));
    home(4, [blog]);
    await chartTotal();
    // Its page gave no picture, so the typewriter stands at the foot of its cards (the owner: "if there are no images
    // use this").
    expect(document.querySelector('.home-live__written-picture')?.getAttribute('src')).toBe('/assets/founder-home/post-article-typewriter.webp');
    expect(document.querySelector('.home-live__written-picture')?.classList.contains('is-none')).toBe(true);
    expect(document.querySelector('.home__list .home-post__side')?.getAttribute('src')).toBe('/assets/founder-home/post-article-typewriter.webp');
    fireEvent.click(screen.getAllByRole('button', { name: /^Read @cam’s / })[0]!);
    const sheet = await screen.findByRole('dialog', { name: 'Week Zero' });
    expect((await within(sheet).findByRole('alert')).textContent).toBe('The post could not be opened here. It is still at its own address, below.');
    expect(within(sheet).getByRole('link', { name: 'Open it on their site' }).getAttribute('href')).toBe('https://club.example.org/week-zero.html');
  });

  it('shows a still as soon as it has been read, while the page is open', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const posts = home(4, [post('s1', 'cam', 'passed', null)]);
    await chartTotal();
    expect(document.querySelector('.home__list .home-post img')).toBeNull();
    posts.mockResolvedValue({ posts: [post('s1', 'cam')], simDay: 4 } as never);
    await act(() => vi.advanceTimersByTimeAsync(8_500));
    await waitFor(() => expect(document.querySelector('.home__list .home-post img')?.getAttribute('src')).toBe('/stills/s1.jpg'));
  });

  it('lists each creator’s own posts, and says when none of theirs are up yet', async () => {
    home(5, [post('s1', 'cam'), post('s2', 'cam', 'passed', null)]);
    await chartTotal();
    const manage = screen.getByRole('region', { name: 'Creator management' });
    const tab = () => Array.from(manage.querySelectorAll<HTMLElement>('[role=tab]')).find(option => option.textContent === 'Posts')!;
    act(() => tab().click());
    expect(manage.querySelectorAll('.home-posts__post')).toHaveLength(2);
    // Each with its own still, or a plain frame: never the creator's profile picture.
    expect(Array.from(manage.querySelectorAll('.home-posts__thumb'), thumb => thumb.querySelector('img')?.getAttribute('src') ?? null)).toEqual(['/stills/s1.jpg', null]);
    act(() => Array.from(manage.querySelectorAll<HTMLElement>('.home-manage__card')).find(card => card.textContent?.includes('@tess'))!.click());
    act(() => tab().click());
    expect(manage.querySelectorAll('.home-posts__post')).toHaveLength(0);
    expect(manage.textContent).toContain('None of @tess’s posts are up yet.');
  });

  it('says whose part of the money is the Founder’s by their own name, and shows only their creators’ faces', async () => {
    window.sessionStorage.setItem('proovd:founder-home:c-1:page', 'money');
    home(6);
    await screen.findByText('Day 6 of Campaign');
    expect(Array.from(document.querySelectorAll('.home-money__who'), who => who.textContent)).toEqual(['Maya', 'Content Creators', 'Proovd']);
    expect(Array.from(document.querySelectorAll('.home-money__faces img'), face => face.getAttribute('src'))).toEqual(['/x/cam.webp', '/x/tess.webp']);
  });

  it('opens the campaign’s public address from the link under the shop’s name, now that it is live', async () => {
    home(3);
    await chartTotal();
    const link = screen.getByRole('link', { name: 'Open your campaign page as a backer sees it' });
    expect([link.getAttribute('href'), link.getAttribute('target')]).toEqual(['/campaign/c-1', '_blank']);
  });

  it('says the day on Money Raised', async () => {
    window.sessionStorage.setItem('proovd:founder-home:c-1:page', 'money');
    home(6);
    expect(await screen.findByText('Day 6 of Campaign')).toBeTruthy();
  });

  it('keeps the figures as drawn for a campaign whose sim was never started, still with only what is real', async () => {
    home(undefined);
    expect(await chartTotal()).toContain(formatTotal(seriesFor('views', 'week').total));
    expect(document.querySelector('.home-quick__who')?.textContent).toBe('@cam');
    expect(Array.from(document.querySelectorAll('.home-board__row .home-board__name'), name => name.textContent)).toEqual(['@cam', '@tess']);
  });

  it('follows the day when Admin moves it while the page is open', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const posts = home(2);
    expect(await chartTotal()).toContain(formatTotal(seriesFor('views', 'week', 2).total));
    posts.mockResolvedValue({ posts: [post('s1', 'cam')], simDay: 9 } as never);
    await act(() => vi.advanceTimersByTimeAsync(8_500));
    await waitFor(async () => expect(await chartTotal()).toContain(formatTotal(seriesFor('views', 'week', 9).total)));
  });

  it('adds a post to the page when Proovd accepts it while the page is open', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const posts = home(4);
    await chartTotal();
    expect(document.querySelectorAll('.home__list .home-post')).toHaveLength(1);
    posts.mockResolvedValue({ posts: [post('s1', 'cam'), post('s2', 'tess')], simDay: 4 } as never);
    await act(() => vi.advanceTimersByTimeAsync(8_500));
    await waitFor(() => expect(document.querySelectorAll('.home__list .home-post')).toHaveLength(2));
  });

  /* ── Where a post's picture was slid to (2026-11-20) ──────────────────────────
     A platform's picture is often wide and these frames are tall, so Proovd can slide a post's picture left or
     right (the owner: "sometimes it doesn't get the face"). Every frame that crops the still draws it from there. */

  /** Where a picture is drawn from in its frame; empty where nothing is set, which is the frame's own centre. */
  const look = (picture: Element | null | undefined) => (picture as HTMLElement | null | undefined)?.style.objectPosition ?? null;
  /** An accepted post whose picture Proovd slid that far across. */
  const slid = (id: string, who: string, stillX: number | null) => ({ ...post(id, who), stillX });

  it('draws a post’s picture from where Proovd slid it to, in every frame that crops it', async () => {
    home(4, [slid('s1', 'cam', 20), post('s2', 'tess'), slid('s3', 'cam', 0)]);
    await chartTotal();
    // Active posts: one slid towards the left, one never moved, and one hard on the picture's left edge.
    expect(Array.from(document.querySelectorAll('.home__list .home-post img'), look)).toEqual(['20% 50%', '', '0% 50%']);
    // Quick Facts shows the first of them.
    expect(look(document.querySelector('.home-quick__photo--post img'))).toBe('20% 50%');
    // Live Posts orders by what each post has brought, so each is looked up by its still.
    const live = Object.fromEntries(Array.from(document.querySelectorAll('.home-live__card .home-live__media img'), still => [still.getAttribute('src'), look(still)]));
    expect(live).toEqual({ '/stills/s1.jpg': '20% 50%', '/stills/s2.jpg': '', '/stills/s3.jpg': '0% 50%' });
    // A creator's Posts tab: @cam's two.
    const manage = screen.getByRole('region', { name: 'Creator management' });
    act(() => Array.from(manage.querySelectorAll<HTMLElement>('[role=tab]')).find(option => option.textContent === 'Posts')!.click());
    expect(Array.from(manage.querySelectorAll('.home-posts__thumb img'), still => [still.getAttribute('src'), look(still)])).toEqual([['/stills/s1.jpg', '20% 50%'], ['/stills/s3.jpg', '0% 50%']]);
    // A creator's own picture is nobody's post, and is never moved by it.
    expect(look(document.querySelector('.home-quick__photo--creator img'))).toBe('');
  });

  it('draws it from there on Money Raised too', async () => {
    window.sessionStorage.setItem('proovd:founder-home:c-1:page', 'money');
    home(6, [slid('s1', 'cam', 85)]);
    await screen.findByText('Day 6 of Campaign');
    const photo = document.querySelector('.home-raised__photo--post img');
    expect([photo?.getAttribute('src'), look(photo)]).toEqual(['/stills/s1.jpg', '85% 50%']);
    expect(look(document.querySelector('.home-raised__photo--creator img'))).toBe('');
  });

  it('moves a post’s picture when Proovd slides it while the page is open', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const posts = home(4);
    await chartTotal();
    const tile = () => document.querySelector('.home__list .home-post img');
    expect(look(tile())).toBe('');
    posts.mockResolvedValue({ posts: [slid('s1', 'cam', 12)], simDay: 4 } as never);
    await act(() => vi.advanceTimersByTimeAsync(8_500));
    await waitFor(() => expect(look(tile())).toBe('12% 50%'));
    expect(look(document.querySelector('.home-live__card .home-live__media img'))).toBe('12% 50%');
    // Put back on the centre, it is as it was before it was ever moved.
    posts.mockResolvedValue({ posts: [slid('s1', 'cam', null)], simDay: 4 } as never);
    await act(() => vi.advanceTimersByTimeAsync(8_500));
    await waitFor(() => expect(look(tile())).toBe(''));
  });
});

describe('a real campaign’s own homepage', () => {
  const affiliate = (id: string, platform: string, percent = 30) => ({ id, handle: `@${id}`, photo: `/x/${id}.webp`, platform, percent });
  const accepted = (id: string, who: string, channel: string | null = null, still: string | null = `/stills/${id}.jpg`) => ({ id, associationId: who, handle: `@${who}`, channel, url: `https://example.com/${id}`, still });

  it('is only its own creators and posts, however few or many', () => {
    const one = realKit(FOUNDER_KIT, [affiliate('cam', 'tiktok', 35)], [accepted('p1', 'cam'), accepted('p2', 'cam')]);
    expect(one.own).toEqual([{ handle: '@cam', image: '/x/cam.webp', role: 'TikToker', where: 'TikTok', mark: 'tiktok', channel: 'social', cut: 35, posts: 2 }]);
    expect(one.reach?.creators?.map(creator => creator.name)).toEqual(['@cam']);
    expect(one.real?.posts.map(item => [item.id, item.place, item.handle, item.where, item.kind, item.video, item.still])).toEqual([['p1', 0, '@cam', 'TikTok', 'Tiktok', true, '/stills/p1.jpg'], ['p2', 0, '@cam', 'TikTok', 'Tiktok', true, '/stills/p2.jpg']]);
    expect(one.money.creatorFaces).toEqual(['/x/cam.webp']);
    expect(leaderboardWith(one.own!, 6, true).map(creator => creator.handle)).toEqual(['@cam']);
    expect(creatorDetailsWith(one.own!, 6, true)[leaderboardWith(one.own!, 6, true)[0]!.id]).toMatchObject({ name: '@cam', cut: 35, postsLive: 2 });

    // More of them than the sample has places for: every one is listed, each with figures of their own.
    const many = Array.from({ length: 11 }, (_, index) => affiliate(`c${index}`, 'youtube'));
    const kit = realKit(FOUNDER_KIT, many, []);
    const board = leaderboardWith(kit.own!, undefined, true);
    expect(board).toHaveLength(11);
    expect(new Set(board.map(creator => creator.id)).size).toBe(11);
    expect(board.every(creator => creator.own && creator.sold > 0)).toBe(true);
    expect(Object.keys(creatorDetailsWith(kit.own!, undefined, true))).toHaveLength(11);
    expect(new Set(kit.reach!.creators!.map(creator => creator.id)).size).toBe(11);
  });

  it('keeps where Proovd slid a post’s picture to, and leaves one never moved on its centre', () => {
    const kit = realKit(FOUNDER_KIT, [affiliate('cam', 'youtube')], [{ ...accepted('p1', 'cam'), stillX: 30 }, accepted('p2', 'cam'), { ...accepted('p3', 'cam'), stillX: null }]);
    expect(kit.real?.posts.map(item => item.stillX)).toEqual([30, null, null]);
    // As a frame draws it: that far across, at mid-height. Nothing set leaves the frame's own centre alone.
    expect([stillLook(30), stillLook(0), stillLook(100)]).toEqual([{ objectPosition: '30% 50%' }, { objectPosition: '0% 50%' }, { objectPosition: '100% 50%' }]);
    expect([stillLook(null), stillLook(undefined)]).toEqual([undefined, undefined]);
  });

  it('names a post by where it went out, and keeps one whose maker has left', () => {
    const kit = realKit(FOUNDER_KIT, [affiliate('cam', 'tiktok')], [accepted('p1', 'cam', 'youtube'), accepted('p2', 'gone', 'podcast')]);
    expect(kit.real?.posts.map(item => [item.place, item.handle, item.where, item.kind, item.channel])).toEqual([[0, '@cam', 'YouTube', 'Video', 'social'], [null, '@gone', 'Podcast', 'Episode', 'podcasts']]);
    // Nobody left at work: there is nobody of theirs to show, and the sample stays as it is.
    expect(realKit(FOUNDER_KIT, [], [accepted('p1', 'cam')])).toBe(FOUNDER_KIT);
  });

  it('splits every bar between what is listed and nothing else', () => {
    const kit = realKit(FOUNDER_KIT, [affiliate('cam', 'tiktok'), affiliate('tess', 'youtube'), affiliate('nora', 'newsletter')], []);
    const list = kit.reach!.creators!;
    const all = new Set(list.map(creator => creator.id));
    for (const day of [1, 4, 14]) {
      const series = seriesFor('views', 'week', day);
      const parts = wholePartsFor(list, 'views', 'week', all, day);
      series.values.forEach((value, index) => {
        const sum = parts.reduce((total, part) => total + part.values[index]!, 0);
        // Each slice is rounded to a whole number, so the three may miss the bar by one or two.
        expect(Math.abs(sum - value)).toBeLessThanOrEqual(parts.length);
      });
      // The first sells most.
      expect(parts[0]!.total).toBeGreaterThan(parts[2]!.total);
    }
    expect(wholePartsFor(list, 'views', 'week', new Set([list[0]!.id]), 3)).toHaveLength(1);
  });
});
