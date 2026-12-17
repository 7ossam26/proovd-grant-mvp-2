/**
 * Sample analytics for the Founder homepage. Nothing here is measured: no post
 * or view data exists yet, which is why the page only renders in pitch-demo
 * builds (see FounderHome).
 */

import type { ShowcaseXMedia, ThumbnailCrop } from '@proovd/shared';
import type { ShopTarget } from './FounderHomeShop.js';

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
  // Chen's YouTube video (2026-12-02): it was called "Blog Feature", though it was always drawn as a video, and a
  // blog's post is a written card.
  blog: { color: PURPLE, name: '@Chen’s Video' },
  course: { color: GREEN, name: 'NYIM’s Course' },
  thread: { color: MAGENTA, name: '@Ksenia’s Thread' },
  article: { color: CYAN, name: 'Fed Article' },
  podcast: { color: INDIGO, name: 'The Blogpost' },
};

/**
 * A post that is writing (a course's page, a blog post), as its card draws it (2026-12-01, the owner's frames): who
 * it is from, its title, when it went up, and its picture. A real post's comes from its own page (the picture is
 * the page's own, read when Admin accepts it: `still`); one whose page has no picture is drawn with
 * WRITTEN_NO_PICTURE in its place (the owner: "if there are no images use this").
 */
export interface WrittenPost { from: string | null; title: string; date: string | null; picture: string | null; crop?: ThumbnailCrop | null; tileCrop?: ThumbnailCrop | null }
export const WRITTEN_NO_PICTURE = '/assets/founder-home/post-article-typewriter.webp';
/** The sample's two, as the owner drew them; the pictures are only the demo's (they are any post's own picture). */
export const SAMPLE_WRITTEN: Readonly<Record<'course' | 'article', WrittenPost>> = {
  course: { from: 'NYIM Training', title: 'Course: Intermediate Financial Accounting', date: 'Jun 23, 2026', picture: '/assets/founder-home/demo-course-cover.webp' },
  article: { from: 'Federal Reserve Bank of St. Louis blog', title: 'What you need to know about the FED', date: 'Jun 23, 2026', picture: '/assets/founder-home/demo-article-cover.webp' },
};

/**
 * A podcast episode as its disc draws it (2026-12-01): the episode's art printed on a CD, its title, who made it,
 * how long it is where that is known, and how bright its art is (`light`, the average luminance of the art) with
 * the colour of its backdrop (`tint`), which set the card's ground: light under a dark disc, dark under a bright
 * one. A real episode's two are read from its art when the card is drawn (FounderHomeDisc, `useDiscGround`).
 */
export interface DiscEpisode {
  art: string | null;
  title: string;
  by: string;
  seconds: number | null;
  light?: number;
  tint?: readonly [number, number, number];
  /** A real episode's whole sound, which its card plays (2026-12-02); the sample's play is shown, not heard. */
  audio?: string | null;
}

/**
 * A podcast episode as Spotify and Apple say it (2026-12-02, the owner: "grab them automatically from spotify and make
 * sure has the min time"): its title, show, length, art, and the whole episode's sound, which its card plays.
 */
/** A video a community's post is shown by, chosen from its page (2026-12-02): YouTube's, Vimeo's, or a file. */
export interface ChosenVideoView { url: string; poster: string | null; platform: 'youtube' | 'vimeo' | 'file' }

export interface EpisodeView {
  title: string; show: string | null; seconds: number | null; audio: string | null; art: string | null; releasedAt: string | null;
  /** How bright its art is and its backdrop's colour, where they are known already (the sample's); a real one's are read from its art. */
  light?: number; tint?: readonly [number, number, number];
}
/** The demo's episode (2026-12-03, the owner's placeholder art "for the podcast cd and come up with a name"); its ground is read from its art. */
export const SAMPLE_EPISODE: DiscEpisode = { art: '/assets/founder-home/demo-podcast-art.webp', title: 'The Blogpost podcast ep1', by: 'Jordan Pace', seconds: 1476 };

/**
 * What the sample's student club wrote about its post, as a club does when it hands one in (2026-12-01, the owner:
 * clubs "write titles and descriptions", shown beside the post when it is opened). Its title is the card's own.
 */
export const SAMPLE_CLUB_ABOUT = {
  by: 'NYU Finance Club',
  description: 'We put the app on the big screen at our first general meeting and walked 140 members through setting up their first budget. The link is pinned in our GroupMe for anyone who missed it.',
} as const;

/**
 * Which of the dashboard's cards a real post is drawn as (2026-12-01, the owner: "make sure clubs is clubs and course
 * is course"): the sample's card for the kind of affiliate who made it, by the channel the post went out on, and
 * never one made up for it. A video is a TikTok's tall card, or YouTube's wide one; a student group's post is the
 * club's picture with its title on it; a community's is a message; a course and a blog post are the written cards;
 * an episode is the CD. A post on a channel with none of its own (an X post) keeps the plain tall card.
 */
export type PostFormat = 'video' | 'wide-video' | 'club' | 'course' | 'article' | 'podcast' | 'message' | 'x' | 'other';

/** A post's address that is a post on X. */
export const isXPostAddress = (url: string): boolean => /^https?:\/\/((www|m|mobile)\.)?(x|twitter)\.com\/\w{1,15}\/status(es)?\/\d/i.test(url);

