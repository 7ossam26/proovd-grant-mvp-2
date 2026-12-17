/**
 * "Set your plans" on a phone, in the founder flow (2026-11-26).
 *
 * The owner called the phone page "god awful ... complicated": it did not fit
 * one screen, the star by Highlight was noise, and the page clipped under the
 * top bar and jumped when the keyboard opened. They asked for it to be truly
 * smooth and intuitive, with nothing added just to add it. A design panel
 * settled on this layout, and a review panel refined it (plans-phone.css has
 * the measurements):
 *
 * - Under the title (the guide rests at its right): "Add plan" at the left
 *   and Preview Live at the right, under the guide. With more than one plan,
 *   tabs on the row below pick the one plan shown.
 * - The form is two hairline groups on the page: name, the two prices and who
 *   the plan is for; then what it includes. The last feature row is always an
 *   empty "Add a feature" field (typing there adds one, as in Reminders), and
 *   the feature being typed shows its "Add a description" line under it.
 * - Highlight and Remove plan sit under the form (from two plans), and Next
 *   at the foot. Next turns mint only when every plan will save; a tap on the
 *   grey Next takes you to the first thing still missing.
 * - Only the form's own window scrolls, so nothing slides under the top bar.
 *   While a field is in use the column is pinned between the bar and the
 *   keyboard (keyboardLift's viewport mode, as on Colors and Visuals), the
 *   head folds away in the same frame and the field is placed at once.
 *
 * Campaign setup uses this form below 960px; wider screens get PlansDesk
 * (one centred column, 2026-11-29). The dashboard's shop editor uses the
 * canvas in PlansEditor.tsx.
 */
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { flushSync } from 'react-dom';
import { FlowHeading } from './FlowHeading.js';
import { FlowBackButton, FlowPageHeader } from './FlowMobileChrome.js';
import { HelpDrawer, flowDirection } from './FlowPage.js';
import { PlansPreview } from './PlansPreview.js';
import { PlanFeatures } from './PlanFeatures.js';
import { usePhoneLayout } from './usePhoneLayout.js';
import { joinPerk, splitPerk } from './perkLine.js';
import { billingToSave } from './billing.js';
import { planFormIn, planScrollGlide, planTabsSwap, stageRelayIn } from '../../components/anim.js';
import './plans-phone.css';
import './plans-desktop-editor.css';

/** `billing`: how often it is charged, as billing.ts keeps it while editing. */
export type PhonePlan = { title: string; price: string; afterLaunchPrice?: string; billing?: string; body: string; commitment: string; date: string };
type Field = 'name' | 'price' | 'later' | 'billing' | 'for' | 'feature';

/** RewardsStep's own money pattern (toCents), so mint never meets a save that refuses. */
const MONEY = /^\s*\$?\s*(\d+)(?:\.(\d{1,2}))?\s*$/;
function cents(value: string | undefined): number | null {
  const match = MONEY.exec(value ?? '');
  if (!match) return null;
  return Number(match[1]) * 100 + Number(`${match[2] ?? ''}00`.slice(0, 2));
}

/** Every plan's preorder (campaign) price starts at $15 (owner, 2026-11-29); RewardsStep refuses less on save. */
export const MIN_PLAN_CENTS = 1500;
export const MIN_PLAN_PRICE = '$15';

/** The first thing a plan still needs, in the form's order; null once it will save. */
export function missingPlanField(plan: PhonePlan): Field | null {
  if (!plan.title.trim()) return 'name';
  const price = cents(plan.price);
  if (price === null || price < MIN_PLAN_CENTS) return 'price';
  const later = cents(plan.afterLaunchPrice);
  if (later === null || later < price) return 'later';
  if (billingToSave(plan.billing) === null) return 'billing';
  if (!plan.commitment.trim()) return 'for';
  if (!splitPerk(plan.body.split('\n')[0] ?? '').name.trim()) return 'feature';
  return null;
}

