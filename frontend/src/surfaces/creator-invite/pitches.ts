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
}

const CLIPZY = '/assets/creator-invite/clipzy';

export const SAMPLE_PITCHES: readonly Pitch[] = [
  {
    id: 'clipzy',
    product: 'Clipzy',
    founder: 'Frozair',
    founderPhoto: `${CLIPZY}/founder.webp`,
    tagline: 'Make captioned social media videos, right from your phone.',
    problem: 'Turning Twitch clips into captioned vertical videos takes time and editing skills that many streamers don’t have.',
    solution: 'Clipzy turns Twitch clips into captioned vertical videos, making them easier to share on social media. Streamers can spend less time editing and more time creating.',
    story: 'I’m building Clipzy to help streamers turn their Twitch clips into captioned vertical videos. The idea is simple: make it easier to share great moments beyond the stream. I want creators to spend less time editing and more time doing what they love.',
    competition: 'Streamers can use clipping tools or general video editors to turn their Twitch clips into social content. Clipzy focuses on a simple workflow for creating captioned vertical videos with less manual editing.',
    commission: 35,
    reservationBonus: 2,
    effort: 'Easy',
    interview: `${CLIPZY}/interview.webp`,
    shots: [1, 2, 3, 4].map(n => `${CLIPZY}/shot-${n}.webp`),
    logo: `${CLIPZY}/logo.png`,
    colors: ['#9146ff', '#3ccdb4', '#1c1b22', '#fafafa'],
    tones: [{ label: 'Luxurious', color: '#f6fca0' }, { label: 'Youthful', color: '#e1f8fb' }],
    socials: { instagram: 'https://instagram.com/clipzy', tiktok: 'https://tiktok.com/@clipzy', discord: 'https://discord.gg/clipzy' },
    meetingUrl: null,
  },
  {
    id: 'nuit',
    product: 'Nuit',
    founder: 'Salma',
    founderPhoto: null,
    tagline: 'Long-lasting women’s perfumes, made in Cairo, at an everyday price.',
    problem: 'There aren’t any Egyptian brands that do low costing perfumes that smell good, specifically in the womens lines',
    solution: 'Nuit blends its perfumes in Cairo in small batches, so a bottle that lasts all day costs what people can spend every month.',
    story: null,
    competition: null,
    commission: 30,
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
    founderPhoto: null,
    tagline: 'Turn a student loan and a part-time paycheck into weekly spending money.',
    problem: 'Students run out of money mid-month because budgeting apps aren’t built around a loan payment and a part-time job.',
    solution: 'Budgetly splits each loan payment and paycheck into a weekly allowance, and warns you before a purchase puts the month at risk.',
    story: 'I ran out of money every March at university. Budgetly is the app I wanted then: one number each week, and nothing to set up.',
    competition: null,
    commission: 25,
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
];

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
    commission: null,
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