export function formatOf(post: Pick<RealPost, 'channel' | 'where' | 'url' | 'article' | 'video'> & { xPost?: XPostView | null | undefined }): PostFormat {
  // A post on X is the sample's thread, whoever made it (2026-12-02, the owner: "this is not the X posts format take it
  // from the founder dashboard"). Its page was once read as writing ("Name (@handle) on X"); it is not.
  if (post.xPost || isXPostAddress(post.url)) return 'x';
  switch (post.channel) {
    case 'podcasts': return 'podcast';
    case 'courses': return 'course';
    case 'blogs': return 'article';
    case 'promoters': return 'club';
    case 'communities': return 'message';
    default: break;
  }
  if (post.article) return 'article';
  if (post.where === 'YouTube' && !/\/shorts\//.test(post.url)) return 'wide-video';
  return post.video ? 'video' : 'other';
}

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
  { id: 'night', color: YELLOW, name: '@Alan', image: '/assets/founder-home/creator-sofia.webp' },
  { id: 'portrait', color: PURPLE, name: '@Chen', image: '/assets/founder-home/creator-angela.webp' },
  { id: 'bubble', color: PINK, name: 'Creator 3', image: '/assets/founder-home/creator-bubblebudget.webp', share: 0.5 },
  { id: 'locs', color: GREEN, name: '@Marc', image: '/assets/founder-home/creator-marc.webp' },
  { id: 'audit', color: ORANGE, name: 'The Blogpost', image: '/assets/founder-home/demo-podcast-art.webp', share: 0.3 },
  { id: 'glasses', color: BLUE, name: 'Creator 6', image: '/assets/founder-home/creator-nate.webp', share: 0.2 },
];

export interface HomeChannel extends HomeListSource {
  /** The tile's caption; `name` is the shorter legend label. */
  label: string;
}

