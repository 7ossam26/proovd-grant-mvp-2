/**
 * The founder pitches a Creator reviews after the match, one at a time: a
 * click-through of the pitch, then the whole application to scroll, with the
 * decision pinned beside it.
 *
 * The sample Creator reviews three. A real Creator reviews every Founder
 * Proovd set them for (2026-11-16), read from their account
 * (`GET /api/creator/matches`), and each answer is saved there: the
 * partnership is on once the Founder accepts too.
 */

import { answerMatch, editMatchPost, handInMatchPost, removeMatchPost, type AccountPitch, type AccountPlan, type AccountPost, type CreatorRequest, type PageVideo, type PitchMedia } from '../creator/api.js';
import { billingFromSaved } from '../founder-flow/billing.js';
import type { PreviewPlan } from '../founder-flow/PlansPreview.js';
import { creatorDetailsWith, leaderboardWith, moneyProgressAt } from '../founder/founder-home-data.js';
import { tourNote } from '../tour/tour.js';
import { RESERVATION_FEE_CREATOR_CENTS, type ThumbnailCrop } from '@proovd/shared';
import type { Invite } from './invite.js';

/** Every affiliate makes the same share of each sale through their link. */
export const CREATOR_SHARE = 35;

/**
 * And the same dollars on each reservation through their link: their $2 of the buyer's $3 fee (2026-12-04, the
 * owner: "$1 to proovd for processing and $2 to the affiliate that brought in the user").
 */
export const CREATOR_RESERVATION_BONUS = Number(RESERVATION_FEE_CREATOR_CENTS) / 100;

export type Effort = 'Easy' | 'Medium' | 'Hard';
export const EFFORT_FILL: Record<Effort, number> = { Easy: 0.19, Medium: 0.5, Hard: 0.82 };

export interface Pitch {
  id: string;
  product: string;
  founder: string | null;
  founderPhoto: string | null;
  tagline: string | null;
  problem: string | null;
  solution: string | null;
  story: string | null;
  competition: string | null;
  /** Percent of each sale through the Creator's link. */
  commission: number | null;
  /**
   * The extra percent the Founder gifted them on their own sales (2026-11-29, the owner: it has to show on their
   * Money made), from then until the campaign ends. Absent when there is none.
   */
  bonus?: number;
  /** What they asked the Founder from this campaign's page, newest first, with each answer (2026-11-29). */
  requests?: readonly CreatorRequest[];
  /**
   * Dollars on every reservation through their link: `CREATOR_RESERVATION_BONUS` on every sample. A real pitch keeps
   * null until the server pays the $2 (nothing charges the buyer's $3 yet), so no real creator is promised it early.
   */
  reservationBonus: number | null;
  effort: Effort | null;
  /** Sample cover art; playable interviews come from the recording in media. */
  interview: string | null;
  media?: PitchMedia;
  shots: string[];
  logo: string | null;
  colors: string[];
  tones: { label: string; color: string }[];
  socials: { instagram?: string; tiktok?: string; x?: string; youtube?: string; discord?: string; website?: string };
  meetingUrl: string | null;
  /**
   * A campaign the Creator is already running: how far in it is, how much of
   * its goal it has raised, the clicks and sales through their link, and
   * where they stand on its creator leaderboard (1 for first), which ranks the
   * campaign's creators by sales; null while it's too early in the campaign to rank them.
   */
  running?: { day: number; days: number; raised: number; clicks: number; sales: number; orders: number; rank: number | null };
  /** Where a real match stands. Only an account's pitches carry it; the sample's never do. */
  match?: PitchMatch;
  /**
   * The campaign's goal (2026-11-29, the owner: "the affiliate should also know the goal in the pitch"): how many
   * backers it needs, in how many days. Absent while the founder has set none.
   * `creators`: how many other creators are going for it with them (2026-11-30).
   */
  target?: { backers: number; days: number; creators?: number };
  /**
   * The campaign's plans (2026-12-01, the owner: "add the pricing as well live preview style and include it in the
   * recap"), in the shape the Founder's own live preview draws them (`founder-flow/PlansPreview.tsx`). Absent while
   * the Founder has none.
   */
  plans?: PreviewPlan[];
}

/** Whole cents as the live preview takes a price: `4900` → `49`, `1950` → `19.50`. */
const dollarsOf = (cents: string | null | undefined): string | undefined => {
  if (cents === null || cents === undefined || cents === '') return undefined;
  const value = Number(cents);
  if (!Number.isFinite(value)) return undefined;
  return value % 100 === 0 ? String(value / 100) : (value / 100).toFixed(2);
};