const growsItself = typeof CSS !== 'undefined' && CSS.supports?.('field-sizing', 'content') === true;
/** Safari without field-sizing: a one-row textarea grows with what is typed. */
function grow(field: HTMLTextAreaElement) {
  if (growsItself) return;
  field.style.height = 'auto';
  field.style.height = `${field.scrollHeight}px`;
}
/**
 * The window's edges and its scroller: a hairline at the top once scrolled and
 * at the foot while more is below, and Proovd's own thin rail at the screen's
 * right edge (the dashboard's phone rail, founder-home.css), its thumb
 * following the scroll and hidden while the form fits.
 */
function markEdges(frame: HTMLElement) {
  frame.toggleAttribute('data-scrolled', frame.scrollTop > 0);
  frame.toggleAttribute('data-more', frame.scrollTop + frame.clientHeight < frame.scrollHeight - 1);
  const thumb = frame.parentElement?.querySelector<HTMLElement>('.plans-phone__thumb');
  const rail = thumb?.parentElement;
  if (!thumb || !rail) return;
  const room = frame.scrollHeight - frame.clientHeight;
  rail.classList.toggle('is-idle', room <= 2);
  const travel = Math.max(0, rail.clientHeight - thumb.offsetHeight);
  thumb.style.transform = `translateY(${room > 0 ? (Math.min(Math.max(frame.scrollTop, 0), room) / room) * travel : 0}px)`;
}
/** A price as typed on a phone's decimal pad: a decimal comma (and Arabic digits) become what the save reads. */
function typedMoney(value: string): string {
  return value.replace(/[,٫]/g, '.').replace(/[٠-٩]/g, (digit) => String(digit.charCodeAt(0) - 0x660)).replace(/[^\d.]/g, '');
}