export const HOME_CHANNELS: readonly HomeChannel[] = [
  { id: 'social', color: PINK, name: 'Social Media', label: 'Social Media Posts', image: '/assets/founder-home/channel-social.webp' },
  { id: 'blogs', color: ORANGE, name: 'Blogs', label: 'Blogs', image: '/assets/founder-home/channel-blogs.webp' },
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

/*
 * ── The sim: the same campaign, on any one of its days (2026-11-19) ─────────
 *
 * Once Proovd has accepted an affiliate's post the homepage stops waiting and
 * shows a campaign under way, on a day Admin moves by hand (the user: "the
 * dashboard to start a sim where I can also move the days from admin"; the
 * day moves "only when I move it", and "numbers grow by day"). The sample as
 * drawn above is that campaign on its last day. Any earlier day is read off
 * the same figures: the design's week is the campaign's second week, the week
 * before it climbs to where that one opens, and everything that adds up
 * (money, sales, a creator's views) is the share of the whole that had come
 * in by that day. So Day 14 is the sample to the number, and Day 1 is a first
 * trickle.
 *
 * A `day` of undefined everywhere below is the sample as drawn, untouched:
 * the sample campaign, the demo, and anybody whose sim has not been started.
 */

/** How long a campaign runs, in days. */
export const CAMPAIGN_DAYS = 14;
/** The day a sim is on, 1 to CAMPAIGN_DAYS; undefined is the sample as drawn. */
export type SimDay = number | undefined;
const dayOf = (day: number) => Math.min(CAMPAIGN_DAYS, Math.max(1, Math.round(day)));

/** The first week's days, as parts of the day the design's week opens on: a campaign finding its feet. */
const FIRST_WEEK = [0.12, 0.22, 0.34, 0.47, 0.6, 0.74, 0.88];
const fourteen = (week: readonly number[]): readonly number[] => [...FIRST_WEEK.map(part => Math.round(week[0]! * part)), ...week];
/** Each of the campaign's days, first to last. */
const DAILY: Record<Metric, readonly number[]> = { views: fourteen(WEEKLY_VIEWS), clicks: fourteen(WEEKLY_CLICKS), sales: fourteen(WEEKLY_SALES) };
const HOURLY: Record<Metric, readonly number[]> = { views: TODAY_VIEWS, clicks: TODAY_CLICKS, sales: TODAY_SALES };
const sumOf = (values: readonly number[]) => values.reduce((total, value) => total + value, 0);
/** The campaign's days in a range that ends on `day`: the week's seven, the three days' three, or as many as there have been. */
const daysBack = (day: number, span: number): number[] => Array.from({ length: Math.min(span, day) }, (_, index) => day - Math.min(span, day) + 1 + index);
const SPAN: Record<Range, number> = { week: 7, '3day': 3, today: 1 };

/** How much of what the campaign ends on had come in by a day: of its sales, unless another count is named. */
export function grown(day: SimDay, metric: Metric = 'sales'): number {
  if (day === undefined) return 1;
  return sumOf(DAILY[metric].slice(0, dayOf(day))) / sumOf(DAILY[metric]);
}

/** A range ending on a day, against the same range ending on the last day: what "today" and "this week" scale by. */
export function rangeShare(day: SimDay, range: Range, metric: Metric = 'sales'): number {
  if (day === undefined) return 1;
  const over = (end: number) => sumOf(daysBack(end, SPAN[range]).map(at => DAILY[metric][at - 1]!));
  return over(dayOf(day)) / over(CAMPAIGN_DAYS);
}

/** Where a range's bars stand when there are fewer days than places for them. */
const SLOTS_FOR: Record<number, number[]> = { 1: [3], 2: [2, 4], 3: [1, 3, 5] };

interface ChartSource {
  slots: number[];
  labels: string[];
  values: number[];
  tips?: number[];
  /** Which of the design's seven days each bar takes its split from (the posts', creators' and channels' slices). */
  shapes: number[];
}

/** A chart's bars: the design's own, or the same range ending on a sim's day. */
function sourceAt(metric: Metric, range: Range, day: SimDay): ChartSource {
  if (day === undefined) {
    const drawn = SOURCE[metric][range];
    // The shorter ranges are the tail of the week.
    const first = WEEK_LABELS.length - drawn.values.length;
    return { ...drawn, shapes: drawn.values.map((_, index) => first + index) };
  }
  const end = dayOf(day);
  if (range === 'today') {
    const part = DAILY[metric][end - 1]! / DAILY[metric][CAMPAIGN_DAYS - 1]!;
    return { slots: EVERY_SLOT, labels: TODAY_LABELS, values: HOURLY[metric].map(value => Math.round(value * part)), shapes: EVERY_SLOT };
  }
  const days = daysBack(end, SPAN[range]);
  return {
    slots: range === 'week' ? EVERY_SLOT.slice(0, days.length) : SLOTS_FOR[days.length]!,
    labels: days.map(at => `day ${at}`),
    values: days.map(at => DAILY[metric][at - 1]!),
    // The second week's days are the design's; the first week's borrow the same seven splits in turn.
    shapes: days.map(at => (at + 6) % 7),
  };
}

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

export function seriesFor(metric: Metric, range: Range, day?: SimDay): HomeSeries {
  const source = sourceAt(metric, range, day);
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

function sliced({ id, color, name }: HomeSource, metric: Metric, range: Range, shareOn: (day: number) => number, day: SimDay): HomePart {
  const { values, shapes } = sourceAt(metric, range, day);
  const slices = values.map((value, index) => Math.round(value * shareOn(shapes[index]!)));
  return { id, color, name, values: slices, total: slices.reduce((sum, value) => sum + value, 0) };
}

/** The selected posts' slices of the chart, in list order so a stack never reshuffles. */
export function partsFor(metric: Metric, range: Range, selected: ReadonlySet<string>, day?: SimDay): HomePart[] {
  return HOME_POST_IDS.filter(post => selected.has(post)).map(post => sliced({ id: post, ...HOME_POSTS[post] }, metric, range, at => postShare(post, at), day));
}

function listPartsFor(list: readonly HomeListSource[], drawn: Partial<Record<string, readonly number[]>>, metric: Metric, range: Range, selected: ReadonlySet<string>, day: SimDay): HomePart[] {
  return list.filter(source => selected.has(source.id)).map(source => sliced(source, metric, range, at => listShare(list, drawn, source, at), day));
}

export function creatorPartsFor(metric: Metric, range: Range, selected: ReadonlySet<string>, day?: SimDay): HomePart[] {
  return listPartsFor(HOME_CREATORS, DRAWN_CREATOR_VIEWS, metric, range, selected, day);
}

export function channelPartsFor(metric: Metric, range: Range, selected: ReadonlySet<string>, day?: SimDay): HomePart[] {
  return listPartsFor(HOME_CHANNELS, DRAWN_CHANNEL_VIEWS, metric, range, selected, day);
}

/**
 * The selected slices of a list that is everything there is (a real campaign's own creators, posts or channels,
 * with none of the sample's beside them): between them its sources make up the whole of every bar, each by its
 * `share`, so picking them all accounts for the bar.
 */
export function wholePartsFor(list: readonly HomeListSource[], metric: Metric, range: Range, selected: ReadonlySet<string>, day?: SimDay): HomePart[] {
  return listPartsFor(list, {}, metric, range, selected, day);
}

/** The design's colours, in the order its posts take them: what a list of a campaign's own is coloured from. */
export const SOURCE_COLORS: readonly string[] = [PINK, ORANGE, BLUE, YELLOW, PURPLE, GREEN, MAGENTA, CYAN, INDIGO];
/** How much of what there is the source in a place brings, against the one before it: the first brings most. */
export const placeShare = (place: number): number => 0.75 ** place;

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
  target: 5_000,
  /** Shown as drawn in the design, which doesn't derive it from the two amounts above. */
  percent: 87,
  channel: { name: 'Social Media', sales: 950 },
  postsLive: 18,
  creator: { handle: '@Chandler_Posts', sales: 3_000 },
  post: { link: 'Go to Marks Post', sales: 2_500 },
};

/** Quick Facts on a sim's day: the money so far, and the posts that have gone up by then (there is always the one that started it). */
export function quickFactsAt(day: SimDay): typeof QUICK_FACTS {
  if (day === undefined) return QUICK_FACTS;
  const part = grown(day);
  const so = (value: number) => Math.round(value * part);
  return {
    ...QUICK_FACTS,
    raised: so(QUICK_FACTS.raised),
    percent: so(QUICK_FACTS.percent),
    channel: { ...QUICK_FACTS.channel, sales: so(QUICK_FACTS.channel.sales) },
    postsLive: Math.max(1, Math.round((QUICK_FACTS.postsLive * dayOf(day)) / CAMPAIGN_DAYS)),
    creator: { ...QUICK_FACTS.creator, sales: so(QUICK_FACTS.creator.sales) },
    post: { ...QUICK_FACTS.post, sales: so(QUICK_FACTS.post.sales) },
  };
}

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
  // Ksenia's post on X, which joined Live Posts on 2026-12-02 (the real dashboard shows every post there).
  thread: liveResults([468_000, 41_000, 18], [1_040_000, 92_000, 20]),
};
/** The design's own eight, whose figures a real campaign's posts take by place (`livePostAt`); unchanged by the thread's. */
const DESIGN_LIVE_POSTS: readonly string[] = ['consulting', 'wallet', 'youtube', 'discord', 'course', 'podcast', 'blogpost', 'club'];

/** A live post's figures for a range: the design's, or what that range had brought on a sim's day. */
export function livePostResult(id: string, range: Range, day?: SimDay): LivePostResult {
  const drawn = LIVE_POST_RESULTS[id]![range];
  if (day === undefined) return drawn;
  return { views: Math.round(drawn.views * rangeShare(day, range, 'views')), clicks: Math.round(drawn.clicks * rangeShare(day, range, 'clicks')), ctr: drawn.ctr };
}