/** A campaign's plans as its page has them, in the live preview's shape. */
export function plansFromAccount(plans: readonly AccountPlan[]): PreviewPlan[] {
  return plans.map((plan) => {
    const after = dollarsOf(plan.afterLaunchPriceCents);
    return {
      title: plan.title,
      price: dollarsOf(plan.priceCents) ?? '0',
      ...(after ? { afterLaunchPrice: after } : {}),
      ...(plan.billingPeriod ? { billing: billingFromSaved(plan.billingPeriod) } : {}),
      body: plan.features.join('\n'),
      commitment: plan.description ?? '',
    };
  });
}

/** A real match (2026-11-16): both answers, and the Creator's link once both accepted. */
export type ScriptPitch = Pick<Pitch, 'id' | 'product' | 'founder' | 'tagline' | 'problem' | 'solution' | 'story'>;
export type KitPitch = ScriptPitch & Pick<Pitch, 'shots' | 'media' | 'interview' | 'colors' | 'tones' | 'logo'>;

export interface PitchMatch {
  decision: Decision | null;
  founderDecision: Decision | null;
  state: 'waiting' | 'matched' | 'passed' | 'ended';
  /** It counts clicks only once Proovd switches it on for the launch. */
  link: { url: string; active: boolean } | null;
  /** The posts handed in for it, newest first, each with where Proovd's check stands. */
  posts: AccountPost[];
}

/**
 * A campaign's run as its sim has it, for the affiliate in a place on a day: what the Founder's homepage shows
 * for the creator in that place of its leaderboard on that day (founder-home-data, "The sim"), so the two
 * dashboards agree. Their earnings follow from the sales at their own share.
 */
export function simRunning(sim: { day: number; days: number; place: number }): NonNullable<Pitch['running']> {
  const board = leaderboardWith([], sim.day);
  const place = Math.min(Math.max(0, sim.place), board.length - 1);
  const row = board[place]!;
  const detail = creatorDetailsWith([], sim.day)[row.id]!;
  return {
    day: sim.day,
    days: sim.days,
    raised: moneyProgressAt(sim.day)['on-track'].raised,
    clicks: row.clicks,
    // What was sold through their link, read back from what the Founder's page says it earned them.
    sales: Math.round((detail.earned / detail.cut) * 10_000) / 100,
    orders: row.sold,
    rank: place + 1,
  };
}

/** The pale fills the brand tone chips wear, in turn. */
const TONE_FILLS = ['#f6fca0', '#e1f8fb', '#f3e8ff', '#ffe8d6', '#e3fbe9', '#eef1f5'];

/** One of the account's matches as the pitch screens draw it: only what the Founder gave, nothing made up. */
export function pitchFromAccount(row: AccountPitch): Pitch {
  return {
    id: row.id,
    product: row.product,
    founder: row.founder,
    founderPhoto: row.founderPhoto,
    tagline: row.tagline,
    problem: row.problem,
    solution: row.solution,
    story: row.story,
    competition: row.competition,
    commission: row.commission,
    ...(row.bonus ? { bonus: row.bonus } : {}),
    ...(row.requests ? { requests: row.requests } : {}),
    reservationBonus: null,
    effort: null,
    interview: null,
    ...(row.media && { media: row.media }),
    shots: row.shots,
    logo: row.logo,
    colors: row.colors,
    tones: row.tones.map((label, index) => ({ label, color: TONE_FILLS[index % TONE_FILLS.length]! })),
    socials: row.socials,
    meetingUrl: null,
    // A campaign with a sim shows the sim's day and figures in place of its own (the user, 2026-11-19: both the
    // Founder's and the affiliate's dashboards follow the sim).
    ...(row.sim ? { running: simRunning(row.sim) } : row.running ? { running: row.running } : {}),
    match: { decision: row.decision, founderDecision: row.founderDecision, state: row.state, link: row.link, posts: row.posts ?? [] },
    ...(row.target ? { target: row.target } : {}),
    ...(row.plans?.length ? { plans: plansFromAccount(row.plans) } : {}),
  };
}

/** Who the goal is across, as the pitch says it: "The goal across you and 4 creators"; with no one else on it yet, just "The goal". */
export const goalAcross = (target: NonNullable<Pitch['target']>): string =>
  target.creators ? `The target across you and ${target.creators} ${target.creators === 1 ? 'creator' : 'creators'}` : 'The target';

/** The goal as the pitch says it: "150 backers in 14 days". */
export const goalWords = (target: NonNullable<Pitch['target']>): string =>
  `${target.backers.toLocaleString('en-US')} ${target.backers === 1 ? 'backer' : 'backers'} in ${target.days} ${target.days === 1 ? 'day' : 'days'}`;

/** Stand-in faces until founders have their own: the affiliates from the founder dash, by the names it gives them. */
const DASH = '/assets/founder-home';

