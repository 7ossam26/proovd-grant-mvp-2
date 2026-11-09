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

const PINK = '#ff2d55';
const ORANGE = '#ff8d28';
const BLUE = '#0078f0';
const YELLOW = '#f4ff2b';
const PURPLE = '#c855f5';
const GREEN = '#55f562';
/* Not from the design: these fill the widest hue gaps its six colours leave. */
const MAGENTA = '#f23db8';
const CYAN = '#1fe0e6';
const INDIGO = '#6a5cff';

const DARK_INK = '#012d10';
const isLight = (color: string) => color === YELLOW || color === GREEN || color === CYAN;

/** White text can't be read on the lightest colours. */
export function inkOn(color: string): string {
  return isLight(color) ? DARK_INK : '#fff';
}

/** Text in the lightest colours would vanish on the page's off-white. */
export function labelColor(color: string): string {
  return isLight(color) ? DARK_INK : color;
}

/** `name` is the chart legend's label. */
export const HOME_POSTS: Record<HomePostId, { color: string; name: string }> = {
  wallet: { color: PINK, name: '@Alans’s Tiktok' },
  consulting: { color: ORANGE, name: '@Markovitch’s Tiktok' },
  discord: { color: BLUE, name: '@Theanine’s Discord Message' },
  club: { color: YELLOW, name: 'NYU Finance Club' },
  blog: { color: PURPLE, name: 'Blog Feature' },
  course: { color: GREEN, name: 'NYIM’s Course' },
  thread: { color: MAGENTA, name: '@Ksenia’s Thread' },
  article: { color: CYAN, name: 'Fed Article' },
  podcast: { color: INDIGO, name: 'Financial Audit' },
};

/** Anything that can be selected and stacked into the chart. */
export interface HomeSource {
  id: string;
  color: string;
  name: string;
}

export const HOME_POST_SOURCES: readonly HomeSource[] = HOME_POST_IDS.map(id => ({ id, ...HOME_POSTS[id] }));

export interface HomeListSource extends HomeSource {
  image: string;
  /** For sources the design doesn't draw: their portion of whatever the drawn ones leave. */
  share?: number;
}

/** The design names and colours three creators; the other three use the primaries, two with placeholder names. */
export const HOME_CREATORS: readonly HomeListSource[] = [
  { id: 'night', color: YELLOW, name: '@Alan', image: '/assets/founder-home/creator-night.webp' },
  { id: 'portrait', color: PURPLE, name: '@Chen', image: '/assets/founder-home/creator-portrait.webp' },
  { id: 'bubble', color: PINK, name: 'Creator 3', image: '/assets/founder-home/creator-bubble.webp', share: 0.5 },
  { id: 'locs', color: GREEN, name: '@Marc', image: '/assets/founder-home/creator-locs.webp' },
  { id: 'audit', color: ORANGE, name: 'Financial Audit', image: '/assets/founder-home/creator-audit.webp', share: 0.3 },
  { id: 'glasses', color: BLUE, name: 'Creator 6', image: '/assets/founder-home/creator-glasses.webp', share: 0.2 },
];

export interface HomeChannel extends HomeListSource {
  /** The tile's caption; `name` is the shorter legend label. */
  label: string;
}

export const HOME_CHANNELS: readonly HomeChannel[] = [
  { id: 'social', color: PINK, name: 'Social Media', label: 'Social Media Posts', image: '/assets/founder-home/channel-social.webp' },
  { id: 'blogs', color: ORANGE, name: 'Blogs', label: 'Blogs', image: '/assets/founder-home/channel-blogs.png' },
  { id: 'promoters', color: BLUE, name: 'Student Promoters', label: 'Student Promoters', image: '/assets/founder-home/channel-promoters.webp' },
  { id: 'podcasts', color: YELLOW, name: 'Podcasts', label: 'Podcasts', image: '/assets/founder-home/channel-podcasts.webp', share: 0.4 },
  { id: 'communities', color: PURPLE, name: 'Communities', label: 'Communities', image: '/assets/founder-home/channel-communities.webp', share: 0.35 },
  { id: 'courses', color: GREEN, name: 'Courses', label: 'Courses', image: '/assets/founder-home/channel-courses.webp', share: 0.25 },
];

