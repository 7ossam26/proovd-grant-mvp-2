/**
 * The Creator's homepage: its menu, and what Money made and Payouts say for a
 * Creator, in the founder homepage's own pages (`founder/home-kit.tsx`).
 *
 * The sample's numbers are sample ones, like the founder homepage's: a Creator
 * walking the sample sees what an accepted campaign earns once it's under way.
 * A real account's come from its own matches (2026-11-16): the clicks and
 * sales through its link on a live campaign, and nothing else — no balance,
 * payout or chart that nobody earned.
 */

import { FOUNDER_KIT, type HomeKit, type MenuPage } from '../founder/home-kit.js';
import { axisStep, seriesFor, type HomeSeries, type Metric, type MoneyProgress, type MoneyTask, type ProgressState, type Range } from '../founder/founder-home-data.js';
import { payoutBalance, type Withdrawal } from '../founder/founder-payouts-data.js';
import type { Invite } from './invite.js';
import { earnedFrom, matchOf, type Pitch } from './pitches.js';

export type CreatorPage = 'pitches' | 'management' | 'money' | 'resources' | 'payouts';
export const CREATOR_PAGES: readonly CreatorPage[] = ['pitches', 'management', 'money', 'resources', 'payouts'];
export const isCreatorPage = (page: string | undefined): page is CreatorPage => CREATOR_PAGES.includes(page as CreatorPage);

export const CREATOR_MENU: HomeKit['menu'] = [
  { label: 'Pitches', page: 'pitches' },
  { label: 'Management', page: 'management' },
  { label: 'Money made', page: 'money' },
  { label: 'Resources', page: 'resources' },
  { label: 'Payouts', page: 'payouts' },
];

/** The cut Proovd keeps of each sale; the founder keeps what's left after the Creator's. */
const PROOVD_SHARE = 8;
/** What's in the sample Creator's Stripe balance now; the rest comes from the campaigns they're running. */
const SAMPLE_AVAILABLE = 320;
const SAMPLE_WITHDRAWALS: readonly Withdrawal[] = [
  { id: 'cpo-3', date: '2026-11-09', amount: 240, status: 'in-transit', bank: 'Chase •••• 1184' },
  { id: 'cpo-2', date: '2026-11-03', amount: 180, status: 'paid', bank: 'Chase •••• 1184' },
  { id: 'cpo-1', date: '2026-10-27', amount: 95, status: 'paid', bank: 'Chase •••• 1184' },
];

/** Every campaign the Creator is running, together: what Money made shows until they pick one. */
export const ALL_CAMPAIGNS = 'all';

/** The campaigns a pick on Money made covers: the one picked, or every running one for All. */
export function pickedCampaigns(running: readonly Pitch[], campaign: string): readonly Pitch[] {
  const one = running.filter(pitch => pitch.id === campaign);
  return one.length ? one : running;
}

const daysWord = (days: number) => (days === 1 ? '1 day' : `${days} days`);
const roundCents = (value: number) => Math.round(value * 100) / 100;

/**
 * How the picked campaigns stand against their goals: a campaign is on track
 * while it has raised at least as much of its goal as it is through its days.
 * All of them is their average, and what the Creator makes a day is what each
 * makes added up.
 */
function standingOf(picked: readonly Pitch[]): { state: ProgressState; progress: Record<ProgressState, MoneyProgress> } {
  const runs = picked.flatMap(pitch => (pitch.running ? [{ pitch, run: pitch.running }] : []));
  const raised = runs.length ? Math.round(runs.reduce((sum, { run }) => sum + run.raised, 0) / runs.length) : 0;
  const pace = runs.length ? runs.reduce((sum, { run }) => sum + (run.day / run.days) * 100, 0) / runs.length : 0;
  const dailyIncome = Math.round(runs.reduce((sum, { pitch, run }) => sum + earnedFrom(pitch) / Math.max(1, run.day), 0));
  const state: ProgressState = raised >= 100 ? 'over' : raised >= pace ? 'on-track' : 'under';
  const one = runs.length === 1 ? runs[0]! : null;
  if (one) {
    const left = daysWord(one.run.days - one.run.day);
    const product = one.pitch.product;
    return {
      state,
      progress: {
        over: { title: `${product} is Overperforming!`, note: `With ${left} left it’s past its goal`, raised, dailyIncome },
        'on-track': { title: `${product} is on Track!`, note: `With ${left} left it’s likely to hit its goal`, raised, dailyIncome },
        under: { title: `${product} is behind its goal`, note: '...a post from you can change that, see below', raised, dailyIncome },
      },
    };
  }
  const behind = runs.find(({ run }) => run.raised < (run.day / run.days) * 100)?.pitch;
  return {
    state,
    progress: {
      over: { title: 'Your campaigns are Overperforming!', note: 'Together they’re past their goals', raised, dailyIncome },
      'on-track': { title: 'Your campaigns are on Track!', note: behind ? `${behind.product} is behind, a post from you can change that` : 'They’re likely to hit their goals', raised, dailyIncome },
      under: { title: 'Your campaigns are behind', note: '...a post from you can change that, see below', raised, dailyIncome },
    },
  };
}