const clipzy: Pitch = {
  id: 'clipzy',
  product: 'Clipzy',
  founder: 'Frozair',
  founderPhoto: null,
  tagline: 'Make captioned social media videos, right from your phone.',
  problem: 'Turning Twitch clips into captioned vertical videos takes time and editing skills that many streamers don’t have.',
  solution: 'Clipzy turns Twitch clips into captioned vertical videos, making them easier to share on social media. Streamers can spend less time editing and more time creating.',
  story: 'I’m building Clipzy to help streamers turn their Twitch clips into captioned vertical videos. The idea is simple: make it easier to share great moments beyond the stream. I want creators to spend less time editing and more time doing what they love.',
  competition: 'Streamers can use clipping tools or general video editors to turn their Twitch clips into social content. Clipzy focuses on a simple workflow for creating captioned vertical videos with less manual editing.',
  commission: CREATOR_SHARE,
  target: { backers: 150, days: 14, creators: 4 },
  reservationBonus: CREATOR_RESERVATION_BONUS,
  effort: 'Easy',
  interview: null,
  media: {
    visuals: [],
    // No recording (2026-12-03, the owner removed the sample one): the interview is what the founder said, in words.
    audio: null,
    transcript: "Why build this for streamers? After a stream, you can spend the rest of the evening trimming a clip and lining up captions. I wanted to be able to pick a moment on my phone, see it as a vertical video, and share it while people still remember the stream.",
  },
  shots: [],
  // A logo is something the Founder uploads (2026-11-30): the sample shows what a pitch without one shows.
  logo: null,
  colors: ['#9146ff', '#3ccdb4', '#1c1b22', '#fafafa'],
  tones: [{ label: 'Luxurious', color: '#f6fca0' }, { label: 'Youthful', color: '#e1f8fb' }],
  socials: { website: 'https://clipzy.app', instagram: 'https://instagram.com/clipzy', x: 'https://x.com/clipzy', tiktok: 'https://tiktok.com/@clipzy', discord: 'https://discord.gg/clipzy' },
  meetingUrl: null,
  // Already live: once the Creator accepts, Management shows where they come in among its creators.
  running: { day: 9, days: 30, raised: 40, clicks: 410, sales: 776.88, orders: 16, rank: 5 },
  // What backers pay, as a Founder's rewards step would have it (2026-12-01).
  plans: [
    { title: 'Starter', price: '5', afterLaunchPrice: '8', billing: 'month', body: '20 clips a month\nAuto captions\nVertical export', commitment: 'For streamers trying it out.' },
    { title: 'Pro', price: '12', afterLaunchPrice: '19', billing: 'both', body: 'Unlimited clips\nYour own caption styles\nScheduled posting', commitment: 'For streamers who post every day.' },
    { title: 'Team', price: '29', afterLaunchPrice: '45', billing: 'month', body: 'Three editors\nA shared clip library\nYour brand kit on every clip', commitment: 'For channels with an editor.' },
  ],
};

/** Clipzy's own words with another product's name in them. */
const renamed = (text: string | null, product: string) => (text ? text.split('Clipzy').join(product) : null);

/*
 * Stand-ins built from Clipzy's assets until real pitches like them exist: one
 * with everything a founder can give, one with only product visuals, and one
 * with only the problem, the solution and colours, to show how each looks.
 */
const reelup: Pitch = {
  ...clipzy,
  id: 'reelup',
  product: 'Reelup',
  founder: 'Angela',
  founderPhoto: `${DASH}/creator-angela.webp`,
  tagline: renamed(clipzy.tagline, 'Reelup'),
  solution: renamed(clipzy.solution, 'Reelup'),
  story: renamed(clipzy.story, 'Reelup'),
  competition: renamed(clipzy.competition, 'Reelup'),
  socials: { instagram: 'https://instagram.com/reelup', tiktok: 'https://tiktok.com/@reelup', discord: 'https://discord.gg/reelup' },
  running: undefined,
};

const hypecut: Pitch = {
  id: 'hypecut',
  product: 'Hypecut',
  founder: 'Marc',
  founderPhoto: `${DASH}/creator-locs.webp`,
  // Its one line, which every campaign has; otherwise only product shots (none since Clipzy's sample shots went, 2026-11-30).
  tagline: 'Turn your stream’s best moments into Shorts, Reels and TikToks.',
  problem: null,
  solution: null,
  story: null,
  competition: null,
  commission: CREATOR_SHARE,
  target: { backers: 120, days: 14, creators: 2 },
  reservationBonus: CREATOR_RESERVATION_BONUS,
  effort: null,
  interview: null,
  shots: clipzy.shots,
  logo: null,
  colors: [],
  tones: [],
  socials: {},
  meetingUrl: null,
  plans: [
    { title: 'Monthly', price: '9', afterLaunchPrice: '14', billing: 'month', body: 'Unlimited Shorts, Reels and TikToks\nAuto captions', commitment: 'For one channel.' },
    { title: 'Yearly', price: '79', afterLaunchPrice: '129', billing: 'year', body: 'Everything in Monthly\nTwo months free', commitment: 'For streamers in it for the year.' },
  ],
};

