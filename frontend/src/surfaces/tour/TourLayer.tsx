/**
 * What a practice run looks like on screen (2026-11-16).
 *
 * Built from the dashboards' own parts, so it reads as part of them (tour.css
 * says which part each piece is):
 *
 *  · the bar — a dock tab risen from the foot of the window, as the section
 *    picker is: it says this is a practice run on sample data, names the one
 *    task, shows how far along it is, and is where Skip lives, on every screen;
 *  · the hint — one at a time: the chart's own pale blue tooltip with a
 *    sentence in it, joined to the thing to press by the dashed blue arrow the
 *    homepage already points with, and that thing ringed in mint. It sits off
 *    what it points at and takes no clicks: the person presses the real control;
 *  · the cards — the founders' letter: a card in a mint ring with the mint
 *    button under it, to open the run and to say what was learned when it ends.
 *
 * Nothing here moves on a loop. Each piece arrives once and then holds still.
 */

import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import {
  endPractice,
  markPracticeSeen,
  practiceSeen,
  practiceState,
  practiceStatus,
  setPracticeStatus,
  startPractice,
  usePractice,
  type PracticeStatus,
  type TourPlan,
  type TourSide,
  type TourStep,
} from './tour.js';
import './tour.css';

interface Box { left: number; top: number; width: number; height: number }
interface Point { x: number; y: number }

/** Room kept clear at the foot of the window for the bar, where the bar itself can't be measured. */
const BAR_ROOM = 112;
/** How far above the bar a hint stops. */
const OFF_THE_BAR = 8;
const EDGE = 16;
const RING = 7;
/** How close a hint sits to an area it keeps clear of: the arrow has its length inside the area. */
const SNUG = 8;
/** At and under this width the dashboards are one column, and there is no room beside an area for a hint. */
const NARROW = 900;
/** How long what a hint points at may be missing before the bar says where to find it. */
const AWAY_AFTER_MS = 700;
/** How long a smooth scroll to what a hint points at is given before it is done again, at once. */
const BRING_AGAIN_MS = 1200;
/** The beat between the last step and the closing card, so what the last press did is seen first. */
const OUTRO_AFTER_MS = 1400;

const centre = (box: Box): Point => ({ x: box.left + box.width / 2, y: box.top + box.height / 2 });

/** The run's bar, when it is laid out at the foot of the window: nothing behind it can be seen or pressed. */
function barBox(): DOMRect | null {
  const bar = document.querySelector('.tour-bar')?.getBoundingClientRect();
  return bar && bar.height > 0 && bar.top > window.innerHeight / 2 ? bar : null;
}
const barTop = (): number | null => barBox()?.top ?? null;
const clamp = (value: number, low: number, high: number) => Math.max(low, Math.min(high, value));
const same = (a: Box | null, b: Box | null) =>
  a === b || (!!a && !!b && Math.abs(a.left - b.left) < 0.5 && Math.abs(a.top - b.top) < 0.5 && Math.abs(a.width - b.width) < 0.5 && Math.abs(a.height - b.height) < 0.5);

/** The point on a box's edge facing another point, pushed `out` pixels past the edge. */
function edgeToward(box: Box, toward: Point, out: number): Point {
  const from = centre(box);
  const dx = toward.x - from.x;
  const dy = toward.y - from.y;
  const length = Math.hypot(dx, dy);
  if (length === 0) return from;
  const reach = Math.min(dx === 0 ? Infinity : box.width / 2 / Math.abs(dx), dy === 0 ? Infinity : box.height / 2 / Math.abs(dy));
  return { x: from.x + dx * reach + (dx / length) * out, y: from.y + dy * reach + (dy / length) * out };
}

/** The arrow from the hint to what it points at: a line bowed a little, as a hand draws one, and its head. */
export function arrowBetween(hint: Box, target: Box): { line: string; head: string } | null {
  const from = edgeToward(hint, centre(target), 8);
  const to = edgeToward(target, centre(hint), RING + 12);
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const length = Math.hypot(dx, dy);
  // Too close to draw an arrow between: the ring alone says which thing is meant.
  if (length < 28) return null;
  const bow = Math.min(36, length * 0.16);
  const mid = { x: (from.x + to.x) / 2 - (dy / length) * bow, y: (from.y + to.y) / 2 + (dx / length) * bow };
  const angle = Math.atan2(to.y - mid.y, to.x - mid.x);
  const wing = (turn: number) => `${(to.x + Math.cos(angle + Math.PI + turn) * 13).toFixed(1)} ${(to.y + Math.sin(angle + Math.PI + turn) * 13).toFixed(1)}`;
  const at = (point: Point) => `${point.x.toFixed(1)} ${point.y.toFixed(1)}`;
  return { line: `M${at(from)}Q${at(mid)} ${at(to)}`, head: `M${wing(-0.5)}L${at(to)}L${wing(0.5)}` };
}