/** What lifts sales, for one campaign or for all of them; each campaign ticks its own off. */
function tasksFor(scope: string, picked: readonly Pitch[], resources: string): { tasks: MoneyTask[]; moreTasks: MoneyTask[] } {
  const one = picked.length === 1 ? picked[0]! : null;
  const founder = one?.founder ?? 'the founder';
  const task = (id: string, label: string): MoneyTask => ({ id: `${scope}:${id}`, label, path: () => resources });
  return {
    tasks: [
      task('first-post', one ? `Post your first ${one.product} video` : 'Post a video for each campaign'),
      task('bio', one ? 'Put your link in your bio' : 'Put your links in your bio'),
      task('hook', one ? `Open with one of ${founder}’s hooks` : 'Open with one of the founders’ hooks'),
    ],
    moreTasks: [
      task('story', one ? `Tell ${founder}’s story in a post` : 'Tell a founder’s story in a post'),
      task('comments', 'Answer the questions under your posts'),
      task('community', one ? `Join ${one.product}’s community` : 'Join each product’s community'),
    ],
  };
}

/** The Creator's own channel, for the link under their name at the top of the homepage. */
function channelLink(handle: string, platform: string | null): { href: string; text: string; label: string } | null {
  const name = handle.replace(/^@/, '').trim();
  if (!name) return null;
  const href = platform === 'youtube' ? `https://youtube.com/@${name}`
    : platform === 'tiktok' ? `https://tiktok.com/@${name}`
    : platform === 'instagram' ? `https://instagram.com/${name}`
    : null;
  return href ? { href, text: `@${name}`, label: `Open your channel, @${name}` } : null;
}

/**
 * The Creator's own link for a campaign: what they share, and what their clicks
 * and sales are counted through. An account's is the one Proovd made when both
 * sides accepted, so until then there is none.
 */
export function affiliateLink(invite: Invite, pitch: Pitch): string | null {
  if (invite.account) return matchOf(invite, pitch)?.link?.url ?? null;
  const slug = (text: string) => text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  const who = slug(invite.profile.handle.replace(/^@/, '')) || slug(invite.profile.firstName) || 'you';
  return `https://proovd.co/${slug(pitch.product) || pitch.id}/${who}`;
}

/** The link as the scripts and kits write it: the link, or where it will come from. */
export function linkText(invite: Invite, pitch: Pitch): string {
  return affiliateLink(invite, pitch) ?? `your ${pitch.product} link (it arrives once ${pitch.founder ?? 'the founder'} accepts)`;
}

/** Whether a link is counting clicks yet. The sample's always are; an account's once Proovd switches it on. */
export function linkCounting(invite: Invite, pitch: Pitch): boolean {
  return invite.account ? matchOf(invite, pitch)?.link?.active === true : true;
}

/**
 * A page of the homepage; with none named, the homepage picks (the pitches
 * still waiting, or else Management). A campaign under Management is that
 * campaign's own page.
 */
export function homePath(token: string, page?: CreatorPage, campaign?: string): string {
  return `/creator-invitation/${encodeURIComponent(token)}/home${page ? `/${page}` : ''}${page && campaign ? `/${encodeURIComponent(campaign)}` : ''}`;
}

/**
 * What the Creator's Money made and Payouts say. Money made covers the
 * campaign picked on it, or every campaign they're running added up (All, the
 * default); Payouts is always all of them, with the split of the one furthest in.
 */