/** The design's live posts by what the week brought them, most first: whose figures a campaign's own posts take, in their order. */
const LIVE_BY_REACH: readonly string[] = [...DESIGN_LIVE_POSTS].sort((a, b) => LIVE_POST_RESULTS[b]!.week.views - LIVE_POST_RESULTS[a]!.week.views);
/** Which of the design's live posts a campaign's own post in a place takes its figures from. */
export const livePostAt = (place: number): string => LIVE_BY_REACH[place % LIVE_BY_REACH.length]!;

/** How an illustration sits in its circle, as fractions of the circle's width. Photos simply cover it. */
export interface ArtCrop { width: number; left: number; top: number }

export interface LeaderboardCreator {
  id: string;
  handle: string;
  role: string;
  image: string;
  /** Where the circle in the table, on the podium and in Creator Management cuts the picture, when it isn't a plain cover. */
  crop?: { row: ArtCrop; podium: ArtCrop; card: ArtCrop };
  /** One of the Founder's own affiliates in this place of the sample (`leaderboardWith`): nothing the design drew of the sample's creator is theirs. */
  own?: boolean;
  sold: number;
  /** Percent, as the design writes it. */
  ctr: number;
  views: number;
  clicks: number;
  /** Sold in the last 24 hours, which is what makes a creator hot. */
  recent: number;
}

const ART = '/assets/founder-home';

/**
 * The first four are the design's; the rest only appear under All and lowest performance. Their pictures are the
 * owner's placeholders of 2026-12-03, and the best seller is Sofia (she was @that-boy-charles).
 */
export const LEADERBOARD: readonly LeaderboardCreator[] = [
  { id: 'charles', handle: '@sofiasaves', role: 'Youtuber', image: `${ART}/creator-sofia.webp`, sold: 62, ctr: 18, views: 225_000, clicks: 185, recent: 9 },
  { id: 'angela', handle: '@angela_yang', role: 'Podcast host', image: `${ART}/creator-angela.webp`, sold: 50, ctr: 0.1, views: 150_000, clicks: 150, recent: 4 },
  {
    id: 'financeblog',
    handle: '@thefinanceblog',
    role: 'Blog post host',
    image: `${ART}/creator-financeblog.webp`,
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
    image: `${ART}/creator-elana.webp`,
    sold: 18,
    ctr: 0.1,
    views: 60_000,
    clicks: 60,
    recent: 7,
  },
  { id: 'marc', handle: '@marcsmoneymoves', role: 'Tiktoker', image: `${ART}/creator-marc.webp`, sold: 14, ctr: 0.1, views: 48_000, clicks: 52, recent: 6 },
  { id: 'audit', handle: '@theblogpost', role: 'Podcast host', image: `${ART}/demo-podcast-art.webp`, sold: 11, ctr: 0.1, views: 41_000, clicks: 39, recent: 1 },
  { id: 'bubble', handle: '@bubblebudget', role: 'Tiktoker', image: `${ART}/creator-bubblebudget.webp`, sold: 7, ctr: 0.1, views: 30_000, clicks: 24, recent: 5 },
  { id: 'nate', handle: '@numbers.nate', role: 'Blog post host', image: `${ART}/creator-nate.webp`, sold: 4, ctr: 0.1, views: 18_000, clicks: 15, recent: 0 },
];

/**
 * What the preview's recap says happened "while you were gone" (2026-11-19, the user's design): one day's three
 * figures, and what the best-performing affiliate brought in. All of it as drawn. That affiliate is the top of the
 * leaderboard above, for every Founder: a sample person, never one of their own (FounderHome, `recapOf`).
 */
export interface RecapStat {
  label: string;
  /** What is written before and after the figure: the figure itself is what rolls up. */
  prefix: string;
  value: number;
  suffix: string;
}
export const PREVIEW_RECAP: {
  day: string;
  clicks: RecapStat;
  revenue: RecapStat;
  views: RecapStat;
  best: { views: string; clicks: string; revenue: string };
} = {
  day: 'Wed 23',
  clicks: { label: 'Clicks', prefix: '', value: 270, suffix: 'K' },
  revenue: { label: 'Revenue', prefix: '$', value: 2400, suffix: '' },
  views: { label: 'Views', prefix: '', value: 650, suffix: 'K' },
  best: { views: '280K views', clicks: '60K Clicks', revenue: '$560 in revenue' },
};

export type LeaderboardView = 'top' | 'all' | 'hot' | 'lowest';

const bySold =[...LEADERBOARD].sort((a, b) => b.sold - a.sold);

/**
 * Top 4 and All rank by sales; hot by the last day's sales; lowest performance is All upside down. `creators` is
 * the list best seller first: the sample's own, or a Founder's preview's (`leaderboardWith`).
 */
export function leaderboardFor(view: LeaderboardView, creators: readonly LeaderboardCreator[] = bySold): readonly LeaderboardCreator[] {
  if (view === 'top') return creators.slice(0, 4);
  if (view === 'lowest') return [...creators].reverse();
  if (view === 'hot') return creators.filter(creator => creator.recent > 0).sort((a, b) => b.recent - a.recent);
  return creators;
}

/**
 * One of a Founder's own affiliates, as their preview shows them in a sample creator's place (2026-11-19, the
 * user: "during the demo you should use affiliates that the user has"). Who they are is theirs; every number
 * stays the place's own.
 */
export interface OwnCreator {
  handle: string;
  image: string;
  /** What they are, by where they post: "Youtuber". */
  role: string;
  /** Where they post, as a post's foot names it: "YouTube". */
  where: string;
  /** The mark Creator Management draws for where they post, where it draws one. */
  mark: CreatorPlatform | null;
  /** Which of Reach's channels they post in (one of HOME_CHANNELS' ids): "social". */
  channel?: string;
  /** What they get on every sale, in percent, as they and the Founder agreed it: a real campaign's own homepage says theirs. */
  cut?: number;
  /** How many of their posts Proovd has accepted, on a real campaign's own homepage. */
  posts?: number;
}