const loopcap: Pitch = {
  ...hypecut,
  tagline: null,
  id: 'loopcap',
  product: 'Loopcap',
  founder: 'Charles',
  founderPhoto: `${DASH}/creator-marc.webp`,
  problem: clipzy.problem,
  solution: renamed(clipzy.solution, 'Loopcap'),
  shots: [],
  colors: clipzy.colors,
};

export const SAMPLE_PITCHES: readonly Pitch[] = [
  clipzy,
  {
    id: 'nuit',
    product: 'Nuit',
    founder: 'Salma',
    founderPhoto: `${DASH}/creator-hoops.webp`,
    tagline: 'Long-lasting women’s perfumes, made in Cairo, at an everyday price.',
    problem: 'There aren’t any Egyptian brands that do low costing perfumes that smell good, specifically in the womens lines',
    solution: 'Nuit blends its perfumes in Cairo in small batches, so a bottle that lasts all day costs what people can spend every month.',
    story: null,
    competition: null,
    commission: CREATOR_SHARE,
    target: { backers: 200, days: 14, creators: 6 },
    reservationBonus: CREATOR_RESERVATION_BONUS,
    effort: 'Medium',
    interview: null,
    shots: [],
    logo: null,
    colors: ['#2b1a3d', '#e9c8a8', '#fafafa'],
    tones: [{ label: 'Elegant', color: '#f3e8ff' }, { label: 'Warm', color: '#ffe8d6' }],
    socials: { instagram: 'https://instagram.com/nuit' },
    meetingUrl: null,
  },
  {
    id: 'budgetly',
    product: 'Budgetly',
    founder: 'Omar',
    founderPhoto: `${DASH}/creator-glasses.webp`,
    tagline: 'Turn a student loan and a part-time paycheck into weekly spending money.',
    problem: 'Students run out of money mid-month because budgeting apps aren’t built around a loan payment and a part-time job.',
    solution: 'Budgetly splits each loan payment and paycheck into a weekly allowance, and warns you before a purchase puts the month at risk.',
    story: 'I ran out of money every March at university. Budgetly is the app I wanted then: one number each week, and nothing to set up.',
    competition: null,
    commission: CREATOR_SHARE,
    target: { backers: 250, days: 14, creators: 3 },
    reservationBonus: CREATOR_RESERVATION_BONUS,
    effort: 'Easy',
    interview: null,
    shots: [],
    logo: null,
    colors: ['#0f5132', '#41ed98', '#fafafa'],
    tones: [{ label: 'Friendly', color: '#e3fbe9' }, { label: 'Practical', color: '#eef1f5' }],
    socials: { tiktok: 'https://tiktok.com/@budgetly' },
    meetingUrl: null,
  },
  reelup,
  hypecut,
  loopcap,
];

/**
 * What the startup does, in a line, for its card: the founder's one-liner,
 * else the first sentence of how it solves the problem, cut at its first
 * comma when it runs long.
 */
export function aboutFor(pitch: Pick<Pitch, 'tagline' | 'solution'>): string | null {
  if (pitch.tagline) return pitch.tagline;
  if (!pitch.solution) return null;
  const sentence = pitch.solution.match(/^.+?[.!?](?=\s|$)/)?.[0] ?? pitch.solution;
  const clause = sentence.split(',')[0]!.trim();
  return sentence.length > 90 && clause.length < sentence.length ? `${clause}.` : sentence;
}

/**
 * Mock data: two campaigns the sample Creator accepted before this visit and is
 * running now, so Management, Money made, Resources and Payouts have something
 * to show without walking the pitches first. A real invitation has none.
 */
export const SAMPLE_RUNNING: readonly Pitch[] = [
  {
    id: 'stackd',
    product: 'Stackd',
    founder: 'Leila',
    founderPhoto: `${DASH}/creator-bubblebudget.webp`,
    tagline: 'Invest your spare change, straight from your student account.',
    problem: 'Students think investing needs money they don’t have, so they never start.',
    solution: 'Stackd rounds up every card payment and invests the change in a starter portfolio, from a dollar a week.',
    story: 'I started investing with $3 a week in my second year. Stackd is that habit, made automatic.',
    competition: null,
    commission: CREATOR_SHARE,
    target: { backers: 180, days: 14, creators: 5 },
    reservationBonus: CREATOR_RESERVATION_BONUS,
    effort: 'Easy',
    interview: null,
    shots: [],
    logo: null,
    colors: ['#1b1b3a', '#7c5cff', '#fafafa'],
    tones: [{ label: 'Smart', color: '#efe9ff' }, { label: 'Calm', color: '#e6f4ff' }],
    socials: { instagram: 'https://instagram.com/stackd' },
    meetingUrl: null,
    running: { day: 13, days: 30, raised: 85, clicks: 1_240, sales: 2_912.66, orders: 58, rank: 1 },
  },
  {
    id: 'notely',
    product: 'Notely',
    founder: 'David',
    founderPhoto: '/assets/creator-matches/david-portrait.webp',
    tagline: 'Turn a lecture recording into revision notes in a minute.',
    problem: 'Revising from a two-hour lecture recording takes longer than the lecture did.',
    solution: 'Notely listens to the recording and writes the notes, with the bits the lecturer stressed marked for revision.',
    story: null,
    competition: null,
    commission: CREATOR_SHARE,
    target: { backers: 100, days: 14, creators: 3 },
    reservationBonus: CREATOR_RESERVATION_BONUS,
    effort: 'Medium',
    interview: null,
    shots: [],
    logo: null,
    colors: ['#0f3d2e', '#f5c542', '#fafafa'],
    tones: [{ label: 'Helpful', color: '#fff6d6' }, { label: 'Clever', color: '#e3fbe9' }],
    socials: { tiktok: 'https://tiktok.com/@notely' },
    meetingUrl: null,
    running: { day: 6, days: 30, raised: 15, clicks: 615, sales: 1_749.71, orders: 27, rank: 2 },
  },
];

