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
export type TourFacts = Readonly<Record<string, string | number | boolean | undefined>>;

export interface TourStep {
  id: string;
  /**
   * The one hint showing: what to do next, in a sentence. A step done in two
   * presses (a menu, then a row in it) says the next press as it comes.
   */
  hint: string | ((facts: TourFacts) => string);
  /** Where the hint points: the first of these that is on screen. */
  targets: (facts: TourFacts) => readonly string[];
  /**
   * How many of what that target finds the ring goes round together, and the
   * arrow points at as one (the first two posts); one by default.
   */
  together?: number;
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
   * beside such an area, so there the hint sits by the thing itself. A menu
   * that floats open from the area is not part of it: the hint holds still.
   */
  clear?: string;
  /**
   * How far off `clear`'s area the hint sits: just outside it ('snug', the
   * default, where the room between areas is short, as between cards), or an
   * arrow's length away ('arrow'), so it is never pressed up against the thing.
   */
  clearGap?: 'snug' | 'arrow';
  /** With `clear`: the hint still sits beside that area, but level with the thing itself, so its arrow runs straight. */
  level?: boolean;
  /** Its arrow goes straight in from the hint's side, over whatever is between, rather than finding a way round it. */
  through?: boolean;
  /**
   * Once this holds, the hint is no longer laid over the page: it has been read, and what follows is theirs to
   * look at. Its ring stays on what it points at, and the bar says its words, until the step is done. `shown` is
   * what the dashboard had noted when the hint first showed, and null until it has: so it is never hushed unseen.
   */
  hush?: (facts: TourFacts, shown: TourFacts | null) => boolean;
  /**
   * What the bar says they are doing while this is the step in hand, where that is not the run's own task
   * (2026-11-18: the bar's line changes with the task, so it is always about what is being asked now).
   */
  task?: string;
  /**
   * Under or over: which to try first where the hint cannot go beside the thing
   * (a phone), and the usual choice would cover something that matters.
   */
  side?: TourSide;
  /**
   * How long, once this step is done, the page is left to show what the press
   * did before the next hint comes. Longer where there is something to look at
   * and more to try (a chart split by the posts picked).
   */
  linger?: number;
  /**
   * Said by the bar itself, not by a card over the page (2026-12-01): the bar opens downward with the hint in it, and
   * folds back up once `hush` holds. For a hint about the whole page (scroll through it), where a card would sit on
   * the content it asks them to look at.
   */
  inBar?: boolean;
  /**
   * Its card is Proovd white rather than dark (2026-12-01, the owner: "that tip make it proovd white tho"), for a hint
   * laid over something dark (the chart's own menus).
   */
  light?: boolean;
  /**
   * Where the hint goes before anywhere else, where it fits: over two things side by side (the chart's menus), so it
   * covers neither and its arrow runs straight down to each in turn.
   */
  placeFirst?: TourSide;
}

/** Under or over where it cannot go beside; or which side to go beside, where one of them holds something that matters. */
export type TourSide = 'above' | 'below' | 'left' | 'right';

/**
 * Something said once the run is done and the page is theirs to look round
 * (2026-11-18): one line, by the thing it is about, the first time they come
 * across it. It asks for nothing, and it is never said twice.
 */
export interface TourWhisper {
  id: string;
  text: string;
  /**
   * It stays where it was first said (2026-12-01): pointing at something that moves as the page scrolls (the scroll
   * bar's thumb), it keeps its place on the page rather than riding along over the content.
   */
  stay?: boolean;
  /**
   * Said by the bar itself (2026-12-01): the bar opens with it, and folds back up as soon as they scroll the page.
   * `targets` is not pointed at; nothing is laid over the page.
   */
  inBar?: boolean;
  /** Where they have to be for it, read from what the dashboard has noted (`page`, `at`). */
  when: (facts: TourFacts) => boolean;
  /** What it is about: the first of these on screen. */
  targets: readonly string[];
  side?: TourSide;
  /** Whose words `text` is, when it is somebody's (a backer's): set under it, smaller. */
  by?: string;
  /** A way on from it. The whole card is the press, with these words as its link. */
  action?: { label: string; run: () => void };
  /**
   * The page `action` opens, by its name in the menu. With it the card is drawn as a window onto that page
   * (2026-11-18): the name and "Open" in a strip across its top, in place of the link under the words.
   */
  from?: string;
  /** How long it stays when a line's few seconds are too few (something to read and act on), in ms. */
  hold?: number;
  /**
   * It follows them (2026-11-18): while what it is about is on screen it is said beside that; once it is not
   * (they have scrolled on), it is said from the bar instead, where it stays as they scroll. The page is never
   * moved to bring its thing back, so nothing they were told to do is undone.
   */
  docks?: boolean;
}

