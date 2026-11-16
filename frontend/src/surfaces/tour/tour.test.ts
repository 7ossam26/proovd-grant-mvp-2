/**
 * Practice runs (2026-11-16): the engine that moves a run on from what the
 * dashboard says is true, where a hint sits, and the two plans themselves.
 */
import { afterEach, describe, expect, it } from 'vitest';
import {
  beginPractice,
  clearKept,
  endPractice,
  ensurePractice,
  markPracticeSeen,
  practiceSeen,
  practiceState,
  startPractice,
  tourNote,
  type TourPlan,
  type TourStep,
} from './tour.js';
import { arrowBetween, placeHint } from './TourLayer.js';
import { CREATOR_TOUR, FOUNDER_TOUR } from './tours.js';

const step = (id: string, fact: string): TourStep => ({
  id,
  hint: `Do ${id}`,
  targets: () => [`.${id}`],
  done: facts => facts[fact] === true,
  away: () => 'It is on another screen.',
});
const PLAN: TourPlan = {
  id: 'test',
  task: 'Do the one thing',
  skip: 'Skip to mine',
  intro: { title: 'Practice', body: 'On sample data.', art: '', start: 'Start' },
  outro: { title: 'Done', body: 'Now yours.', art: '', leave: 'Go to mine' },
  steps: [step('one', 'a'), step('two', 'b'), step('three', 'c')],
};

afterEach(() => {
  endPractice();
  window.sessionStorage.clear();
  window.localStorage.clear();
});

describe('a practice run', () => {
  it('opens on its introduction, and shows the first hint once started', () => {
    beginPractice(PLAN);
    expect(practiceState()).toMatchObject({ plan: 'test', phase: 'intro', step: 0 });
    startPractice();
    expect(practiceState()).toMatchObject({ phase: 'steps', step: 0 });
  });

  it('moves on when the dashboard says a step is done, and not before', () => {
    beginPractice(PLAN);
    startPractice();
    tourNote('unrelated', true);
    expect(practiceState().step).toBe(0);
    tourNote('a', true);
    expect(practiceState().step).toBe(1);
  });

  it('never asks for what is already true, and takes things done in another order', () => {
    beginPractice(PLAN);
    // Noted while the introduction is still up: the first hint is then the second step's.
    tourNote('a', true);
    startPractice();
    expect(practiceState().step).toBe(1);
    // The third thing done before the second: the run waits on the second, then finishes.
    tourNote('c', true);
    expect(practiceState()).toMatchObject({ phase: 'steps', step: 1 });
    tourNote('b', true);
    expect(practiceState()).toMatchObject({ phase: 'done', step: 3 });
  });

  it('notes nothing while no run is under way', () => {
    tourNote('a', true);
    expect(practiceState()).toMatchObject({ plan: null, facts: {} });
    expect(window.sessionStorage.getItem('proovd:practice')).toBeNull();
  });

  it('is kept for a reload of its tab, and carried on from where it was', () => {
    beginPractice(PLAN);
    startPractice();
    tourNote('a', true);
    expect(JSON.parse(window.sessionStorage.getItem('proovd:practice')!)).toMatchObject({ plan: 'test', phase: 'steps', step: 1, facts: { a: true } });
    ensurePractice(PLAN);
    expect(practiceState()).toMatchObject({ plan: 'test', phase: 'steps', step: 1 });
    endPractice();
    expect(window.sessionStorage.getItem('proovd:practice')).toBeNull();
    // Nothing under way: the same call starts one from its introduction.
    ensurePractice(PLAN);
    expect(practiceState()).toMatchObject({ plan: 'test', phase: 'intro', step: 0, facts: {} });
  });

  it('remembers who has seen a run, one person and one run at a time', () => {
    expect(practiceSeen('test', 'me')).toBe(false);
    markPracticeSeen('test', 'me');
    expect(practiceSeen('test', 'me')).toBe(true);
    expect(practiceSeen('test', 'someone-else')).toBe(false);
    expect(practiceSeen('other', 'me')).toBe(false);
  });

  it('clears only what a sample dashboard kept under its own address', () => {
    window.sessionStorage.setItem('proovd:creator-invite:practice:posts', '{}');
    window.sessionStorage.setItem('proovd:creator-invite:reference:posts', '{}');
    clearKept('proovd:creator-invite:practice:');
    expect(window.sessionStorage.getItem('proovd:creator-invite:practice:posts')).toBeNull();
    expect(window.sessionStorage.getItem('proovd:creator-invite:reference:posts')).toBe('{}');
  });
});