/** The sample's two campaigns already running. A real account's running campaigns are among its own pitches. */
export const runningFor = (invite: Invite): readonly Pitch[] => (invite.sample ? SAMPLE_RUNNING : []);

/** What a running campaign has earned the Creator so far. */
/** What their sales through their link have earned them: their percent and any bonus the Founder gifted, on those sales. */
export const cutOf = (pitch: Pitch): number => (pitch.commission ?? 0) + (pitch.bonus ?? 0);
export const earnedFrom = (pitch: Pitch): number => (pitch.running ? Math.round(pitch.running.sales * cutOf(pitch)) / 100 : 0);

/**
 * The pitches behind an invite: the sample's, or the account's. A partnership
 * the Creator ended, and a pitch whose Founder passed, are no longer theirs to
 * answer. Before the account exists there are none: the pitches come after it.
 */
export function pitchesFor(invite: Invite): readonly Pitch[] {
  if (invite.sample) return SAMPLE_PITCHES;
  if (!invite.account) return [];
  return invite.account.pitches.filter(pitch => pitch.match?.state !== 'ended' && pitch.match?.founderDecision !== 'pass');
}

/** Where an account's match stands now: the latest answer, even on a pitch object read before it. */
export function matchOf(invite: Invite, pitch: Pitch): PitchMatch | null {
  return invite.account?.pitches.find(item => item.id === pitch.id)?.match ?? pitch.match ?? null;
}

/** Records what changed on one of the account's matches, so the next screen reads it. */
export function updateMatch(invite: Invite, id: string, patch: Partial<PitchMatch>): void {
  const list = invite.account?.pitches;
  const at = list?.findIndex(item => item.id === id) ?? -1;
  if (!list || at < 0 || !list[at]!.match) return;
  list[at] = { ...list[at]!, match: { ...list[at]!.match!, ...patch } };
}

/** Beside a campaign's name: live, still waiting on its Founder, or starting soon. */
export function statusWord(invite: Invite, pitch: Pitch): string {
  if (pitch.running) return 'Live';
  const match = invite.account ? matchOf(invite, pitch) : null;
  if (match && match.founderDecision !== 'accept') return `Waiting for ${pitch.founder ?? 'the founder'}`;
  return 'Starting soon';
}

/* ── The steps of a pitch's click-through ─────────────────────────────────── */

export type PitchStage = 'intro' | 'problem' | 'solution' | 'cake' | 'headstart' | 'story' | 'ready' | 'pricing' | 'headsup';

export function hasFounderKit(pitch: KitPitch) {
  return Boolean(pitch.media?.visuals.length || pitch.shots.length || pitch.media?.audio || pitch.media?.transcript || pitch.interview || pitch.logo || pitch.colors.length || pitch.tones.length);
}

/**
 * Only the steps a pitch has something for; the intro, what Proovd made ready (2026-11-30) and the heads-up always.
 *
 * Everything the founder gave is shown, each piece on its own, grouped so it is
 * a few clicks and not one a piece (2026-11-29, the owner): the head start has
 * the logo, the colours, the brand voice and every product shot and video; the
 * story has the founder's story and their interview, with what they said.
 */
export function stagesOf(pitch: Pitch): PitchStage[] {
  const brand = Boolean(pitch.media?.visuals.length || pitch.shots.length || pitch.logo || pitch.colors.length || pitch.tones.length);
  const story = Boolean(pitch.story || pitch.media?.audio || pitch.media?.transcript || pitch.interview);
  return [
    'intro',
    ...(pitch.problem ? ['problem' as const] : []),
    ...(pitch.solution ? ['solution' as const] : []),
    ...(pitch.commission != null ? ['cake' as const] : []),
    ...(pitch.effort || brand ? ['headstart' as const] : []),
    ...(story ? ['story' as const] : []),
    'ready',
    // What backers pay, after what Proovd made ready (2026-12-01).
    ...(pitch.plans?.length ? ['pricing' as const] : []),
    'headsup',
  ];
}