/**
 * Where the hint sits: beside what it points at, on the side with room, never
 * over it where that can be helped, and never under the bar.
 */
export function placeHint(
  target: Box,
  card: { width: number; height: number },
  /** The window, and how far down a hint may reach: the top of the bar, which is taller on a phone. */
  view: { width: number; height: number; floor?: number },
  prefer?: TourSide,
  /** How far off it sits; by default, far enough for the arrow between them. */
  gap: number = clamp(view.width * 0.06, 56, 96),
): { left: number; top: number } {
  const middle = centre(target);
  const floor = view.floor ?? view.height - BAR_ROOM;
  // A spot may slide along the edge it sits on to stay on screen: only the way off the target has to fit.
  const slideX = (left: number) => clamp(left, EDGE, Math.max(EDGE, view.width - EDGE - card.width));
  const slideY = (top: number) => clamp(top, EDGE, Math.max(EDGE, floor - card.height));
  const spots = {
    right: { left: target.left + target.width + gap, top: slideY(middle.y - card.height / 2) },
    left: { left: target.left - gap - card.width, top: slideY(middle.y - card.height / 2) },
    below: { left: slideX(middle.x - card.width / 2), top: target.top + target.height + gap },
    above: { left: slideX(middle.x - card.width / 2), top: target.top - gap - card.height },
  };
  const fits = {
    right: spots.right.left + card.width <= view.width - EDGE,
    left: spots.left.left >= EDGE,
    below: spots.below.top + card.height <= floor,
    above: spots.above.top >= EDGE,
  };
  // Beside it first, on the side with more of the window; then under or over, under where it is a tie.
  const across = middle.x < view.width / 2 ? (['right', 'left'] as const) : (['left', 'right'] as const);
  const under = prefer ? prefer === 'below' : middle.y <= view.height / 2;
  const down = under ? (['below', 'above'] as const) : (['above', 'below'] as const);
  const order = [across[0], down[0], across[1], down[1]];
  // With no side that fits (a small screen, a tall target), under or over it, whichever has more room: never beside, which would land on it.
  const roomier = floor - (target.top + target.height) >= target.top ? 'below' : 'above';
  const side = order.find(name => fits[name]) ?? roomier;
  return { left: slideX(spots[side].left), top: slideY(spots[side].top) };
}

/**
 * The box round what an area holds: its children's, not its own. So a hint that
 * keeps clear of a card may still sit on the card's padding, off everything in it.
 */
function contentBox(area: HTMLElement | null | undefined): Box | null {
  if (!area) return null;
  const inside = Array.from(area.children, child => child.getBoundingClientRect()).filter(rect => rect.width > 1 && rect.height > 1);
  const rects = inside.length > 0 ? inside : [area.getBoundingClientRect()];
  const left = Math.min(...rects.map(rect => rect.left));
  const top = Math.min(...rects.map(rect => rect.top));
  const width = Math.max(...rects.map(rect => rect.right)) - left;
  const height = Math.max(...rects.map(rect => rect.bottom)) - top;
  return width > 0 && height > 0 ? { left, top, width, height } : null;
}

/**
 * Pinned to the window (a dock tab, a header's button): scrolling cannot bring it any nearer. Whatever sits
 * inside something that scrolls is not, even where that scroller is itself fixed to the window, as the
 * Founder's homepage is.
 */
function pinned(element: HTMLElement): boolean {
  for (let node: HTMLElement | null = element; node && node !== document.body; node = node.parentElement) {
    const style = window.getComputedStyle(node);
    if (node !== element && /(auto|scroll)/.test(style.overflowY) && node.scrollHeight > node.clientHeight + 1) return false;
    if (style.position === 'fixed' || style.position === 'sticky') return true;
  }
  return false;
}

