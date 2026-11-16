/**
 * Practice runs — the dashboards' onboarding tour (2026-11-16).
 *
 * ── What it is ──────────────────────────────────────────────────────────────
 * Optional, task-based guidance: a person does ONE useful thing on their
 * dashboard, with one hint on screen at a time, pointing at the next thing to
 * press. It is not a walk past every part of the interface. Help that arrives
 * while somebody is doing a task is used; an explanation given up front has to
 * be remembered until it is needed, and mostly is not.
 *
 * ── Sample data, never theirs ───────────────────────────────────────────────
 * A practice run happens on sample data, so nothing a person presses changes
 * anything real and there is something on screen to learn from on day one.
 * Skipping or finishing takes them to their own dashboard and their own data.
 *
 * ── How a run moves on ──────────────────────────────────────────────────────
 * Not by a Next button. The dashboard says what is true as the person works
 * (`tourNote('metric', 'sales')`), and a step is done once its own condition
 * holds. So the hint follows what was actually done, a step that is already
 * true is never asked for, and pressing things in another order still works.
 *
 * Only the dashboards use this: the Founder's and the Creator's homepages.
 * Forms and the invite flows are not toured.
 */

import { useSyncExternalStore } from 'react';

/** What the dashboard has said is true, by name: `metric → sales`, `copied → true`. */
export type TourFacts = Readonly<Record<string, string | boolean | undefined>>;

export interface TourStep {
  id: string;
  /** The one hint showing: what to do next, in a sentence. */
  hint: string;
  /** Where the hint points: the first of these that is on screen. */
  targets: (facts: TourFacts) => readonly string[];
  /** The step is done once this holds. */
  done: (facts: TourFacts) => boolean;
  /** Said in the bar while what the hint points at is on another screen. */
  away: (facts: TourFacts) => string;
  /** A way past typing: fills the field the hint points at, when it is one. */
  assist?: { label: string; value: string };
  /**
   * A wider area the hint stays out of, where what it points at is one of
   * several alike (one creator in a list) or sits among things that matter
   * (a button on a card): the hint goes just outside what the area holds,
   * never on a neighbour the person might want instead. A phone has no room
   * beside such an area, so there the hint sits by the thing itself.
   */
  clear?: string;
  /**
   * Under or over: which to try first where the hint cannot go beside the thing
   * (a phone), and the usual choice would cover something that matters.
   */
  side?: TourSide;
}

export type TourSide = 'above' | 'below';

export interface TourPlan {
  id: string;
  /** The one useful thing, as the bar names it. */
  task: string;
  intro: { title: string; body: string; art: string; start: string };
  outro: { title: string; body: string; art: string; leave: string };
  /** The way out at any point, in the person's words for where they go. */
  skip: string;
  steps: readonly TourStep[];
}

export type TourPhase = 'intro' | 'steps' | 'done';

export interface TourState {
  /** The plan running, or null when there is none. */
  plan: string | null;
  phase: TourPhase;
  /** The step showing, counted from 0. */
  step: number;
  facts: TourFacts;
}

const IDLE: TourState = { plan: null, phase: 'intro', step: 0, facts: {} };
const STORE_KEY = 'proovd:practice';

/* ── The store ────────────────────────────────────────────────────────────── */

const plans = new Map<string, TourPlan>();
const listeners = new Set<() => void>();

/** A run survives a reload of the tab it is in, and nothing longer. */
function restore(): TourState {
  try {
    const saved = JSON.parse(window.sessionStorage.getItem(STORE_KEY) ?? 'null') as Partial<TourState> | null;
    if (!saved || typeof saved.plan !== 'string') return IDLE;
    const phase: TourPhase = saved.phase === 'steps' || saved.phase === 'done' ? saved.phase : 'intro';
    return {
      plan: saved.plan,
      phase,
      step: typeof saved.step === 'number' && saved.step >= 0 ? Math.floor(saved.step) : 0,
      facts: saved.facts && typeof saved.facts === 'object' ? saved.facts : {},
    };
  } catch {
    return IDLE;
  }
}

let state: TourState = typeof window === 'undefined' ? IDLE : restore();

function commit(next: TourState): void {
  state = next;
  try {
    if (next.plan) window.sessionStorage.setItem(STORE_KEY, JSON.stringify(next));
    else window.sessionStorage.removeItem(STORE_KEY);
  } catch {
    // Nothing to keep it in: the run lasts as long as the page does.
  }
  listeners.forEach(listener => listener());
}

/** Moves past every step whose condition already holds, and finishes after the last. */
function settled(current: TourState): TourState {
  const plan = current.plan ? plans.get(current.plan) : undefined;
  if (!plan || current.phase !== 'steps') return current;
  let step = Math.min(current.step, plan.steps.length);
  while (step < plan.steps.length && plan.steps[step]!.done(current.facts)) step += 1;
  if (step >= plan.steps.length) return { ...current, step: plan.steps.length, phase: 'done' };
  return step === current.step ? current : { ...current, step };
}

/* ── Running one ──────────────────────────────────────────────────────────── */

/** Starts a run from the top: its introduction first, with nothing noted yet. */
export function beginPractice(plan: TourPlan): void {
  plans.set(plan.id, plan);
  commit({ plan: plan.id, phase: 'intro', step: 0, facts: {} });
}

/** Carries on the run of this plan if one is under way (a reload, another screen); starts one otherwise. */
export function ensurePractice(plan: TourPlan): void {
  plans.set(plan.id, plan);
  if (state.plan !== plan.id) beginPractice(plan);
  else commit(settled(state));
}

/** Past the introduction: the first hint shows. */
export function startPractice(): void {
  if (!state.plan || state.phase !== 'intro') return;
  commit(settled({ ...state, phase: 'steps' }));
}

/** Ends the run, finished or skipped. */
export function endPractice(): void {
  if (state.plan) commit(IDLE);
}

/**
 * The dashboard saying what is true. Costs nothing when no run is under way,
 * so the dashboards call it wherever something a step waits on happens.
 */
export function tourNote(key: string, value: string | boolean): void {
  if (!state.plan || state.facts[key] === value) return;
  commit(settled({ ...state, facts: { ...state.facts, [key]: value } }));
}

export const practiceState = (): TourState => state;

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** The run under way, for a component that draws it. */
export function usePractice(): TourState {
  return useSyncExternalStore(subscribe, practiceState, practiceState);
}

/* ── Offered once ─────────────────────────────────────────────────────────── */

const seenKey = (planId: string, who: string) => `proovd:practice:seen:${planId}:${who}`;

/** Whether this person has already started, finished or turned down this practice run on this device. */
export function practiceSeen(planId: string, who: string): boolean {
  try {
    return window.localStorage.getItem(seenKey(planId, who)) === '1';
  } catch {
    // With nowhere to remember it, the offer is not made again and again.
    return true;
  }
}

export function markPracticeSeen(planId: string, who: string): void {
  try {
    window.localStorage.setItem(seenKey(planId, who), '1');
  } catch {
    // Not remembered; nothing else depends on it.
  }
}

/** Clears what a sample dashboard kept from an earlier visit, so a run starts from its first screen. */
export function clearKept(prefix: string): void {
  try {
    const store = window.sessionStorage;
    const keys = Array.from({ length: store.length }, (_, index) => store.key(index)).filter((key): key is string => !!key && key.startsWith(prefix));
    keys.forEach(key => store.removeItem(key));
  } catch {
    // Nothing was kept.
  }
}
