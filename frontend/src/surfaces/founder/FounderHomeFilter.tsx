import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { DropdownMenu } from 'radix-ui';
import { motionLive } from '../../components/anim.js';
import { tourNote } from '../tour/tour.js';
import { METRIC_LABEL, RANGE_LABEL, type Metric, type Range } from './founder-home-data.js';

export interface FilterRow<T extends string> {
  value: T;
  label: string;
  /** Text baseline in Figma units from the top of the menu. */
  baseline: number;
  /** What the closed pill reads, when that differs from the row. */
  pill?: string;
  /**
   * Where this row's words start, in Figma units from the row's left, when not where the menu's others do (its
   * `--text`): a longer label set further left so it stays centred (2026-12-01). With it, `check` is where the
   * chevron stands when this row is the one picked.
   */
  text?: number;
  check?: number;
}

/* The chart menus, shared by the homepage chart and a creator's Performance tab.
   Row baselines come from the design; the metric menu's rows are not evenly spaced. */
export const METRIC_ROWS: readonly FilterRow<Metric>[] = [
  { value: 'views', label: METRIC_LABEL.views, baseline: 126 },
  { value: 'clicks', label: METRIC_LABEL.clicks, baseline: 294 },
  { value: 'sales', label: METRIC_LABEL.sales, baseline: 454.5 },
];
export const RANGE_ROWS: readonly FilterRow<Range>[] = [
  { value: 'week', label: RANGE_LABEL.week, baseline: 145.5 },
  { value: 'today', label: RANGE_LABEL.today, baseline: 317.9 },
  { value: '3day', label: RANGE_LABEL['3day'], baseline: 490.2 },
];

type Vars = Record<string, unknown>;
interface Killable { kill: () => void }
interface Timeline extends Killable {
  fromTo: (target: unknown, from: Vars, to: Vars, at?: number) => Timeline;
  to: (target: unknown, vars: Vars, at?: number) => Timeline;
}
interface Gsap {
  timeline: (vars: Vars) => Timeline;
  fromTo: (target: unknown, from: Vars, to: Vars) => Killable;
  set: (target: unknown, vars: Vars) => void;
  delayedCall: (delay: number, callback: () => void) => Killable;
}

const liveGsap = () => (motionLive() ? (window as unknown as { gsap: Gsap }).gsap : null);

const GROW = { duration: 0.6, ease: 'power3.out' };
const SHRINK = { duration: 0.44, ease: 'power3.inOut' };
/** The fill turns a beat behind the shape, so the outline leads and the colour follows. */
const FILL_IN = { duration: 0.34, ease: 'power1.inOut' };
const CHEVRON_TRAVEL = 0.26;
/** A pill with no fill of its own shows the chart panel through it. */
const PILL_BACKDROP = '#001407';
const TRANSPARENT = 'rgba(0, 0, 0, 0)';
const SCREEN_GUTTER = 8;
const strokeOf = (width: number, color: string) => `0px 0px 0px ${width}px ${color}`;

interface MorphParts {
  align: 'start' | 'end';
  pill: HTMLElement;
  anchor: HTMLElement;
  panel: HTMLElement;
  check: HTMLElement;
  icon: SVGElement;
  /** The current option's text, which becomes the pill's text. */
  label: HTMLElement;
  others: NodeListOf<HTMLElement>;
}

/**
 * Where each part of the open menu must sit to look exactly like the closed
 * pill. Measured from layout offsets, so it holds at any window size and before
 * Radix has finished placing the menu.
 */