/** What the current hint points at: the first of its targets on screen, and where it is. */
function useTarget(selectors: readonly string[]): { box: Box | null; element: HTMLElement | null } {
  const [found, setFound] = useState<{ box: Box | null; element: HTMLElement | null }>({ box: null, element: null });
  const broughtIntoView = useRef<{ element: HTMLElement; at: number; tries: number } | null>(null);
  const key = selectors.join('\n');

  useEffect(() => {
    const list = key ? key.split('\n') : [];
    const measure = () => {
      let element: HTMLElement | null = null;
      for (const selector of list) {
        let match: HTMLElement | null = null;
        try { match = document.querySelector<HTMLElement>(selector); } catch { match = null; }
        if (match && match.getClientRects().length > 0) { element = match; break; }
      }
      let box: Box | null = null;
      if (element) {
        const rect = element.getBoundingClientRect();
        // Behind the bar is not on screen: nobody can see it, or press it, there. Beside the bar (the
        // dashboard's own dock tab, at the foot of the window too) is, and so is under it once it has moved up.
        const bar = barBox();
        const behindBar = !!bar && rect.left < bar.right && rect.right > bar.left && rect.top >= bar.top && rect.top < bar.bottom;
        const onScreen = rect.width > 0 && rect.height > 0 && rect.bottom > 8 && rect.right > 8 && rect.top < window.innerHeight - 8 && rect.left < window.innerWidth - 8 && !behindBar;
        if (onScreen) box = { left: rect.left, top: rect.top, width: rect.width, height: rect.height };
        // Something pinned that is out of sight for a moment (the dock tab, dropping to change its label) comes back by itself.
        else if (!pinned(element)) {
          // Further down the page: bring it up, and point at it when it arrives.
          const now = Date.now();
          const last = broughtIntoView.current;
          if (!last || last.element !== element) {
            broughtIntoView.current = { element, at: now, tries: 1 };
            const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
            element.scrollIntoView?.({ block: 'center', inline: 'nearest', behavior: still ? 'auto' : 'smooth' });
          } else if (last.tries < 2 && now - last.at > BRING_AGAIN_MS) {
            // A smooth scroll that never got there (cut short, or a tab that isn't painting): once more, straight there.
            broughtIntoView.current = { element, at: now, tries: 2 };
            element.scrollIntoView?.({ block: 'center', inline: 'nearest', behavior: 'auto' });
          }
        }
      }
      setFound(current => (current.element === element && same(current.box, box) ? current : { box, element }));
    };
    measure();
    // A timer rather than animation frames: the page moves under the hint in ways no one
    // event reports (entrances, menus that grow from a pill), and it must keep up in a tab that isn't painting.
    const timer = window.setInterval(measure, 200);
    window.addEventListener('resize', measure);
    window.addEventListener('scroll', measure, { capture: true, passive: true });
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('resize', measure);
      window.removeEventListener('scroll', measure, { capture: true });
    };
  }, [key]);

  return found;
}

/** Types into a field the way a person would, so the page's own handlers see it. */
function fillField(field: HTMLElement, value: string): void {
  if (!(field instanceof HTMLInputElement) && !(field instanceof HTMLTextAreaElement)) return;
  const proto = field instanceof HTMLInputElement ? HTMLInputElement.prototype : HTMLTextAreaElement.prototype;
  Object.getOwnPropertyDescriptor(proto, 'value')?.set?.call(field, value);
  field.dispatchEvent(new Event('input', { bubbles: true }));
  field.focus();
}

/* ── One hint ─────────────────────────────────────────────────────────────── */