/**
 * One of a real campaign's accepted posts, as its own homepage shows it (2026-11-20, the owner: "In the actual
 * dashboard sim you should only have creators and posts that are real"). It is drawn with its own still, the
 * picture its platform shows for it, which Proovd reads once it accepts the post. It was first drawn with its
 * maker's profile picture, and the owner said the same day: "it should show the posts thumbnail from the video
 * not the creators profile pic". A post with no still yet, or whose platform gives none, has a plain frame:
 * never somebody's face in its place.
 */
/**
 * Where a post is, as its frame says it while there is no picture of it to show: the site in its address, without
 * the `www.` (`unicefpennstate.weebly.com`). Empty for an address that is not one.
 */
export function siteOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
}

/**
 * How a real post's still sits in a frame that crops it (2026-11-20): where Proovd slid it to, left or right, and a
 * YouTube still drawn clear of its own black bands. The rule is `lib/postStill`'s, which Admin's frame draws by too.
 */
export { stillLook } from '../../lib/postStill.js';

/** A post that is writing (a blog post): what its card says, and where its words are read from. */
export interface RealArticle {
  title: string;
  site: string | null;
  publishedAt: string | null;
  /** How long it takes to read, in minutes. */
  minutes: number;
  /** The address its words are read from when it is opened. */
  from: string;
}

/** Who posted on X, as the post shows them (2026-12-02): their name, their handle without the @, picture and check mark. */
export interface XPostAuthor { name: string | null; handle: string; photo: string | null; verified: boolean }
/** A post on X: who, its words and attachments, when, and where it is. */
export interface XPostQuote { author: XPostAuthor; text: string; media: ShowcaseXMedia[]; postedAt: string | null; url: string }
/** A post's replies, reposts, likes, bookmarks and views as X counted them when it was read; each null where X gave none. */
export interface XPostStats { replies: number | null; reposts: number | null; likes: number | null; bookmarks: number | null; views: number | null }
/**
 * An affiliate's post on X as Proovd keeps it (2026-12-02): the post, the one it quotes (a quote post) if any, and its
 * counts, drawn under it as X draws its own (absent from a post kept before they were).
 */
export interface XPostView extends XPostQuote { quote: XPostQuote | null; stats?: XPostStats | null }

/**
 * The sample's X post, as X draws it (2026-12-02, the owner: "make x posts dark mode and make them have like the X
 * ui"): Ksenia's thread, its words and her picture as the design's header shows them, with figures of the demo's own.
 */
export const SAMPLE_X_THREAD: XPostView = {
  author: { name: 'Ksenia Moskalenko', handle: 'kseniam0s', photo: '/assets/founder-home/demo-avatar.webp', verified: true },
  text: 'One tool helped me stick to my budget this month, so I deleted all other finance apps',
  media: [],
  postedAt: '2026-06-23T16:42:00.000Z',
  url: 'https://x.com/kseniam0s',
  quote: null,
  stats: { replies: 86, reposts: 214, likes: 3120, bookmarks: 540, views: 128400 },
};

export interface RealPost {
  id: string;
  /** Whose it is, by their place among the Founder's own creators; null where that partnership has ended. */
  place: number | null;
  handle: string;
  /** The post's own still, or null where there is none to show. */
  still: string | null;
  /**
   * How far across the still a frame that crops it looks: 0 its left edge, 100 its right, as Proovd set it for this
   * post. Null or absent is the centre. Every frame that cuts the still draws it from here (`stillLook`).
   */
  stillX?: number | null;
  /**
   * How its picture is framed (2026-12-01): set by its affiliate as they handed it in, and by Admin. Where it is set,
   * every frame draws the picture by it (`cropStyle`) instead of by `stillX`.
   */
  stillCrop?: ThumbnailCrop | null;
  /** How it is framed in Active posts' smaller frame (2026-12-02); `stillCrop` is Live Posts'. */
  stillCropTile?: ThumbnailCrop | null;
  /** Where the post is writing (a blog post), it is drawn as an article to open and read, not as a picture. */
  article?: RealArticle | null;
  /** Where it went out, as a post's foot names it: "TikTok". */
  where: string;
  /** What a list calls it after its maker's name: "Tiktok", "Video", "Post". */
  kind: string;
  /** A video gets the play mark over its picture. */
  video: boolean;
  mark: CreatorPlatform | null;
  /** Which of Reach's channels it went out on (one of HOME_CHANNELS' ids). */
  channel: string;
  url: string;
  /** What its affiliate wrote about it (2026-11-30): a caption, and where and how it went out. */
  caption?: string | null;
  description?: string | null;
  /** When it was handed in: the date a written card gives where its page says none. */
  at?: string | null;
  /** Its maker's own picture, for the one card that shows who sent it: a community's message. */
  photo?: string | null;
  /** A post on X as X handed it over (2026-12-02): its card is drawn from it. Absent until it is read. */
  xPost?: XPostView | null;
  /** A podcast episode as Spotify and Apple say it (2026-12-02): its card's words, length and sound. Absent until read. */
  episode?: EpisodeView | null;
  /** The video from its page a community's post is shown by (2026-12-02); its poster is its still. */
  chosenVideo?: ChosenVideoView | null;
  /**
   * A community's own icon, for a message on a community no card knows (2026-12-03): the favicon of its link, or the
   * one kept with its affiliate. Its card is drawn on black with it (`FounderHomeCards`).
   */
  siteIcon?: string | null;
}

