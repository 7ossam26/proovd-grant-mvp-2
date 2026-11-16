import type { Invite } from './invite.js';
import type { Pitch } from './pitches.js';

/**
 * The content calendar on each campaign's page, under the Creator's posts:
 * their posts for it, on their own platform, planned on its days, each with
 * their own title and description if they like, its run and close drawn on
 * them, and a plan Proovd suggests. The posts for every campaign are kept
 * together.
 */

/* ── Days ───────────────────────────────────────────────────────────────── */

/** A day as the calendar keys it, in the Creator's own time: `2026-11-11`. */
export type Day = string;

const pad = (value: number) => String(value).padStart(2, '0');
export const dayOf = (date: Date): Day => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
export const dateOf = (day: Day): Date => {
  const [year, month, date] = day.split('-').map(Number);
  return new Date(year!, month! - 1, date!);
};
export const addDays = (day: Day, count: number): Day => {
  const date = dateOf(day);
  date.setDate(date.getDate() + count);
  return dayOf(date);
};
export const daysBetween = (from: Day, to: Day) => Math.round((dateOf(to).getTime() - dateOf(from).getTime()) / 86_400_000);

/** The whole weeks, Monday to Sunday, that hold `from` to `to`, a day at a time. */
export function weeksCovering(from: Day, to: Day): Day[] {
  const start = addDays(from, -((dateOf(from).getDay() + 6) % 7));
  const end = addDays(to, (7 - dateOf(to).getDay()) % 7);
  return Array.from({ length: daysBetween(start, end) + 1 }, (_, index) => addDays(start, index));
}

/** A campaign's run: its first day and the day it closes, from how far into it the campaign is today. Null for one that hasn't started. */
export function campaignWindow(pitch: Pitch, today: Day): { start: Day; close: Day } | null {
  const run = pitch.running;
  if (!run) return null;
  const start = addDays(today, 1 - run.day);
  return { start, close: addDays(start, run.days - 1) };
}

/* ── Posts ──────────────────────────────────────────────────────────────── */

/** The times a post can be planned for, and how they read. */
export const POST_TIMES = ['09:00', '12:00', '15:00', '18:00', '21:00'] as const;
export const timeLabel = (time: string) => {
  const hour = Number(time.slice(0, 2));
  return `${hour % 12 || 12}${hour < 12 ? 'am' : 'pm'}`;
};

/** A post planned for a campaign: on a day, at a time, on the Creator's platform, with their own title and description if they gave one. */
export interface PlannedPost {
  id: string;
  campaign: string;
  day: Day;
  time: string;
  /** The Creator's platform when it was planned: `youtube`, `podcast`… */
  platform: string;
  title?: string;
  description?: string;
}

/** The Creator's own platform, as their invitation has it. */
export const homePlatform = (invite: Invite): string => invite.profile.platform ?? 'other';

/** Where a post goes, in words: the platform's name, or what the Creator runs. */
const PLATFORM_WORDS: Record<string, string> = {
  youtube: 'YouTube',
  tiktok: 'TikTok',
  instagram: 'Instagram',
  podcast: 'your podcast',
  newsletter: 'your newsletter',
  community: 'your community',
  course: 'your course',
};
export const platformWords = (platform: string) => PLATFORM_WORDS[platform] ?? 'your channel';

/**
 * Proovd's plan for one campaign, from `from` to its close, all on the
 * Creator's platform at 6pm: a post every three days, one two days before it
 * closes and one on the day. `offset` starts a campaign a day or two later,
 * so campaigns run side by side don't all post on the same days.
 */
export function suggestedPlan(pitch: Pitch, from: Day, today: Day, platform: string, offset = 0): PlannedPost[] {
  const run = campaignWindow(pitch, today);
  if (!run || run.close < from) return [];
  const post = (day: Day): PlannedPost => ({ id: `${pitch.id}:${day}:plan`, campaign: pitch.id, day, time: '18:00', platform });
  const closing = addDays(run.close, -2);
  const posts: PlannedPost[] = [];
  for (let day = addDays(from > run.start ? from : run.start, offset % 3); day < closing; day = addDays(day, 3)) posts.push(post(day));
  if (closing >= from) posts.push(post(closing));
  posts.push(post(run.close));
  return posts;
}

/** A plan added to the posts already planned, leaving out any day a campaign already has a post. */
export function withPlan(posts: readonly PlannedPost[], plan: readonly PlannedPost[]): PlannedPost[] {
  const taken = new Set(posts.map(post => `${post.campaign}:${post.day}`));
  return [...posts, ...plan.filter(post => !taken.has(`${post.campaign}:${post.day}`))];
}

/** The posts in the order they happen. */
export const byTime = (posts: readonly PlannedPost[]) => [...posts].sort((a, b) => (a.day + a.time).localeCompare(b.day + b.time));

/* ── Kept for the visit ─────────────────────────────────────────────────── */

/**
 * The sample's plan is kept for the visit, as its pitch answers and posts are;
 * a real Creator's is held in memory until their account exists to keep it.
 */
const calendarKey = (invite: Invite) => `proovd:creator-invite:${invite.token}:calendar`;
let heldCalendar: PlannedPost[] = [];

export function plannedPosts(invite: Invite): PlannedPost[] {
  if (!invite.sample) return [...heldCalendar];
  try {
    return JSON.parse(window.sessionStorage.getItem(calendarKey(invite)) ?? '[]') as PlannedPost[];
  } catch {
    return invite.practice ? [] : [...heldCalendar];
  }
}

export function savePlannedPosts(invite: Invite, posts: readonly PlannedPost[]) {
  // A practice run's plan is kept in its tab's storage alone, apart from the sample visit's.
  if (!invite.practice) heldCalendar = [...posts];
  if (!invite.sample) return;
  try {
    window.sessionStorage.setItem(calendarKey(invite), JSON.stringify(posts));
  } catch { /* kept for this page only */ }
}

export const takeHeldCalendar = (): PlannedPost[] => {
  const out = heldCalendar;
  heldCalendar = [];
  return out;
};