function Hint({ step, box, element, ringOnly = false }: {
  step: TourStep; box: Box; element: HTMLElement | null;
  /** The bar is saying the hint itself, right above the thing: only the ring is drawn. */
  ringOnly?: boolean;
}) {
  const card = useRef<HTMLDivElement>(null);
  const [placed, setPlaced] = useState<Box | null>(null);

  useLayoutEffect(() => {
    if (!card.current) return;
    const size = { width: card.current.offsetWidth, height: card.current.offsetHeight };
    // Beside the whole area the step keeps clear of, close in, when it names one that holds what it points at.
    // On a phone that would be a long way from the thing itself, so there the hint sits by what it points at.
    const area = step.clear && element && window.innerWidth > NARROW ? contentBox(element.closest<HTMLElement>(step.clear)) : null;
    const top = barTop();
    const view = { width: window.innerWidth, height: window.innerHeight, ...(top !== null ? { floor: top - OFF_THE_BAR } : {}) };
    const spot = placeHint(area ?? box, size, view, step.side, area ? SNUG : undefined);
    setPlaced(current => {
      const next = { ...spot, ...size };
      return same(current, next) ? current : next;
    });
  }, [box, element, step.clear, step.id, step.side]);

  const arrow = placed ? arrowBetween(placed, box) : null;
  const fillable = step.assist && (element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement);
  return <>
    <span className="tour__ring" style={{ left: box.left - RING, top: box.top - RING, width: box.width + RING * 2, height: box.height + RING * 2 }} />
    {!ringOnly && arrow && <svg className="tour__arrow" aria-hidden="true">
      <path className="tour__line" d={arrow.line} />
      <path d={arrow.head} />
    </svg>}
    {!ringOnly && <div key={step.id} className="tour-hint" ref={card} style={placed ? { left: placed.left, top: placed.top } : { left: 0, top: 0, visibility: 'hidden' }}>
      {/* The bar says each hint to a screen reader as it arrives; here the same words are only shown. */}
      <p>
        <span aria-hidden="true">{step.hint}</span>
        {/* The way past typing runs on in the sentence, so the hint stays the size of its words. */}
        {fillable && element && <>{' '}<button type="button" className="tour-hint__assist" onClick={() => fillField(element, step.assist!.value)}>{step.assist!.label}</button></>}
      </p>
    </div>}
  </>;
}

/* ── The cards that open and close a run ──────────────────────────────────── */

function Card({ art, kicker, title, body, primary, onPrimary, secondary, onSecondary }: {
  art: string;
  kicker: string;
  title: string;
  body: string;
  primary: string;
  onPrimary: () => void;
  secondary?: string;
  onSecondary?: () => void;
}) {
  const id = useId();
  const go = useRef<HTMLButtonElement>(null);
  const card = useRef<HTMLElement>(null);
  useEffect(() => { go.current?.focus(); }, []);
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'Escape') { (onSecondary ?? onPrimary)(); return; }
    if (event.key !== 'Tab') return;
    // The page behind is covered, so Tab stays among the card's own buttons.
    const stops = Array.from(card.current?.querySelectorAll<HTMLElement>('button') ?? []);
    const first = stops[0];
    const last = stops[stops.length - 1];
    if (!first || !last) return;
    if (event.shiftKey ? document.activeElement === first : document.activeElement === last) {
      event.preventDefault();
      (event.shiftKey ? last : first).focus();
    }
  };
  // The letter's layout: the words on a card, and the mint button under it, as wide.
  return <div className="tour-veil" onKeyDown={onKeyDown}>
    <section className="tour-card" ref={card} role="dialog" aria-modal="true" aria-labelledby={`${id}-title`} aria-describedby={`${id}-body`}>
      <div className="tour-card__paper">
        <img className="tour-card__art" src={art} alt="" />
        <p className="tour-card__kicker">{kicker}</p>
        <h2 id={`${id}-title`}>{title}</h2>
        <p className="tour-card__body" id={`${id}-body`}>{body}</p>
      </div>
      <button type="button" className="tour-card__go" ref={go} onClick={onPrimary}>{primary}</button>
      {secondary && onSecondary && <button type="button" className="tour-card__skip" onClick={onSecondary}>{secondary}</button>}
    </section>
  </div>;
}

/* ── The run ──────────────────────────────────────────────────────────────── */

/**
 * Draws the run of `plan` that is under way, on whatever screen of the practice
 * dashboard is showing. `onLeave` takes the person to their own dashboard: it is
 * what Skip does at any point, and what the last card's button does.
 */