/*
 * ── The sample's posts, held as a real one is (2026-12-02) ─────────────────
 *
 * The owner: "the content in the demo dashboard like the posts have an outdated format take from the actual
 * dashboard and fix the demo one". So the sample's posts are kept in the shape Proovd keeps an affiliate's
 * (`RealPost`) and drawn by the same cards (`formatOf`, FounderHomeCards): a TikTok is its still with the play mark,
 * Chen's video YouTube's wide one, the Discord message a community's, the club its picture under its title, the
 * course and the Fed article the written cards, Ksenia's post X's, the episode the CD. None of them is anywhere:
 * they go nowhere when opened, and their figures stay the design's.
 */

/** When the sample's course and article went up: the date their cards give ("Jun 23, 2026"). */
const SAMPLE_WRITTEN_AT = '2026-06-23T12:00:00.000Z';
/** What the sample's Discord message says, as the design wrote it. */
export const SAMPLE_DISCORD_QUOTE = '@all new finance tool just released and ya’ll have an exclusive discount';
/** A Discord address, so the message wears Discord's mark (`isDiscord`); the sample's link is never followed. */
const SAMPLE_DISCORD = 'https://discord.gg/';

/** Whose each sample post is in Live Posts' ids, where a Founder's own affiliate can take its place (`postOwner`). */
const SAMPLE_OWNER_ID: Partial<Record<HomePostId, string>> = { article: 'blogpost' };

/**
 * The sample's posts as the dashboard draws a real one, by Active posts' ids. In a Founder's preview the ones that
 * are one person's are their own affiliates' by name (`postOwner`); the artwork stays the sample's. The Discord
 * message is its words alone, with no picture under them (2026-12-02, the owner: "why is there a pic in the discord
 * message thing that shouldn't happen", of the Founder's product picture shown there for an hour that day).
 */
export function samplePosts(own: readonly OwnCreator[]): Readonly<Record<HomePostId, RealPost>> {
  const handle = (id: HomePostId, sample: string) => postOwner(own, SAMPLE_OWNER_ID[id] ?? id)?.handle ?? sample;
  const base = { place: null, url: '', mark: null, video: false } as const;
  const written = (id: 'course' | 'article') => ({
    title: SAMPLE_WRITTEN[id].title,
    site: SAMPLE_WRITTEN[id].from,
    publishedAt: SAMPLE_WRITTEN_AT,
    minutes: 0,
    // Nowhere to read it from: opened, it is its card.
    from: '',
  });
  return {
    wallet: { ...base, id: 'wallet', handle: handle('wallet', '@Alans'), still: `${ART}/demo-post-wallet.webp`, where: 'TikTok', kind: 'Tiktok', video: true, mark: 'tiktok', channel: 'social' },
    consulting: { ...base, id: 'consulting', handle: handle('consulting', '@Markovitch'), still: `${ART}/demo-post-consulting.webp`, where: 'TikTok', kind: 'Tiktok', video: true, mark: 'tiktok', channel: 'social' },
    discord: { ...base, id: 'discord', handle: handle('discord', '@Theanine'), still: null, where: 'Discord', kind: 'Message', channel: 'communities', url: SAMPLE_DISCORD, photo: `${ART}/demo-avatar.webp`, caption: SAMPLE_DISCORD_QUOTE },
    club: { ...base, id: 'club', handle: SAMPLE_CLUB_ABOUT.by, still: `${ART}/demo-post-club.webp`, where: 'Student Club', kind: 'Post', channel: 'promoters', caption: 'The NYU Finance Club’s 1st meeting', description: SAMPLE_CLUB_ABOUT.description },
    blog: { ...base, id: 'blog', handle: handle('blog', '@Chen'), still: `${ART}/demo-post-youtube.webp`, where: 'YouTube', kind: 'Video', video: true, mark: 'youtube', channel: 'social' },
    course: { ...base, id: 'course', handle: SAMPLE_WRITTEN.course.from ?? 'NYIM Training', still: SAMPLE_WRITTEN.course.picture, where: 'Course', kind: 'Course', channel: 'courses', article: written('course') },
    thread: { ...base, id: 'thread', handle: handle('thread', '@Ksenia'), still: null, where: 'X', kind: 'Thread', channel: 'social', xPost: SAMPLE_X_THREAD },
    article: { ...base, id: 'article', handle: handle('article', '@Ksenia'), still: SAMPLE_WRITTEN.article.picture, where: 'Blogpost', kind: 'Article', mark: 'blog', channel: 'blogs', article: written('article') },
    podcast: {
      ...base,
      id: 'podcast',
      // The show is whose it is; its host is who its CD names (`by`).
      handle: 'The Blogpost',
      still: SAMPLE_EPISODE.art,
      where: 'Podcast',
      kind: 'Episode',
      mark: 'podcast',
      channel: 'podcasts',
      episode: { title: SAMPLE_EPISODE.title, show: SAMPLE_EPISODE.by, seconds: SAMPLE_EPISODE.seconds, audio: null, art: SAMPLE_EPISODE.art, releasedAt: null, ...(SAMPLE_EPISODE.light !== undefined && SAMPLE_EPISODE.tint ? { light: SAMPLE_EPISODE.light, tint: SAMPLE_EPISODE.tint } : {}) },
    },
  };
}

/** The sample's figures for a place by sales; past the last place the design gives, a little less each time. */
function placeAt(place: number): LeaderboardCreator {
  const drawn = bySold[place];
  if (drawn) return drawn;
  const last = bySold[bySold.length - 1]!;
  const less = 0.8 ** (place - bySold.length + 1);
  return { ...last, id: `place-${place + 1}`, sold: Math.max(1, Math.round(last.sold * less)), views: Math.round(last.views * less), clicks: Math.max(1, Math.round(last.clicks * less)), recent: 0 };
}