function pillPose({ align, pill, anchor, check, label }: MorphParts) {
  const box = pill.getBoundingClientRect();
  const pillIcon = pill.querySelector('svg')!;
  const icon = pillIcon.getBoundingClientRect();
  const iconCss = getComputedStyle(pillIcon);
  const text = pill.querySelector('span')!.getBoundingClientRect();
  const pillCss = getComputedStyle(pill);
  const anchorCss = getComputedStyle(anchor);
  const labelCss = getComputedStyle(label);
  const border = parseFloat(pillCss.borderTopWidth);
  const row = label.offsetParent as HTMLElement;
  return {
    panel: {
      x: border - (align === 'end' ? box.width - anchor.offsetWidth : 0) - parseFloat(anchorCss.marginLeft),
      y: border - box.height - parseFloat(anchorCss.marginTop),
      width: box.width - 2 * border,
      height: box.height - 2 * border,
      borderRadius: parseFloat(pillCss.borderTopLeftRadius) - border,
      boxShadow: strokeOf(border, pillCss.borderTopColor),
    },
    fill: pillCss.backgroundColor === TRANSPARENT ? PILL_BACKDROP : pillCss.backgroundColor,
    stroke: pillCss.borderTopColor,
    label: {
      x: text.left - box.left - border - row.offsetLeft - label.offsetLeft,
      y: text.top + text.height / 2 - box.top - border - row.offsetTop - label.offsetTop - label.offsetHeight / 2,
      scale: parseFloat(pillCss.fontSize) / parseFloat(labelCss.fontSize),
      fontWeight: pillCss.fontWeight,
    },
    ink: pillCss.color,
    check: {
      x: icon.left - box.left - border - check.offsetLeft,
      y: icon.top - box.top - border - check.offsetTop,
      scale: icon.width / check.offsetWidth,
    },
    icon: { stroke: iconCss.stroke, strokeWidth: parseFloat(iconCss.strokeWidth) },
  };
}

/** A menu opening near the right edge of a small screen slides left just enough to stay on it. */
function keepOnScreen(pill: HTMLElement, anchor: HTMLElement) {
  const margin = parseFloat(getComputedStyle(anchor).marginLeft);
  const overflow = pill.getBoundingClientRect().left + margin + anchor.offsetWidth - (document.documentElement.clientWidth - SCREEN_GUTTER);
  if (overflow > 0) anchor.style.marginLeft = `${margin - overflow}px`;
}

function Chevron() {
  return <svg viewBox="0 0 24 18" aria-hidden="true"><path d="M3 3.2 12 14.8l9-11.6" /></svg>;
}