export function PlansPhone({ campaignId, plans, busy, error, held, onPatch, onPatchAt, onRemoveAt, onHighlight, onAdd, onNext, onRemove, onBack }: {
  campaignId: string; plans: PhonePlan[]; busy: boolean; error: string | null; held: boolean;
  onPatch: (patch: Partial<PhonePlan>) => void; onPatchAt?: (index: number, patch: Partial<PhonePlan>) => void;
  onRemoveAt?: (index: number) => void; onHighlight?: (index: number) => void;
  onAdd: () => void; onNext: () => void; onRemove: () => void; onBack: () => void;
}) {
  const count = plans.length;
  const phone = usePhoneLayout();
  const wide = usePhoneLayout('(min-width:960px)');
  const [preview, setPreview] = useState(false);
  const [selected, setSelected] = useState(0);
  // The feature row in use, as "plan:row": its description line shows under it as soon as it has a name.
  const [focusRow, setFocusRow] = useState<string | null>(null);
  const [removing, setRemoving] = useState(false);
  // "At least $X" waits while a valid after-launch price is being typed.
  const [laterQuiet, setLaterQuiet] = useState(false);
  // "At least $15" on the preorder price waits until the field is left (or Next sends you back to it).
  const [priceTyping, setPriceTyping] = useState(false);
  const lowId = useId();
  const priceLowId = useId();
  const root = useRef<HTMLElement>(null);
  const win = useRef<HTMLDivElement>(null);
  const tabs = useRef<HTMLDivElement>(null);
  const cardsThumb = useRef<HTMLSpanElement>(null);
  const previewThumb = useRef<HTMLSpanElement>(null);
  const entered = useRef(false);
  const arrival = useRef(flowDirection());
  const removedAt = useRef<number | null>(null);
  const fadeIn = useRef(false);
  const tabOrigin = useRef<DOMRect | undefined>(undefined);
  const slideDirection = useRef(1);
  const stopGlide = useRef<() => void>(() => {});
  // A feature's place on screen before its description line opened (or another closed above it).
  const anchor = useRef<{ el: HTMLElement; top: number } | null>(null);
  // Tab positions just before Highlight swaps two plans, so the swap can be seen.
  const swap = useRef<{ from: number; to: number; lefts: number[] } | null>(null);
  const cur = Math.min(selected, Math.max(0, count - 1));
  const plan = plans[cur] ?? { title: '', price: '', afterLaunchPrice: '', body: '', commitment: '', date: '' };
  const highlighted = count > 1 ? 1 : 0;
  const complete = plans.every((p) => !missingPlanField(p));
  const patch = (value: Partial<PhonePlan>) => (onPatchAt ? onPatchAt(cur, value) : onPatch(value));

  // The page arrives once the plans guide is out of the way (PlansEntranceHeld).
  useLayoutEffect(() => {
    if (held || entered.current) return;
    entered.current = true;
    if (phone) return stageRelayIn(root.current, arrival.current ?? 1, ['sub', 'hint', 'body', 'cta']);
  }, [held, phone]);

  // A plan added or removed: show the right one, from its top. A removal fades
  // in only once it has really happened (a failed delete leaves no fade behind).
  const seen = useRef(count);
  useLayoutEffect(() => {
    const before = seen.current;
    seen.current = count;
    if (count === before) return;
    if (count < before) {
      fadeIn.current = true;
      setSelected(Math.max(0, (removedAt.current ?? 1) - 1));
      setFocusRow(null);
    }
    removedAt.current = null;
    setRemoving(false);
    stopGlide.current();
    if (win.current) win.current.scrollTop = 0;
  }, [count]);
  useEffect(() => { if (error) setRemoving(false); }, [error]);

  // Another plan's form fades in; the same plan (Highlight) never does.
  useLayoutEffect(() => {
    if (!fadeIn.current) return;
    fadeIn.current = false;
    const panel = win.current?.querySelector<HTMLElement>('.plans-phone__plan');
    if (phone) return planFormIn(panel ?? null);
    const origin = tabOrigin.current;
    tabOrigin.current = undefined;
    if (!panel?.animate || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const easing = 'cubic-bezier(.2,.8,.2,1)';
    const groups = Array.from(panel.querySelectorAll(wide ? ':scope > *' : ':scope > :not(.plan-features)'));
    const animations = groups.map((group, i) => group.animate([
      { opacity: .5, transform: `translateX(${slideDirection.current * 22}px)` },
      { opacity: 1, transform: 'none' },
    ], { duration: 285, delay: i * 25, easing, fill: 'backwards' }));
    const indicator = tabs.current?.querySelector<HTMLElement>('.plans-phone__tab-indicator');
    if (indicator && origin) {
      const end = indicator.getBoundingClientRect();
      if (end.width) animations.push(indicator.animate([
        { transform: `translateX(${origin.left - end.left}px) scaleX(${origin.width / end.width})` },
        { transform: 'none' },
      ], { duration: 300, easing }));
    }
    return () => animations.forEach(animation => animation.cancel());
  }, [cur, count, phone, wide]);

  // Highlight: the two plans' tabs slide past each other into their new places.
  useLayoutEffect(() => {
    const moved = swap.current;
    swap.current = null;
    if (!moved) return;
    const buttons = Array.from(tabs.current?.querySelectorAll<HTMLElement>('.plans-phone__tab') ?? []);
    const arrived = buttons[moved.to], left = buttons[moved.from];
    const fromLeft = moved.lefts[moved.from], toLeft = moved.lefts[moved.to];
    if (!arrived || !left || fromLeft === undefined || toLeft === undefined) return;
    return planTabsSwap([
      [arrived, fromLeft - arrived.getBoundingClientRect().left],
      [left, toLeft - left.getBoundingClientRect().left],
    ]);
  }, [plans]);

  /**
   * Keeps the field in use whole inside the window, 12px clear of its edges:
   * in one glide, or at once when the keyboard has just come up (so the first
   * pinned frame already shows it).
   */
  const reveal = useCallback((instant = false) => {
    const frame = win.current, field = document.activeElement;
    if (!frame || !(field instanceof HTMLElement) || !frame.contains(field)) return;
    const page = root.current?.closest<HTMLElement>('.ff');
    const typing = page?.getAttribute('data-input-active') === 'true';
    const room = page ? parseFloat(getComputedStyle(page).getPropertyValue('--kb-room')) : NaN;
    // While typing the window is the whole pinned column (the head folds away).
    const view = typing && Number.isFinite(room) ? room - frame.clientTop : frame.clientHeight;
    const row = field.closest<HTMLElement>('.plans-phone__feature, .plans-phone__row') ?? field;
    const box = (row.getBoundingClientRect().height > view - 24 ? field : row).getBoundingClientRect();
    const top = box.top - frame.getBoundingClientRect().top - frame.clientTop + frame.scrollTop;
    const bottom = top + box.height;
    let next = frame.scrollTop;
    if (bottom + 12 > next + view) next = bottom + 12 - view;
    if (top - 12 < next) next = top - 12;
    next = Math.max(0, Math.min(next, frame.scrollHeight - view));
    if (Math.abs(next - frame.scrollTop) < 1) return;
    stopGlide.current();
    if (instant) { frame.scrollTop = next; return; }
    stopGlide.current = planScrollGlide(frame, next);
  }, []);
  useEffect(() => {
    const frame = win.current;
    const page = root.current?.closest('.ff');
    if (!frame) return;
    let raf = 0;
    let typing = page?.getAttribute('data-input-active') === 'true';
    const soon = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => reveal()); };
    frame.addEventListener('focusin', soon);
    // The keyboard arriving places the field at once; a change of keyboard
    // height afterwards (letters to numbers) glides.
    const watch = page && typeof MutationObserver !== 'undefined' ? new MutationObserver(() => {
      const now = page.getAttribute('data-input-active') === 'true';
      if (now && !typing) { cancelAnimationFrame(raf); reveal(true); } else soon();
      typing = now;
    }) : null;
    if (page) watch?.observe(page, { attributes: true, attributeFilter: ['data-input-active', 'style'] });
    return () => { cancelAnimationFrame(raf); frame.removeEventListener('focusin', soon); watch?.disconnect(); stopGlide.current(); };
  }, [reveal]);
  const titleToMeasure = phone ? undefined : plan.title;
  useLayoutEffect(() => {
    // A description line opening, or one closing above, leaves the feature in use where it was.
    const kept = anchor.current;
    anchor.current = null;
    if (kept && win.current && kept.el.isConnected) {
      stopGlide.current();
      win.current.scrollTop += kept.el.getBoundingClientRect().top - kept.top;
    }
    win.current?.querySelectorAll('textarea').forEach(grow);
    reveal();
  }, [focusRow, cur, wide, titleToMeasure, plan.commitment, plan.body, reveal]);

  // The window's edges: a hairline at the top once scrolled, and at the foot while more of the form is below.
  useLayoutEffect(() => { if (win.current) markEdges(win.current); });
  useEffect(() => {
    const frame = win.current;
    if (!frame || typeof ResizeObserver === 'undefined') return;
    let width = frame.clientWidth;
    const sizes = new ResizeObserver(() => {
      if (!phone && frame.clientWidth !== width && !growsItself) {
        width = frame.clientWidth;
        frame.querySelectorAll('textarea').forEach(grow);
      }
      markEdges(frame);
    });
    sizes.observe(frame);
    return () => sizes.disconnect();
  }, [phone]);

  // Preview Live: the cards' sideways scroller sits in a band at the foot of
  // the screen (not under the cards), and the preview's own scroller down its
  // right edge, both drawn as Proovd's.
  useEffect(() => {
    if (!preview) return;
    const layout = root.current?.querySelector<HTMLElement>('.plans-phone__preview-layout');
    const page = layout?.querySelector<HTMLElement>('.plans-preview');
    const grid = page?.querySelector<HTMLElement>('.plans-preview__grid');
    const across = cardsThumb.current, acrossRail = across?.parentElement;
    const down = previewThumb.current, downRail = down?.parentElement;
    if (!layout || !page || !grid || !across || !acrossRail || !down || !downRail) return;
    const place = () => {
      const room = grid.scrollWidth - grid.clientWidth;
      acrossRail.classList.toggle('is-idle', room <= 2);
      if (room > 2) {
        const width = Math.max(40, (acrossRail.clientWidth * grid.clientWidth) / grid.scrollWidth);
        across.style.width = `${width}px`;
        across.style.transform = `translateX(${(Math.min(Math.max(grid.scrollLeft, 0), room) / room) * (acrossRail.clientWidth - width)}px)`;
      }
      const box = page.getBoundingClientRect(), frame = layout.getBoundingClientRect();
      downRail.style.top = `${box.top - frame.top + 8}px`;
      downRail.style.height = `${Math.max(0, box.height - 16)}px`;
      const roomDown = page.scrollHeight - page.clientHeight;
      downRail.classList.toggle('is-idle', roomDown <= 2);
      const travel = Math.max(0, downRail.clientHeight - down.offsetHeight);
      down.style.transform = `translateY(${roomDown > 0 ? (Math.min(Math.max(page.scrollTop, 0), roomDown) / roomDown) * travel : 0}px)`;
    };
    place();
    grid.addEventListener('scroll', place, { passive: true });
    page.addEventListener('scroll', place, { passive: true });
    const sizes = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(place);
    sizes?.observe(grid);
    sizes?.observe(page);
    return () => { grid.removeEventListener('scroll', place); page.removeEventListener('scroll', place); sizes?.disconnect(); };
  }, [preview, count, wide]);

  const beginPlanChange = (direction: number) => {
    if (phone) return;
    slideDirection.current = direction;
    tabOrigin.current = tabs.current?.querySelector('.plans-phone__tab-indicator')?.getBoundingClientRect();
  };
  const select = (index: number) => {
    if (index === cur) return;
    beginPlanChange(index > cur ? 1 : -1);
    fadeIn.current = true;
    stopGlide.current();
    setSelected(index);
    setFocusRow(null);
    if (win.current) win.current.scrollTop = 0;
  };
  const addPlan = () => {
    beginPlanChange(1);
    fadeIn.current = true;
    onAdd();
    setSelected(count);
  };
  const highlightCur = () => {
    const lefts = Array.from(tabs.current?.querySelectorAll<HTMLElement>('.plans-phone__tab') ?? []).map((tab) => tab.getBoundingClientRect().left);
    swap.current = { from: cur, to: highlighted, lefts };
    onHighlight?.(cur);
    setSelected(highlighted);
  };
  const removeCur = () => {
    beginPlanChange(cur === 0 ? 1 : -1);
    removedAt.current = cur;
    setRemoving(true);
    if (onRemoveAt) onRemoveAt(cur); else onRemove();
  };
  /** The grey Next: open the first plan that is missing something, at that field. */
  const goToMissing = () => {
    const index = plans.findIndex((p) => missingPlanField(p));
    if (index < 0) return;
    const field = missingPlanField(plans[index]!)!;
    // No fade here: the keyboard opening is the motion, and nothing may move under a fresh caret.
    flushSync(() => { setPreview(false); setSelected(index); setFocusRow(null); if (field === 'later') setLaterQuiet(false); });
    // Sent back to a price under the minimum: say why, even while the caret sits in it.
    if (field === 'price') window.setTimeout(() => setPriceTyping(false), 0);
    win.current?.querySelector<HTMLElement>(`[data-plan-field="${field}"]`)?.focus({ preventScroll: !wide });
  };
  // Return moves to the next field; from the last one (the empty feature row) it closes the keyboard.
  const onKeyDown = (event: ReactKeyboardEvent<HTMLElement>) => {
    const target = event.target;
    if (event.key !== 'Enter' || event.nativeEvent.isComposing) return;
    if (!(target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) || !win.current?.contains(target)) return;
    event.preventDefault();
    const fields = Array.from(win.current.querySelectorAll<HTMLElement>('[data-plan-field]'));
    const next = fields.find((field) => target.compareDocumentPosition(field) & Node.DOCUMENT_POSITION_FOLLOWING);
    if (next) next.focus({ preventScroll: !wide });
    else if (wide && target.dataset.planField === 'feature') root.current?.querySelector<HTMLButtonElement>('.plans-phone__next')?.focus();
    else target.blur();
  };
  const closeEmptyNotes = () => window.setTimeout(() => {
    if (!win.current?.contains(document.activeElement)) setFocusRow(null);
  }, 0);

  const price = cents(plan.price);
  const later = cents(plan.afterLaunchPrice);
  const low = Boolean(plan.afterLaunchPrice?.trim()) && price !== null && price > 0 && (later === null || later < price);
  const lowShown = low && !laterQuiet;
  const priceLowShown = Boolean(plan.price.trim()) && price !== null && price < MIN_PLAN_CENTS && !priceTyping;
  const lines = plan.body.split('\n');
  const rows = lines[lines.length - 1]!.trim() ? [...lines, ''] : lines;
  const previewControl = <div className="plans-phone__preview-layout">
            <button type="button" className="plans-phone__switch" role="switch" aria-checked={preview} onClick={() => setPreview((on) => !on)}><span aria-hidden="true" /><span>Preview Live</span></button>
            {preview && <PlansPreview plans={plans} includeDescriptionOnly={phone} />}
            {preview && <span className="plans-phone__cards-rail" aria-hidden="true"><span className="plans-phone__cards-thumb" ref={cardsThumb} /></span>}
            {preview && <span className="plans-phone__rail plans-phone__rail--preview" aria-hidden="true"><span className="plans-phone__thumb" ref={previewThumb} /></span>}
          </div>;
  const planActions = count > 1 && <div className="plans-phone__actions" inert={preview}>
    {cur === highlighted ? <span>Highlighted plan</span> : <button type="button" className="plans-phone__action" disabled={busy || removing} onClick={highlightCur}>Highlight</button>}
    <button type="button" className="plans-phone__action plans-phone__action--remove" aria-label={phone ? undefined : 'Remove plan'} title={phone ? undefined : 'Remove plan'} disabled={busy || removing} onClick={removeCur}>
      {wide ? <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 10v7m4-7v7" /></svg> : 'Remove plan'}
    </button>
  </div>;
  const titleAndControls = <>
    <FlowHeading><h1>Set your plans</h1></FlowHeading>
    <div className="plans-phone__bar" data-stage-anim={phone ? 'sub' : undefined}>
      {count < 3 && <button type="button" className="plans-phone__add" aria-label="Add plan" disabled={busy} inert={preview} onClick={addPlan}><svg viewBox="0 0 12 12" aria-hidden="true"><path d="M6 1v10M1 6h10" /></svg>Add plan</button>}
      {previewControl}
    </div>
  </>;

  return <section className="plans-phone" ref={root} data-entrance={held && !entered.current ? 'held' : undefined} data-plan-count={count} data-preview={preview || undefined} onKeyDown={onKeyDown}>
    <FlowPageHeader as="header" className="plans-editor__header" inert={preview}><img src="/assets/proovd-logo.svg" alt="Proovd" /><HelpDrawer pageId="rewards" param={campaignId} trigger={<button type="button">HELP</button>} /></FlowPageHeader>
    <FlowBackButton inert={preview} className="plans-editor__back" aria-label="Back to your target" onClick={onBack}>Back</FlowBackButton>
    <div className="plans-phone__column" data-kb-group data-kb-viewport>
      <div className="plans-phone__head">
        {phone ? titleAndControls : <div className="plans-phone__title-row" data-stage-anim="sub">{titleAndControls}</div>}
        {count > 1 && <div className="plans-phone__tabs" data-stage-anim="hint" inert={preview} ref={tabs}>
          <div className="plans-phone__tablist" role="tablist" aria-label="Plans">
            {plans.map((p, i) => <button key={i} type="button" role="tab" id={`plans-tab-${i}`} aria-selected={i === cur} aria-controls="plans-panel" className="plans-phone__tab" onClick={() => select(i)}>
              {!phone && i === cur && <i className="plans-phone__tab-indicator" aria-hidden="true" />}
              <span>{p.title.trim() || `Plan ${i + 1}`}</span>
              {!phone && !missingPlanField(p) && <small className="plans-phone__tab-check" aria-label="Complete">✓</small>}
            </button>)}
          </div>
          {!phone && planActions}
        </div>}
      </div>
      <div className="plans-phone__scroll" data-stage-anim="body">
      <div className="plans-phone__window" ref={win} inert={preview} onBlur={closeEmptyNotes}
        onFocusCapture={(event) => { if (!(event.target as HTMLElement).closest('.plans-phone__feature')) setFocusRow(null); }}
        onScroll={(event) => markEdges(event.currentTarget)}>
        <div className="plans-phone__plan" id="plans-panel" role={count > 1 ? 'tabpanel' : undefined} aria-labelledby={count > 1 ? `plans-tab-${cur}` : undefined}>
          <div className="plans-phone__group">
            <div className="plans-phone__row">
              {wide ? <textarea className="plans-phone__name" data-plan-field="name" aria-label="Plan name" placeholder="Plan name" rows={1} enterKeyHint="next" autoComplete="off" autoCapitalize="words" value={plan.title} onChange={event => patch({ title: event.target.value.replace(/[\r\n]+/g, ' ') })} />
                : <input className="plans-phone__name" data-plan-field="name" aria-label="Plan name" placeholder="Plan name" enterKeyHint="next" autoComplete="off" autoCapitalize="words" value={plan.title} onChange={event => patch({ title: event.target.value })} />}
            </div>
            <div className="plans-phone__row plans-phone__prices">
              <label className="plans-phone__price" data-low={priceLowShown || undefined}>
                {(!wide || priceLowShown) && <span className="plans-phone__caption" id={priceLowId}>{priceLowShown ? `At least ${MIN_PLAN_PRICE}` : 'Preorder price'}</span>}
                <span className="plans-phone__amount"><span aria-hidden="true">$</span><input data-plan-field="price" aria-label="Preorder price" aria-invalid={priceLowShown || undefined} aria-describedby={priceLowShown ? priceLowId : undefined} inputMode="decimal" enterKeyHint="next" autoComplete="off" placeholder={wide ? 'Preorder price' : '0'} value={plan.price.replace('$', '')}
                  onFocus={() => setPriceTyping(true)} onBlur={() => setPriceTyping(false)}
                  onChange={(event) => { setPriceTyping(true); patch({ price: typedMoney(event.target.value) }); }} /></span>
              </label>
              <label className="plans-phone__price" data-low={lowShown || undefined}>
                {(!wide || lowShown) && <span className="plans-phone__caption" id={lowId}>{lowShown ? `At least $${plan.price.replace('$', '').replace(/\.$/, '')}` : 'After launch'}</span>}
                <span className="plans-phone__amount plans-phone__amount--later"><span aria-hidden="true">$</span><input data-plan-field="later" aria-label="After launch price" aria-invalid={lowShown || undefined} aria-describedby={lowShown ? lowId : undefined} inputMode="decimal" enterKeyHint="next" autoComplete="off" required placeholder={wide ? 'After launch price' : '0'} value={plan.afterLaunchPrice?.replace('$', '') ?? ''}
                  onFocus={() => setLaterQuiet(!low)} onBlur={() => setLaterQuiet(false)}
                  onChange={(event) => {
                    const value = typedMoney(event.target.value);
                    patch({ afterLaunchPrice: value });
                    const typed = cents(value);
                    if (!value || (typed !== null && price !== null && typed >= price)) setLaterQuiet(true);
                  }} /></span>
              </label>
            </div>
            <div className="plans-phone__row">
              <textarea className="plans-phone__for" data-plan-field="for" aria-label="Plan description" rows={1} enterKeyHint="next" placeholder="Who is this plan for?" value={plan.commitment} onChange={(event) => { grow(event.target); patch({ commitment: event.target.value }); }} />
            </div>
          </div>
          {!phone ? <PlanFeatures key={cur} inlineLabels={wide} body={plan.body} previousPlan={cur ? plans[cur - 1]?.title.trim() || `Plan ${cur}` : ''}
            onChange={body => patch({ body })} /> : <>
          <p className="plans-phone__includes" id="plans-includes">{cur === 0 ? <span>What’s included</span> : <><span>Everything in&nbsp;</span><span className="plans-phone__includes-name">{plans[cur - 1]?.title.trim() || `Plan ${cur}`}</span><span>, plus</span></>}</p>
          {/* A feature emptied to be retyped is tidied away once focus leaves the list. */}
          <div className="plans-phone__group plans-phone__features" role="group" aria-labelledby="plans-includes" onBlur={(event) => {
            if (event.relatedTarget instanceof Node && event.currentTarget.contains(event.relatedTarget)) return;
            const kept = lines.filter((line) => line.trim()).join('\n');
            if (kept !== plan.body) patch({ body: kept });
          }}>
            {rows.map((line, i) => {
              const { name, detail } = splitPerk(line);
              const real = i < lines.length;
              const ghost = i === rows.length - 1 && !line.trim();
              const key = `${cur}:${i}`;
              const noteOpen = !ghost ? (focusRow === key && name.trim() !== '') || detail.trim() !== '' : false;
              // The row in use: its line opens as it gets a name; an empty line above closing leaves the caret still.
              const use = (field: HTMLElement) => {
                if (focusRow === key) return;
                anchor.current = { el: field, top: field.getBoundingClientRect().top };
                setFocusRow(key);
              };
              const set = (nextName: string, nextDetail: string) => patch({
                body: real ? lines.map((p, j) => (j === i ? joinPerk(nextName, nextDetail) : p)).join('\n') : `${plan.body}\n${joinPerk(nextName, nextDetail)}`,
              });
              return <div key={i} className="plans-phone__feature" data-open={noteOpen || undefined}>
                <input required={i === 0} data-plan-field="feature" aria-label={`Feature ${i + 1}`} placeholder="Add a feature" enterKeyHint="next" autoComplete="off" value={name}
                  onFocus={(event) => use(event.currentTarget)}
                  onChange={(event) => set(event.target.value, detail)} />
                {i > 0 && !ghost && <button type="button" className="plans-phone__feature-remove" aria-label={`Remove feature ${i + 1}`} onPointerDown={(event) => event.preventDefault()} onClick={(event) => {
                  // The row's own input keeps the keyboard: it stays, holding the next feature.
                  event.currentTarget.parentElement?.querySelector<HTMLInputElement>('input')?.focus({ preventScroll: true });
                  patch({ body: lines.filter((_, j) => j !== i).join('\n') });
                }}><svg viewBox="0 0 14 14" aria-hidden="true"><path d="M3 3l8 8M11 3l-8 8" /></svg></button>}
                {noteOpen && <textarea className="plans-phone__note" data-plan-note aria-label={`Feature ${i + 1} description`} rows={1} enterKeyHint="next" placeholder="Add a description" value={detail} onFocus={(event) => use(event.currentTarget)} onChange={(event) => { grow(event.target); set(name, event.target.value); }} />}
              </div>;
            })}
          </div></>}
        </div>
      </div>
      <span className="plans-phone__rail" aria-hidden="true"><span className="plans-phone__thumb" /></span>
      </div>
      {phone && planActions}
      {error && <p className="plans-phone__notice" role="alert">{error}</p>}
      <button type="button" className="plans-phone__next" aria-label="Next — review your FAQs" data-stage-anim="cta" inert={preview} disabled={busy} aria-disabled={!complete || undefined} onClick={() => (complete ? onNext() : goToMissing())}>{busy ? 'Saving…' : 'Next'}</button>
    </div>
  </section>;
}
