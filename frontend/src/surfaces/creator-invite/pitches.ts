/**
 * The founder pitches a Creator reviews after the match, one at a time: a
 * click-through of the pitch, then the whole application to scroll, with the
 * decision pinned beside it.
 *
 * The sample Creator reviews three. A real invitation is one founder's
 * campaign, and before the account exists it carries only the product and the
 * founder's name, so its pitch shows what there is and leaves out the rest.
 */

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

/** The campaigns a Creator is running already: the sample's two, none for a real invitation yet. */
export const runningFor = (invite: Invite): readonly Pitch[] => (invite.sample ? SAMPLE_RUNNING : []);

/** What a running campaign has earned the Creator so far. */
export const earnedFrom = (pitch: Pitch): number => (pitch.running ? Math.round(pitch.running.sales * (pitch.commission ?? 0)) / 100 : 0);

/** The pitches behind an invite: the sample's three, or the one campaign a real invitation is for. */
export function pitchesFor(invite: Invite): readonly Pitch[] {
  if (invite.sample) return SAMPLE_PITCHES;
  return [{
    id: 'invitation',
    product: invite.campaign.productName ?? 'This campaign',
    founder: invite.campaign.founderName,
    founderPhoto: null,
    tagline: null,
    problem: null,
    solution: null,
    story: null,
    competition: null,
    commission: CREATOR_SHARE,
    reservationBonus: null,
    effort: null,
    interview: null,
    shots: [],
    logo: null,
    colors: [],
    tones: [],
    socials: {},
    meetingUrl: null,
  }];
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
 * The sample keeps its answers for the visit. A real Creator has no account
 * yet, and decisions are recorded against one, so like the password they are
 * held in memory for the walk.
 */
const decisionsKey = 'proovd:creator-invite:reference:decisions';
const held = new Map<string, Decision>();

export function recordDecision(invite: Invite, pitch: Pitch, decision: Decision) {
  if (!invite.sample) { held.set(pitch.id, decision); return; }
  try {
    const saved = JSON.parse(window.sessionStorage.getItem(decisionsKey) ?? '{}') as Record<string, Decision>;
    window.sessionStorage.setItem(decisionsKey, JSON.stringify({ ...saved, [pitch.id]: decision }));
  } catch { /* kept for this page only */ }
}

export function decisionFor(invite: Invite, pitch: Pitch): Decision | null {
  if (!invite.sample) return held.get(pitch.id) ?? null;
  try {
    return (JSON.parse(window.sessionStorage.getItem(decisionsKey) ?? '{}') as Record<string, Decision>)[pitch.id] ?? null;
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
export const POST_PLATFORMS: readonly { id: PostPlatform; label: string }[] = [
  { id: 'tiktok', label: 'TikTok' },
  { id: 'instagram', label: 'Instagram' },
  { id: 'youtube', label: 'YouTube' },
  { id: 'other', label: 'Somewhere else' },
];
export interface SubmittedPost { url: string; platform: PostPlatform; at: string }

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
 */
const postsKey = 'proovd:creator-invite:reference:posts';
const heldPosts = new Map<string, SubmittedPost[]>();

export function postsFor(invite: Invite, pitch: Pitch): readonly SubmittedPost[] {
  if (invite.sample) {
    try {
      const saved = (JSON.parse(window.sessionStorage.getItem(postsKey) ?? '{}') as Record<string, SubmittedPost[]>)[pitch.id];
      if (saved) return saved;
    } catch { /* read from what this page holds */ }
  }
  return heldPosts.get(pitch.id) ?? [];
}

export function submitPost(invite: Invite, pitch: Pitch, post: SubmittedPost) {
  const next = [...postsFor(invite, pitch), post];
  heldPosts.set(pitch.id, next);
  if (!invite.sample) return;
  try {
    const saved = JSON.parse(window.sessionStorage.getItem(postsKey) ?? '{}') as Record<string, SubmittedPost[]>;
    window.sessionStorage.setItem(postsKey, JSON.stringify({ ...saved, [pitch.id]: next }));
  } catch { /* kept for this page only */ }
}

export const takeHeldPosts = (): Record<string, SubmittedPost[]> => {
  const out = Object.fromEntries(heldPosts);
  heldPosts.clear();
  return out;
};
