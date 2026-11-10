import { createContext, useContext, type ReactNode } from 'react';
import { founderDashboardPath } from '@proovd/shared';
import {
  MONEY_MADE,
  MONEY_PROGRESS,
  MONEY_PROGRESS_SHOWN,
  MONEY_RAISED,
  MONEY_TASKS,
  MORE_MONEY_TASKS,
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
export type MenuPage = 'reach' | 'money' | 'shop' | 'feedback' | 'payouts' | 'matching' | 'resources';

export interface HomeKit {
  /** The menu's sections, in order. */
  menu: readonly { label: string; page: MenuPage }[];
  /** The head's name, link and picture; null keeps the founder's shop. */
  head: { title: string; avatar: string } | null;
  money: {
    /** A screen ahead of Money made, when the page has one: the Creator's performance chart. */
    lead?: ReactNode;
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
  };
}

const ART = '/assets/founder-home';

export const FOUNDER_KIT: HomeKit = {
  menu: [
    { label: 'Reach', page: 'reach' },
    { label: 'Money Raised', page: 'money' },
    { label: 'Manage Shop', page: 'shop' },
    { label: 'Backers Feedback', page: 'feedback' },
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
