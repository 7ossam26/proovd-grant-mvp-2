import { createContext, useCallback, useContext, useMemo, useState, type ReactNode, type RefObject } from 'react';
import { founderDashboardPath } from '@proovd/shared';
import { DATA_LINK_FEEDBACK, type FeedbackContent } from './founder-feedback-data.js';
import {
  CAMPAIGN_DAYS,
  MONEY_MADE,
  MONEY_PROGRESS,
  MONEY_PROGRESS_SHOWN,
  MONEY_RAISED,
  MONEY_TASKS,
  MORE_MONEY_TASKS,
  creatorDetailsWith,
  grown,
  leaderboardWith,
  moneyMadeAt,
  moneyProgressAt,
  moneyRaisedAt,
  type CreatorDetail,
  type HomeListSource,
  type LeaderboardCreator,
  type Metric,
  type MoneyProgress,
  type MoneyShareId,
  type MoneyTask,
  type OwnCreator,
  type ProgressState,
  type RaisedSeries,
  type Range,
  type RealPost,
} from './founder-home-data.js';
import {
  PAYOUT_BALANCE,
  PAYOUT_SETUP_POINTS,
  PAYOUT_SPLIT,
  PAYOUT_STEPS,
  PAYOUT_STEP_NOW,
  PAYOUT_WITHDRAWALS,
  STRIPE_CARD_FEE,
  payoutBalance,
  type PayoutBalance,
  type PayoutSlice,
  type PayoutStep,
  type Withdrawal,
} from './founder-payouts-data.js';

/*
 * Whose homepage it is. The founder's Money and Payouts pages are also the
 * Creator's Money made and Payouts, so every number and every word on them
 * that belongs to one side comes from here: the founder's by default, the
 * Creator's when their homepage provides it.
 */

/** Every page a homepage's menu can open, the founder's and the Creator's. */
export type MenuPage = 'reach' | 'money' | 'shop' | 'feedback' | 'payouts' | 'pitches' | 'management' | 'resources';