/**
 * How full the bar along the bottom is on each step. A pitch with the design's six beats keeps the design's own
 * stops, and Proovd's beat (2026-11-30), which the design didn't have, fills halfway between the two around it.
 */
const DESIGN_STOPS = [0.02, 0.25, 0.425, 0.595, 0.89, 1];
/** The beats the design didn't have: what Proovd made ready (2026-11-30) and the pricing (2026-12-01). */
const ADDED: ReadonlySet<PitchStage> = new Set(['ready', 'pricing']);
export function progressAt(stages: readonly PitchStage[], at: number): number {
  const own = stages.filter(stage => !ADDED.has(stage));
  if (own.length === DESIGN_STOPS.length) {
    const before = stages.slice(0, at + 1).filter(stage => !ADDED.has(stage)).length - 1;
    if (!ADDED.has(stages[at]!)) return DESIGN_STOPS[before] ?? 1;
    // Added beats share the stretch between the design's stops around them, evenly.
    let first = at;
    while (first > 0 && ADDED.has(stages[first - 1]!)) first -= 1;
    let last = at;
    while (last < stages.length - 1 && ADDED.has(stages[last + 1]!)) last += 1;
    const from = DESIGN_STOPS[before] ?? 0;
    const to = DESIGN_STOPS[before + 1] ?? 1;
    return from + ((to - from) * (at - first + 1)) / (last - first + 2);
  }
  return at === 0 ? 0.02 : at / (stages.length - 1);
}

/* ── Decisions ────────────────────────────────────────────────────────────── */

export type Decision = 'accept' | 'pass';

/*
 * An account's answers are saved to it, and the partnership is on once the
 * Founder accepts too. The sample keeps its answers for the visit, and the
 * homepage's practice run keeps its own apart from them, each under its own
 * address. Anything else has no account to answer from, so its answers are
 * held for the page.
 */
const decisionsKey = (invite: Invite) => `proovd:creator-invite:${invite.token}:decisions`;
const held = new Map<string, Decision>();

export async function recordDecision(invite: Invite, pitch: Pitch, decision: Decision): Promise<void> {
  if (invite.account) {
    const { state } = await answerMatch(pitch.id, decision);
    updateMatch(invite, pitch.id, { decision, state });
    return;
  }
  if (!invite.sample) { held.set(pitch.id, decision); return; }
  try {
    const saved = JSON.parse(window.sessionStorage.getItem(decisionsKey(invite)) ?? '{}') as Record<string, Decision>;
    window.sessionStorage.setItem(decisionsKey(invite), JSON.stringify({ ...saved, [pitch.id]: decision }));
  } catch { /* kept for this page only */ }
}

export function decisionFor(invite: Invite, pitch: Pitch): Decision | null {
  if (invite.account) return matchOf(invite, pitch)?.decision ?? null;
  if (!invite.sample) return held.get(pitch.id) ?? null;
  try {
    return (JSON.parse(window.sessionStorage.getItem(decisionsKey(invite)) ?? '{}') as Record<string, Decision>)[pitch.id] ?? null;
  } catch {
    return null;
  }
}

export const takeHeldDecisions = (): Record<string, Decision> => {
  const out = Object.fromEntries(held);
  held.clear();
  return out;
};

/* ── Posts the Creator submits for a campaign ─────────────────────────────── */

export const POST_CHANNEL_NAMES = {
  tiktok: 'TikTok', instagram: 'Instagram', youtube: 'YouTube', x: 'X', newsletter: 'Newsletter or blog',
  podcast: 'Podcast', community: 'Community', course: 'Course', student: 'Student group', niche_marketer: 'Niche marketing', other: 'Other',
} as const;
export type PostPlatform = keyof typeof POST_CHANNEL_NAMES;
export const isPostPlatform = (value: string | null): value is PostPlatform => !!value && Object.hasOwn(POST_CHANNEL_NAMES, value);
const PROFILE_CHANNELS: Record<string, PostPlatform> = {
  newsletter_blog_operator: 'newsletter', podcast_host: 'podcast', community_owner: 'community', course_instructor: 'course', student_affiliate: 'student',
};
export function startingPlatform(value: string | null): PostPlatform {
  return isPostPlatform(value) ? value : value && Object.hasOwn(PROFILE_CHANNELS, value) ? PROFILE_CHANNELS[value]! : 'other';
}
export const POST_PLATFORMS: readonly { id: PostPlatform; label: string }[] = [
  { id: 'tiktok', label: 'TikTok' },
  { id: 'instagram', label: 'Instagram' },
  { id: 'youtube', label: 'YouTube' },
  { id: 'other', label: 'Somewhere else' },
];
export interface SubmittedPost {
  url: string;
  platform: PostPlatform;
  at: string;
  /** An account's post: where Proovd's check of it stands (§17). The sample's have none. */
  status?: string;
  /** An account's post: its id on the server, which it is changed or taken back by. */
  id?: string;
  /** What they wrote about it (2026-11-30): a caption, and where and how it went out. */
  caption?: string | null;
  description?: string | null;
  /**
   * The picture it is shown with, as they chose it as they handed it in (2026-12-01): one of its page's, by address,
   * or one they uploaded; null for none, the placeholder. Absent where they said nothing, and it is read from the page.
   */
  picture?: string | null;
  /** How its picture is framed on a dashboard (2026-12-01); absent or null is its middle, filling the frame. */
  pictureCrop?: ThumbnailCrop | null;
  /** How it is framed in Active posts (2026-12-02); `pictureCrop` is Live Posts'. */
  pictureCropTile?: ThumbnailCrop | null;
  /** A community's post shown by a video from its page (2026-12-02); its poster is its `picture`. */
  video?: PageVideo | null;
  /** An account's post: the change Proovd asked for, while it is asked for (2026-12-02). */
  correction?: string | null;
}

