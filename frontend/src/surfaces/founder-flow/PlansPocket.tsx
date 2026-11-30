/**
 * "Set your plans" on a phone, in the founder flow (the design the owner approved on
 * 2026-11-30, the same page as PlansDesk at phone size).
 *
 * The whole page scrolls under the phone's top bar (Back · logo · HELP) with Proovd's
 * thin drawn rail at the right edge, and Next stays at the foot. From the top: the title
 * with the plans guide docked beside it; "Add plan" and Preview Live; the plan tabs once
 * there are two (the highlighted plan's name in Proovd green); the plan's name; its
 * campaign and regular prices side by side ("/mo" in the boxes); how often it is billed;
 * who it is for; the perks as lines (a tick, the words, and a quieter "Describe feature
 * (optional)" line while you are on it); "+ Add a perk"; and at the end, the switch that
 * makes this the highlighted plan, and Remove.
 *
 * While a field is in use the column is pinned between the top bar and the keyboard
 * (keyboardLift's viewport mode, as PlansPhone did), Next goes under the keys, and the
 * field in use is kept in view. Tablets (601–959px) keep PlansPhone; desktops PlansDesk.
 */
import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { flushSync } from 'react-dom';
import { motionLive } from '../../components/anim.js';

/** The parts of the vendored GSAP runtime the entrance uses. */
type Vars = Record<string, unknown>;
type Timeline = { from: (targets: unknown, vars: Vars, position?: number | string) => Timeline };
type Gsap = { timeline: (vars?: Vars) => Timeline };
import { FlowHeading } from './FlowHeading.js';
import { FlowBackButton, FlowPageHeader } from './FlowMobileChrome.js';
import { HelpDrawer } from './FlowPage.js';
import { MIN_PLAN_CENTS, MIN_PLAN_PRICE, missingPlanField, type PhonePlan } from './PlansPhone.js';
import { PlansPreview } from './PlansPreview.js';
import { joinPerk, splitPerk } from './perkLine.js';
import { DEFAULT_BILLING, billingToSave, customBilling, customBillingWords, isBothBilling, isCustomBilling, priceSuffix, yearlyPrice } from './billing.js';
import './plans-pocket.css';

type Field = NonNullable<ReturnType<typeof missingPlanField>>;

const MONEY = /^\s*\$?\s*(\d+)(?:\.(\d{1,2}))?\s*$/;
function cents(value: string | undefined): number | null {
  const match = MONEY.exec(value ?? '');
  if (!match) return null;
  return Number(match[1]) * 100 + Number(`${match[2] ?? ''}00`.slice(0, 2));
}
/** A price as typed on a phone's decimal pad: a decimal comma (and Arabic digits) become what the save reads. */
function typedMoney(value: string): string {
  return value.replace(/[,٫]/g, '.').replace(/[٠-٩]/g, (digit) => String(digit.charCodeAt(0) - 0x660)).replace(/[^\d.]/g, '');
}
const plain = (price: string | undefined) => (price ?? '').replace('$', '');
const growsItself = typeof CSS !== 'undefined' && CSS.supports?.('field-sizing', 'content') === true;
/** Safari without field-sizing: a perk's words grow the line as they wrap. */
function grow(field: HTMLTextAreaElement | null) {
  if (!field || growsItself) return;
  field.style.height = '0px';
  field.style.height = `${field.scrollHeight}px`;
}
const reducedMotion = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;