const POST_SHARE: Record<HomePostId, number> = { wallet: 0.28, consulting: 0.22, discord: 0.06, club: 0.1, blog: 0.14, course: 0.05, thread: 0.06, article: 0.04, podcast: 0.05 };

const WEEK_LABELS = ['sep 6', 'sep 7', 'sep 8', 'sep 9', 'sep 10', 'sep 11', 'sep 12'];
const TODAY_LABELS = ['6am', '9am', '12pm', '3pm', '6pm', '9pm', '12am'];
const EVERY_SLOT = [0, 1, 2, 3, 4, 5, 6];
const THREE_DAY_SLOTS = [1, 3, 5];

const WEEKLY_VIEWS = [78_950, 315_800, 384_800, 384_800, 508_500, 510_000, 657_150];
/** The design draws the same three daily lines on its posts, creators and channel charts. */
const DRAWN_FIRST = [10_000, 100_000, 23_000, 200_000, 200_000, 220_000, 420_000];
const DRAWN_SECOND = [30_000, 200_000, 177_000, 30_000, 30_000, 50_000, 150_000];
const DRAWN_THIRD = [0, 0, 500, 0, 2_000, 0, 0];
const DRAWN_POST_VIEWS: Partial<Record<HomePostId, readonly number[]>> = { wallet: DRAWN_FIRST, consulting: DRAWN_SECOND, discord: DRAWN_THIRD };
const DRAWN_CREATOR_VIEWS: Partial<Record<string, readonly number[]>> = { night: DRAWN_FIRST, portrait: DRAWN_SECOND, locs: DRAWN_THIRD };
const DRAWN_CHANNEL_VIEWS: Partial<Record<string, readonly number[]>> = { social: DRAWN_FIRST, blogs: DRAWN_SECOND, promoters: DRAWN_THIRD };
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

/** Varies by day so the posts the design doesn't draw still differ from bar to bar. */
function postWeight(post: HomePostId, day: number): number {
  const seed = HOME_POST_IDS.indexOf(post) * 1.9;
  return POST_SHARE[post] * (1 + 0.4 * Math.sin(day * 1.7 + seed));
}

/** One source's slice of a day. Sources the design doesn't draw share whatever the drawn ones leave. */
function drawnShare<T extends string>(id: T, day: number, ids: readonly T[], drawn: Partial<Record<T, readonly number[]>>, weight: (id: T) => number): number {
  const total = WEEKLY_VIEWS[day] ?? 1;
  const own = drawn[id];
  if (own) return (own[day] ?? 0) / total;
  const claimed = ids.reduce((sum, other) => sum + (drawn[other]?.[day] ?? 0), 0);
  const weights = ids.filter(other => !drawn[other]).reduce((sum, other) => sum + weight(other), 0);
  return (1 - claimed / total) * (weight(id) / weights);
}

function postShare(post: HomePostId, day: number): number {
  return drawnShare(post, day, HOME_POST_IDS, DRAWN_POST_VIEWS, id => postWeight(id, day));
}