/*
 * A post that is not a link to a public post (2026-11-30, the owner: "a creator who is not a content creator who
 * can just link his content like student clubs or communities"): a file, or one that went out on a channel with no
 * post of its own to link to. Its Creator writes a caption and a description for it, which the Founder sees.
 */
const LINKED_PLATFORMS: readonly PostPlatform[] = ['tiktok', 'instagram', 'youtube', 'x'];
/**
 * Whether its affiliate writes a caption and a description for a post: not for one whose link says what it is, a
 * newsletter (its picture is chosen instead), a community's page (a picture or video from it is chosen, and a picture
 * captioned there, 2026-12-02) or a podcast's episode (its title, show and length are read from Spotify
 * or Apple, 2026-12-02, the owner: "remove the title and caption and grab them automatically from spotify"). A file
 * has nothing else to go by.
 */
export const writesAbout = (platform: PostPlatform, file: boolean): boolean =>
  platform !== 'newsletter' && (file || (!LINKED_PLATFORMS.includes(platform) && platform !== 'podcast' && platform !== 'community'));
export const POST_CAPTION_MAX = 220;
export const POST_DESCRIPTION_MAX = 1500;

/** What a handed-in post is changed by: an account's post by its id, any other by when it was handed in. */
export const postKey = (post: SubmittedPost): string => post.id ?? post.at;
/** Where Proovd's check of it lets its Creator still change it or take it back: not under review, not removed by Proovd. */
export const canChangePost = (post: SubmittedPost): boolean => !post.status || ['submitted', 'passed', 'correction_needed'].includes(post.status);

/** Where a post's link points, read off its address; null when it isn't a web address at all. */
export function platformOfLink(link: string): PostPlatform | null {
  let host: string;
  try {
    const url = new URL(link);
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
    host = url.hostname.replace(/^www\./, '');
  } catch {
    return null;
  }
  if (host === 'x.com' || host === 'twitter.com' || host === 'mobile.twitter.com') return 'x';
  if (host === 'open.spotify.com' || host === 'podcasts.apple.com') return 'podcast';
  if (host === 'tiktok.com' || host.endsWith('.tiktok.com')) return 'tiktok';
  if (host === 'instagram.com' || host.endsWith('.instagram.com')) return 'instagram';
  if (host === 'youtu.be' || host === 'youtube.com' || host.endsWith('.youtube.com')) return 'youtube';
  return 'other';
}

/*
 * Like the decisions, the sample keeps its posts for the visit, and a real
 * Creator's are held in memory until their account exists to record them on.
 * A practice run's live in its tab's storage alone, so a new run starts with none.
 */
const postsKey = (invite: Invite) => `proovd:creator-invite:${invite.token}:posts`;
const heldPosts = new Map<string, SubmittedPost[]>();

export function postsFor(invite: Invite, pitch: Pitch): readonly SubmittedPost[] {
  // An account's are the server's, oldest first like the rest.
  if (invite.account) {
    return [...(matchOf(invite, pitch)?.posts ?? [])].reverse().map(post => ({
      url: post.url,
      platform: isPostPlatform(post.channel) ? post.channel : platformOfLink(post.url) ?? 'other',
      at: post.submittedAt,
      status: post.status,
      id: post.id,
      caption: post.caption ?? null,
      description: post.description ?? null,
      pictureCrop: post.stillCrop ?? null,
      pictureCropTile: post.stillCropTile ?? null,
      correction: post.correction ?? null,
    }));
  }
  if (invite.sample) {
    try {
      const saved = (JSON.parse(window.sessionStorage.getItem(postsKey(invite)) ?? '{}') as Record<string, SubmittedPost[]>)[pitch.id];
      if (saved) return saved;
    } catch { /* read from what this page holds */ }
  }
  return invite.practice ? [] : heldPosts.get(pitch.id) ?? [];
}

