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

import { answerMatch, handInMatchPost, type AccountPitch, type AccountPost } from '../creator/api.js';
import { creatorDetailsWith, leaderboardWith, moneyProgressAt } from '../founder/founder-home-data.js';
import { tourNote } from '../tour/tour.js';
import type { Invite } from './invite.js';

/** Every affiliate makes the same share of each sale through their link. */
export const CREATOR_SHARE = 35;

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
  /** Dollars on every reservation, when the campaign pays one. */
  reservationBonus: number | null;
  effort: Effort | null;
  interview: string | null;
  shots: string[];
  logo: string | null;
  colors: string[];
  tones: { label: string; color: string }[];
  socials: { instagram?: string; tiktok?: string; discord?: string };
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
}

/** A real match (2026-11-16): both answers, and the Creator's link once both accepted. */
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
    reservationBonus: null,
    effort: null,
    interview: null,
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
  };
}

const CLIPZY = '/assets/creator-invite/clipzy';
/** Stand-in faces until founders have their own: the affiliates from the founder dash, by the names it gives them. */
const DASH = '/assets/founder-home';

const clipzy: Pitch = {
  id: 'clipzy',
  product: 'Clipzy',
  founder: 'Frozair',
  founderPhoto: `${CLIPZY}/founder.webp`,
  tagline: 'Make captioned social media videos, right from your phone.',
  problem: 'Turning Twitch clips into captioned vertical videos takes time and editing skills that many streamers don’t have.',
  solution: 'Clipzy turns Twitch clips into captioned vertical videos, making them easier to share on social media. Streamers can spend less time editing and more time creating.',
  story: 'I’m building Clipzy to help streamers turn their Twitch clips into captioned vertical videos. The idea is simple: make it easier to share great moments beyond the stream. I want creators to spend less time editing and more time doing what they love.',
  competition: 'Streamers can use clipping tools or general video editors to turn their Twitch clips into social content. Clipzy focuses on a simple workflow for creating captioned vertical videos with less manual editing.',
  commission: CREATOR_SHARE,
  reservationBonus: 2,
  effort: 'Easy',
  interview: `${CLIPZY}/interview.webp`,
  shots: [1, 2, 3, 4].map(n => `${CLIPZY}/shot-${n}.webp`),
  logo: `${CLIPZY}/logo.png`,
  colors: ['#9146ff', '#3ccdb4', '#1c1b22', '#fafafa'],
  tones: [{ label: 'Luxurious', color: '#f6fca0' }, { label: 'Youthful', color: '#e1f8fb' }],
  socials: { instagram: 'https://instagram.com/clipzy', tiktok: 'https://tiktok.com/@clipzy', discord: 'https://discord.gg/clipzy' },
  meetingUrl: null,
  // Already live: once the Creator accepts, Management shows where they come in among its creators.
  running: { day: 9, days: 30, raised: 40, clicks: 410, sales: 776.88, orders: 16, rank: 5 },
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
  founderPhoto: `${DASH}/creator-portrait.webp`,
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
  // Its one line, which every campaign has; otherwise only product shots.
  tagline: 'Turn your stream’s best moments into Shorts, Reels and TikToks.',
  problem: null,
  solution: null,
  story: null,
  competition: null,
  commission: CREATOR_SHARE,
  reservationBonus: null,
  effort: null,
  interview: null,
  shots: clipzy.shots,
  logo: null,
  colors: [],
  tones: [],
  socials: {},
  meetingUrl: null,
};

const loopcap: Pitch = {
  ...hypecut,
  tagline: null,
  id: 'loopcap',
  product: 'Loopcap',
  founder: 'Charles',
  founderPhoto: `${DASH}/creator-night.webp`,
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
    reservationBonus: null,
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
    reservationBonus: 1,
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
export function aboutFor(pitch: Pitch): string | null {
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
    founderPhoto: `${DASH}/creator-bubble.webp`,
    tagline: 'Invest your spare change, straight from your student account.',
    problem: 'Students think investing needs money they don’t have, so they never start.',
    solution: 'Stackd rounds up every card payment and invests the change in a starter portfolio, from a dollar a week.',
    story: 'I started investing with $3 a week in my second year. Stackd is that habit, made automatic.',
    competition: null,
    commission: CREATOR_SHARE,
    reservationBonus: 1,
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
    founderPhoto: '/assets/creator-matches/david-portrait.png',
    tagline: 'Turn a lecture recording into revision notes in a minute.',
    problem: 'Revising from a two-hour lecture recording takes longer than the lecture did.',
    solution: 'Notely listens to the recording and writes the notes, with the bits the lecturer stressed marked for revision.',
    story: null,
    competition: null,
    commission: CREATOR_SHARE,
    reservationBonus: null,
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
export const earnedFrom = (pitch: Pitch): number => (pitch.running ? Math.round(pitch.running.sales * (pitch.commission ?? 0)) / 100 : 0);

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

export type PitchStage = 'intro' | 'problem' | 'solution' | 'cake' | 'headstart' | 'headsup';

/** Only the steps a pitch has something for; the intro and the heads-up always. */
export function stagesOf(pitch: Pitch): PitchStage[] {
  return [
    'intro',
    ...(pitch.problem ? ['problem' as const] : []),
    ...(pitch.solution ? ['solution' as const] : []),
    ...(pitch.commission != null ? ['cake' as const] : []),
    ...(pitch.effort || pitch.interview || pitch.shots.length || pitch.logo ? ['headstart' as const] : []),
    'headsup',
  ];
}

/** How full the bar along the bottom is on each step. A full pitch keeps the design's own stops. */
const DESIGN_STOPS = [0.02, 0.25, 0.425, 0.595, 0.89, 1];
export function progressAt(stages: readonly PitchStage[], at: number): number {
  if (stages.length === DESIGN_STOPS.length) return DESIGN_STOPS[at] ?? 1;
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

export type PostPlatform = 'tiktok' | 'instagram' | 'youtube' | 'other';
const isPostPlatform = (value: string | null): value is PostPlatform => value === 'tiktok' || value === 'instagram' || value === 'youtube' || value === 'other';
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
}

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
  const { post: saved } = await handInMatchPost(pitch.id, { url: post.url, channel: post.platform });
  const others = (matchOf(invite, pitch)?.posts ?? []).filter(item => item.id !== saved.id);
  updateMatch(invite, pitch.id, { posts: [saved, ...others] });
}

export const takeHeldPosts = (): Record<string, SubmittedPost[]> => {
  const out = Object.fromEntries(heldPosts);
  heldPosts.clear();
  return out;
};
