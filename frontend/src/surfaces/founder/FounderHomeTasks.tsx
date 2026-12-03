import { useContext, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { Link } from 'react-router';
import { Copy, liveGsap, type Timeline } from './FounderHomeScreens.js';
import type { MoneyTask } from './founder-home-data.js';
import { HomePageNav } from './FounderHomeNotifications.js';
import { openShopAt } from './FounderHomeShop.js';
import { useHomeKit } from './home-kit.js';
import { CheckMark } from '../../components/CheckMark.js';

/*
 * Money Raised's third screen, under Progress: a short list of things the
 * founder can do to lift their numbers. Each can be ticked off, and "Go to
 * task" opens the page of the campaign it's about. Positions are reference
 * pixels from the design, measured with the page resting on this screen.
 */

/** One row of the list, in reference pixels. */
export const TASK_ROW = 132;

const doneKey = (campaignId: string) => `proovd:founder-home:${campaignId}:tasks-done`;

function rememberedDone(campaignId: string): ReadonlySet<string> {
  try {
    const saved: unknown = JSON.parse(window.sessionStorage.getItem(doneKey(campaignId)) ?? '[]');
    return new Set(Array.isArray(saved) ? saved.filter((id): id is string => typeof id === 'string') : []);
  } catch {
    return new Set();
  }
}

function rememberDone(campaignId: string, done: ReadonlySet<string>) {
  try {
    window.sessionStorage.setItem(doneKey(campaignId), JSON.stringify([...done]));
  } catch {
    // Nothing to keep it in; a reload starts the list fresh.
  }
}

/**
 * The dashed ring the design draws while the task waits. Done, the ring goes and Proovd's check stands in its place,
 * with no circle behind it (2026-12-03, the owner).
 */
function TaskCheck() {
  return <>
    <svg viewBox="0 0 55 55" aria-hidden="true">
      <circle className="home-tasks__ring" cx="27.5" cy="27.5" r="26.2" pathLength="16" />
    </svg>
    <CheckMark className="home-tasks__tick" tight />
  </>;
}

/* The arrow nods inside its own box, so its turn when the list opens is left to the stylesheet. */
function DownArrow() {
  return <span className="home-tasks__arrow" aria-hidden="true"><svg viewBox="0 0 20 25"><path d="M10 1v22.5M1.6 14.6 10 23.3l8.4-8.7" /></svg></span>;
}

function TaskRow({ task, index, campaignId, done, onToggle }: {
  task: MoneyTask;
  index: number;
  campaignId: string;
  done: boolean;
  onToggle: () => void;
}) {
  const openPage = useContext(HomePageNav);
  const words = <>Go to task<span className="home-tasks__dots" aria-hidden="true" /></>;
  const label = `Go to task: ${task.label}`;
  // Where the task is done (2026-11-29): a Founder's at the screen of Manage Shop it is about, on this homepage; a
  // Creator's on their campaign's own page or Resources, in the app; a founder's own site in a tab of its own.
  const go = task.shop
    ? <button type="button" className="home-tasks__go" aria-label={label} onClick={() => { openShopAt(campaignId, task.shop!); openPage?.('shop'); }}>{words}</button>
    : task.path && task.external
      ? <a className="home-tasks__go" href={task.path(campaignId)} target="_blank" rel="noreferrer" aria-label={`${label}, in a new tab`}>{words}</a>
      : task.path
        ? <Link className="home-tasks__go" to={task.path(campaignId)} aria-label={label}>{words}</Link>
        : null;
  return <li className={`home-tasks__row${done ? ' is-done' : ''}`} style={{ '--row': index } as CSSProperties}>
    <button type="button" role="checkbox" aria-checked={done} className="home-tasks__check" aria-label={`Done: ${task.label}`} onClick={onToggle}>
      <TaskCheck />
    </button>
    <span className="home-tasks__label">{task.label}</span>
    {go}
  </li>;
}

export function MoneyTasks({ campaignId, open, onOpen }: {
  campaignId: string;
  /** Whether More Tasks has brought the rest of the list in. */
  open: boolean;
  onOpen: (open: boolean) => void;
}) {
  const { tasksHeading: HEADING, tasksSub, tasks: MONEY_TASKS, moreTasks: MORE_MONEY_TASKS } = useHomeKit().money;
  const [done, setDone] = useState<ReadonlySet<string>>(() => rememberedDone(campaignId));
  const extra = useRef<HTMLDivElement>(null);
  const toggle = (id: string) => setDone(current => {
    const next = new Set(current);
    if (!next.delete(id)) next.add(id);
    rememberDone(campaignId, next);
    return next;
  });

  // The rest of the list opens out under the first three, each row following the one before.
  const shownOpen = useRef(open);
  useLayoutEffect(() => {
    if (shownOpen.current === open || !extra.current) return;
    shownOpen.current = open;
    const gsap = liveGsap();
    if (!gsap) return;
    const rows = extra.current.querySelectorAll('.home-tasks__row');
    if (open) {
      gsap.fromTo(extra.current, { height: 0 }, { height: extra.current.scrollHeight, duration: 0.55, ease: 'power3.out', clearProps: 'height' });
      gsap.fromTo(rows, { autoAlpha: 0, x: -26 }, { autoAlpha: 1, x: 0, duration: 0.5, stagger: 0.08, ease: 'expo.out', delay: 0.08 });
    } else {
      gsap.fromTo(extra.current, { height: extra.current.scrollHeight }, { height: 0, duration: 0.4, ease: 'power3.inOut', clearProps: 'height' });
    }
  }, [open]);

  const row = (task: MoneyTask, index: number) => <TaskRow key={task.id} task={task} index={index} campaignId={campaignId} done={done.has(task.id)} onToggle={() => toggle(task.id)} />;

  return <>
    <h2 className="home-tasks__heading">
      {HEADING.split(' ').map((word, index) => <span key={index}>{index > 0 && ' '}<span className="home-tasks__word">{word}</span></span>)}
    </h2>
    <Copy x={338} base={560} size={29.7} weight={400} className="home-tasks__sub">{tasksSub}</Copy>
    <div className="home-tasks__list">
      <ul className="home-tasks__rows">{MONEY_TASKS.map(row)}</ul>
      <div className={`home-tasks__extra${open ? ' is-open' : ''}`} ref={extra} aria-hidden={!open}>
        <ul className="home-tasks__rows">{open && MORE_MONEY_TASKS.map((task, index) => row(task, MONEY_TASKS.length + index))}</ul>
      </div>
      <button type="button" className={`home-tasks__more${open ? ' is-open' : ''}`} aria-expanded={open} onClick={() => onOpen(!open)}>
        {open ? 'Fewer Tasks' : 'More Tasks'}<DownArrow />
      </button>
    </div>
  </>;
}

/**
 * The list's arrival, paused until it's reached: the heading comes up a word
 * at a time, then each row in turn, its ring spinning in as its task slides
 * across and its link's dots run out underneath. More Tasks arrives last and
 * its arrow gives a couple of nods downward.
 */
export function buildTasksReveal(section: HTMLElement): Timeline | null {
  const gsap = liveGsap();
  if (!gsap) return null;
  const all = (selector: string) => Array.from(section.querySelectorAll<HTMLElement>(selector));
  const rows = '.home-tasks__list > .home-tasks__rows';
  return gsap.timeline({ paused: true, defaults: { ease: 'expo.out' } })
    .fromTo(all('.home-tasks__word'), { autoAlpha: 0, yPercent: 70, rotate: 4 }, { autoAlpha: 1, yPercent: 0, rotate: 0, duration: 0.6, stagger: 0.03 }, 0)
    .fromTo(all('.home-tasks__sub'), { autoAlpha: 0, y: 16 }, { autoAlpha: 1, y: 0, duration: 0.6 }, 0.28)
    .fromTo(all(`${rows} .home-tasks__check`), { autoAlpha: 0, scale: 0.3, rotate: -140 }, { autoAlpha: 1, scale: 1, rotate: 0, duration: 0.7, stagger: 0.09, ease: 'back.out(1.7)' }, 0.36)
    .fromTo(all(`${rows} .home-tasks__label`), { autoAlpha: 0, x: -30 }, { autoAlpha: 1, x: 0, duration: 0.6, stagger: 0.09 }, 0.4)
    .fromTo(all(`${rows} .home-tasks__go`), { autoAlpha: 0, x: 24 }, { autoAlpha: 1, x: 0, duration: 0.6, stagger: 0.09 }, 0.46)
    .fromTo(all(`${rows} .home-tasks__dots`), { scaleX: 0 }, { scaleX: 1, duration: 0.5, stagger: 0.09, ease: 'power3.out' }, 0.56)
    .fromTo(all('.home-tasks__more'), { autoAlpha: 0, y: 14 }, { autoAlpha: 1, y: 0, duration: 0.6 }, 0.72)
    .fromTo(all('.home-tasks__arrow'), { y: 0 }, { y: 5, duration: 0.22, ease: 'power2.inOut', yoyo: true, repeat: 3 }, 1.0);
}