export function TourLayer({ plan, who, onLeave }: { plan: TourPlan; who: string; onLeave: () => void }) {
  const run = usePractice();
  const active = run.plan === plan.id;
  const demo = plan.kind === 'demo';
  const step = active && run.phase === 'steps' ? plan.steps[run.step] : undefined;
  const { box, element } = useTarget(step ? step.targets(run.facts) : []);
  const [away, setAway] = useState(false);
  const finished = active && run.phase === 'done';
  const [closing, setClosing] = useState(false);

  // The last press shows what it did (the post is in, the chart has changed) before the closing card covers it.
  useEffect(() => {
    setClosing(false);
    if (!finished) return;
    const timer = window.setTimeout(() => setClosing(true), OUTRO_AFTER_MS);
    return () => window.clearTimeout(timer);
  }, [finished]);

  // Once somebody has begun a run, it is not offered to them again; a demo watched to its end is gone for good.
  useEffect(() => { if (active) markPracticeSeen(plan.id, who); }, [active, plan.id, who]);
  useEffect(() => { if (finished && demo) setPracticeStatus(plan.id, who, 'done'); }, [finished, demo, plan.id, who]);

  // What the hint points at can blink out while a screen changes; only a real absence is said.
  // Further down this same page is not an absence: it is being brought into view.
  useEffect(() => {
    setAway(false);
    if (!step || box || element) return;
    const timer = window.setTimeout(() => setAway(true), AWAY_AFTER_MS);
    return () => window.clearTimeout(timer);
  }, [step, box, element]);

  // What a hint points at can be pinned where the bar is (a phone's dock tab, under the bar). Scrolling cannot
  // bring that out, so the bar moves up to sit just above it, and says the hint itself from there.
  const bar = useRef<HTMLDivElement>(null);
  const [lift, setLift] = useState(0);
  useEffect(() => {
    if (!step || !element) { setLift(0); return; }
    const measure = () => {
      const node = bar.current;
      if (!node) return;
      // Where the bar rests, whatever it has been moved by: its place across from its box, its place down from its layout.
      const across = node.getBoundingClientRect();
      const restTop = node.offsetTop;
      const target = element.getBoundingClientRect();
      const covered = target.height > 0 && target.left < across.right && target.right > across.left && target.bottom > restTop && target.top < window.innerHeight - 4;
      setLift(covered && pinned(element) ? Math.max(0, Math.round(restTop + node.offsetHeight - target.top + 10)) : 0);
    };
    measure();
    const timer = window.setInterval(measure, 200);
    return () => window.clearInterval(timer);
  }, [step, element]);

  // While the bar is up, a dashboard that scrolls gets room under its last row (tour.css), so nothing ends up behind the bar.
  const barUp = active && (finished ? !plan.outro || !closing : run.phase === 'steps' && !!step);
  useEffect(() => {
    if (!barUp) return;
    document.documentElement.classList.add('tour-on');
    return () => document.documentElement.classList.remove('tour-on');
  }, [barUp]);

  if (!active) return null;
  const leave = () => {
    markPracticeSeen(plan.id, who);
    endPractice();
    onLeave();
  };

  if (run.phase === 'intro' && plan.intro) {
    return createPortal(<Card
      art={plan.intro.art}
      kicker={plan.words?.introKicker ?? 'Sample data · about a minute'}
      title={plan.intro.title}
      body={plan.intro.body}
      primary={plan.intro.start}
      onPrimary={startPractice}
      secondary={plan.skip}
      onSecondary={leave}
    />, document.body);
  }
  if (plan.outro && (closing || (!finished && !step))) {
    return createPortal(<Card
      art={plan.outro.art}
      kicker={plan.words?.outroKicker ?? 'Practice run finished'}
      title={plan.outro.title}
      body={plan.outro.body}
      primary={plan.outro.leave}
      onPrimary={leave}
    />, document.body);
  }

  const total = plan.steps.length;
  // With no closing card, the bar stays once the run is done: it says so, and holds the way to their own dashboard.
  const after = finished && !plan.outro ? plan.after : undefined;
  // One landmark for the whole layer, so the hint's own button sits inside it as the bar's do.
  const lifted = !!step && lift > 0;
  return createPortal(<div className="tour" role="region" aria-label={plan.words?.name ?? 'Practice run'} data-plan={plan.id}>
    {step && box && <Hint step={step} box={box} element={element} ringOnly={lifted} />}
    <div className={`tour-bar${lifted ? ' is-lifted' : ''}${after ? ' is-done' : ''}`} ref={bar} style={lifted ? { translate: `0 ${-lift}px` } : undefined}>
      <div className="tour-bar__words">
        <b>{plan.words?.bar ?? 'Practice run · sample data'}</b>
        <p>{after ? after.line : lifted ? step.hint : step && away ? step.away(run.facts) : plan.task}</p>
        {/* Each hint as it arrives, for a screen reader: the bar is there from the first hint to the last, so the change is heard. */}
        <p className="sr-only" role="status">{step ? (away ? step.away(run.facts) : step.hint) : ''}</p>
      </div>
      {after
        ? <button type="button" className="tour-offer__start" onClick={leave}>{after.leave}</button>
        : <>
          <ol className="tour-bar__steps" aria-label={step ? `Step ${run.step + 1} of ${total}` : `All ${total} steps done`}>
            {plan.steps.map((item, index) => <li key={item.id} className={!step || index < run.step ? 'is-done' : index === run.step ? 'is-now' : undefined} />)}
          </ol>
          <button type="button" className="tour-bar__skip" aria-label={plan.skip} onClick={leave}>Skip</button>
        </>}
    </div>
  </div>, document.body);
}