describe('where a hint sits', () => {
  const overlaps = (a: { left: number; top: number; width: number; height: number }, b: typeof a) =>
    a.left < b.left + b.width && b.left < a.left + a.width && a.top < b.top + b.height && b.top < a.top + a.height;

  it('goes beside what it points at where there is room', () => {
    const target = { left: 100, top: 300, width: 80, height: 32 };
    const hint = { width: 320, height: 82 };
    const spot = placeHint(target, hint, { width: 1440, height: 900 });
    expect(spot.left).toBeGreaterThan(target.left + target.width);
    expect(overlaps({ ...spot, ...hint }, target)).toBe(false);
  });

  it('goes under or over on a phone, never on top of what it points at', () => {
    // A button at the right of a 375pt screen, with a hint almost as wide as the screen.
    const target = { left: 252, top: 334, width: 84, height: 36 };
    const hint = { width: 320, height: 77 };
    const spot = placeHint(target, hint, { width: 375, height: 812 });
    expect(overlaps({ ...spot, ...hint }, target)).toBe(false);
    expect(spot.left).toBeGreaterThanOrEqual(16);
    expect(spot.left + hint.width).toBeLessThanOrEqual(375 - 16);
    // And clear of the bar at the foot of the screen.
    expect(spot.top + hint.height).toBeLessThanOrEqual(812 - 112);
  });

  it('stops above the bar, however tall the bar is', () => {
    // A phone's bar wraps onto three lines: the hint may reach only as far as its top.
    const target = { left: 16, top: 300, width: 343, height: 300 };
    const hint = { width: 320, height: 77 };
    const spot = placeHint(target, hint, { width: 375, height: 812, floor: 685 });
    expect(spot.top + hint.height).toBeLessThanOrEqual(685);
  });

  it('goes under or over as a step asks, where it cannot go beside', () => {
    // The lowest row of an open menu on a phone: over it would cover the rows above.
    const target = { left: 28, top: 507, width: 145, height: 45 };
    const hint = { width: 320, height: 77 };
    const phone = { width: 375, height: 812 };
    expect(placeHint(target, hint, phone).top + hint.height).toBeLessThan(target.top);
    expect(placeHint(target, hint, phone, 'below').top).toBeGreaterThan(target.top + target.height);
    // With room beside it, that is still where it goes.
    const wide = placeHint({ left: 950, top: 396, width: 100, height: 40 }, { width: 320, height: 82 }, { width: 1280, height: 800 }, 'below');
    expect(wide.left + 320).toBeLessThan(950);
  });

  it('draws an arrow only when there is room for one', () => {
    const hint = { left: 100, top: 100, width: 320, height: 82 };
    expect(arrowBetween(hint, { left: 430, top: 120, width: 60, height: 40 })).toBeNull();
    const arrow = arrowBetween(hint, { left: 700, top: 300, width: 80, height: 40 });
    expect(arrow?.line.startsWith('M')).toBe(true);
    expect(arrow?.head).toContain('L');
  });
});

describe('the two runs', () => {
  it('each ask for one task, in a few steps that start undone', () => {
    for (const plan of [FOUNDER_TOUR, CREATOR_TOUR]) {
      expect(plan.task.length).toBeGreaterThan(0);
      expect(plan.steps.length).toBeLessThanOrEqual(3);
      expect(new Set(plan.steps.map(item => item.id)).size).toBe(plan.steps.length);
      for (const item of plan.steps) {
        expect(item.done({})).toBe(false);
        expect(item.targets({}).length).toBeGreaterThan(0);
        expect(item.away({}).length).toBeGreaterThan(0);
      }
    }
  });

  it('finish on what the dashboards say: sales by creator for the Founder, a link and a post for the Creator', () => {
    const founder = { metric: 'sales', view: 'creators', picked: true };
    expect(FOUNDER_TOUR.steps.every(item => item.done(founder))).toBe(true);
    expect(FOUNDER_TOUR.steps.some(item => item.done({ ...founder, picked: false }))).toBe(true);
    expect(FOUNDER_TOUR.steps.every(item => item.done({ ...founder, picked: false }))).toBe(false);
    expect(CREATOR_TOUR.steps.map(item => item.done({ copied: true }))).toEqual([true, false]);
    expect(CREATOR_TOUR.steps.every(item => item.done({ copied: true, posted: true }))).toBe(true);
  });
});
