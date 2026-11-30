/**
 * "Set your plans" on a desktop screen, in the founder flow.
 *
 * The page the owner approved on 2026-11-30 (version 2 of the plans mockups, "at the
 * end"): one centred column that scrolls as a page under Proovd's own drawn scroll bar,
 * with Next held at its foot. Plan tabs (the highlighted plan's name in Proovd green),
 * then the plan's name; its campaign and regular prices beside how often they are
 * billed (every month, every year, or the Founder's own words); who it is for; then the
 * perks, written as lines: a tick, the perk's words (they wrap), and a quieter "Describe
 * feature (optional)" line that opens while you are on it. Enter starts the next perk,
 * and the page follows a new perk so "Add a perk" stays where your hand is. At the end
 * of the plan: a switch to make it the highlighted plan, and Remove.
 *
 * A new draft has one plan; "Add plan" makes up to three. Next is grey until every plan
 * will save, and a click on the grey Next opens the first thing still missing. Preview
 * live folds the editor into the campaign's plan cards and back.
 *
 * The page is composed on a 1440×900 screen and scales as one picture (--u in
 * plans-desk.css). Phones keep PlansPhone.
 */
import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { flushSync } from 'react-dom';
import { motionLive } from '../../components/anim.js';
import { FlowBackButton, FlowPageHeader } from './FlowMobileChrome.js';
import { HelpDrawer } from './FlowPage.js';
import { MIN_PLAN_CENTS, MIN_PLAN_PRICE, missingPlanField, type PhonePlan } from './PlansPhone.js';
import { PlansPreview } from './PlansPreview.js';
import { joinPerk, splitPerk } from './perkLine.js';
import { DEFAULT_BILLING, billingToSave, customBilling, customBillingWords, isBothBilling, isCustomBilling, priceSuffix, yearlyPrice } from './billing.js';
import { PlansBilledMenu } from './PlansBilledMenu.js';
import './plans-desk.css';

type Field = NonNullable<ReturnType<typeof missingPlanField>>;

/** The parts of the vendored GSAP runtime this page uses. */
type Vars = Record<string, unknown>;
type Timeline = {
  from: (targets: unknown, vars: Vars, position?: number | string) => Timeline;
  to: (targets: unknown, vars: Vars, position?: number | string) => Timeline;
  fromTo: (targets: unknown, from: Vars, to: Vars, position?: number | string) => Timeline;
};
type Gsap = {
  to: (targets: unknown, vars: Vars) => unknown;
  from: (targets: unknown, vars: Vars) => unknown;
  fromTo: (targets: unknown, from: Vars, to: Vars) => unknown;
  timeline: (vars?: Vars) => Timeline;
};

/** The editor's own pieces, which make way for the preview (the Preview live switch stays). */
const EDITOR = '.plans-desk__title, .plans-desk__tabs, .plans-desk__form, .plans-desk__error, .plans-desk__next, .plans-desk__back, .plans-desk__rail';
/** A plan card's look as it forms, and the same card at rest on the campaign page. */
const SHELL_CLEAR = { backgroundColor: 'rgba(252, 255, 253, 0)', boxShadow: 'inset 0px 0px 0px 1px rgba(185, 216, 200, 0)' };
const SHELL_CARD = { backgroundColor: 'rgba(252, 255, 253, 1)', boxShadow: 'inset 0px 0px 0px 1px rgba(185, 216, 200, 1)' };
const SHELL_HIGHLIGHT = { backgroundColor: 'rgba(252, 255, 253, 1)', boxShadow: 'inset 0px 0px 0px 2px rgba(65, 237, 152, 1)' };
const SHELL_HIGHLIGHT_CLEAR = { backgroundColor: 'rgba(252, 255, 253, 0)', boxShadow: 'inset 0px 0px 0px 2px rgba(65, 237, 152, 0)' };
/** GSAP while motion is on; nothing (so everything just appears) otherwise. */
const motion = (): Gsap | null => (motionLive() ? (window as unknown as { gsap?: Gsap }).gsap ?? null : null);
const reducedMotion = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;

/** RewardsStep's money pattern, so "At least $X" agrees with what will save. */
const MONEY = /^\s*\$?\s*(\d+)(?:\.(\d{1,2}))?\s*$/;
function cents(value: string | undefined): number | null {
  const match = MONEY.exec(value ?? '');
  if (!match) return null;
  return Number(match[1]) * 100 + Number(`${match[2] ?? ''}00`.slice(0, 2));
}
/** A price as typed: a decimal comma becomes a point, anything else but digits goes. */
function typedMoney(value: string): string {
  return value.replace(/[,٫]/g, '.').replace(/[^\d.]/g, '');
}
const plain = (price: string | undefined) => (price ?? '').replace('$', '');