export function submitPost(invite: Invite, pitch: Pitch, post: SubmittedPost) {
  const next = [...postsFor(invite, pitch), post];
  // What the practice run's last hint waits on.
  if (invite.practice) tourNote('posted', true);
  else heldPosts.set(pitch.id, next);
  if (!invite.sample) return;
  try {
    const saved = JSON.parse(window.sessionStorage.getItem(postsKey(invite)) ?? '{}') as Record<string, SubmittedPost[]>;
    window.sessionStorage.setItem(postsKey(invite), JSON.stringify({ ...saved, [pitch.id]: next }));
  } catch { /* kept for this page only */ }
}

/** Whether posts can be handed in for this campaign: always on the sample, and on an account once both sides accepted. */
export function canHandInPosts(invite: Invite, pitch: Pitch): boolean {
  return !invite.account || matchOf(invite, pitch)?.state === 'matched';
}

/**
 * Hands in a post: an account's to the server, which Proovd sees and checks
 * (2026-11-16); the sample's kept for the visit. Rejects with the server's
 * words when it was not handed in.
 */
export async function handInPost(invite: Invite, pitch: Pitch, post: SubmittedPost): Promise<void> {
  if (!invite.account) {
    submitPost(invite, pitch, post);
    return;
  }
  const { post: saved } = await handInMatchPost(pitch.id, {
    url: post.url,
    channel: post.platform,
    ...(post.caption ? { caption: post.caption } : {}),
    ...(post.description ? { description: post.description } : {}),
    ...(post.picture !== undefined ? { picture: post.picture } : {}),
    ...(post.pictureCrop ? { pictureCrop: post.pictureCrop } : {}),
    ...(post.pictureCropTile ? { pictureCropTile: post.pictureCropTile } : {}),
    ...(post.video ? { video: post.video } : {}),
  });
  const others = (matchOf(invite, pitch)?.posts ?? []).filter(item => item.id !== saved.id);
  updateMatch(invite, pitch.id, { posts: [saved, ...others] });
}

/** Keeps a change to the posts handed in this visit, as `submitPost` keeps a new one. */
function changeHeldPosts(invite: Invite, pitch: Pitch, change: (posts: SubmittedPost[]) => SubmittedPost[]) {
  const next = change([...postsFor(invite, pitch)]);
  if (!invite.practice) heldPosts.set(pitch.id, next);
  if (!invite.sample) return;
  try {
    const saved = JSON.parse(window.sessionStorage.getItem(postsKey(invite)) ?? '{}') as Record<string, SubmittedPost[]>;
    window.sessionStorage.setItem(postsKey(invite), JSON.stringify({ ...saved, [pitch.id]: next }));
  } catch { /* kept for this page only */ }
}

/**
 * Changes what the Creator wrote about a post they handed in, and where it went up (2026-11-30). An account's is
 * saved to the server, which keeps the post itself as it was handed in; the sample's for the visit. Rejects with
 * the server's words when it was not changed.
 */
export async function editPost(invite: Invite, pitch: Pitch, key: string, patch: { caption: string; description: string; platform: PostPlatform; pictureCrop?: ThumbnailCrop | null; pictureCropTile?: ThumbnailCrop | null }): Promise<void> {
  const framing = { ...(patch.pictureCrop !== undefined ? { pictureCrop: patch.pictureCrop } : {}), ...(patch.pictureCropTile !== undefined ? { pictureCropTile: patch.pictureCropTile } : {}) };
  if (!invite.account) {
    changeHeldPosts(invite, pitch, posts => posts.map(post => (postKey(post) === key ? { ...post, caption: patch.caption || null, description: patch.description || null, platform: patch.platform, ...framing } : post)));
    return;
  }
  const { post: saved } = await editMatchPost(pitch.id, key, { caption: patch.caption, description: patch.description, channel: patch.platform, ...framing });
  updateMatch(invite, pitch.id, { posts: (matchOf(invite, pitch)?.posts ?? []).map(item => (item.id === saved.id ? saved : item)) });
}

/** Takes a post back (2026-11-30): an account's on the server, where it stops counting; the sample's for the visit. */
export async function removePost(invite: Invite, pitch: Pitch, key: string): Promise<void> {
  if (!invite.account) {
    changeHeldPosts(invite, pitch, posts => posts.filter(post => postKey(post) !== key));
    return;
  }
  await removeMatchPost(pitch.id, key);
  updateMatch(invite, pitch.id, { posts: (matchOf(invite, pitch)?.posts ?? []).filter(item => item.id !== key) });
}

export const takeHeldPosts = (): Record<string, SubmittedPost[]> => {
  const out = Object.fromEntries(heldPosts);
  heldPosts.clear();
  return out;
};