export interface HomeKit {
  /** The menu's sections, in order; a count beside one is what's waiting there (the Creator's unanswered pitches). */
  menu: readonly { label: string; page: MenuPage; count?: number }[];
  /**
   * A homepage that is somebody's own and no shop's (the Creator's): its head is their picture alone, with no
   * name and no link beside it (2026-11-20, the owner: "remove it and the name, keep just the profile pic").
   * Null keeps the founder's shop: its name, the link to its campaign page, and the Founder's picture.
   *
   * Its picture opens their settings where the kit draws some (`settings`, 2026-11-20): the picture is then a
   * button, as the Founder's is. The Founder's own settings come from their account (`home-account`), not from here.
   */
  head: { avatar: string; settings?: (panel: HeadPanel) => ReactNode } | null;
  /** The Founder's own picture beside their shop's name (2026-11-17); absent on the sample, which keeps its own. */
  avatar?: string;
  /**
   * The Founder's own affiliates, in their order, as their preview shows them (2026-11-19, the user: "during
   * the demo you should use affiliates that the user has"). Wherever the sample has creators, theirs take the
   * first places and the sample's keep the rest ("theirs first, then samples", their choice): the leaderboard
   * and its podium, Creator Management, whose posts are whose, the best seller in Quick Facts. Absent on the
   * sample itself, and for a Founder with nobody yet.
   */
  own?: readonly OwnCreator[];
  /**
   * A real campaign's own homepage shows only who and what is real (2026-11-20, the owner: "In the actual
   * dashboard sim you should only have creators and posts that are real"). `own` is then every creator there is,
   * with none of the sample's after them, and these are its posts: the ones Proovd has accepted. What is counted
   * of them is still the sim's. Absent on the sample campaign and in a demo, which keep the sample's creators and
   * posts ("theirs first, then samples").
   */
  real?: { posts: readonly RealPost[] };
  /**
   * The day a campaign's sim is on, 1 to 14 (2026-11-19): set by Admin, who moves it by hand, once Proovd has
   * accepted an affiliate's post. Every figure the homepage counts is read for that day (founder-home-data, "The
   * sim"). Absent, the page shows the sample as drawn: the sample campaign, the demo, a sim not started.
   */
  day?: number;
  /**
   * The campaign whose own page Manage Shop shows, where that is not the campaign the homepage is on (2026-11-20,
   * the user: "in the demo make sure the campaign page that shows up is the users campaign page"). A Founder's
   * demo runs on the sample campaign, so that nothing pressed in it touches their own; the page it shows is still
   * theirs. Absent everywhere else: the homepage shows the page of the campaign it is on.
   */
  pageOf?: string;
  /**
   * The campaign's own public address, once it is live (2026-11-20): the page any backer opens, which the link
   * under the shop's name then opens too, so what the Founder sees there is the address they can pass on. Absent
   * before the campaign is live, when only the Founder can see their page (`campaignPagePath`).
   */
  publicPage?: string;
  /**
   * Reach as the Founder's preview opens it (2026-11-18): their own creators in
   * the first places of the list (same places, colours and example numbers;
   * their names and pictures), and what the page shows first.
   */
  reach?: {
    creators?: readonly HomeListSource[];
    view?: 'posts' | 'creators' | 'channel';
    metric?: Metric;
  };
  /**
   * Backers Feedback as the Founder's preview shows it (2026-11-18): answers that are true of any product in
   * place of the page's own example (a budgeting app's), said of their company by name, and marked once as an
   * example.
   */
  feedback?: FeedbackKit;
  money: {
    /** A screen after Money made, when the page has one: the Creator's performance chart. */
    lead?: ReactNode;
    /** The campaign everything on the page covers, when there's more than one to pick from (a Creator's). */
    campaigns?: { value: string; rows: readonly { value: string; label: string }[]; onPick: (value: string) => void };
    totalLabel: string;
    total: number;
    /** The line under the total; null leaves it out. */
    dayLine: string | null;
    card: string;
    cut: number;
    cutLabel: string;
    withdrawHref: (homeId: string) => string;
    shares: readonly { id: MoneyShareId; label: string; share: number }[];
    founderFace: string;
    creatorFaces: readonly string[];
    progress: Record<ProgressState, MoneyProgress>;
    progressShown: ProgressState;
    progressLabel: string;
    dailyLabel: string;
    tasksHeading: string;
    tasksSub: string;
    tasks: readonly MoneyTask[];
    moreTasks: readonly MoneyTask[];
    series: Record<Range, RaisedSeries>;
    /** The words under the chart's big figure, and in its hover: `total raised`, `raised by…`. */
    seriesWord: string;
    seriesVerb: string;
    /** Whether the chart's quick links into Reach show. */
    quickLinks: boolean;
    /** Whether the money-over-time chart closes the page; a Creator's ends with the tasks. */
    raisedChart: boolean;
  };
  payouts: {
    split: readonly PayoutSlice[];
    fee: string;
    whenTitle: string;
    steps: readonly PayoutStep[];
    /** The step things are at; -1 when none has started. */
    stepNow: number;
    setupPoints: typeof PAYOUT_SETUP_POINTS;
    balance: PayoutBalance;
    withdrawals: readonly Withdrawal[];
    projectedCaption: string;
    /** Payouts already set up, so the page opens without asking: someone with withdrawals behind them has. */
    alreadySetUp?: boolean;
  };
}

const ART = '/assets/founder-home';

export const FOUNDER_KIT: HomeKit = {
  menu: [
    { label: 'Reach', page: 'reach' },
    { label: 'Money Raised', page: 'money' },
    { label: 'Backers Feedback', page: 'feedback' },
    { label: 'Manage Shop', page: 'shop' },
    { label: 'Payouts', page: 'payouts' },
  ],
  head: null,
  money: {
    totalLabel: 'Total raised',
    total: MONEY_MADE.raised,
    dayLine: `Day ${MONEY_MADE.day} of Campaign`,
    card: `${ART}/money-card.webp`,
    cut: MONEY_MADE.yourCut,
    cutLabel: '(Your Cut)',
    withdrawHref: campaignId => founderDashboardPath(campaignId, 'payouts'),
    shares: MONEY_MADE.shares,
    founderFace: `${ART}/founder-avatar.webp`,
    creatorFaces: [`${ART}/creator-portrait.webp`, `${ART}/creator-night.webp`, `${ART}/creator-spikes.webp`],
    progress: MONEY_PROGRESS,
    progressShown: MONEY_PROGRESS_SHOWN,
    progressLabel: 'Raised',
    dailyLabel: 'Avg. Daily Income',
    tasksHeading: 'We recommend doing some of these to boost your numbers...',
    tasksSub: 'We provide you with learning material for each one for the smoothest possible experience',
    tasks: MONEY_TASKS,
    moreTasks: MORE_MONEY_TASKS,
    series: MONEY_RAISED,
    seriesWord: 'total raised',
    seriesVerb: 'raised',
    quickLinks: true,
    raisedChart: true,
  },
  payouts: {
    split: PAYOUT_SPLIT,
    fee: STRIPE_CARD_FEE,
    whenTitle: 'Once your product ships.',
    steps: PAYOUT_STEPS,
    stepNow: PAYOUT_STEP_NOW,
    setupPoints: PAYOUT_SETUP_POINTS,
    balance: PAYOUT_BALANCE,
    withdrawals: PAYOUT_WITHDRAWALS,
    projectedCaption: 'Your cut, once your product ships.',
  },
};