/** Safari without field-sizing: a perk's words grow the line as they wrap. */
const growsItself = typeof CSS !== 'undefined' && CSS.supports?.('field-sizing', 'content') === true;
function grow(field: HTMLTextAreaElement | null) {
  if (!field || growsItself) return;
  field.style.height = '0px';
  field.style.height = `${field.scrollHeight}px`;
}

const PERK_EXAMPLES = ['e.g. Early access to new features', 'e.g. Priority support', 'e.g. A private Discord with the team'];
const TITLE = ['Set', 'your', 'plans'];

export function PlansDesk({ campaignId, plans, busy, error, held, locked = false, lockedNote, onPatch, onPatchAt, onRemoveAt, onHighlight, onAdd, onNext, onRemove, onBack }: {
  campaignId: string; plans: PhonePlan[]; busy: boolean; error: string | null; held: boolean;
  /** Past editing (in review or live): the plans show read-only with `lockedNote`, and Next just moves on. */
  locked?: boolean; lockedNote?: string;
  onPatch: (patch: Partial<PhonePlan>) => void; onPatchAt?: (index: number, patch: Partial<PhonePlan>) => void;
  onRemoveAt?: (index: number) => void; onHighlight?: (index: number) => void;
  onAdd: () => void; onNext: () => void; onRemove: () => void; onBack: () => void;
}) {
  const count = plans.length;
  const [selected, setSelected] = useState(0);
  const [flagged, setFlagged] = useState<Field | null>(null);
  const cur = Math.min(selected, Math.max(0, count - 1));
  const plan = plans[cur] ?? { title: '', price: '', afterLaunchPrice: '', billing: DEFAULT_BILLING, body: '', commitment: '', date: '' };
  const highlighted = count > 1 ? 1 : 0;
  const complete = plans.every((p) => !missingPlanField(p)) || locked;
  const patch = (value: Partial<PhonePlan>) => (onPatchAt ? onPatchAt(cur, value) : onPatch(value));

  const root = useRef<HTMLElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const rail = useRef<HTMLSpanElement>(null);
  const tabs = useRef<HTMLDivElement>(null);
  const pill = useRef<HTMLSpanElement>(null);
  const form = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const next = useRef<HTMLButtonElement>(null);
  const entered = useRef(false);
  const removedAt = useRef<number | null>(null);
  const lastCur = useRef(cur);
  const focusAfter = useRef<{ selector: string; follow?: string } | null>(null);
  const fresh = useRef<number | null>(null);
  const wasComplete = useRef(complete);
  // Preview live: `preview` is the switch; `showPreview` keeps the cards on the page while they fold back.
  const [preview, setPreview] = useState(false);
  const [showPreview, setShowPreview] = useState(false);
  const morphing = useRef(false);
  const origins = useRef<DOMRect[]>([]);
  const pendingOpen = useRef(false);

  const price = cents(plan.price);
  const later = cents(plan.afterLaunchPrice);
  const low = Boolean(plan.afterLaunchPrice?.trim()) && price !== null && price > 0 && (later === null || later < price);
  // Every plan starts at $15; the hint waits until the price field is left, or Next sends you back to it.
  const [priceTyping, setPriceTyping] = useState(false);
  const priceLow = Boolean(plan.price.trim()) && price !== null && price < MIN_PLAN_CENTS && (!priceTyping || flagged === 'price');
  const lines = plan.body.split('\n');
  const billing = plan.billing || DEFAULT_BILLING;
  const suffix = priceSuffix(billingToSave(billing), true);

  /* ---------- the tabs' mint marker ---------- */
  const placePill = (animate: boolean) => {
    const marker = pill.current, tab = tabs.current?.querySelector<HTMLElement>(`[data-tab="${cur}"]`);
    if (!marker || !tab) return;
    const g = animate ? motion() : null;
    if (g) g.to(marker, { x: tab.offsetLeft, width: tab.offsetWidth, duration: .55, ease: 'back.out(1.3)' });
    else { marker.style.transform = `translateX(${tab.offsetLeft}px)`; marker.style.width = `${tab.offsetWidth}px`; }
  };
  useLayoutEffect(() => {
    const moved = lastCur.current !== cur;
    placePill(moved && entered.current);
    if (moved && entered.current) {
      const g = motion(), direction = cur > lastCur.current ? 1 : -1;
      const pieces = form.current ? Array.from(form.current.children) : [];
      if (g && pieces.length) g.fromTo(pieces, { x: 22 * direction, opacity: 0 }, { x: 0, opacity: 1, duration: .6, stagger: .04, ease: 'power4.out', clearProps: 'transform,opacity' });
    }
    lastCur.current = cur;
  });
  useEffect(() => {
    const onResize = () => placePill(false);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  });

  /* ---------- the entrance, once the plans guide is out of the way ---------- */
  useLayoutEffect(() => {
    if (held || entered.current) return;
    entered.current = true;
    placePill(false);
    const g = motion(), page = root.current;
    if (!g || !page) return;
    const q = (selector: string) => Array.from(page.querySelectorAll(selector));
    // "Set your plans" comes first, its words rising out of their line; then everything else rises from just
    // below into its place, top to bottom, quick and smooth (owner, 2026-11-30).
    const tl = g.timeline({ defaults: { ease: 'power3.out' } });
    tl.from(q('.plans-desk__title .w > span'), { yPercent: 110, duration: .55, stagger: .06 }, 0)
      .from([...q('.plans-desk__switch, .plans-desk__tabs'), ...(form.current ? Array.from(form.current.children) : []), ...q('.plans-desk__next')],
        { y: 22, opacity: 0, duration: .45, stagger: .04, clearProps: 'transform,opacity' }, .3)
      // Back is pinned by the flow's shared rule (flow-back.css), so it only fades in.
      .from(q('.plans-desk__back'), { opacity: 0, duration: .4, ease: 'power2.out' }, .5);
    // No cleanup: StrictMode's rehearsal unmount would otherwise finish the entrance before it is seen.
  }, [held]);

  /* ---------- a plan added or removed: show the right one ---------- */
  const seen = useRef(count);
  useLayoutEffect(() => {
    const before = seen.current;
    seen.current = count;
    if (count === before) return;
    if (count < before) setSelected(Math.max(0, (removedAt.current ?? 1) - 1));
    removedAt.current = null;
  }, [count]);

  /* ---------- the page's own scroll bar: a pale track and a short dark thumb, as the dashboard's ---------- */
  const syncRail = () => {
    const page = scroller.current, bar = rail.current, thumb = bar?.firstElementChild as HTMLElement | null;
    if (!page || !bar || !thumb) return;
    const max = page.scrollHeight - page.clientHeight;
    bar.classList.toggle('is-idle', max <= 1);
    const room = bar.clientHeight - thumb.offsetHeight;
    thumb.style.transform = `translateY(${max > 0 ? Math.round((page.scrollTop / max) * room) : 0}px)`;
  };
  useLayoutEffect(syncRail);
  useEffect(() => {
    const page = scroller.current, bar = rail.current;
    if (!page || !bar) return;
    page.addEventListener('scroll', syncRail, { passive: true });
    const sizes = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(syncRail);
    if (sizes && page.firstElementChild) sizes.observe(page.firstElementChild);
    window.addEventListener('resize', syncRail);
    // Take hold anywhere on the bar: the thumb jumps there and follows the pointer.
    const onDown = (event: PointerEvent) => {
      event.preventDefault();
      bar.classList.add('is-held');
      try { bar.setPointerCapture(event.pointerId); } catch { /* the drag still works while the pointer is over the bar */ }
      const thumb = bar.firstElementChild as HTMLElement;
      const to = (y: number) => {
        const box = bar.getBoundingClientRect(), room = box.height - thumb.offsetHeight;
        page.scrollTop = Math.max(0, Math.min(1, (y - box.top - thumb.offsetHeight / 2) / Math.max(1, room))) * (page.scrollHeight - page.clientHeight);
      };
      to(event.clientY);
      const move = (e: PointerEvent) => to(e.clientY);
      const up = () => { bar.classList.remove('is-held'); bar.removeEventListener('pointermove', move); bar.removeEventListener('pointerup', up); bar.removeEventListener('pointercancel', up); };
      bar.addEventListener('pointermove', move);
      bar.addEventListener('pointerup', up);
      bar.addEventListener('pointercancel', up);
    };
    bar.addEventListener('pointerdown', onDown);
    return () => { page.removeEventListener('scroll', syncRail); sizes?.disconnect(); window.removeEventListener('resize', syncRail); bar.removeEventListener('pointerdown', onDown); };
  });

  /**
   * Keep `el` between the top of the page and Next for a moment, following it as it grows:
   * the page scrolls with a new perk so "Add a perk" stays where your hand is.
   */
  const follow = (el: Element | null | undefined, ms = 420) => {
    const page = scroller.current, foot = next.current;
    if (!page || !el || !foot) return;
    const end = performance.now() + ms;
    const step = () => {
      const box = el.getBoundingClientRect(), view = page.getBoundingClientRect();
      const floor = foot.getBoundingClientRect().top - view.height * .03, ceiling = view.top + view.height * .12;
      if (box.bottom > floor) page.scrollTop += box.bottom - floor;
      else if (box.top < ceiling) page.scrollTop -= ceiling - box.top;
      if (!reducedMotion() && performance.now() < end) requestAnimationFrame(step);
    };
    step();
  };

  /* ---------- a field to focus after the render that adds it ---------- */
  useEffect(() => {
    const target = focusAfter.current;
    focusAfter.current = null;
    fresh.current = null;
    if (!target) return;
    const field = root.current?.querySelector<HTMLElement>(target.selector);
    field?.focus({ preventScroll: true });
    if (field instanceof HTMLTextAreaElement || field instanceof HTMLInputElement) field.setSelectionRange(field.value.length, field.value.length);
    follow(target.follow ? root.current?.querySelector(target.follow) : field?.closest('.plans-desk__perk') ?? field);
  });

  /* ---------- a perk's words wrap: its line grows with them ---------- */
  useLayoutEffect(() => { list.current?.querySelectorAll<HTMLTextAreaElement>('textarea').forEach(grow); });

  /* ---------- Next turns mint the moment the last thing is filled in ---------- */
  useLayoutEffect(() => {
    const was = wasComplete.current;
    wasComplete.current = complete;
    const fill = next.current?.querySelector<HTMLElement>('.plans-desk__next-fill');
    const label = next.current?.querySelector<HTMLElement>('.plans-desk__next-label');
    if (!fill || !label) return;
    const g = motion();
    if (complete && !was && g && entered.current) {
      g.fromTo(fill, { clipPath: 'inset(0 100% 0 0)' }, { clipPath: 'inset(0 0% 0 0)', duration: .6, ease: 'power3.inOut' });
      g.fromTo(label, { y: 0 }, { keyframes: [{ y: -34, duration: .18, ease: 'power2.in' }, { y: 34, duration: 0 }, { y: 0, duration: .5, ease: 'back.out(2.4)' }] });
    } else {
      fill.style.clipPath = complete ? 'inset(0 0% 0 0)' : 'inset(0 100% 0 0)';
    }
  }, [complete]);

  /* ---------- Preview live: the plans break out into the campaign's cards ---------- */
  /** Where each plan lives in the editor: the plan being edited is the whole form, the others are their tabs. */
  const measureOrigins = () => plans.map((_, i) => {
    const el = i === cur ? form.current : tabs.current?.querySelector<HTMLElement>(`[data-tab="${i}"]`);
    return el?.getBoundingClientRect() ?? new DOMRect();
  });
  /** One empty card outline per plan, laid over the page, that travels between the editor and the preview. */
  const shells = (from: DOMRect[], look: (i: number) => Vars, radius: number) => {
    const layer = document.createElement('div');
    layer.className = 'plans-desk__shells';
    layer.setAttribute('aria-hidden', 'true');
    root.current?.appendChild(layer);
    const els = from.map((rect, i) => {
      const el = document.createElement('div');
      el.className = 'plans-desk__shell';
      Object.assign(el.style, { left: `${rect.left}px`, top: `${rect.top}px`, width: `${rect.width}px`, height: `${rect.height}px`, borderRadius: `${radius}px` });
      Object.assign(el.style, look(i));
      layer.appendChild(el);
      return el;
    });
    return { layer, els };
  };
  const unit = () => Math.min(window.innerWidth / 1440, window.innerHeight / 900);
  const openPreview = () => {
    if (morphing.current || preview) return;
    origins.current = measureOrigins();
    pendingOpen.current = true;
    setPreview(true);
    setShowPreview(true);
  };
  // Once the preview's cards are on the page: the form folds into its plan's card while the other tabs grow into theirs.
  useLayoutEffect(() => {
    if (!pendingOpen.current || !showPreview) return;
    pendingOpen.current = false;
    const page = root.current, g = motion();
    if (!page) return;
    if (!g) { page.dataset.covered = ''; return; }
    const cards = Array.from(page.querySelectorAll<HTMLElement>('.plans-preview__card'));
    const head = page.querySelector<HTMLElement>('.plans-preview header');
    const targets = cards.map((card) => card.getBoundingClientRect());
    morphing.current = true;
    cards.forEach((card) => { card.style.visibility = 'hidden'; });
    const hl = (i: number) => cards[i]?.dataset.highlighted === 'true';
    const { layer, els } = shells(targets.map((rect, i) => origins.current[i] ?? rect), (i) => (hl(i) ? SHELL_HIGHLIGHT_CLEAR : SHELL_CLEAR), 14 * unit());
    const tl = g.timeline({ onComplete: () => {
      layer.remove();
      cards.forEach((card) => { card.style.visibility = ''; });
      page.dataset.covered = '';
      morphing.current = false;
      g.from(cards.flatMap((card) => Array.from(card.children)), { y: 14, opacity: 0, duration: .55, stagger: .025, ease: 'power3.out', clearProps: 'transform,opacity' });
    } });
    tl.to(page.querySelectorAll(EDITOR), { opacity: 0, y: -10, duration: .32, stagger: .03, ease: 'power2.in' }, 0);
    els.forEach((el, i) => {
      const to = targets[i]!;
      tl.to(el, { left: to.left, top: to.top, width: to.width, height: to.height, borderRadius: 28, ...(hl(i) ? SHELL_HIGHLIGHT : SHELL_CARD), duration: .9, ease: 'expo.inOut' }, .08 + i * .075);
    });
    if (head) tl.fromTo(head, { opacity: 0, y: 26 }, { opacity: 1, y: 0, duration: .75, ease: 'power3.out' }, .5);
  }, [showPreview]);
  /** The cards fold back: each into its tab, the edited plan into the form, and the editor returns. */
  const closePreview = () => {
    if (morphing.current || !preview) return;
    setPreview(false);
    const page = root.current, g = motion();
    if (!page) return;
    delete page.dataset.covered;
    if (!g) { setShowPreview(false); return; }
    const cards = Array.from(page.querySelectorAll<HTMLElement>('.plans-preview__card'));
    const head = page.querySelector<HTMLElement>('.plans-preview header');
    const from = cards.map((card) => card.getBoundingClientRect());
    const targets = measureOrigins();
    morphing.current = true;
    const hl = (i: number) => cards[i]?.dataset.highlighted === 'true';
    const { layer, els } = shells(from, (i) => (hl(i) ? SHELL_HIGHLIGHT : SHELL_CARD), 28);
    cards.forEach((card) => { card.style.visibility = 'hidden'; });
    const tl = g.timeline({ onComplete: () => { layer.remove(); morphing.current = false; setShowPreview(false); } });
    if (head) tl.to(head, { opacity: 0, y: -14, duration: .3, ease: 'power2.in' }, 0);
    els.forEach((el, i) => {
      const to = targets[i] ?? from[i]!;
      tl.to(el, { left: to.left, top: to.top, width: to.width, height: to.height, borderRadius: 14 * unit(), ...(hl(i) ? SHELL_HIGHLIGHT_CLEAR : SHELL_CLEAR), duration: .8, ease: 'expo.inOut' }, .04 + i * .06);
    });
    tl.fromTo(page.querySelectorAll(EDITOR), { opacity: 0, y: 12 }, { opacity: 1, y: 0, duration: .6, stagger: .04, ease: 'power3.out', clearProps: 'opacity,transform' }, .5);
  };
  useEffect(() => {
    if (!preview) return;
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') closePreview(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  /* ---------- actions ---------- */
  const select = (index: number) => { if (index !== cur) { setFlagged(null); setSelected(index); } };
  const addPlan = () => {
    onAdd();
    setSelected(count);
    setFlagged(null);
    scroller.current?.scrollTo?.({ top: 0 });
    focusAfter.current = { selector: '[data-plan-field="name"]' };
  };
  const removeCur = () => {
    removedAt.current = cur;
    setFlagged(null);
    if (onRemoveAt) onRemoveAt(cur); else onRemove();
  };
  /** Highlighting moves this plan into the highlighted place; the page follows it there. The highlighted plan's own switch stays on. */
  const highlightCur = (control: HTMLElement) => {
    if (cur === highlighted) {
      const g = motion();
      if (g) g.fromTo(control, { x: 0 }, { keyframes: [{ x: -4, duration: .06 }, { x: 4, duration: .07 }, { x: 0, duration: .1 }] });
      return;
    }
    onHighlight?.(cur);
    setSelected(highlighted);
    const g = motion();
    if (g) requestAnimationFrame(() => {
      const tab = tabs.current?.querySelector(`[data-tab="${highlighted}"] span`);
      if (tab) g.from(tab, { scale: .8, opacity: .4, duration: .5, ease: 'back.out(3)' });
    });
  };
  /** The grey Next: open the first plan that is missing something, at that field. */
  const goToMissing = () => {
    const index = plans.findIndex((p) => missingPlanField(p));
    if (index < 0) return;
    const field = missingPlanField(plans[index]!)!;
    const g = motion();
    if (g && next.current) g.fromTo(next.current, { x: 0 }, { keyframes: [{ x: -7, duration: .06 }, { x: 6, duration: .07 }, { x: -4, duration: .07 }, { x: 0, duration: .1 }] });
    flushSync(() => { setSelected(index); setFlagged(field); });
    const input = root.current?.querySelector<HTMLElement>(`[data-plan-field="${field}"]`);
    input?.focus({ preventScroll: true });
    input?.closest('.plans-desk__field, .plans-desk__perk')?.scrollIntoView?.({ block: 'center', behavior: reducedMotion() ? 'auto' : 'smooth' });
    // A price under the minimum keeps saying why while the caret sits in it, until it is changed.
    if (field === 'price') setPriceTyping(false);
    const box = input?.closest<HTMLElement>('.plans-desk__box');
    if (g && box) g.fromTo(box, { x: -7 }, { x: 0, duration: .55, ease: 'elastic.out(1.2,.3)' });
    window.setTimeout(() => setFlagged((current) => (current === field ? null : current)), 2400);
  };

  /* ---------- how often it is billed ---------- */
  const chooseBilling = (choice: string) => {
    patch({ billing: choice === 'custom' ? customBilling('') : choice });
    if (choice === 'custom') focusAfter.current = { selector: '[data-plan-field="billing"]' };
  };

  /* ---------- perks ---------- */
  const setPerk = (i: number, name: string, detail: string) => patch({ body: lines.map((line, j) => (j === i ? joinPerk(name, detail) : line)).join('\n') });
  /** A new perk after `after` (or at the end): it slides open with the caret in it, and the page follows. */
  const addPerk = (after: number | null = null) => {
    const at = after === null ? lines.length : after + 1;
    patch({ body: [...lines.slice(0, at), '', ...lines.slice(at)].join('\n') });
    fresh.current = at;
    focusAfter.current = { selector: `[data-perk="${at}"]`, ...(after === null ? { follow: '.plans-desk__add-perk' } : {}) };
  };
  const removePerk = (i: number) => {
    patch({ body: lines.filter((_, j) => j !== i).join('\n') });
    focusAfter.current = { selector: `[data-perk="${Math.max(0, i - 1)}"]` };
  };
  /** Empty perks are tidied away once focus leaves the list (one empty row always stays). */
  const tidyPerks = (related: EventTarget | null) => {
    if (related instanceof Node && list.current?.contains(related)) return;
    const kept = lines.filter((line) => line.trim()).join('\n');
    if (kept !== plan.body) patch({ body: kept });
  };

  // Return moves on. In a perk it starts the next perk; on an empty last perk of a finished plan it moves to the next plan, or Next.
  const onKeyDown = (event: ReactKeyboardEvent<HTMLElement>) => {
    const target = event.target;
    if (event.nativeEvent.isComposing || !(target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement)) return;
    const perkAt = target.dataset.perk ?? target.dataset.perkDetail;
    if (event.key === 'Backspace' && target.dataset.perk !== undefined && !target.value && lines.length > 1) {
      const i = Number(target.dataset.perk);
      if (!splitPerk(lines[i] ?? '').detail.trim()) { event.preventDefault(); removePerk(i); }
      return;
    }
    if (event.key !== 'Enter') return;
    event.preventDefault();
    if (perkAt !== undefined) {
      const i = Number(perkAt);
      const { name } = splitPerk(lines[i] ?? '');
      if (name.trim()) return addPerk(i);
      if (i === lines.length - 1 && !missingPlanField(plan)) {
        if (cur < count - 1) { select(cur + 1); focusAfter.current = { selector: '[data-plan-field="name"]' }; } else next.current?.focus();
        return;
      }
      root.current?.querySelector<HTMLElement>(`[data-perk="${i + 1}"]`)?.focus();
      return;
    }
    const fields = Array.from(root.current?.querySelectorAll<HTMLElement>('.plans-desk__form input, .plans-desk__form textarea') ?? []).filter((el) => !el.dataset.perkDetail);
    fields[fields.indexOf(target) + 1]?.focus();
  };

  const needed = (field: Field) => flagged === field ? <span className="plans-desk__needed">Needed to continue</span> : null;
  const name = plan.title.trim() || `Plan ${cur + 1}`;

  return <section className="plans-desk" ref={root} data-held={held && !entered.current ? '' : undefined} data-plan-count={count} onKeyDown={onKeyDown}>
    <FlowPageHeader as="header" className="plans-desk__header"><img src="/assets/proovd-logo.svg" alt="Proovd" /><HelpDrawer pageId="rewards" param={campaignId} trigger={<button type="button">HELP</button>} /></FlowPageHeader>
    <FlowBackButton className="plans-desk__back" inert={preview} onClick={onBack}>
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20 12H4m7-7-7 7 7 7" /></svg>Back
    </FlowBackButton>
    <div className="plans-desk__scroll" ref={scroller}>
      <div className="plans-desk__column">
        <div className="plans-desk__head">
          <h1 className="plans-desk__title" aria-label="Set your plans" inert={preview}>
            {TITLE.map((word, i) => <span key={word} className="w" aria-hidden="true"><span>{word}</span>{i < TITLE.length - 1 ? ' ' : ''}</span>)}
          </h1>
          <button type="button" className="plans-desk__switch" role="switch" aria-checked={preview} onClick={() => (preview ? closePreview() : openPreview())}>
            Preview live<span className="plans-desk__track" aria-hidden="true" />
          </button>
        </div>

        <div className="plans-desk__tabs" ref={tabs} role="tablist" aria-label="Plans" inert={preview}>
          <span className="plans-desk__pill" ref={pill} aria-hidden="true" />
          {plans.map((p, i) => <button key={i} type="button" role="tab" data-tab={i} id={`plans-desk-tab-${i}`} aria-selected={i === cur} aria-controls="plans-desk-panel"
            className="plans-desk__tab" data-highlighted={(count > 1 && i === highlighted) || undefined} aria-describedby={count > 1 && i === highlighted ? 'plans-desk-highlighted' : undefined} onClick={() => select(i)}>
            <span>{p.title.trim() || `Plan ${i + 1}`}</span>
          </button>)}
          {/* "Add plan" takes the rest of the bar, so it sits centred in the space a new plan would fill. */}
          <span id="plans-desk-highlighted" hidden>Highlighted plan, shown first on your page</span>
          {count < 3 && <button type="button" className="plans-desk__tab plans-desk__tab--add" style={{ gridColumn: `span ${3 - count}` }} aria-label="Add plan" disabled={busy || locked} onClick={addPlan}>+ Add plan</button>}
        </div>

        {locked && lockedNote && <p className="plans-desk__locked" role="note">{lockedNote}</p>}
        <div className="plans-desk__form" ref={form} id="plans-desk-panel" role="tabpanel" aria-labelledby={`plans-desk-tab-${cur}`} inert={preview || locked} data-locked={locked || undefined}>
          <div className="plans-desk__field">
            <div className="plans-desk__label"><span>Plan name</span>{needed('name')}</div>
            <label className="plans-desk__box" data-flag={flagged === 'name' || undefined}>
              <input data-plan-field="name" aria-label="Plan name" placeholder="e.g. Founding Backer" autoComplete="off" value={plan.title} onChange={(event) => patch({ title: event.target.value })} />
            </label>
          </div>

          <div className="plans-desk__field plans-desk__three">
            <div>
              <div className="plans-desk__label"><span>Campaign price</span>{priceLow ? <span className="plans-desk__low" id="plans-desk-price-low">At least {MIN_PLAN_PRICE}</span> : needed('price')}</div>
              <label className="plans-desk__box plans-desk__box--money" data-low={priceLow || undefined} data-flag={(flagged === 'price' && !priceLow) || undefined}>
                <span className="plans-desk__currency" aria-hidden="true">$</span>
                <input data-plan-field="price" aria-label="Campaign price" aria-invalid={priceLow || undefined} aria-describedby={priceLow ? 'plans-desk-price-low' : undefined} inputMode="decimal" autoComplete="off" placeholder="0" value={plain(plan.price)}
                  onFocus={() => setPriceTyping(true)} onBlur={() => setPriceTyping(false)}
                  onChange={(event) => { setPriceTyping(true); patch({ price: typedMoney(event.target.value) }); }} />
                {suffix && <span className="plans-desk__per" aria-hidden="true">{suffix}</span>}
              </label>
            </div>
            <div>
              <div className="plans-desk__label"><span>Price after</span>{low ? <span className="plans-desk__low" id="plans-desk-low">At least ${plain(plan.price).replace(/\.$/, '')}</span> : needed('later')}</div>
              <label className="plans-desk__box plans-desk__box--money" data-low={low || undefined} data-flag={flagged === 'later' || undefined}>
                <span className="plans-desk__currency" aria-hidden="true">$</span>
                <input data-plan-field="later" aria-label="Price after" aria-invalid={low || undefined} aria-describedby={low ? 'plans-desk-low' : undefined} inputMode="decimal" autoComplete="off" placeholder="0" value={plain(plan.afterLaunchPrice)} onChange={(event) => patch({ afterLaunchPrice: typedMoney(event.target.value) })} />
                {suffix && <span className="plans-desk__per" aria-hidden="true">{suffix}</span>}
              </label>
            </div>
            <div>
              <div className="plans-desk__label"><span>Billed</span>{needed('billing')}</div>
              {isCustomBilling(billing)
                ? <label className="plans-desk__box plans-desk__often" data-flag={flagged === 'billing' || undefined}>
                    <input data-plan-field="billing" aria-label="How often it’s billed" placeholder="every 3 months, or once" maxLength={40} autoComplete="off" value={customBillingWords(billing)} onChange={(event) => patch({ billing: customBilling(event.target.value) })} />
                    <button type="button" className="plans-desk__often-undo" aria-label="Back to every month" onClick={() => chooseBilling('month')}>
                      <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="m5 5 10 10M15 5 5 15" /></svg>
                    </button>
                  </label>
                : <PlansBilledMenu value={billing} onChoose={chooseBilling} />}
            </div>
          </div>
          {isBothBilling(billing) && yearlyPrice(plan.price) && <p className="plans-desk__yearly">
            {/* The campaign's yearly price alone (2026-11-30, the owner): the price after is not repeated here. */}
            Yearly: <b>${yearlyPrice(plan.price)}/yr</b>. Backers pick monthly or yearly.
          </p>}

          <div className="plans-desk__field">
            <div className="plans-desk__label"><span>Who this plan is for</span>{needed('for')}</div>
            <label className="plans-desk__box" data-flag={flagged === 'for' || undefined}>
              <input data-plan-field="for" aria-label="Who this plan is for" placeholder="e.g. For early supporters who want the best launch price." autoComplete="off" value={plan.commitment} onChange={(event) => patch({ commitment: event.target.value })} />
            </label>
          </div>

          <div className="plans-desk__perks-head"><span>Perks</span>{flagged === 'feature' ? needed('feature') : <small>{cur > 0 ? `Plus everything in ${plans[cur - 1]?.title.trim() || `Plan ${cur}`}` : `${lines.filter((line) => splitPerk(line).name.trim()).length || 0} ${lines.filter((line) => splitPerk(line).name.trim()).length === 1 ? 'perk' : 'perks'}`}</small>}</div>
          <div className="plans-desk__perks" ref={list} role="group" aria-label="Perks" onBlur={(event) => tidyPerks(event.relatedTarget)}>
            {lines.map((line, i) => {
              const { name: words, detail } = splitPerk(line);
              return <div key={`${cur}:${i}`} className="plans-desk__perk" data-has-detail={detail.trim() ? '' : undefined} data-fresh={fresh.current === i ? '' : undefined} data-flag={(i === 0 && flagged === 'feature') || undefined}>
                <svg className="plans-desk__tick" viewBox="0 0 20 20" fill="none" aria-hidden="true"><circle cx="10" cy="10" r="9" stroke="currentColor" strokeWidth="1.6" opacity=".22" /><path d="m6 10.3 2.6 2.6L14.2 7.4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
                <div className="plans-desk__perk-words">
                  <textarea rows={1} data-perk={i} data-plan-field={i === 0 ? 'feature' : undefined} aria-label={`Perk ${i + 1}`} placeholder={PERK_EXAMPLES[i % PERK_EXAMPLES.length]} enterKeyHint="next" value={words}
                    onChange={(event) => { setPerk(i, event.target.value.replace(/\r?\n/g, ' '), detail); grow(event.target); follow(event.target.closest('.plans-desk__perk'), 0); }}
                    onFocus={(event) => follow(event.target.closest('.plans-desk__perk'), 360)} />
                  <input className="plans-desk__desc" data-perk-detail={i} aria-label={`Describe perk ${i + 1} (optional)`} placeholder="Describe feature (optional)" enterKeyHint="next" autoComplete="off" value={detail}
                    onChange={(event) => setPerk(i, words, event.target.value)} />
                </div>
                {lines.length > 1 && <button type="button" className="plans-desk__perk-remove" aria-label={`Remove perk ${i + 1}`} onClick={() => removePerk(i)}>
                  <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="m5 5 10 10M15 5 5 15" /></svg>
                </button>}
              </div>;
            })}
          </div>
          <button type="button" className="plans-desk__add-perk" onClick={() => addPerk()}><span aria-hidden="true">+</span>Add a perk</button>

          {count > 1 && !locked && <div className="plans-desk__end">
            <label className="plans-desk__setrow">
              <span><b>Highlight this plan</b><small>Shown first on your page</small></span>
              <button type="button" className="plans-desk__setswitch" role="switch" aria-checked={cur === highlighted} aria-label={`Highlight ${name}`} disabled={busy} onClick={(event) => highlightCur(event.currentTarget)} />
            </label>
            <button type="button" className="plans-desk__remove" disabled={busy} onClick={removeCur}>Remove {name}</button>
          </div>}
        </div>
      </div>
    </div>
    <div className="plans-desk__top" aria-hidden="true" />
    <div className="plans-desk__dock">
      {error && <p className="plans-desk__error" role="alert">{error}</p>}
      <button type="button" ref={next} className="plans-desk__next" inert={preview} disabled={busy} aria-disabled={(!complete && !locked) || undefined} onClick={() => (complete || locked ? onNext() : goToMissing())}>
        <span className="plans-desk__next-fill" aria-hidden="true" /><span className="plans-desk__next-label">{busy ? 'Saving…' : 'Next'}</span>
      </button>
    </div>
    <span className="plans-desk__rail is-idle" ref={rail} aria-hidden="true"><span /></span>
    {showPreview && <PlansPreview plans={plans} />}
  </section>;
}