function listShare(list: readonly HomeListSource[], drawn: Partial<Record<string, readonly number[]>>, source: HomeListSource, day: number): number {
  const weight = (id: string) => {
    const index = list.findIndex(other => other.id === id);
    return (list[index]?.share ?? 0) * (1 + 0.4 * Math.sin(day * 1.7 + index * 1.9));
  };
  return drawnShare(source.id, day, list.map(other => other.id), drawn, weight);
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

export function seriesFor(metric: Metric, range: Range): HomeSeries {
  const source = SOURCE[metric][range];
  return {
    slots: source.slots,
    labels: source.labels,
    values: source.values,
    tips: source.tips ?? source.values,
    metric,
    total: source.values.reduce((sum, value) => sum + value, 0),
    word: `total ${metric}`,
    step: axisStep(Math.max(...source.values)),
  };
}

export interface HomePart extends HomeSource {
  /** This source's slice of each bar, in the same order as the series' values. */
  values: number[];
  total: number;
}

function sliced({ id, color, name }: HomeSource, metric: Metric, range: Range, shareOn: (day: number) => number): HomePart {
  const { values } = SOURCE[metric][range];
  // The shorter ranges are the tail of the week.
  const firstDay = WEEK_LABELS.length - values.length;
  const slices = values.map((value, index) => Math.round(value * shareOn(firstDay + index)));
  return { id, color, name, values: slices, total: slices.reduce((sum, value) => sum + value, 0) };
}

/** The selected posts' slices of the chart, in list order so a stack never reshuffles. */
export function partsFor(metric: Metric, range: Range, selected: ReadonlySet<string>): HomePart[] {
  return HOME_POST_IDS.filter(post => selected.has(post)).map(post => sliced({ id: post, ...HOME_POSTS[post] }, metric, range, day => postShare(post, day)));
}

function listPartsFor(list: readonly HomeListSource[], drawn: Partial<Record<string, readonly number[]>>, metric: Metric, range: Range, selected: ReadonlySet<string>): HomePart[] {
  return list.filter(source => selected.has(source.id)).map(source => sliced(source, metric, range, day => listShare(list, drawn, source, day)));
}

export function creatorPartsFor(metric: Metric, range: Range, selected: ReadonlySet<string>): HomePart[] {
  return listPartsFor(HOME_CREATORS, DRAWN_CREATOR_VIEWS, metric, range, selected);
}

export function channelPartsFor(metric: Metric, range: Range, selected: ReadonlySet<string>): HomePart[] {
  return listPartsFor(HOME_CHANNELS, DRAWN_CHANNEL_VIEWS, metric, range, selected);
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

/** The legend keeps three decimals on millions, which the headline total doesn't. */
export function formatPartTotal(value: number): string {
  if (value >= 1_000_000) return `${+(value / 1_000_000).toFixed(3)}M`;
  if (value >= 1_000) return `${+(value / 1_000).toFixed(1)}K`;
  return String(value);
}

export function formatShare(share: number): string {
  return `${(share * 100).toFixed(share < 0.01 ? 2 : 1)}%`;
}

export const QUICK_FACTS = {
  raised: 3_900,
  goal: 5_000,
  /** Shown as drawn in the design, which doesn't derive it from the two amounts above. */
  percent: 87,
  channel: { name: 'Social Media', sales: 950 },
  postsLive: 18,
  creator: { handle: '@Chandler_Posts', sales: 3_000 },
  post: { link: 'Go to Marks Post', sales: 2_500 },
};

export interface LivePostResult { views: number; clicks: number; ctr: number }

const LIVE_TODAY: LivePostResult = { views: 260_000, clicks: 21_000, ctr: 18 };
const liveResult = ([views, clicks, ctr]: readonly [number, number, number]): LivePostResult => ({ views, clicks, ctr });
const liveResults = (threeDays: readonly [number, number, number], week: readonly [number, number, number]): Record<Range, LivePostResult> => ({ today: LIVE_TODAY, '3day': liveResult(threeDays), week: liveResult(week) });

/** Today's figures are the design's, which shows the same numbers on every post. */
export const LIVE_POST_RESULTS: Record<string, Record<Range, LivePostResult>> = {
  consulting: liveResults([742_000, 58_000, 17], [1_640_000, 128_000, 19]),
  wallet: liveResults([690_000, 49_000, 16], [1_380_000, 104_000, 17]),
  youtube: liveResults([815_000, 66_000, 20], [1_920_000, 156_000, 21]),
  discord: liveResults([410_000, 39_000, 22], [920_000, 88_000, 24]),
  course: liveResults([298_000, 31_000, 25], [705_000, 76_000, 26]),
  podcast: liveResults([538_000, 37_000, 14], [1_120_000, 79_000, 15]),
  blogpost: liveResults([352_000, 26_000, 13], [810_000, 57_000, 14]),
  club: liveResults([226_000, 24_000, 23], [540_000, 61_000, 25]),
};

export function formatMoney(value: number): string {
  return value >= 1_000 ? `$${+(value / 1_000).toFixed(1)}K` : `$${Math.round(value)}`;
}

export function formatTick(value: number): string {
  if (value >= 1_000_000) return `${+(value / 1_000_000).toFixed(2)}M`;
  if (value >= 1_000) return `${+(value / 1_000).toFixed(1)}K`;
  return String(value);
}