/**
 * Where a Founder's campaign page opens as a backer sees it (`FounderCampaignPage`): the page itself, with none of
 * the editor round it, as Proovd approved it. From a demo (`demo`) a Founder with no page yet gets the sample's.
 */
export const campaignPagePath = (campaignId: string, demo = false): string =>
  `/campaigns/${encodeURIComponent(campaignId)}/page${demo ? '?demo' : ''}`;

const HomeKitContext = createContext<HomeKit>(FOUNDER_KIT);
export const HomeKitProvider = HomeKitContext.Provider;
export const useHomeKit = () => useContext(HomeKitContext);

const NOBODY_OF_THEIR_OWN: readonly OwnCreator[] = [];
/** The Founder's own affiliates the homepage is showing in the sample's places: none anywhere but their preview. */
export const useOwnCreators = (): readonly OwnCreator[] => useContext(HomeKitContext).own ?? NOBODY_OF_THEIR_OWN;
/** The creators best seller first, and Creator Management's details of each: the sample's, with the Founder's own in the top places. */
export function useLeaderboard(): { creators: readonly LeaderboardCreator[]; details: Record<string, CreatorDetail> } {
  const own = useOwnCreators();
  const day = useHomeDay();
  // A real campaign's own homepage lists its own creators and nobody else.
  const only = useRealPosts() !== null;
  return useMemo(() => ({ creators: leaderboardWith(own, day, only), details: creatorDetailsWith(own, day, only) }), [own, day, only]);
}
/** A real campaign's accepted posts, where the homepage shows only what is real; null where it shows the sample's. */
export const useRealPosts = (): readonly RealPost[] | null => useContext(HomeKitContext).real?.posts ?? null;

/** The day the homepage's sim is on, or undefined where it shows the sample as drawn. */
export const useHomeDay = (): number | undefined => useContext(HomeKitContext).day;

/*
 * ── The bonuses a Founder has gifted (2026-11-20) ───────────────────────────
 *
 * A bonus is extra percent on every sale one creator brings (Creator Management, the Relationship tab). The
 * owner: "make any bonus in percentage reflect here and in money raised and in payouts". So it is kept for the
 * homepage rather than for the one screen: the creator's cut says it, and the part of every sale it moves from the
 * Founder to the creators shows in Money Raised's split and cut and in Payouts' split and projection.
 */

export interface HomeGifts {
  /** The bonus gifted to each creator, in percent, by the creator's id; nobody without one is in it. */
  gifts: Readonly<Record<string, number>>;
  /** Gifts a creator a bonus, or with null takes it back. */
  gift: (creatorId: string, percent: number | null) => void;
}
const HomeGiftsContext = createContext<HomeGifts | null>(null);
/** The gifted bonuses, where the homepage keeps them; null on a screen drawn outside one. */
export const useHomeGifts = (): HomeGifts | null => useContext(HomeGiftsContext);

const giftsKey = (homeId: string) => `proovd:founder-home:${homeId}:gifts`;
function keptGifts(homeId: string): Record<string, number> {
  try {
    const kept: unknown = JSON.parse(window.sessionStorage.getItem(giftsKey(homeId)) ?? '{}');
    if (!kept || typeof kept !== 'object') return {};
    return Object.fromEntries(Object.entries(kept).filter((entry): entry is [string, number] => typeof entry[1] === 'number' && entry[1] > 0));
  } catch {
    return {};
  }
}

const tenth = (value: number) => Math.round(value * 10) / 10;

/**
 * How many percent of every sale the gifted bonuses move from the Founder to the creators: each creator's bonus,
 * weighed by their part of the sales, since a bonus is paid only on what that creator sells. To one decimal.
 */
export function giftedPoints(gifts: Readonly<Record<string, number>>, creators: readonly LeaderboardCreator[]): number {
  const sold = creators.reduce((sum, creator) => sum + creator.sold, 0);
  const gifted = creators.filter(creator => (gifts[creator.id] ?? 0) > 0);
  if (gifted.length === 0) return 0;
  // Before anybody has sold anything there are no parts to weigh by: everyone counts the same.
  const weight = (creator: LeaderboardCreator) => (sold > 0 ? creator.sold / sold : 1 / creators.length);
  return tenth(gifted.reduce((sum, creator) => sum + gifts[creator.id]! * weight(creator), 0));
}

