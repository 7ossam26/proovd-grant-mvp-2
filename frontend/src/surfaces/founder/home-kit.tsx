import { createContext, useContext, type ReactNode } from 'react';
import { founderDashboardPath } from '@proovd/shared';
import { DATA_LINK_FEEDBACK, type FeedbackContent } from './founder-feedback-data.js';
import {
  MONEY_MADE,
  MONEY_PROGRESS,
  MONEY_PROGRESS_SHOWN,
  MONEY_RAISED,
  MONEY_TASKS,
  MORE_MONEY_TASKS,
  type HomeListSource,
  type Metric,
  type MoneyProgress,
  type MoneyShareId,
  type MoneyTask,
  type ProgressState,
  type RaisedSeries,
  type Range,
} from './founder-home-data.js';
import {
  PAYOUT_BALANCE,
  PAYOUT_SETUP_POINTS,
  PAYOUT_SPLIT,
  PAYOUT_STEPS,
  PAYOUT_STEP_NOW,
  PAYOUT_WITHDRAWALS,
  STRIPE_CARD_FEE,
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
  /** The head's name, link and picture; null keeps the founder's shop. */
  head: { title: string; avatar: string; link: { href: string; text: string; label: string } | null } | null;
  /** The Founder's own picture beside their shop's name (2026-11-17); absent on the sample, which keeps its own. */
  avatar?: string;
  /**
   * Reach as the Founder's preview opens it (2026-11-18): their own creators in
   * the list in place of the sample's (same places, colours and example
   * numbers; their names and pictures), and what the page shows first.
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

const HomeKitContext = createContext<HomeKit>(FOUNDER_KIT);
export const HomeKitProvider = HomeKitContext.Provider;
export const useHomeKit = () => useContext(HomeKitContext);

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