/** The places a homepage lists: the sample's eight, or, where only a Founder's own are shown, one for each of them. */
const placesFor = (own: readonly OwnCreator[], only: boolean): readonly LeaderboardCreator[] => (only && own.length > 0 ? own.map((_, place) => placeAt(place)) : bySold);

/**
 * The creators best seller first, with a Founder's own affiliates in the top places and the sample's in the
 * rest ("theirs first, then samples", the user's choice of the two, for their demo). The place keeps its id, its
 * numbers and so its rank; who is in it changes, and the sample's crop goes with the sample's artwork.
 *
 * With `only`, a real campaign's own homepage: the Founder's own and nobody else, however few or many they are.
 */
export function leaderboardWith(own: readonly OwnCreator[], day?: SimDay, only = false): readonly LeaderboardCreator[] {
  if (own.length === 0 && day === undefined) return bySold;
  return placesFor(own, only).map((creator, place) => {
    const theirs = own[place];
    const at = creatorAt(creator, day);
    if (!theirs) return at;
    const { id, sold, ctr, views, clicks, recent } = at;
    return { id, handle: theirs.handle, role: theirs.role, image: theirs.image, sold, ctr, views, clicks, recent, own: true };
  });
}

/** A creator's row on a sim's day: what they had sold and been seen by then, and what the day itself brought. Their place does not move. */
function creatorAt(creator: LeaderboardCreator, day: SimDay): LeaderboardCreator {
  if (day === undefined) return creator;
  return {
    ...creator,
    sold: Math.round(creator.sold * grown(day)),
    views: Math.round(creator.views * grown(day, 'views')),
    clicks: Math.round(creator.clicks * grown(day, 'clicks')),
    recent: Math.round(creator.recent * rangeShare(day, 'today')),
  };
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
  /** Where they post; null for one of a Founder's own who posts somewhere the design draws no mark for. */
  platform: CreatorPlatform | null;
  /** What to call where they post, when it is not one of the four the design names (a Founder's own). */
  where?: string;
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
  audit: { name: 'The Blogpost', platform: 'podcast', cut: 30, daysPromoting: 4, earned: 860, postsLive: 1, pronoun: 'they’re', bonus: 3 },
  bubble: { name: 'Bubble Budget', platform: 'tiktok', cut: 30, daysPromoting: 3, earned: 550, postsLive: 1, pronoun: 'they’re', bonus: 3 },
  nate: { name: 'Nate', platform: 'blog', cut: 30, daysPromoting: 2, earned: 315, postsLive: 1, pronoun: 'they’re', bonus: 3 },
};

/**
 * Creator Management's details with a Founder's own affiliates in the top places (`leaderboardWith`): the
 * place's figures under their handle, which is all Proovd has to call them by, and where they post.
 */
export function creatorDetailsWith(own: readonly OwnCreator[], day?: SimDay, only = false): Record<string, CreatorDetail> {
  if (own.length === 0 && day === undefined) return CREATOR_DETAILS;
  return Object.fromEntries(placesFor(own, only).map((creator, place) => {
    const sample = detailAt(placeDetail(creator, place), day);
    const theirs = own[place];
    if (!theirs) return [creator.id, sample];
    return [creator.id, {
      ...sample,
      name: theirs.handle,
      pronoun: 'they’re',
      platform: theirs.mark,
      where: theirs.where,
      // What is known of them for real is said as it is: their own cut, and the posts of theirs that are up.
      ...(theirs.cut !== undefined ? { cut: theirs.cut } : {}),
      ...(theirs.posts !== undefined ? { postsLive: theirs.posts } : {}),
    }];
  }));
}

/** Creator Management's figures for a place: the design's, or past its last place the last one's, a little less each time. */
function placeDetail(creator: LeaderboardCreator, place: number): CreatorDetail {
  const drawn = CREATOR_DETAILS[creator.id];
  if (drawn) return drawn;
  const last = CREATOR_DETAILS[bySold[bySold.length - 1]!.id]!;
  return { ...last, earned: Math.round(last.earned * 0.8 ** (place - bySold.length + 1)), postsLive: 1 };
}

/** Creator Management's figures on a sim's day: nobody has promoted for longer than the campaign has run, or earned what has not been sold yet. */
function detailAt(detail: CreatorDetail, day: SimDay): CreatorDetail {
  if (day === undefined) return detail;
  const at = dayOf(day);
  return {
    ...detail,
    daysPromoting: Math.min(detail.daysPromoting, at),
    earned: Math.round(detail.earned * grown(day)),
    postsLive: Math.max(1, Math.min(detail.postsLive, Math.round((detail.postsLive * at) / CAMPAIGN_DAYS))),
  };
}

/**
 * The sample's posts that are one person's, in the order a Founder's own affiliates take them (the first two
 * are the first two of Reach's list). The others are a club's, a school's or a show's, whose own artwork names
 * them, so they stay the sample's. Live Posts calls Ksenia's by another id.
 */
const PERSON_POSTS: readonly string[] = ['wallet', 'consulting', 'discord', 'thread', 'youtube'];
const SAME_PERSON: Record<string, string> = { blogpost: 'thread', blog: 'youtube' };

/** Whose a sample post is in a Founder's preview: one of their own, or nobody's (it keeps the sample's name). */
export function postOwner(own: readonly OwnCreator[], post: string): OwnCreator | undefined {
  const place = PERSON_POSTS.indexOf(SAME_PERSON[post] ?? post);
  return place < 0 ? undefined : own[place];
}