/** A homepage's kit with that many percent of every sale moved from the Founder's part to the creators'. */
export function kitWithBonus(kit: HomeKit, points: number): HomeKit {
  const founder = kit.money.shares.find(share => share.id === 'founder')?.share ?? 0;
  const moved = Math.min(points, founder);
  if (moved <= 0) return kit;
  const move = <Row extends { id: MoneyShareId; share: number }>(rows: readonly Row[]): Row[] => rows.map(row => (
    row.id === 'founder' ? { ...row, share: tenth(row.share - moved) } : row.id === 'creators' ? { ...row, share: tenth(row.share + moved) } : row
  ));
  const cut = Math.round((kit.money.cut * (founder - moved)) / founder);
  return {
    ...kit,
    money: { ...kit.money, shares: move(kit.money.shares), cut },
    payouts: { ...kit.payouts, split: move(kit.payouts.split), balance: payoutBalance(cut, Math.min(kit.payouts.balance.available, cut), kit.payouts.withdrawals) },
  };
}

/**
 * Keeps a homepage's gifted bonuses for the visit (so they are still there after Money Raised or Payouts has been
 * opened and Reach comes back), and gives every page under it the kit with them counted in.
 */
export function HomeGiftsProvider({ homeId, children }: { homeId: string; children: ReactNode }) {
  const kit = useHomeKit();
  const { creators } = useLeaderboard();
  const [gifts, setGifts] = useState<Record<string, number>>(() => keptGifts(homeId));
  const gift = useCallback((creatorId: string, percent: number | null) => setGifts(current => {
    const next = { ...current };
    if (percent === null || percent <= 0) delete next[creatorId]; else next[creatorId] = percent;
    try { window.sessionStorage.setItem(giftsKey(homeId), JSON.stringify(next)); } catch { /* this visit only */ }
    return next;
  }), [homeId]);
  const held = useMemo(() => ({ gifts, gift }), [gifts, gift]);
  const counted = useMemo(() => kitWithBonus(kit, giftedPoints(gifts, creators)), [kit, gifts, creators]);
  return <HomeGiftsContext.Provider value={held}>
    <HomeKitProvider value={counted}>{children}</HomeKitProvider>
  </HomeGiftsContext.Provider>;
}

/** A share of the money as it counts up: whole numbers on the way, and the share itself, to its decimal, at the end. */
export const shareWords = (value: number, to: number): string => `${value >= to ? to : Math.round(value)}%`;

/**
 * A homepage's kit on a day of its campaign's sim: the day itself, and what Money Raised and Payouts count,
 * read for that day. Whatever else the kit carries (whose it is, their picture, their affiliates) is kept.
 */
export function kitOnDay(kit: HomeKit, day: number): HomeKit {
  const made = moneyMadeAt(day);
  const part = grown(day);
  // Nothing has been sent to a bank while the campaign is still running: what there is, is still to come.
  const balance = payoutBalance(made.yourCut, Math.round(kit.payouts.balance.available * part), day >= CAMPAIGN_DAYS ? kit.payouts.withdrawals : []);
  return {
    ...kit,
    day: made.day,
    money: { ...kit.money, total: made.raised, cut: made.yourCut, dayLine: `Day ${made.day} of Campaign`, progress: moneyProgressAt(day), series: moneyRaisedAt(day) },
    payouts: { ...kit.payouts, balance, withdrawals: day >= CAMPAIGN_DAYS ? kit.payouts.withdrawals : [] },
  };
}

/** What a panel opened from the head's picture is given: whether it is open, the button it opens from, and the picture on it. */
export interface HeadPanel {
  open: boolean;
  onClosed: () => void;
  anchor: RefObject<HTMLButtonElement | null>;
  picture: string;
}

export interface FeedbackKit {
  content: FeedbackContent;
  /** Whose backers these are, where a heading can say. */
  company?: string;
  /** Said once on the page: that what is on it is an example. */
  label?: string;
  /**
   * What the real page will be that this one is not, said at the top of the page: a few words that stand alone,
   * and a sentence after them.
   */
  note?: { title: string; line: string };
}
const OWN_FEEDBACK: FeedbackKit = { content: DATA_LINK_FEEDBACK };
/** What Backers Feedback says: the kit's where it gives one, the page's own example otherwise. */
export const useFeedback = (): FeedbackKit => useContext(HomeKitContext).feedback ?? OWN_FEEDBACK;
/** A name short enough to stand in one of the page's headings without running into what is beside it. */
export const headingName = (company: string | undefined): string | null => (company && company.length <= 22 ? company : null);