export function creatorKit(invite: Invite, active: readonly Pitch[], campaign: string = ALL_CAMPAIGNS): HomeKit {
  const running = active.filter(pitch => pitch.running);
  const picked = pickedCampaigns(running, campaign);
  const one = picked.length === 1 ? picked[0]! : null;
  const lead = running[0] ?? active[0] ?? null;
  const commission = (one ?? lead)?.commission ?? 0;
  const founderShare = Math.max(0, 100 - commission - PROOVD_SHARE);
  const earning = running.length > 0;
  const sales = roundCents(picked.reduce((sum, pitch) => sum + (pitch.running?.sales ?? 0), 0));
  const cut = roundCents(picked.reduce((sum, pitch) => sum + earnedFrom(pitch), 0));
  const allCut = roundCents(running.reduce((sum, pitch) => sum + earnedFrom(pitch), 0));
  // Only the sample has a balance and past payouts to show; a real account's come from Stripe, not from here.
  const withdrawals = earning && invite.sample ? SAMPLE_WITHDRAWALS : [];
  const founder = lead?.founder ?? 'Founder';
  const resources = homePath(invite.token, 'resources');
  const standing = standingOf(picked);
  const faces = [...new Set(picked.map(pitch => pitch.founderPhoto ?? '/assets/founder-home/founder-avatar.webp'))];
  return {
    menu: CREATOR_MENU,
    head: { title: invite.profile.firstName || invite.profile.handle, avatar: invite.profile.photo ?? '/assets/avatar.webp', link: channelLink(invite.profile.handle, invite.profile.platform) },
    money: {
      ...FOUNDER_KIT.money,
      totalLabel: 'Sales through your link',
      total: sales,
      dayLine: one?.running ? `Day ${one.running.day} of ${one.product}’s campaign` : picked.length > 1 ? `Across your ${picked.length} campaigns` : null,
      cut,
      cutLabel: '(Your Cut)',
      withdrawHref: () => homePath(invite.token, 'payouts'),
      // The Creator's own share leads, in the slot the founder's page gives the founder's.
      shares: [
        { id: 'founder', label: 'You', share: commission },
        { id: 'creators', label: one ? one.founder ?? 'Founder' : picked.length > 1 ? 'Founders' : founder, share: founderShare },
        { id: 'proovd', label: 'Proovd', share: PROOVD_SHARE },
      ],
      founderFace: invite.profile.photo ?? '/assets/avatar.webp',
      creatorFaces: faces.length ? faces : ['/assets/founder-home/founder-avatar.webp'],
      progress: standing.progress,
      progressShown: standing.state,
      progressLabel: 'Raised',
      dailyLabel: 'Your Avg. Daily Earnings',
      tasksHeading: 'A few things that lift your sales...',
      tasksSub: 'Each campaign’s page has its scripts and hooks, and Resources has the guides',
      ...tasksFor(one?.id ?? ALL_CAMPAIGNS, picked, resources),
      // The page ends with the tasks; the performance chart under the card shows how it's going.
      raisedChart: false,
    },
    payouts: {
      ...FOUNDER_KIT.payouts,
      split: [
        { id: 'founder', share: founderShare, label: `${founder} keeps`, bar: founder },
        { id: 'creators', share: commission, label: 'You', bar: 'You' },
        { id: 'proovd', share: PROOVD_SHARE, label: 'Proovd', bar: 'Proovd' },
      ],
      fee: 'Stripe’s card fee comes out of the founder’s part, not yours.',
      whenTitle: 'Once the product ships.',
      steps: [
        { title: 'Your sale', detail: 'A backer preorders through your link.' },
        { title: 'Goal met', detail: 'The campaign closes and the founder builds.' },
        { title: 'Ships', detail: 'The product ships to every backer.' },
        { title: 'Check', detail: 'Proovd checks it reached them as promised.' },
        { title: 'Your cut', detail: 'Your share lands in your Stripe balance, usually in 2 business days.' },
        { title: 'Payout', detail: 'Stripe pays your bank. Your first-ever payout can take 7⁠—⁠14 days.' },
      ],
      stepNow: earning ? 1 : -1,
      balance: payoutBalance(allCut, earning && invite.sample ? SAMPLE_AVAILABLE : 0, withdrawals),
      withdrawals,
      projectedCaption: 'Your cut, once the products ship.',
      alreadySetUp: earning && invite.sample,
    },
  };
}

/** Menu pages that are the Creator's own. */
export const asCreatorPage = (page: MenuPage): CreatorPage => (isCreatorPage(page) ? page : 'pitches');

/**
 * The Creator's own posts' performance, for the bar chart on Money made and on
 * each campaign's page. A campaign's figures are its own (the sales and clicks
 * on its Management card, and the views behind them), the share of its days
 * so far that the range covers, laid along the sample campaign's days and
 * leaning the way it's going (Notely, newer, climbing). All is the campaigns
 * added up, day by day.
 */
const CAMPAIGN_LEAN: Record<string, number> = { stackd: -0.3, notely: 0.5 };
const RANGE_DAYS: Record<Range, number> = { week: 7, '3day': 3, today: 1 };
/** About what the sample posts have: a click for every 67 views. */
const VIEWS_PER_CLICK = 67;

function runTotal(pitch: Pitch, metric: Metric): number {
  const run = pitch.running;
  if (!run) return 0;
  return metric === 'sales' ? run.orders : metric === 'clicks' ? run.clicks : Math.round(run.clicks * VIEWS_PER_CLICK);
}