/** What Reach's chart calls a post that is one of the Founder's own affiliates', in the sample's own words for it. */
const POST_KIND: Partial<Record<HomePostId, string>> = { wallet: 'Tiktok', consulting: 'Tiktok', discord: 'Discord Message', thread: 'Thread', blog: 'Video' };
export function postName(own: readonly OwnCreator[], post: HomePostId): string {
  const who = postOwner(own, post);
  const kind = POST_KIND[post];
  return who && kind ? `${who.handle}’s ${kind}` : HOME_POSTS[post].name;
}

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
  over: { title: 'You’re Overperforming!', note: 'With 1 day Left you’ve hit your target', raised: 120, dailyIncome: 250 },
  'on-track': { title: 'You’re on Track!', note: 'With 3 days Left you’re likely to hit your target', raised: 85, dailyIncome: 158 },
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
  /**
   * Where "Go to task" leads: a page of the app (a Creator's, their campaign's own page or Resources), or with
   * `external`, a site of the founder's in a tab of its own.
   */
  path?: (campaignId: string) => string;
  external?: boolean;
  /**
   * A Founder's: the screen of Manage Shop the task is about, or the page itself in its editor (2026-11-29, the
   * owner: "it goes to the invite which is insane"). They used to open the setup flow's pages, which are the
   * invitation's, not a running campaign's; Manage Shop is where a running campaign changes.
   */
  shop?: ShopTarget;
}
/** The three the design shows first. */
export const MONEY_TASKS: readonly MoneyTask[] = [
  { id: 'reward', label: 'Strengthen your main reward', shop: 'pricing' },
  { id: 'hero', label: 'Improve your Hero Visual', shop: 'edit' },
  { id: 'update', label: 'Share an update with your current backers', shop: 'update' },
];
/** The ones More Tasks brings in, each at the screen of Manage Shop it is about. */
export const MORE_MONEY_TASKS: readonly MoneyTask[] = [
  { id: 'faqs', label: 'Answer your backers’ top questions in your FAQs', shop: 'faqs' },
  { id: 'story', label: 'Tighten the story on your campaign page', shop: 'edit' },
  { id: 'community', label: 'Invite your community to back you', shop: 'community' },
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

/**
 * When one of the line's points falls: the week's are six hours apart, the three days' two, today's three quarters
 * of an hour. On a sim's day the range ends on that day, and covers fewer days while there have been fewer.
 */
export function raisedPointTime(range: Range, index: number, day?: SimDay): string {
  if (range === 'today') return clock(6 * 60 + index * 45);
  if (day === undefined) {
    const hours = index * (range === 'week' ? 6 : 2);
    return `sep ${(range === 'week' ? 6 : 10) + Math.floor(hours / 24)}, ${clock((hours % 24) * 60)}`;
  }
  const days = daysBack(dayOf(day), SPAN[range]);
  // The line runs from the start of its first day to the start of its last: a day's worth when it has only the one.
  const hours = index * Math.max(1, days.length - 1);
  return `day ${Math.min(days[days.length - 1]!, days[0]! + Math.floor(hours / 24))}, ${clock((hours % 24) * 60)}`;
}

/** The chart's y step for a total, as the design picks them: a round number about a sixth of it. */
function raisedStep(total: number): number {
  const sixth = total / 6;
  if (sixth <= 1) return 1;
  const size = 10 ** Math.floor(Math.log10(sixth));
  return [1, 2, 5, 10].map(times => times * size).reduce((best, step) => (Math.abs(step - sixth) < Math.abs(best - sixth) ? step : best));
}

/** Money raised over time on a sim's day: the same three lines, each ending on what its range had raised by then. */
export function moneyRaisedAt(day: SimDay): Record<Range, RaisedSeries> {
  if (day === undefined) return MONEY_RAISED;
  const shapes: Record<Range, readonly number[]> = { week: WEEK_SHAPE, today: TODAY_SHAPE, '3day': THREE_DAY_SHAPE };
  const at = (range: Range): RaisedSeries => {
    const total = Math.round(MONEY_RAISED[range].total * rangeShare(day, range));
    return {
      total,
      step: raisedStep(total),
      values: toDollars(shapes[range], total),
      labels: range === 'today' ? TODAY_LABELS : daysBack(dayOf(day), SPAN[range]).map(on => `day ${on}`),
    };
  };
  return { week: at('week'), today: at('today'), '3day': at('3day') };
}

/** Money Raised's first screen on a sim's day: what has come in so far, split as it always is, and the day itself. */
export function moneyMadeAt(day: SimDay): typeof MONEY_MADE {
  if (day === undefined) return MONEY_MADE;
  return { ...MONEY_MADE, raised: Math.round(MONEY_MADE.raised * grown(day)), yourCut: Math.round(MONEY_MADE.yourCut * grown(day)), day: dayOf(day) };
}

/**
 * Progress on a sim's day: the share of the goal raised so far, the average a day over the days there have been,
 * and how many days are left, in the design's own words for each state.
 */
export function moneyProgressAt(day: SimDay): Record<ProgressState, MoneyProgress> {
  if (day === undefined) return MONEY_PROGRESS;
  const on = dayOf(day);
  const left = CAMPAIGN_DAYS - on;
  const when = left === 0 ? 'On the last day' : `With ${left} day${left === 1 ? '' : 's'} Left`;
  const at = (state: ProgressState): MoneyProgress => ({
    ...MONEY_PROGRESS[state],
    raised: Math.round(MONEY_PROGRESS[state].raised * grown(day)),
    dailyIncome: Math.round((MONEY_PROGRESS[state].dailyIncome * grown(day) * CAMPAIGN_DAYS) / on),
  });
  return {
    over: { ...at('over'), note: `${when} you’ve hit your target` },
    'on-track': { ...at('on-track'), note: `${when} you’re likely to hit your target` },
    under: at('under'),
  };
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