/* ── The offer, on the real dashboard ─────────────────────────────────────── */

/**
 * The practice run, offered on somebody's own dashboard: once in a dock tab at
 * the foot of the page, and from then on as a small dock tab in the corner, so
 * it is there when they want it and never in the way when they don't.
 */
export function TourOffer({ plan, who, onStart }: { plan: TourPlan; who: string; onStart: () => void }) {
  if (plan.kind === 'demo') return <DemoOffer plan={plan} who={who} onStart={onStart} />;
  return <PracticeOffer plan={plan} who={who} onStart={onStart} />;
}

/**
 * A demo on somebody's own dashboard (2026-11-17): offered once in the dock
 * tab at the foot of the page; turned down or left part-way, it stays as a
 * small "Demo" tab with a cross that takes it off for good; watched to the end,
 * it is gone.
 */
function DemoOffer({ plan, who, onStart }: { plan: TourPlan; who: string; onStart: () => void }) {
  const [status, setStatus] = useState<PracticeStatus>(() => practiceStatus(plan.id, who));
  useEffect(() => { if (practiceState().plan === plan.id) endPractice(); }, [plan.id]);
  const words = plan.words ?? {};
  const start = () => { markPracticeSeen(plan.id, who); onStart(); };
  if (status === 'done' || status === 'removed') return null;
  if (status === 'skipped') {
    return createPortal(<div className="tour-again-group" role="region" aria-label={words.name ?? 'Demo'}>
      <button type="button" className="tour-again" onClick={start}>{words.again ?? 'Demo'}</button>
      <button type="button" className="tour-again__remove" aria-label="Remove the demo" onClick={() => { setPracticeStatus(plan.id, who, 'removed'); setStatus('removed'); }}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m7 7 10 10M17 7 7 17" /></svg>
      </button>
    </div>, document.body);
  }
  return createPortal(<div className="tour-offer" role="region" aria-label={words.name ?? 'Demo'}>
    <div className="tour-bar__words">
      <b>{words.offerLead ?? 'New here?'}</b>
      <p>{words.offerLine ?? 'Watch a quick demo on sample data.'}</p>
    </div>
    <button type="button" className="tour-offer__start" onClick={start}>Start</button>
    <button type="button" className="tour-offer__close" onClick={() => { setPracticeStatus(plan.id, who, 'skipped'); setStatus('skipped'); }}>Not now</button>
  </div>, document.body);
}

function PracticeOffer({ plan, who, onStart }: { plan: TourPlan; who: string; onStart: () => void }) {
  const [offered, setOffered] = useState(() => !practiceSeen(plan.id, who));
  // Back on their own dashboard with a run still open (the Back button, an address typed): that run is over.
  useEffect(() => { if (practiceState().plan === plan.id) endPractice(); }, [plan.id]);
  const start = () => {
    markPracticeSeen(plan.id, who);
    onStart();
  };
  if (!offered) {
    return createPortal(<div role="region" aria-label="Practice run">
      <button type="button" className="tour-again" onClick={start}>Practice run</button>
    </div>, document.body);
  }
  return createPortal(<div className="tour-offer" role="region" aria-label="Practice run">
    <div className="tour-bar__words">
      <b>New here?</b>
      <p>Take a one-minute practice run on sample data.</p>
    </div>
    <button type="button" className="tour-offer__start" onClick={start}>Start</button>
    {/* In words, as Proovd's ways out are, never a bare cross. */}
    <button type="button" className="tour-offer__close" onClick={() => { markPracticeSeen(plan.id, who); setOffered(false); }}>Not now</button>
  </div>, document.body);
}
