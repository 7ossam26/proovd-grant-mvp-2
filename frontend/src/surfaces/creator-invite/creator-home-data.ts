/**
 * The Creator's homepage: its menu, and what Money made and Payouts say for a
 * Creator, in the founder homepage's own pages (`founder/home-kit.tsx`).
 *
 * Its numbers are sample ones, like the founder homepage's: a Creator walking
 * the sample sees what an accepted campaign earns once it's under way. A real
 * invitation has nothing accepted on an account yet, so its pages show nothing
 * made rather than a figure nobody earned.
 */

import { FOUNDER_KIT, type HomeKit, type MenuPage } from '../founder/home-kit.js';
import { MONEY_RAISED, axisStep, seriesFor, type HomeSeries, type Metric, type MoneyProgress, type ProgressState, type RaisedSeries, type Range } from '../founder/founder-home-data.js';
import { payoutBalance, type Withdrawal } from '../founder/founder-payouts-data.js';
import type { Invite } from './invite.js';
import type { Pitch } from './pitches.js';

export type CreatorPage = 'matching' | 'money' | 'resources' | 'payouts';
export const CREATOR_PAGES: readonly CreatorPage[] = ['matching', 'money', 'resources', 'payouts'];
export const isCreatorPage = (page: string | undefined): page is CreatorPage => CREATOR_PAGES.includes(page as CreatorPage);

export const CREATOR_MENU: HomeKit['menu'] = [
  { label: 'Matching / Management', page: 'matching' },
  { label: 'Money made', page: 'money' },
  { label: 'Resources', page: 'resources' },
  { label: 'Payouts', page: 'payouts' },
];

/** The cut Proovd keeps of each sale; the founder keeps what's left after the Creator's. */
const PROOVD_SHARE = 8;
/** The sample's sales through the Creator's link so far, and what's in their Stripe balance. */
const SAMPLE_SALES = 4_246.29;
const SAMPLE_AVAILABLE = 320;
const SAMPLE_WITHDRAWALS: readonly Withdrawal[] = [
  { id: 'cpo-1', date: '2026-11-03', amount: 180, status: 'paid', bank: 'Chase •••• 1184' },
];

/** A step for the chart's axis that fits the series in its seven ticks. */
function niceStep(max: number): number {
  const rough = max / 6;
  const magnitude = 10 ** Math.floor(Math.log10(Math.max(rough, 1)));
  return ([1, 2, 2.5, 5, 10].map(n => n * magnitude).find(step => step >= rough) ?? magnitude * 10);
}

/** The founder sample's curve, scaled to what the Creator made over each range. */
function earningsSeries(fraction: number): Record<Range, RaisedSeries> {
  const scale = (series: RaisedSeries): RaisedSeries => {
    const values = series.values.map(value => Math.round(value * fraction));
    const total = values[values.length - 1] ?? 0;
    return { ...series, total, values, step: niceStep(total) };
  };
  return { week: scale(MONEY_RAISED.week), today: scale(MONEY_RAISED.today), '3day': scale(MONEY_RAISED['3day']) };
}

function progressFor(product: string): Record<ProgressState, MoneyProgress> {
  return {
    over: { title: `${product} is Overperforming!`, note: 'With 1 day left it’s past its goal', raised: 120, dailyIncome: 68 },
    'on-track': { title: `${product} is on Track!`, note: 'With 3 days left it’s likely to hit its goal', raised: 85, dailyIncome: 41 },
    under: { title: `${product} is behind its goal`, note: '...a post from you can change that, see below', raised: 60, dailyIncome: 23 },
  };
}

export function homePath(token: string, page: CreatorPage = 'matching', tab?: 'active' | 'pitches'): string {
  const base = `/creator-invitation/${encodeURIComponent(token)}/home${page === 'matching' ? '' : `/${page}`}`;
  return tab ? `${base}?tab=${tab}` : base;
}