/** Whole numbers in proportion to `weights` that add up to exactly `total`: the largest remainders round up. */
export function apportion(weights: readonly number[], total: number): number[] {
  const sum = weights.reduce((all, weight) => all + Math.max(0, weight), 0);
  if (sum <= 0 || total <= 0) return weights.map(() => 0);
  const exact = weights.map(weight => (Math.max(0, weight) / sum) * total);
  const whole = exact.map(Math.floor);
  let left = total - whole.reduce((all, value) => all + value, 0);
  for (const index of exact.map((value, at) => at).sort((a, b) => (exact[b]! - whole[b]!) - (exact[a]! - whole[a]!))) {
    if (left <= 0) break;
    whole[index]! += 1;
    left -= 1;
  }
  return whole;
}

export function creatorSeriesFor(running: readonly Pitch[], campaign: string): (metric: Metric, range: Range) => HomeSeries {
  const picked = pickedCampaigns(running, campaign);
  return (metric, range) => {
    const whole = seriesFor(metric, range);
    const last = Math.max(1, whole.values.length - 1);
    const parts = picked.map(pitch => {
      const share = pitch.running ? Math.min(1, RANGE_DAYS[range] / Math.max(1, pitch.running.day)) : 0;
      const lean = CAMPAIGN_LEAN[pitch.id] ?? 0;
      return apportion(whole.values.map((value, index) => value * (1 + lean * (index / last - 0.5))), Math.round(runTotal(pitch, metric) * share));
    });
    const values = whole.values.map((_, index) => parts.reduce((sum, part) => sum + (part[index] ?? 0), 0));
    // Each bar's tooltip keeps the founder's own ratio to its bar.
    const tips = whole.tips.map((tip, index) => (whole.values[index] ? Math.round((values[index]! * tip) / whole.values[index]!) : 0));
    return { ...whole, values, tips, total: values.reduce((sum, value) => sum + value, 0), step: axisStep(Math.max(1, ...values)) };
  };
}

/* ── What the founder hands over for posting: each campaign's hooks and scripts, on its own page ── */

export interface PitchResources {
  hooks: string[];
  scripts: { title: string; lines: string[] }[];
}

export const SAMPLE_RESOURCES: Record<string, PitchResources> = {
  clipzy: {
    hooks: [
      'I turned a 3-hour stream into 12 TikToks without opening an editor.',
      'Streamers, stop spending your Sunday captioning clips.',
      'This is the clip that got 40K views, and I made it on my phone.',
    ],
    scripts: [
      { title: 'The 30-second walkthrough', lines: ['Hook: “I made this clip in under a minute.”', 'Show the Twitch clip, then the vertical version with captions.', 'Say what Clipzy does in one line: Twitch clips in, captioned vertical videos out.', 'Close: “Link’s in my bio, it’s on preorder right now.”'] },
      { title: 'Before and after', lines: ['Open on the raw clip with no captions.', 'Cut to the Clipzy version, captions popping.', 'Say how long each one took you.', 'Close on the preorder link.'] },
    ],
  },
  nuit: {
    hooks: ['A perfume that lasts all day and costs less than lunch.', 'Made in Cairo, worn everywhere.'],
    scripts: [{ title: 'The wear test', lines: ['Spray at 8am on camera.', 'Check in at noon and at 6pm.', 'Close on the price and the preorder link.'] }],
  },
  stackd: {
    hooks: ['I invested $47 this month without noticing. Here’s how.', 'Your coffee change could be a portfolio.', 'Investing on a student budget, for real.'],
    scripts: [{ title: 'One month of round-ups', lines: ['Show a month of card payments.', 'Show what Stackd rounded up and invested.', 'Show the portfolio today.', 'Close: “Link in bio, a dollar a week to start.”'] }],
  },
  notely: {
    hooks: ['I turned a 2-hour lecture into a 1-page summary in 60 seconds.', 'Stop rewatching lectures at 2x speed.'],
    scripts: [{ title: 'Lecture to notes', lines: ['Record a lecture clip on camera.', 'Drop it into Notely.', 'Scroll the notes it wrote, stopping on a highlighted bit.', 'Close on the preorder link.'] }],
  },
  budgetly: {
    hooks: ['My student loan used to be gone by March. Not this year.', 'One number a week. That’s my whole budget.'],
    scripts: [{ title: 'My weekly number', lines: ['Show this week’s number in Budgetly.', 'Spend through the week on camera.', 'End the week under budget and show the link.'] }],
  },
};

/** The resources for a pitch: the sample's, or the founder's assets alone for a real one. */
export const resourcesFor = (pitch: Pitch): PitchResources | null => SAMPLE_RESOURCES[pitch.id] ?? null;
