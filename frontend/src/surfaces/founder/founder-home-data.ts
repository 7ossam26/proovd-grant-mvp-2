/**
 * Sample analytics for the Founder homepage. Nothing here is measured: no post
 * or view data exists yet, which is why the page only renders in pitch-demo
 * builds (see FounderHome).
 */

export type Metric = 'views' | 'clicks' | 'sales';
export type TabMetric = Exclude<Metric, 'sales'>;
export type Range = 'week' | 'today' | '3day';

export interface HomeTab {
  id: string;
  label: string;
  metric: TabMetric;
  range: Range;
  /** Reference-pixel offsets from the tab row, measured from the design. */
  left: number;
  textLeft: number;
  textTop: number;
}

export const HOME_TABS: readonly HomeTab[] = [
  { id: 'weekly-views', label: 'Weekly Views', metric: 'views', range: 'week', left: 0, textLeft: 30, textTop: 25 },
  { id: 'today-views', label: 'Today’s Views', metric: 'views', range: 'today', left: 210, textLeft: 31, textTop: 30 },
  { id: '3day-views', label: '3 Day Views', metric: 'views', range: '3day', left: 413, textLeft: 40.5, textTop: 26 },
  { id: 'weekly-clicks', label: 'Weekly Clicks', metric: 'clicks', range: 'week', left: 616, textLeft: 31.5, textTop: 26 },
  { id: 'today-clicks', label: 'Today’s Clicks', metric: 'clicks', range: 'today', left: 820, textLeft: 29.5, textTop: 29 },
  { id: '3day-clicks', label: '3 Day Clicks', metric: 'clicks', range: '3day', left: 1023, textLeft: 38.5, textTop: 28 },
];

export const METRIC_LABEL: Record<Metric, string> = { views: 'Views', clicks: 'Clicks', sales: 'Sales' };
export const RANGE_LABEL: Record<Range, string> = { week: 'This week', today: 'Today', '3day': 'Past 3 Days' };

/** Sales has no tab of its own in the design, so it borrows the open tab and renames it. */
export function tabLabel(tab: HomeTab, metric: Metric): string {
  return metric === 'sales' ? tab.label.replace(METRIC_LABEL[tab.metric], METRIC_LABEL.sales) : tab.label;
}

export const HOME_POST_IDS = ['wallet', 'consulting', 'discord', 'club', 'blog', 'course', 'thread', 'article', 'podcast'] as const;
export type HomePostId = (typeof HOME_POST_IDS)[number];

const POST_SHARE: Record<HomePostId, number> = { wallet: 0.28, consulting: 0.22, discord: 0.06, club: 0.1, blog: 0.14, course: 0.05, thread: 0.06, article: 0.04, podcast: 0.05 };

const WEEK_LABELS = ['sep 6', 'sep 7', 'sep 8', 'sep 9', 'sep 10', 'sep 11', 'sep 12'];
const TODAY_LABELS = ['6am', '9am', '12pm', '3pm', '6pm', '9pm', '12am'];
const EVERY_SLOT = [0, 1, 2, 3, 4, 5, 6];
const THREE_DAY_SLOTS = [1, 3, 5];

const WEEKLY_VIEWS = [78_950, 315_800, 384_800, 384_800, 508_500, 510_000, 657_150];
const TODAY_VIEWS = [18_000, 32_000, 64_000, 96_000, 142_000, 178_000, 127_150];
const WEEKLY_CLICKS = [3_300, 13_400, 16_100, 16_000, 21_500, 21_700, 27_600];
const TODAY_CLICKS = [780, 1_350, 2_700, 4_000, 6_000, 7_500, 5_270];
const WEEKLY_SALES = [96, 388, 471, 462, 624, 631, 812];
const TODAY_SALES = [22, 39, 78, 118, 174, 219, 156];

/** The design's tooltip reads 640K for Sep 12, a little under the height it draws that bar at. */
const WEEKLY_VIEWS_TIPS = [...WEEKLY_VIEWS.slice(0, 6), 640_000];