/** What the Creator's Money made and Payouts say, for the campaigns they've accepted. */
export function creatorKit(invite: Invite, active: readonly Pitch[]): HomeKit {
  const lead = active[0] ?? null;
  const commission = lead?.commission ?? 0;
  const founderShare = Math.max(0, 100 - commission - PROOVD_SHARE);
  const earning = !!lead && invite.sample;
  const cut = earning ? Math.round(SAMPLE_SALES * commission) / 100 : 0;
  const withdrawals = earning ? SAMPLE_WITHDRAWALS : [];
  const founder = lead?.founder ?? 'Founder';
  const product = lead?.product ?? 'Your campaign';
  const resources = homePath(invite.token, 'resources');
  return {
    menu: CREATOR_MENU,
    head: { title: invite.profile.handle || invite.profile.firstName, avatar: invite.profile.photo ?? '/assets/avatar.webp' },
    money: {
      ...FOUNDER_KIT.money,
      totalLabel: 'Sales through your link',
      total: earning ? SAMPLE_SALES : 0,
      dayLine: earning ? `Day 13 of ${product}’s campaign` : null,
      cut,
      cutLabel: '(Your Cut)',
      withdrawHref: () => homePath(invite.token, 'payouts'),
      // The Creator's own share leads, in the slot the founder's page gives the founder's.
      shares: [
        { id: 'founder', label: 'You', share: commission },
        { id: 'creators', label: founder, share: founderShare },
        { id: 'proovd', label: 'Proovd', share: PROOVD_SHARE },
      ],
      founderFace: invite.profile.photo ?? '/assets/avatar.webp',
      creatorFaces: [lead?.founderPhoto ?? '/assets/founder-home/founder-avatar.webp'],
      progress: progressFor(product),
      progressShown: 'on-track',
      progressLabel: 'Raised',
      dailyLabel: 'Your Avg. Daily Earnings',
      tasksHeading: 'A few things that lift your sales...',
      tasksSub: 'Every one has scripts, hooks and ideas waiting for you in Resources',
      tasks: [
        { id: 'first-post', label: `Post your first ${product} video`, path: () => resources },
        { id: 'bio', label: 'Put your link in your bio', path: () => resources },
        { id: 'hook', label: 'Open with one of the founder’s hooks', path: () => resources },
      ],
      moreTasks: [
        { id: 'story', label: `Tell ${founder}’s story in a post`, path: () => resources },
        { id: 'comments', label: 'Answer the questions under your posts', path: () => resources },
        { id: 'community', label: `Join ${product}’s community`, path: () => resources },
      ],
      series: earningsSeries(earning ? cut / MONEY_RAISED.week.total : 0),
      seriesWord: 'total made',
      seriesVerb: 'made',
      quickLinks: false,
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
      balance: payoutBalance(cut, earning ? SAMPLE_AVAILABLE : 0, withdrawals),
      withdrawals,
      projectedCaption: 'Your cut, once the products ship.',
    },
  };
}

/** Menu pages that are the Creator's own. */
export const asCreatorPage = (page: MenuPage): CreatorPage => (isCreatorPage(page) ? page : 'matching');

/**
 * The Creator's own posts' performance, for the bar chart that opens Money
 * made: the sample campaign's days, at the share that came through their link.
 */
const CREATOR_SHARE_OF: Record<Metric, number> = { views: 0.18, clicks: 0.21, sales: 0.24 };
export function creatorSeries(metric: Metric, range: Range): HomeSeries {
  const whole = seriesFor(metric, range);
  const scale = (value: number) => Math.round(value * CREATOR_SHARE_OF[metric]);
  const values = whole.values.map(scale);
  return { ...whole, values, tips: whole.tips.map(scale), total: values.reduce((sum, value) => sum + value, 0), step: axisStep(Math.max(...values)) };
}

/* ── Resources: what the founder hands over for posting ───────────────────── */

export interface PitchResources {
  hooks: string[];
  scripts: { title: string; lines: string[] }[];
  ideas: { title: string; detail: string }[];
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
    ideas: [
      { title: 'Clip of the week', detail: 'Run your best stream moment through Clipzy every week and post it.' },
      { title: 'React to Frozair’s interview', detail: 'Stitch a moment from the founder interview with your own take.' },
      { title: 'Caption styles side by side', detail: 'Show three caption styles on the same clip and ask which wins.' },
    ],
  },
  nuit: {
    hooks: ['A perfume that lasts all day and costs less than lunch.', 'Made in Cairo, worn everywhere.'],
    scripts: [{ title: 'The wear test', lines: ['Spray at 8am on camera.', 'Check in at noon and at 6pm.', 'Close on the price and the preorder link.'] }],
    ideas: [{ title: 'Morning to night', detail: 'One day, one spray, three check-ins.' }, { title: 'Blind smell test', detail: 'Have a friend guess the price.' }],
  },
  budgetly: {
    hooks: ['My student loan used to be gone by March. Not this year.', 'One number a week. That’s my whole budget.'],
    scripts: [{ title: 'My weekly number', lines: ['Show this week’s number in Budgetly.', 'Spend through the week on camera.', 'End the week under budget and show the link.'] }],
    ideas: [{ title: 'Loan day', detail: 'Split your loan payment live and show the weekly allowance.' }, { title: 'Student money myths', detail: 'Bust one money myth a week with the app open.' }],
  },
};

/** The resources for a pitch: the sample's, or the founder's assets alone for a real one. */
export const resourcesFor = (pitch: Pitch): PitchResources | null => SAMPLE_RESOURCES[pitch.id] ?? null;
