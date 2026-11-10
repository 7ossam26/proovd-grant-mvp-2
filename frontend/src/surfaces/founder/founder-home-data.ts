/**
 * Sample analytics for the Founder homepage. Nothing here is measured: no post
 * or view data exists yet, which is why the page only renders in pitch-demo
 * builds (see FounderHome).
 */

export type Metric = 'views' | 'clicks' | 'sales';
export type Range = 'week' | 'today' | '3day';

export interface HomeTab {
  id: string;
  label: string;
  metric: Metric;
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

/** The charts the design gives no tab of its own, which Add Chart can bring in. */
export const EXTRA_TABS: readonly HomeTab[] = [
  { id: 'weekly-sales', label: 'Weekly Sales', metric: 'sales', range: 'week', left: 1226, textLeft: 31, textTop: 27 },
  { id: 'today-sales', label: 'Today’s Sales', metric: 'sales', range: 'today', left: 1226, textLeft: 31, textTop: 27 },
  { id: '3day-sales', label: '3 Day Sales', metric: 'sales', range: '3day', left: 1226, textLeft: 39.5, textTop: 27 },
];

/** Every chart a tab can show: the design's six first, then the rest. */
export const ALL_TABS: readonly HomeTab[] = [...HOME_TABS, ...EXTRA_TABS];

/**
 * Where each place in the tab row starts, in reference pixels: the design's
 * six spacings, then a seventh that still leaves room for Add Chart's text.
 */
export const TAB_SLOTS: readonly number[] = [0, 210, 413, 616, 820, 1023, 1226];

/** Which charts the row shows, in the order they were opened, and which of them are pinned to the front. */
export interface TabRow {
  open: readonly string[];
  pinned: readonly string[];
}

export const DEFAULT_TAB_ROW: TabRow = { open: HOME_TABS.map(tab => tab.id), pinned: [] };

/** The row as laid out: pinned tabs first in the order they were pinned, then the rest, each in its place. */
export function layoutTabs(row: TabRow): (HomeTab & { pinned: boolean })[] {
  const open = [...new Set(row.open)].filter(id => ALL_TABS.some(tab => tab.id === id)).slice(0, TAB_SLOTS.length);
  const pinned = row.pinned.filter(id => open.includes(id));
  return [...pinned, ...open.filter(id => !pinned.includes(id))].map((id, index) => ({
    ...ALL_TABS.find(tab => tab.id === id)!,
    left: TAB_SLOTS[index] ?? 0,
    pinned: pinned.includes(id),
  }));
}

const RANGE_TAB_WORD: Record<Range, string> = { week: 'Weekly', today: 'Today’s', '3day': '3 Day' };

/** A chart's name as its tab writes it, whichever tab is showing it. */
export function chartLabel(metric: Metric, range: Range): string {
  return `${RANGE_TAB_WORD[range]} ${METRIC_LABEL[metric]}`;
}

export const METRIC_LABEL: Record<Metric, string> = { views: 'Views', clicks: 'Clicks', sales: 'Sales' };
export const RANGE_LABEL: Record<Range, string> = { week: 'This week', today: 'Today', '3day': 'Past 3 Days' };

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

/** How an illustration sits in its circle, as fractions of the circle's width. Photos simply cover it. */
export interface ArtCrop { width: number; left: number; top: number }

export interface LeaderboardCreator {
  id: string;
  handle: string;
  role: string;
  image: string;
  /** Where the circle in the table, on the podium and in Creator Management cuts the picture, when it isn't a plain cover. */
  crop?: { row: ArtCrop; podium: ArtCrop; card: ArtCrop };
  sold: number;
  /** Percent, as the design writes it. */
  ctr: number;
  views: number;
  clicks: number;
  /** Sold in the last 24 hours, which is what makes a creator hot. */
  recent: number;
}

const ART = '/assets/founder-home';

/** The first four are the design's; the rest only appear under All and lowest performance. */
export const LEADERBOARD: readonly LeaderboardCreator[] = [
  { id: 'charles', handle: '@that-boy-charles', role: 'Youtuber', image: `${ART}/creator-night.webp`, sold: 62, ctr: 18, views: 225_000, clicks: 185, recent: 9 },
  { id: 'angela', handle: '@angela_yang', role: 'Podcast host', image: `${ART}/creator-portrait.webp`, sold: 50, ctr: 0.1, views: 150_000, clicks: 150, recent: 4 },
  {
    id: 'financeblog',
    handle: '@thefinanceblog',
    role: 'Blog post host',
    image: `${ART}/creator-spikes.webp`,
    crop: { row: { width: 1.052, left: -0.026, top: -0.166 }, podium: { width: 1.071, left: -0.036, top: -0.187 }, card: { width: 1.058, left: -0.031, top: -0.181 } },
    sold: 32,
    ctr: 0.1,
    views: 100_000,
    clicks: 100,
    recent: 12,
  },
  {
    id: 'elana',
    handle: '@elanabudgets',
    role: 'Podcast Host',
    image: `${ART}/creator-hoops.webp`,
    crop: { row: { width: 1.054, left: 0.021, top: -0.134 }, podium: { width: 1.054, left: -0.027, top: -0.134 }, card: { width: 1.066, left: 0.014, top: -0.146 } },
    sold: 18,
    ctr: 0.1,
    views: 60_000,
    clicks: 60,
    recent: 7,
  },
  { id: 'marc', handle: '@marcsmoneymoves', role: 'Tiktoker', image: `${ART}/creator-locs.webp`, sold: 14, ctr: 0.1, views: 48_000, clicks: 52, recent: 6 },
  { id: 'audit', handle: '@financialaudit', role: 'Podcast host', image: `${ART}/creator-audit.webp`, sold: 11, ctr: 0.1, views: 41_000, clicks: 39, recent: 1 },
  { id: 'bubble', handle: '@bubblebudget', role: 'Tiktoker', image: `${ART}/creator-bubble.webp`, sold: 7, ctr: 0.1, views: 30_000, clicks: 24, recent: 5 },
  { id: 'nate', handle: '@numbers.nate', role: 'Blog post host', image: `${ART}/creator-glasses.webp`, sold: 4, ctr: 0.1, views: 18_000, clicks: 15, recent: 0 },
];

export type LeaderboardView = 'top' | 'all' | 'hot' | 'lowest';

const bySold = [...LEADERBOARD].sort((a, b) => b.sold - a.sold);

/** Top 4 and All rank by sales; hot by the last day's sales; lowest performance is All upside down. */
export function leaderboardFor(view: LeaderboardView): readonly LeaderboardCreator[] {
  if (view === 'top') return bySold.slice(0, 4);
  if (view === 'lowest') return [...bySold].reverse();
  if (view === 'hot') return LEADERBOARD.filter(creator => creator.recent > 0).sort((a, b) => b.recent - a.recent);
  return bySold;
}

/** The podium always shows the three best sellers, whichever list is open beside it. */
export const PODIUM = bySold.slice(0, 3);

/** Every creator, best seller first: the order Creator Management lists them in. */
export const CREATORS_BY_SALES: readonly LeaderboardCreator[] = bySold;

/** A creator's place by sales, counting from 1. */
export function salesRank(id: string): number {
  return bySold.findIndex(creator => creator.id === id) + 1;
}

export function ordinal(place: number): string {
  const tens = place % 100;
  if (tens >= 11 && tens <= 13) return `${place}th`;
  return `${place}${({ 1: 'st', 2: 'nd', 3: 'rd' } as Record<number, string>)[place % 10] ?? 'th'}`;
}

export type CreatorPlatform = 'youtube' | 'podcast' | 'blog' | 'tiktok';

export interface CreatorDetail {
  /** What the founder calls them, as in "Money Charles Made". */
  name: string;
  platform: CreatorPlatform;
  /** Percent of each sale the creator keeps. */
  cut: number;
  daysPromoting: number;
  earned: number;
  postsLive: number;
  /** How the overview sentence carries on after their name; the design writes "he’s" for Charles. */
  pronoun: string;
  /** Extra percent of each sale on top of their cut, between BONUS_RANGE's ends. */
  bonus: number;
}

export const BONUS_RANGE = { min: 3, max: 10 } as const;

/** Charles's figures are the design's; the rest scale with what each creator sold. */
export const CREATOR_DETAILS: Record<string, CreatorDetail> = {
  charles: { name: 'Charles', platform: 'youtube', cut: 30, daysPromoting: 6, earned: 4_850, postsLive: 3, pronoun: 'he’s', bonus: 5 },
  angela: { name: 'Angela', platform: 'podcast', cut: 30, daysPromoting: 6, earned: 3_910, postsLive: 2, pronoun: 'they’re', bonus: 5 },
  financeblog: { name: 'The Finance Blog', platform: 'blog', cut: 30, daysPromoting: 5, earned: 2_500, postsLive: 2, pronoun: 'they’re', bonus: 4 },
  elana: { name: 'Elana', platform: 'podcast', cut: 30, daysPromoting: 5, earned: 1_410, postsLive: 1, pronoun: 'they’re', bonus: 6 },
  marc: { name: 'Marc', platform: 'tiktok', cut: 30, daysPromoting: 4, earned: 1_095, postsLive: 2, pronoun: 'they’re', bonus: 4 },
  audit: { name: 'Financial Audit', platform: 'podcast', cut: 30, daysPromoting: 4, earned: 860, postsLive: 1, pronoun: 'they’re', bonus: 3 },
  bubble: { name: 'Bubble Budget', platform: 'tiktok', cut: 30, daysPromoting: 3, earned: 550, postsLive: 1, pronoun: 'they’re', bonus: 3 },
  nate: { name: 'Nate', platform: 'blog', cut: 30, daysPromoting: 2, earned: 315, postsLive: 1, pronoun: 'they’re', bonus: 3 },
};

export function formatMoney(value: number): string {
  return value >= 1_000 ? `$${+(value / 1_000).toFixed(1)}K` : `$${Math.round(value)}`;
}

export function formatTick(value: number): string {
  if (value >= 1_000_000) return `${+(value / 1_000_000).toFixed(2)}M`;
  if (value >= 1_000) return `${+(value / 1_000).toFixed(1)}K`;
  return String(value);
}

/** Money Raised's first screen: what the campaign has raised and how it splits, as the design gives it. */
export type MoneyShareId = 'founder' | 'creators' | 'proovd';
export interface MoneyShare {
  id: MoneyShareId;
  label: string;
  /** Percent of the money raised. */
  share: number;
}
export const MONEY_MADE: {
  raised: number;
  yourCut: number;
  day: number;
  shares: readonly MoneyShare[];
} = {
  raised: 50_000,
  yourCut: 24_500,
  day: 13,
  shares: [
    { id: 'founder', label: 'Mohab', share: 57 },
    { id: 'creators', label: 'Content Creators', share: 35 },
    { id: 'proovd', label: 'Proovd', share: 8 },
  ],
};

/** How the campaign is doing against its goal: Money Raised's second screen, Progress. */
export type ProgressState = 'over' | 'on-track' | 'under';
export interface MoneyProgress {
  title: string;
  note: string;
  /** Percent of the goal raised so far. */
  raised: number;
  /** Dollars a day, on average. */
  dailyIncome: number;
}
export const MONEY_PROGRESS: Record<ProgressState, MoneyProgress> = {
  over: { title: 'You’re Overperforming!', note: 'With 1 day Left you’ve hit your goal', raised: 120, dailyIncome: 250 },
  'on-track': { title: 'You’re on Track!', note: 'With 3 days Left you’re likely to hit your goal', raised: 85, dailyIncome: 158 },
  under: { title: 'You’re underperforming :(', note: '...But we can fix that look for tasks below', raised: 60, dailyIncome: 158 },
};
/** The state the sample campaign is in. The other two are kept ready for when it changes. */
export const MONEY_PROGRESS_SHOWN: ProgressState = 'on-track';
export const PROGRESS_STATES: readonly ProgressState[] = ['over', 'on-track', 'under'];

/** The progress row's bars: as many as the card fits (the last one cut by its edge), and how many of them make the goal. */
export const PROGRESS_BARS = 62;
export const PROGRESS_GOAL_BARS = 55;

/** How many bars light up for a share of the goal raised. Past the goal, the rest of the row fills. */
export function litBars(raised: number): number {
  return Math.max(0, Math.min(PROGRESS_BARS, Math.round((raised / 100) * PROGRESS_GOAL_BARS)));
}

/** What the founder can do to lift their numbers: Money Raised's tasks, under Progress. */
export interface MoneyTask {
  id: string;
  label: string;
  /** Where "Go to task" leads, inside the founder's own campaign. */
  path: (campaignId: string) => string;
}
const campaignPath = (campaignId: string, rest: string) => `/campaigns/${encodeURIComponent(campaignId)}/${rest}`;
/** The three the design shows first. */
export const MONEY_TASKS: readonly MoneyTask[] = [
  { id: 'reward', label: 'Strengthen your main reward', path: id => campaignPath(id, 'setup/rewards') },
  { id: 'hero', label: 'Improve your Hero Visual', path: id => campaignPath(id, 'setup/visuals') },
  { id: 'update', label: 'Share an update with your current backers', path: id => campaignPath(id, 'updates') },
];
/** The ones More Tasks brings in. The design doesn't name these yet; each opens a real page of the campaign. */
export const MORE_MONEY_TASKS: readonly MoneyTask[] = [
  { id: 'faqs', label: 'Answer your backers’ top questions in your FAQs', path: id => campaignPath(id, 'setup/faqs') },
  { id: 'story', label: 'Tighten the story on your campaign page', path: id => campaignPath(id, 'setup/story') },
  { id: 'community', label: 'Invite your community to back you', path: id => campaignPath(id, 'setup/community') },
];

/**
 * Money raised over time: Money Raised's chart screen. Each range is the same
 * number of points along its x axis, so one line can turn smoothly into the
 * next. The week's are read off the design's own curve.
 */
export const RAISED_POINTS = 25;
export interface RaisedSeries {
  /** What the range raised, as the big figure beside the chart says; the line ends on it. */
  total: number;
  /** The y axis's step; it shows seven ticks, nought to six steps. */
  step: number;
  /** Dollars raised so far at each of the line's points, evenly along the x axis. */
  values: readonly number[];
  labels: readonly string[];
}
/** The week's shape, read off the design's own curve: a quick first day, a lull, then a climb to the end. */
const WEEK_SHAPE = [0, 100, 147, 196, 244, 294, 330, 349, 364, 376, 382, 385, 391, 398, 405, 414, 427, 442, 462, 484, 509, 538, 571, 605, 644];
/** The past three days are the week's last three, counted from where they began. */
const THREE_DAY_SHAPE = Array.from({ length: RAISED_POINTS }, (_, index) => {
  const at = 16 + (8 * index) / (RAISED_POINTS - 1);
  const below = Math.floor(at);
  const above = Math.min(WEEK_SHAPE.length - 1, below + 1);
  return WEEK_SHAPE[below]! + (WEEK_SHAPE[above]! - WEEK_SHAPE[below]!) * (at - below) - WEEK_SHAPE[16]!;
});
/** Today: quiet first thing, busy through the afternoon, levelling off at night. */
const TODAY_SHAPE = Array.from({ length: RAISED_POINTS }, (_, index) => {
  const curve = (t: number) => 1 / (1 + Math.exp(-9 * (t - 0.52)));
  return (curve(index / (RAISED_POINTS - 1)) - curve(0)) / (curve(1) - curve(0));
});
/** A shape scaled to whole dollars that end on the range's total, so the line and the big figure agree. */
const toDollars = (shape: readonly number[], total: number) => shape.map(value => Math.round((value / shape[shape.length - 1]!) * total));
export const MONEY_RAISED: Record<Range, RaisedSeries> = {
  week: { total: 12_567, step: 2_000, values: toDollars(WEEK_SHAPE, 12_567), labels: WEEK_LABELS },
  today: { total: 1_312, step: 200, values: toDollars(TODAY_SHAPE, 1_312), labels: TODAY_LABELS },
  '3day': { total: 5_824, step: 1_000, values: toDollars(THREE_DAY_SHAPE, 5_824), labels: ['sep 10', 'sep 11', 'sep 12'] },
};

const clock = (minutes: number) => {
  const hour = Math.floor(minutes / 60) % 24;
  const minute = minutes % 60;
  return `${hour % 12 || 12}${minute ? `:${String(minute).padStart(2, '0')}` : ''}${hour < 12 ? 'am' : 'pm'}`;
};

/** When one of the line's points falls: the week's are six hours apart, the three days' two, today's three quarters of an hour. */
export function raisedPointTime(range: Range, index: number): string {
  if (range === 'today') return clock(6 * 60 + index * 45);
  const hours = index * (range === 'week' ? 6 : 2);
  return `sep ${(range === 'week' ? 6 : 10) + Math.floor(hours / 24)}, ${clock((hours % 24) * 60)}`;
}

/** The quick links beside the chart, each to the part of Reach that shows the best of it. */
export type QuickLinkId = 'channel' | 'creator' | 'post';
export const MONEY_QUICK_LINKS: readonly { id: QuickLinkId; title: readonly [string, string]; section: 'quick-facts' | 'leaderboard' | 'live-posts' }[] = [
  { id: 'channel', title: ['Highest Sales', 'Channel'], section: 'quick-facts' },
  { id: 'creator', title: ['Highest Sales', 'Creator'], section: 'leaderboard' },
  { id: 'post', title: ['Highest Sales', 'Post'], section: 'live-posts' },
];

/**
 * Backers Feedback: how backers feel about the product, from the survey they
 * answer when they back. Sample answers, as the design gives them.
 */
export type SentimentShape = 'circle' | 'heart' | 'square';
export interface BackerSentiment {
  id: 'nice' | 'need' | 'support';
  /** Backers who answered this way. */
  count: number;
  label: string;
  shape: SentimentShape;
}
export const BACKER_SENTIMENT: readonly BackerSentiment[] = [
  { id: 'nice', count: 52, label: 'of backers feel like its nice to have', shape: 'circle' },
  { id: 'need', count: 45, label: 'of backers feel like they need it', shape: 'heart' },
  { id: 'support', count: 21, label: 'backed to show support / don’t necessarily need it', shape: 'square' },
];
/** Each grid draws 25 shapes, so each one stands for four percent. */
export const SENTIMENT_SHAPES = 25;
const BACKERS_ASKED = BACKER_SENTIMENT.reduce((sum, sentiment) => sum + sentiment.count, 0);
export const sentimentPercent = (count: number) => Math.round((count / BACKERS_ASKED) * 100);
export const filledShapes = (percent: number) => Math.round((percent / 100) * SENTIMENT_SHAPES);

export interface BackerInsight {
  label: string;
  answer: string;
  /** Percent of backers who gave this answer. */
  share: number;
}
export const BACKER_INSIGHTS: readonly BackerInsight[] = [
  { label: 'Top reason to back', answer: '“Stop chasing payments myself”', share: 31 },
  { label: 'Most backers currently use', answer: 'A workaround (spreadsheet, notes)', share: 82 },
  { label: 'Who’s buying', answer: 'Freelancers aged 21-31', share: 57 },
];

/** "$50000" and ".00", which the design sets at two sizes. Whole dollars carry no separators, as it writes them. */
export function dollarsAndCents(value: number): { dollars: string; cents: string } {
  const cents = Math.round(value * 100);
  return { dollars: `$${Math.floor(cents / 100)}`, cents: `.${String(cents % 100).padStart(2, '0')}` };
}