/** What a step's hint says now. */
export const hintFor = (step: TourStep, facts: TourFacts): string => (typeof step.hint === 'function' ? step.hint(facts) : step.hint);

export interface TourPlan {
  id: string;
  /**
   * How it is offered on somebody's own dashboard. 'practice' (the default)
   * stays as a small tab. A 'demo' (2026-11-17) is gone once done, and one
   * turned down stays as a "Demo" tab with a cross that removes it.
   */
  kind?: 'practice' | 'demo';
  /** The one useful thing, as the bar names it. */
  task: string;
  /**
   * A fact the dashboard notes once it has come in on screen ('landed'): the
   * first hint waits for it, so it never arrives over a page still coming in.
   */
  waitFor?: string;
  /** The card that opens the run; without one it starts on its first hint. */
  intro?: { title: string; body: string; art: string; start: string };
  /** The card that closes the run. */
  outro?: { title: string; body: string; art: string; leave: string };
  /**
   * Without a closing card: what the bar says once the run is done (its small
   * words, what was learned as a heading, what to do next), and its way to
   * their own dashboard.
   */
  after?: {
    kicker?: string;
    title: string;
    line: string;
    leave: string;
    /**
     * What it says instead while they are somewhere that has something of its
     * own to say (the facts tell where): a heading and a line in place of its
     * own. Only where the bar is at the top of the page; at the foot, on a
     * phone, the page says it itself.
     */
    here?: (facts: TourFacts) => { title: string; line: string } | undefined;
  };
  /** What is said, once each, as they look round after the run. */
  whispers?: readonly TourWhisper[];
  /** The way out at any point, in the person's words for where they go. */
  skip: string;
  steps: readonly TourStep[];
  /** The run's small words where they differ from a practice run's. */
  words?: {
    /** Over the opening card ("Sample data · about a minute"). */
    introKicker?: string;
    /** Over the closing card ("Practice run finished"). */
    outroKicker?: string;
    /** First words in the bar, and the layer's name ("Practice run · sample data"). */
    bar?: string;
    name?: string;
    /** The offer on somebody's own dashboard. */
    offerLead?: string;
    offerLine?: string;
    /** The small tab that stays once it has been offered. */
    again?: string;
  };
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

/** Starts a run from the top, with nothing noted yet: its introduction first, or its first hint when it has none. */
export function beginPractice(plan: TourPlan): void {
  plans.set(plan.id, plan);
  commit({ plan: plan.id, phase: plan.intro ? 'intro' : 'steps', step: 0, facts: {} });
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
export function tourNote(key: string, value: string | number | boolean): void {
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

/**
 * Where somebody stands with a run on this device (2026-11-17): never offered
 * it, began or turned it down ('skipped'), watched it to the end ('done'), or
 * took it off their dashboard for good ('removed'). A demo watched to the end
 * or removed is not offered again; one skipped stays as a small tab.
 */
export type PracticeStatus = 'new' | 'skipped' | 'done' | 'removed';

export function practiceStatus(planId: string, who: string): PracticeStatus {
  try {
    const saved = window.localStorage.getItem(seenKey(planId, who));
    if (saved === null) return 'new';
    // '1' is what every way out wrote before the three were told apart.
    return saved === 'done' || saved === 'removed' ? saved : 'skipped';
  } catch {
    // With nowhere to remember it, the offer is not made again and again.
    return 'removed';
  }
}

export function setPracticeStatus(planId: string, who: string, status: Exclude<PracticeStatus, 'new'>): void {
  try {
    window.localStorage.setItem(seenKey(planId, who), status === 'skipped' ? '1' : status);
  } catch {
    // Not remembered; nothing else depends on it.
  }
}

/** Whether this person has already started, finished or turned down this practice run on this device. */
export function practiceSeen(planId: string, who: string): boolean {
  return practiceStatus(planId, who) !== 'new';
}

/** Begun or turned down; never undoes a run watched to the end or removed. */
export function markPracticeSeen(planId: string, who: string): void {
  if (practiceStatus(planId, who) === 'new') setPracticeStatus(planId, who, 'skipped');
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