export function FounderHomeFilter<T extends string>({ kind, pillClass = `home-pill home-pill--${kind}`, align = 'start', label, value, rows, onPick }: {
  kind: 'metric' | 'range' | 'posts' | 'dock' | 'live-range' | 'live-platform' | 'live-creator' | 'campaign';
  pillClass?: string;
  /** Which edge of the pill the menu lines up with. */
  align?: 'start' | 'end';
  label: string;
  value: T;
  rows: readonly FilterRow<T>[];
  onPick: (next: T) => void;
}) {
  const [open, setOpen] = useState(false);
  const pill = useRef<HTMLButtonElement>(null);
  const anchor = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const check = useRef<HTMLSpanElement>(null);
  const motion = useRef<Killable | null>(null);
  const closing = useRef(false);
  const justPicked = useRef(false);
  const openedByPointer = useRef(false);
  // A finger's press on the pill, which opens the menu as it lifts (see the pill).
  const touchPress = useRef(false);
  const current = rows.find(row => row.value === value) ?? rows[0]!;
  const shownBaseline = useRef(current.baseline);

  const morphParts = (): MorphParts | null => {
    const currentLabel = panel.current?.querySelector<HTMLElement>('[data-state="checked"] .home-filter__label');
    if (!pill.current || !anchor.current || !panel.current || !check.current || !currentLabel) return null;
    return {
      align,
      pill: pill.current,
      anchor: anchor.current,
      panel: panel.current,
      check: check.current,
      icon: check.current.querySelector('svg')!,
      label: currentLabel,
      others: panel.current.querySelectorAll<HTMLElement>('[data-state="unchecked"] .home-filter__label'),
    };
  };

  const growFromPill = () => {
    const gsap = liveGsap();
    const parts = morphParts();
    if (!gsap || !parts) return;
    const pose = pillPose(parts);
    const panelCss = getComputedStyle(parts.panel);
    const labelCss = getComputedStyle(parts.label);
    const iconCss = getComputedStyle(parts.icon);
    const panelStroke = panelCss.boxShadow.match(/rgba?\([^)]*\)/)?.[0] ?? pose.stroke;
    motion.current?.kill();
    motion.current = gsap.timeline({
      // Back to plain CSS, so the open menu keeps following the window size.
      onComplete: () => {
        gsap.set(parts.panel, { clearProps: 'transform,width,height,borderRadius,boxShadow,backgroundColor' });
        gsap.set(parts.label, { clearProps: 'transform,color,fontWeight' });
        gsap.set(parts.check, { clearProps: 'transform' });
        gsap.set(parts.icon, { clearProps: 'stroke,strokeWidth' });
        gsap.set(parts.others, { clearProps: 'transform,opacity,visibility' });
      },
    })
      .fromTo(parts.panel, pose.panel, {
        x: 0,
        y: 0,
        width: parseFloat(panelCss.width),
        height: parseFloat(panelCss.height),
        borderRadius: parseFloat(panelCss.borderTopLeftRadius),
        boxShadow: strokeOf(parseFloat(panelCss.boxShadow.split(' ').pop() ?? '0'), panelStroke),
        ...GROW,
      }, 0)
      .fromTo(parts.panel, { backgroundColor: pose.fill }, { backgroundColor: panelCss.backgroundColor, ...FILL_IN }, 0.05)
      .fromTo(parts.label, pose.label, { x: 0, y: 0, scale: 1, fontWeight: labelCss.fontWeight, ...GROW }, 0)
      .fromTo(parts.label, { color: pose.ink }, { color: labelCss.color, ...FILL_IN }, 0.05)
      .fromTo(parts.check, pose.check, { x: 0, y: 0, scale: 1, ...GROW }, 0)
      .fromTo(parts.icon, pose.icon, { stroke: iconCss.stroke, strokeWidth: parseFloat(iconCss.strokeWidth), ...FILL_IN }, 0.05)
      .fromTo(parts.others, { autoAlpha: 0, y: 8 }, { autoAlpha: 1, y: 0, duration: 0.3, stagger: 0.05, ease: 'power2.out' }, 0.3);
  };

  const shrinkToPill = () => {
    const gsap = liveGsap();
    const parts = morphParts();
    const finish = () => { closing.current = false; setOpen(false); };
    if (!gsap || !parts) {
      finish();
      return;
    }
    const pose = pillPose(parts);
    motion.current?.kill();
    motion.current = gsap.timeline({ onComplete: finish })
      .to(parts.others, { autoAlpha: 0, duration: 0.14, ease: 'power2.in' }, 0)
      .to(parts.panel, { ...pose.panel, ...SHRINK }, 0.04)
      .to(parts.panel, { backgroundColor: pose.fill, ...FILL_IN }, 0.14)
      .to(parts.label, { ...pose.label, ...SHRINK }, 0.04)
      .to(parts.label, { color: pose.ink, ...FILL_IN }, 0.14)
      .to(parts.check, { ...pose.check, ...SHRINK }, 0.04)
      .to(parts.icon, { ...pose.icon, ...FILL_IN }, 0.14);
  };

  // The demo's steps point into a menu once it is open (2026-12-01): the list's (`postsMenuOpen`), the chart's two
  // (`metricMenuOpen`, `rangeMenuOpen`). The dock's says more, below.
  useEffect(() => {
    if (kind === 'dock' || !open) return;
    tourNote(`${kind}MenuOpen`, true);
    return () => tourNote(`${kind}MenuOpen`, false);
  }, [kind, open]);

  // The demo says how to get through the page once the dock's menu is open, and counts a scroll only from then on.
  useEffect(() => {
    if (kind !== 'dock' || !open) return;
    tourNote('scrolled', false);
    tourNote('dockOpened', true);
    // Open until it has finished folding away: a demo's outline waits for that before it goes back to the tab.
    tourNote('dockOpen', true);
    return () => tourNote('dockOpen', false);
  }, [kind, open]);

  useLayoutEffect(() => {
    if (!open) return;
    if (align === 'start' && pill.current && anchor.current) keepOnScreen(pill.current, anchor.current);
    growFromPill();
    return () => motion.current?.kill();
    // Only the moment of opening starts the morph.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // The chevron travels to the row that was just picked.
  useLayoutEffect(() => {
    const from = shownBaseline.current;
    if (from === current.baseline) return;
    shownBaseline.current = current.baseline;
    const gsap = liveGsap();
    if (gsap && check.current) gsap.fromTo(check.current, { '--baseline': from }, { '--baseline': current.baseline, duration: CHEVRON_TRAVEL, ease: 'power3.inOut' });
    // …and across to where that row's words start, where they start somewhere of their own.
    if (check.current) check.current.style.setProperty('--check', current.check === undefined ? '' : String(current.check));
  }, [current.baseline]);

  const onOpenChange = (next: boolean) => {
    if (next) {
      if (!closing.current) setOpen(true);
      return;
    }
    if (closing.current) return;
    const gsap = liveGsap();
    if (!gsap || !panel.current) {
      setOpen(false);
      return;
    }
    closing.current = true;
    // Said on the panel too, so a demo's hint stops pointing into a menu that is folding away.
    panel.current.dataset.closing = '';
    motion.current?.kill();
    // A pick lets the chevron land first, and by then the pill reads the new option.
    if (justPicked.current) {
      justPicked.current = false;
      motion.current = gsap.delayedCall(CHEVRON_TRAVEL, shrinkToPill);
    } else {
      shrinkToPill();
    }
  };

  // The sections menu is one way through the page and scrolling is the other: a scroll closes it, and the page goes on scrolling.
  useEffect(() => {
    if (kind !== 'dock' || !open) return;
    const onWheel = (event: WheelEvent) => {
      if ((event.target as Element | null)?.closest?.('.home-filter-anchor--dock')) return;
      onOpenChange(false);
    };
    window.addEventListener('wheel', onWheel, { passive: true });
    return () => window.removeEventListener('wheel', onWheel);
    // `onOpenChange` reads refs only; the listener is for this opening.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kind, open]);

  return <DropdownMenu.Root modal={false} open={open} onOpenChange={onOpenChange}>
    <DropdownMenu.Trigger asChild>
      {/* The menu opens over its own pill. Under a mouse it opens as the button goes down and the release is ignored
          (the rows below). Under a finger that would open it and, as the finger lifts, press the row now beneath it,
          which shuts it again: a tap did nothing (2026-11-20). So a finger's press is held back here, and the menu
          opens on the tap itself. A finger dragging the page from a pill no longer opens its menu either. */}
      <button
        ref={pill}
        type="button"
        className={pillClass}
        data-filter={kind}
        onPointerDownCapture={event => {
          openedByPointer.current = true;
          touchPress.current = event.pointerType === 'touch' || event.pointerType === 'pen';
          // Skip Radix's press-to-open handler but keep the native tap. Cancelling
          // pointerdown here also suppresses the subsequent click in WebKit.
          if (touchPress.current) event.stopPropagation();
        }}
        onPointerCancel={() => { touchPress.current = false; }}
        onClick={event => {
          if (!touchPress.current && event.detail !== 0) return;
          touchPress.current = false;
          if (!open) onOpenChange(true);
        }}
        onKeyDown={() => { openedByPointer.current = false; }}
      ><Chevron /><span>{current.pill ?? current.label}</span></button>
    </DropdownMenu.Trigger>
    {/* Radix places this node; the visible panel is the inner div so the tweens never fight it.
        Force-mounted so the panel exists by the time the morph measures it. */}
    {/* Focus goes back to the pill only for keyboard users; after a mouse open it would leave the focus ring stuck on. */}
    {open && <DropdownMenu.Content forceMount ref={anchor} className={`home-filter-anchor home-filter-anchor--${kind}`} side="bottom" align={align} avoidCollisions={false} aria-labelledby={undefined} aria-label={label} onCloseAutoFocus={event => { if (openedByPointer.current) event.preventDefault(); }}>
      <div ref={panel} className={`home-filter home-filter--${kind}`} style={{ '--rows': rows.length } as CSSProperties}>
        <span ref={check} className="home-filter__check" style={{ '--baseline': current.baseline, ...(current.check === undefined ? {} : { '--check': current.check }) } as CSSProperties}><Chevron /></span>
        <DropdownMenu.RadioGroup value={value} onValueChange={next => {
          justPicked.current = next !== value;
          // The demo waits on a section being picked from the dock's menu.
          if (kind === 'dock') tourNote('section', next);
          onPick(next as T);
        }}>
          {rows.map(row => <DropdownMenu.RadioItem
            key={row.value}
            value={row.value}
            data-value={row.value}
            className="home-filter__row"
            style={{ '--baseline': row.baseline, ...(row.text === undefined ? {} : { '--text': row.text }) } as CSSProperties}
            // The menu opens under the cursor, so releasing the opening press must not pick the row beneath it.
            onPointerUp={event => event.preventDefault()}
          >
            <span className="home-filter__label">{row.label}</span>
          </DropdownMenu.RadioItem>)}
        </DropdownMenu.RadioGroup>
      </div>
    </DropdownMenu.Content>}
  </DropdownMenu.Root>;
}