export function PlansPocket({ campaignId, plans, busy, error, held, locked = false, lockedNote, onPatch, onPatchAt, onRemoveAt, onHighlight, onAdd, onNext, onRemove, onBack }: {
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
  const [preview, setPreview] = useState(false);
  const [priceTyping, setPriceTyping] = useState(false);
  const cur = Math.min(selected, Math.max(0, count - 1));
  const plan = plans[cur] ?? { title: '', price: '', afterLaunchPrice: '', billing: DEFAULT_BILLING, body: '', commitment: '', date: '' };
  const highlighted = count > 1 ? 1 : 0;
  const complete = plans.every((p) => !missingPlanField(p)) || locked;
  const patch = (value: Partial<PhonePlan>) => (onPatchAt ? onPatchAt(cur, value) : onPatch(value));

  const root = useRef<HTMLElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const head = useRef<HTMLDivElement>(null);
  const rail = useRef<HTMLSpanElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const next = useRef<HTMLButtonElement>(null);
  const entered = useRef(false);
  const removedAt = useRef<number | null>(null);
  const focusAfter = useRef<{ selector: string; follow?: string } | null>(null);
  const fresh = useRef<number | null>(null);

  const price = cents(plan.price);
  const later = cents(plan.afterLaunchPrice);
  const low = Boolean(plan.afterLaunchPrice?.trim()) && price !== null && price > 0 && (later === null || later < price);
  const priceLow = Boolean(plan.price.trim()) && price !== null && price < MIN_PLAN_CENTS && (!priceTyping || flagged === 'price');
  const lines = plan.body.split('\n');
  const billing = plan.billing || DEFAULT_BILLING;
  const suffix = priceSuffix(billingToSave(billing), true);
  const typing = () => root.current?.closest('.ff')?.getAttribute('data-input-active') === 'true';

  // The page arrives once the plans guide is out of the way (PlansEntranceHeld).
  useLayoutEffect(() => {
    if (held || entered.current) return;
    entered.current = true;
    // "Set your plans" first, then everything else rises from just below into its place, top to bottom,
    // quick and smooth (owner, 2026-11-30). Without GSAP (or with reduced motion) it simply appears.
    const g = motionLive() ? (window as unknown as { gsap?: Gsap }).gsap : undefined;
    const page = root.current;
    if (!g || !page) return;
    const q = (selector: string) => Array.from(page.querySelectorAll<HTMLElement>(selector));
    const tl = g.timeline({ defaults: { ease: 'power3.out' } });
    tl.from(q('.plans-pocket__head h1'), { y: 26, opacity: 0, duration: .55 }, 0)
      .from([...q('.plans-pocket__bar, .plans-pocket__tabs'), ...q('.plans-pocket__plan > *'), ...q('.plans-pocket__next')],
        { y: 22, opacity: 0, duration: .45, stagger: .04, clearProps: 'transform,opacity' }, .3);
  }, [held]);

  // A plan added or removed: show the right one, from the top of its form.
  const seen = useRef(count);
  useLayoutEffect(() => {
    const before = seen.current;
    seen.current = count;
    if (count === before) return;
    if (count < before) setSelected(Math.max(0, (removedAt.current ?? 1) - 1));
    removedAt.current = null;
  }, [count]);

  /* ---------- the page's own thin rail, and the guide out of the way once the title scrolls off ---------- */
  const syncRail = () => {
    const page = scroller.current, bar = rail.current, thumb = bar?.firstElementChild as HTMLElement | null;
    if (!page || !bar || !thumb) return;
    const max = page.scrollHeight - page.clientHeight;
    bar.classList.toggle('is-idle', max <= 2);
    const room = Math.max(0, bar.clientHeight - thumb.offsetHeight);
    thumb.style.transform = `translateY(${max > 0 ? (Math.min(Math.max(page.scrollTop, 0), max) / max) * room : 0}px)`;
    const title = head.current?.querySelector('h1');
    root.current?.toggleAttribute('data-past-title', Boolean(title && title.getBoundingClientRect().bottom < page.getBoundingClientRect().top + 60));
  };
  useLayoutEffect(syncRail);
  useEffect(() => {
    const page = scroller.current;
    if (!page) return;
    page.addEventListener('scroll', syncRail, { passive: true });
    const sizes = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(syncRail);
    if (sizes) { sizes.observe(page); if (page.firstElementChild) sizes.observe(page.firstElementChild); }
    return () => { page.removeEventListener('scroll', syncRail); sizes?.disconnect(); };
  });

  /**
   * Keep `el` in view for a moment, following it as it grows: above Next at rest, above
   * the keyboard while typing. The page scrolls with a new perk, so "Add a perk" stays put.
   */
  const follow = (el: Element | null | undefined, ms = 420) => {
    const page = scroller.current;
    if (!page || !el) return;
    const end = performance.now() + ms;
    const step = () => {
      const view = page.getBoundingClientRect(), box = el.getBoundingClientRect();
      const foot = typing() || !next.current ? view.bottom - 12 : next.current.getBoundingClientRect().top - 18;
      const top = view.top + (typing() ? 12 : 76);
      if (box.bottom > foot) page.scrollTop += box.bottom - foot;
      else if (box.top < top) page.scrollTop -= top - box.top;
      if (!reducedMotion() && performance.now() < end) requestAnimationFrame(step);
    };
    step();
  };
  // The keyboard coming up (or changing height) keeps the field in use in view.
  useEffect(() => {
    const page = root.current?.closest('.ff');
    if (!page || typeof MutationObserver === 'undefined') return;
    const watch = new MutationObserver(() => {
      const field = document.activeElement;
      if (field instanceof HTMLElement && scroller.current?.contains(field)) follow(field.closest('.plans-pocket__perk, .plans-pocket__field') ?? field, 260);
    });
    watch.observe(page, { attributes: true, attributeFilter: ['data-input-active', 'style'] });
    return () => watch.disconnect();
  });

  /* ---------- a field to focus after the render that adds it ---------- */
  useEffect(() => {
    const target = focusAfter.current;
    focusAfter.current = null;
    fresh.current = null;
    if (!target) return;
    const field = root.current?.querySelector<HTMLElement>(target.selector);
    field?.focus({ preventScroll: true });
    if (field instanceof HTMLTextAreaElement || field instanceof HTMLInputElement) field.setSelectionRange(field.value.length, field.value.length);
    follow(target.follow ? root.current?.querySelector(target.follow) : field?.closest('.plans-pocket__perk') ?? field);
  });
  useLayoutEffect(() => { list.current?.querySelectorAll<HTMLTextAreaElement>('textarea').forEach(grow); });

  /* ---------- actions ---------- */
  const select = (index: number) => {
    if (index === cur) return;
    setFlagged(null);
    setSelected(index);
    const tabs = head.current?.querySelector('.plans-pocket__tabs');
    if (scroller.current && tabs) scroller.current.scrollTop = Math.min(scroller.current.scrollTop, (tabs as HTMLElement).offsetTop - 80);
  };
  const addPlan = () => {
    onAdd();
    setSelected(count);
    setFlagged(null);
    focusAfter.current = { selector: '[data-plan-field="name"]' };
  };
  const removeCur = () => {
    removedAt.current = cur;
    setFlagged(null);
    if (onRemoveAt) onRemoveAt(cur); else onRemove();
  };
  const highlightCur = () => {
    if (cur === highlighted) return;
    onHighlight?.(cur);
    setSelected(highlighted);
  };
  /** The grey Next: open the first plan that is missing something, at that field. */
  const goToMissing = () => {
    const index = plans.findIndex((p) => missingPlanField(p));
    if (index < 0) return;
    const field = missingPlanField(plans[index]!)!;
    flushSync(() => { setPreview(false); setSelected(index); setFlagged(field); });
    if (field === 'price') window.setTimeout(() => setPriceTyping(false), 0);
    const input = root.current?.querySelector<HTMLElement>(`[data-plan-field="${field}"]`);
    input?.focus({ preventScroll: true });
    follow(input?.closest('.plans-pocket__field, .plans-pocket__perk') ?? input);
    window.setTimeout(() => setFlagged((current) => (current === field ? null : current)), 2400);
  };
  const chooseBilling = (choice: string) => {
    patch({ billing: choice === 'custom' ? customBilling('') : choice });
    if (choice === 'custom') focusAfter.current = { selector: '[data-plan-field="billing"]' };
  };

  /* ---------- perks ---------- */
  const setPerk = (i: number, name: string, detail: string) => patch({ body: lines.map((line, j) => (j === i ? joinPerk(name, detail) : line)).join('\n') });
  const addPerk = (after: number | null = null) => {
    const at = after === null ? lines.length : after + 1;
    patch({ body: [...lines.slice(0, at), '', ...lines.slice(at)].join('\n') });
    fresh.current = at;
    focusAfter.current = { selector: `[data-perk="${at}"]`, ...(after === null ? { follow: '.plans-pocket__add-perk' } : {}) };
  };
  const removePerk = (i: number) => {
    patch({ body: lines.filter((_, j) => j !== i).join('\n') });
    focusAfter.current = { selector: `[data-perk="${Math.max(0, i - 1)}"]` };
  };
  const tidyPerks = (related: EventTarget | null) => {
    if (related instanceof Node && list.current?.contains(related)) return;
    const kept = lines.filter((line) => line.trim()).join('\n');
    if (kept !== plan.body) patch({ body: kept });
  };

  // Return moves on: in a perk it starts the next one; on an empty last perk it closes the keyboard.
  const onKeyDown = (event: ReactKeyboardEvent<HTMLElement>) => {
    const target = event.target;
    if (event.nativeEvent.isComposing || !(target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement)) return;
    if (event.key === 'Backspace' && target.dataset.perk !== undefined && !target.value && lines.length > 1) {
      const i = Number(target.dataset.perk);
      if (!splitPerk(lines[i] ?? '').detail.trim()) { event.preventDefault(); removePerk(i); }
      return;
    }
    if (event.key !== 'Enter') return;
    event.preventDefault();
    const perkAt = target.dataset.perk ?? target.dataset.perkDetail;
    if (perkAt !== undefined) {
      const i = Number(perkAt);
      if (splitPerk(lines[i] ?? '').name.trim()) return addPerk(i);
      if (i === lines.length - 1) { target.blur(); return; }
      root.current?.querySelector<HTMLElement>(`[data-perk="${i + 1}"]`)?.focus({ preventScroll: true });
      return;
    }
    const fields = Array.from(root.current?.querySelectorAll<HTMLElement>('.plans-pocket__plan input, .plans-pocket__plan textarea') ?? []).filter((el) => !el.dataset.perkDetail);
    const after = fields[fields.indexOf(target) + 1];
    if (after) after.focus({ preventScroll: true }); else target.blur();
  };

  const needed = (field: Field) => flagged === field ? <span className="plans-pocket__needed">Needed to continue</span> : null;
  const name = plan.title.trim() || `Plan ${cur + 1}`;
  const previewSwitch = <button type="button" className="plans-pocket__switch" role="switch" aria-checked={preview} onClick={() => setPreview((on) => !on)}>Preview Live<span aria-hidden="true" /></button>;

  return <section className="plans-pocket" ref={root} data-entrance={held && !entered.current ? 'held' : undefined} data-plan-count={count} data-preview={preview || undefined} onKeyDown={onKeyDown}>
    <FlowPageHeader as="header" className="plans-pocket__header" inert={preview}><img src="/assets/proovd-logo.svg" alt="Proovd" /><HelpDrawer pageId="rewards" param={campaignId} trigger={<button type="button">HELP</button>} /></FlowPageHeader>
    <FlowBackButton inert={preview} className="plans-pocket__back" onClick={onBack}>Back</FlowBackButton>
    <div className="plans-pocket__column" data-kb-group data-kb-viewport>
      <div className="plans-pocket__scroll" ref={scroller} inert={preview}>
        <div className="plans-pocket__head" ref={head} data-stage-anim="sub">
          <FlowHeading><h1>Set your plans</h1></FlowHeading>
          <div className="plans-pocket__bar">
            {count < 3 && !locked ? <button type="button" className="plans-pocket__add" aria-label="Add plan" disabled={busy} onClick={addPlan}><svg viewBox="0 0 12 12" aria-hidden="true"><path d="M6 1v10M1 6h10" /></svg>Add plan</button> : <span />}
            {!preview && previewSwitch}
          </div>
          {count > 1 && <div className="plans-pocket__tabs" role="tablist" aria-label="Plans" style={{ gridTemplateColumns: `repeat(${count}, minmax(0, 1fr))` }}>
            <span className="plans-pocket__pill" aria-hidden="true" style={{ width: `${100 / count}%`, transform: `translateX(${cur * 100}%)` }} />
            {plans.map((p, i) => <button key={i} type="button" role="tab" id={`plans-pocket-tab-${i}`} aria-selected={i === cur} aria-controls="plans-pocket-panel" className="plans-pocket__tab"
              data-highlighted={i === highlighted || undefined} aria-describedby={i === highlighted ? 'plans-pocket-highlighted' : undefined} onClick={() => select(i)}>
              <span>{p.title.trim() || `Plan ${i + 1}`}</span>
            </button>)}
            <span id="plans-pocket-highlighted" hidden>Highlighted plan, shown first on your page</span>
          </div>}
        </div>

        {locked && lockedNote && <p className="plans-pocket__locked" role="note">{lockedNote}</p>}
        <div className="plans-pocket__plan" inert={locked} data-locked={locked || undefined} id="plans-pocket-panel" role={count > 1 ? 'tabpanel' : undefined} aria-labelledby={count > 1 ? `plans-pocket-tab-${cur}` : undefined} data-stage-anim="body">
          <div className="plans-pocket__field">
            <div className="plans-pocket__label"><span>Plan name</span>{needed('name')}</div>
            <label className="plans-pocket__box" data-flag={flagged === 'name' || undefined}>
              <input data-plan-field="name" aria-label="Plan name" placeholder="e.g. Founding Backer" enterKeyHint="next" autoComplete="off" autoCapitalize="words" value={plan.title} onChange={(event) => patch({ title: event.target.value })} />
            </label>
          </div>
          <div className="plans-pocket__field plans-pocket__two">
            <div>
              <div className="plans-pocket__label"><span>{priceLow ? <em className="plans-pocket__low" id="plans-pocket-price-low">At least {MIN_PLAN_PRICE}</em> : 'Campaign price'}</span>{!priceLow && needed('price')}</div>
              <label className="plans-pocket__box plans-pocket__box--money" data-low={priceLow || undefined} data-flag={(flagged === 'price' && !priceLow) || undefined}>
                <span className="plans-pocket__currency" aria-hidden="true">$</span>
                <input data-plan-field="price" aria-label="Campaign price" aria-invalid={priceLow || undefined} aria-describedby={priceLow ? 'plans-pocket-price-low' : undefined} inputMode="decimal" enterKeyHint="next" autoComplete="off" placeholder="0" value={plain(plan.price)}
                  onFocus={() => setPriceTyping(true)} onBlur={() => setPriceTyping(false)}
                  onChange={(event) => { setPriceTyping(true); patch({ price: typedMoney(event.target.value) }); }} />
                {suffix && <span className="plans-pocket__per" aria-hidden="true">{suffix}</span>}
              </label>
            </div>
            <div>
              <div className="plans-pocket__label"><span>{low ? <em className="plans-pocket__low" id="plans-pocket-low">At least ${plain(plan.price).replace(/\.$/, '')}</em> : 'Price after'}</span>{!low && needed('later')}</div>
              <label className="plans-pocket__box plans-pocket__box--money" data-low={low || undefined} data-flag={flagged === 'later' || undefined}>
                <span className="plans-pocket__currency" aria-hidden="true">$</span>
                <input data-plan-field="later" aria-label="Price after" aria-invalid={low || undefined} aria-describedby={low ? 'plans-pocket-low' : undefined} inputMode="decimal" enterKeyHint="next" autoComplete="off" placeholder="0" value={plain(plan.afterLaunchPrice)} onChange={(event) => patch({ afterLaunchPrice: typedMoney(event.target.value) })} />
                {suffix && <span className="plans-pocket__per" aria-hidden="true">{suffix}</span>}
              </label>
            </div>
          </div>
          <div className="plans-pocket__field">
            <div className="plans-pocket__label"><span>Billed</span>{needed('billing')}</div>
            {isCustomBilling(billing)
              ? <label className="plans-pocket__box plans-pocket__often" data-flag={flagged === 'billing' || undefined}>
                  <input data-plan-field="billing" aria-label="How often it’s billed" placeholder="every 3 months, or once" maxLength={40} enterKeyHint="next" autoComplete="off" value={customBillingWords(billing)} onChange={(event) => patch({ billing: customBilling(event.target.value) })} />
                  <button type="button" className="plans-pocket__often-undo" aria-label="Back to every month" onClick={() => chooseBilling('month')}>
                    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="m5 5 10 10M15 5 5 15" /></svg>
                  </button>
                </label>
              : <label className="plans-pocket__box plans-pocket__often">
                  <span>{billing === 'year' ? 'Every year' : billing === 'both' ? 'Monthly & yearly' : 'Every month'}</span>
                  <svg className="plans-pocket__chev" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m3 5 4 4 4-4" /></svg>
                  <select aria-label="How often it’s billed" value={billing} onChange={(event) => chooseBilling(event.target.value)}>
                    <option value="month">Every month</option>
                    <option value="year">Every year</option>
                    {/* Both: the prices are monthly, and yearly is twelve times them (2026-11-30). */}
                    <option value="both">Monthly &amp; yearly</option>
                  </select>
                </label>}
          </div>
          {isBothBilling(billing) && yearlyPrice(plan.price) && <p className="plans-pocket__yearly">
            Yearly: <b>${yearlyPrice(plan.price)}/yr</b>. Backers pick monthly or yearly.
          </p>}
          <div className="plans-pocket__field">
            <div className="plans-pocket__label"><span>Who this plan is for</span>{needed('for')}</div>
            <label className="plans-pocket__box" data-flag={flagged === 'for' || undefined}>
              <input data-plan-field="for" aria-label="Who this plan is for" placeholder="e.g. For early supporters" enterKeyHint="next" autoComplete="off" value={plan.commitment} onChange={(event) => patch({ commitment: event.target.value })} />
            </label>
          </div>

          <div className="plans-pocket__perks-head"><span>Perks</span>{flagged === 'feature' ? needed('feature') : <small>{cur > 0 ? `Plus everything in ${plans[cur - 1]?.title.trim() || `Plan ${cur}`}` : ''}</small>}</div>
          <div className="plans-pocket__perks" ref={list} role="group" aria-label="Perks" onBlur={(event) => tidyPerks(event.relatedTarget)}>
            {lines.map((line, i) => {
              const { name: words, detail } = splitPerk(line);
              return <div key={`${cur}:${i}`} className="plans-pocket__perk" data-has-detail={detail.trim() ? '' : undefined} data-fresh={fresh.current === i ? '' : undefined} data-flag={(i === 0 && flagged === 'feature') || undefined}>
                <svg className="plans-pocket__tick" viewBox="0 0 20 20" fill="none" aria-hidden="true"><circle cx="10" cy="10" r="9" stroke="currentColor" strokeWidth="1.6" opacity=".22" /><path d="m6 10.3 2.6 2.6L14.2 7.4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
                <div className="plans-pocket__perk-words">
                  <textarea rows={1} data-perk={i} data-plan-field={i === 0 ? 'feature' : undefined} aria-label={`Perk ${i + 1}`} placeholder="Write a perk" enterKeyHint="next" value={words}
                    onChange={(event) => { setPerk(i, event.target.value.replace(/\r?\n/g, ' '), detail); grow(event.target); follow(event.target.closest('.plans-pocket__perk'), 0); }}
                    onFocus={(event) => follow(event.target.closest('.plans-pocket__perk'), 360)} />
                  <input className="plans-pocket__desc" data-perk-detail={i} aria-label={`Describe perk ${i + 1} (optional)`} placeholder="Describe feature (optional)" enterKeyHint="next" autoComplete="off" value={detail}
                    onChange={(event) => setPerk(i, words, event.target.value)} />
                </div>
                {lines.length > 1 && <button type="button" className="plans-pocket__perk-remove" aria-label={`Remove perk ${i + 1}`} onPointerDown={(event) => event.preventDefault()} onClick={() => removePerk(i)}>
                  <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="m5 5 10 10M15 5 5 15" /></svg>
                </button>}
              </div>;
            })}
          </div>
          <button type="button" className="plans-pocket__add-perk" onPointerDown={(event) => event.preventDefault()} onClick={() => addPerk()}><span aria-hidden="true">+</span>Add a perk</button>

          {count > 1 && !locked && <div className="plans-pocket__end">
            <label className="plans-pocket__setrow">
              <span><b>Highlight this plan</b><small>Shown first on your page</small></span>
              <button type="button" className="plans-pocket__setswitch" role="switch" aria-checked={cur === highlighted} aria-label={`Highlight ${name}`} disabled={busy} onClick={highlightCur} />
            </label>
            <button type="button" className="plans-pocket__remove" disabled={busy} onClick={removeCur}>Remove {name}</button>
          </div>}
        </div>
      </div>
      <span className="plans-pocket__rail is-idle" ref={rail} aria-hidden="true"><span /></span>
      <div className="plans-pocket__dock" data-stage-anim="cta">
        {error && <p className="plans-pocket__notice" role="alert">{error}</p>}
        <button type="button" ref={next} className="plans-pocket__next" inert={preview} disabled={busy} aria-disabled={(!complete && !locked) || undefined} onClick={() => (complete || locked ? onNext() : goToMissing())}>{busy ? 'Saving…' : 'Next'}</button>
      </div>
    </div>
    {preview && <div className="plans-pocket__preview">
      <PlansPreview plans={plans} includeDescriptionOnly />
      <div className="plans-pocket__preview-bar">{previewSwitch}</div>
    </div>}
  </section>;
}