const SOURCE: Record<Metric, Record<Range, { slots: number[]; labels: string[]; values: number[]; tips?: number[] }>> = {
  views: {
    week: { slots: EVERY_SLOT, labels: WEEK_LABELS, values: WEEKLY_VIEWS, tips: WEEKLY_VIEWS_TIPS },
    today: { slots: EVERY_SLOT, labels: TODAY_LABELS, values: TODAY_VIEWS },
    '3day': { slots: THREE_DAY_SLOTS, labels: ['sep 10', 'sep 11', 'sep 12'], values: WEEKLY_VIEWS.slice(4), tips: WEEKLY_VIEWS_TIPS.slice(4) },
  },
  clicks: {
    week: { slots: EVERY_SLOT, labels: WEEK_LABELS, values: WEEKLY_CLICKS },
    today: { slots: EVERY_SLOT, labels: TODAY_LABELS, values: TODAY_CLICKS },
    '3day': { slots: THREE_DAY_SLOTS, labels: ['sep 10', 'sep 11', 'sep 12'], values: WEEKLY_CLICKS.slice(4) },
  },
  sales: {
    week: { slots: EVERY_SLOT, labels: WEEK_LABELS, values: WEEKLY_SALES },
    today: { slots: EVERY_SLOT, labels: TODAY_LABELS, values: TODAY_SALES },
    '3day': { slots: THREE_DAY_SLOTS, labels: ['sep 10', 'sep 11', 'sep 12'], values: WEEKLY_SALES.slice(4) },
  },
};

export interface HomeSeries {
  /** Which of the seven bar positions are in use. */
  slots: number[];
  labels: string[];
  values: number[];
  /** What each bar's tooltip reports. */
  tips: number[];
  metric: Metric;
  total: number;
  word: string;
  step: number;
}

/** A post's slice of one bar. Varies by position so selecting a post changes the chart's shape. */
function postWeight(post: HomePostId, slot: number): number {
  const seed = HOME_POST_IDS.indexOf(post) * 1.9;
  return POST_SHARE[post] * (1 + 0.4 * Math.sin(slot * 1.7 + seed));
}

function selectedShare(selected: ReadonlySet<string>, slot: number): number {
  if (selected.size === 0) return 1;
  const all = HOME_POST_IDS.reduce((sum, post) => sum + postWeight(post, slot), 0);
  const picked = HOME_POST_IDS.filter(post => selected.has(post)).reduce((sum, post) => sum + postWeight(post, slot), 0);
  return picked / all;
}

/** The largest bar may rise a little past the top tick, as it does in the design. */
const MAX_STEPS_TO_TOP_BAR = 6.6;

export function axisStep(max: number): number {
  if (max <= 0) return 1;
  const magnitude = 10 ** Math.floor(Math.log10(max / MAX_STEPS_TO_TOP_BAR));
  for (const factor of [1, 2, 2.5, 5, 10]) {
    const step = factor * magnitude;
    if (max / step <= MAX_STEPS_TO_TOP_BAR) return Math.max(1, step);
  }
  return Math.max(1, 10 * magnitude);
}

export function seriesFor(metric: Metric, range: Range, selected: ReadonlySet<string>): HomeSeries {
  const source = SOURCE[metric][range];
  const scaled = (list: number[]) => list.map((value, index) => Math.round(value * selectedShare(selected, source.slots[index] ?? index)));
  const values = scaled(source.values);
  return {
    slots: source.slots,
    labels: source.labels,
    values,
    tips: scaled(source.tips ?? source.values),
    metric,
    total: values.reduce((sum, value) => sum + value, 0),
    word: `total ${metric}`,
    step: axisStep(Math.max(...values)),
  };
}

export function formatTotal(value: number): string {
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(2)}M`;
  if (value >= 100_000) return `${Math.round(value / 1_000)}K`;
  if (value >= 1_000) return `${(value / 1_000).toFixed(1)}K`;
  return String(Math.round(value));
}

export function formatTip(value: number): string {
  return formatTotal(value).replace('.0K', 'K');
}

export function formatTick(value: number): string {
  if (value >= 1_000_000) return `${+(value / 1_000_000).toFixed(2)}M`;
  if (value >= 1_000) return `${+(value / 1_000).toFixed(1)}K`;
  return String(value);
}
