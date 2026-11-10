import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent as ReactKeyboardEvent, type ReactElement, type SyntheticEvent } from 'react';
import { DropdownMenu, Popover } from 'radix-ui';
import { motionLive } from '../../components/anim.js';
import type { HomeTab } from './founder-home-data.js';

/*
 * The chart tab row's two menus, both in the page's own menu style (the light
 * panel with the green ring): Add Chart, offering every chart that has no tab
 * open, and the icon bar a right-click on a tab brings up to pin or close it.
 */

/** The tab buttons' width in reference pixels, as the stylesheet draws them. */
const TAB_WIDTH = 200;

type Vars = Record<string, unknown>;
interface Killable { kill: () => void }
interface Gsap {
  fromTo: (target: unknown, from: Vars, to: Vars) => Killable;
  to: (target: unknown, vars: Vars) => Killable;
}
const liveGsap = () => (motionLive() ? (window as unknown as { gsap: Gsap }).gsap : null);

/* Rows sit 130 Figma units apart, as in the Live Posts menus whose size these share. */
const FIRST_BASELINE = 96;
const ROW_PITCH = 130;
const baseline = (index: number) => ({ '--baseline': FIRST_BASELINE + index * ROW_PITCH, '--i': index }) as CSSProperties;

const PIN_BODY = 'M9 3h6v6l3.5 4v3h-13v-3L9 9Z';
const PIN_NEEDLE = 'M12 16v5.5';

/** The pin a pinned tab wears beside its name. */
export function PinMark() {
  return <span className="home-tab__pin" aria-hidden="true">
    <svg viewBox="0 0 24 24"><path d={PIN_BODY} /><path d={PIN_NEEDLE} /></svg>
  </span>;
}

function PinIcon({ off }: { off: boolean }) {
  return <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d={PIN_BODY} />
    <path d={PIN_NEEDLE} />
    {off && <path d="M3.5 3.5l17 17" />}
  </svg>;
}

function CloseIcon() {
  return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 6.5l11 11M17.5 6.5l-11 11" /></svg>;
}

/** A press on the button itself is the button's to handle, not a press outside the menu. */
function ignoreTrigger(trigger: HTMLElement | null) {
  return (event: Event | SyntheticEvent) => {
    if (trigger && event.target instanceof Node && trigger.contains(event.target)) event.preventDefault();
  };
}

export function AddChartMenu({ options, onAdd }: {
  /** The charts with no tab open, in the order the menu lists them. */
  options: readonly HomeTab[];
  onAdd: (chart: HomeTab) => void;
}) {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const motion = useRef<Killable | null>(null);
  const closing = useRef(false);

  // It grows down out of the button and its rows follow one after another.
  useLayoutEffect(() => {
    if (!open || !panel.current) return;
    const gsap = liveGsap();
    if (!gsap) return;
    motion.current?.kill();
    motion.current = gsap.fromTo(panel.current, { autoAlpha: 0, y: -10, scale: 0.94, transformOrigin: '0% 0%' }, { autoAlpha: 1, y: 0, scale: 1, duration: 0.5, ease: 'expo.out' });
    gsap.fromTo(panel.current.querySelectorAll('.home-filter__label'), { autoAlpha: 0, x: -10 }, { autoAlpha: 1, x: 0, duration: 0.34, stagger: 0.045, ease: 'power3.out', delay: 0.06 });
    return () => motion.current?.kill();
  }, [open]);

  const onOpenChange = (next: boolean) => {
    if (next) {
      closing.current = false;
      setOpen(true);
      return;
    }
    if (closing.current) return;
    const gsap = liveGsap();
    if (!gsap || !panel.current) {
      setOpen(false);
      return;
    }
    closing.current = true;
    motion.current?.kill();
    motion.current = gsap.to(panel.current, { autoAlpha: 0, y: -6, scale: 0.97, duration: 0.16, ease: 'power2.in', onComplete: () => { closing.current = false; setOpen(false); } });
  };
  const outside = ignoreTrigger(trigger.current);

  return <DropdownMenu.Root modal={false} open={open} onOpenChange={onOpenChange}>
    <DropdownMenu.Trigger asChild>
      <button
        ref={trigger}
        type="button"
        className="home__add"
        // A click opens and closes it, as a button would. Radix opens a menu on the press
        // itself; stopping that leaves the whole click to decide, however long it's held.
        onPointerDown={event => { if (event.button === 0 && !event.ctrlKey) event.preventDefault(); }}
        // Keys open it through Radix, which stops the click a key would also send.
        onClick={event => { if (event.detail > 0 && !closing.current) onOpenChange(!open); }}
      >+ Add Chart</button>
    </DropdownMenu.Trigger>
    {open && <DropdownMenu.Content
      forceMount
      className="home-filter-anchor home-filter-anchor--add"
      side="bottom"
      align="start"
      sideOffset={12}
      collisionPadding={16}
      onPointerDownOutside={outside}
      onFocusOutside={outside}
    >
      <div ref={panel} className="home-filter home-filter--live-platform home-filter--add" style={{ '--rows': options.length } as CSSProperties}>
        {options.map((option, index) => <DropdownMenu.Item key={option.id} className="home-filter__row" style={baseline(index)} onSelect={() => onAdd(option)}>
          <span className="home-filter__label">{option.label}</span>
        </DropdownMenu.Item>)}
      </div>
    </DropdownMenu.Content>}
  </DropdownMenu.Root>;
}

/** How long a finger rests on a tab before its bar opens, as a right-click would. */
const LONG_PRESS_MS = 500;
/** Reference pixels between the bar and the top of its tab. */
const BAR_GAP = 10;

/**
 * Right-clicking a tab (or pressing and holding one on a touch screen) opens a
 * small bar of two icons just above it: pin it to the front of the row, or close
 * it. One bar serves the whole row, sitting on whichever tab was clicked.
 */
export function ChartTabMenu<T extends HomeTab & { pinned: boolean }>({ tabs, children, onPin, onClose }: {
  tabs: readonly T[];
  /** The tab row itself. */
  children: ReactElement;
  onPin: (tab: T) => void;
  onClose: (tab: T) => void;
}) {
  const [target, setTarget] = useState<{ id: string; gap: number } | null>(null);
  const [open, setOpen] = useState(false);
  // The bar sits on the tab's own button, so it follows the tab wherever it is drawn.
  const anchor = useRef<HTMLElement | null>(null);
  const press = useRef({ timer: 0, x: 0, y: 0, fired: false });
  const tab = tabs.find(candidate => candidate.id === target?.id);
  // The last tab stays: a row with no charts would leave nothing to show.
  const canClose = tabs.length > 1;

  const openOn = (node: EventTarget | null) => {
    const button = node instanceof Element ? node.closest<HTMLElement>('[data-tab]') : null;
    if (!button?.dataset.tab) return false;
    anchor.current = button;
    // The gap is in reference pixels, measured against the tab's own width so it scales with the page.
    setTarget({ id: button.dataset.tab, gap: (BAR_GAP * button.offsetWidth) / TAB_WIDTH });
    setOpen(true);
    return true;
  };
  const endPress = () => window.clearTimeout(press.current.timer);
  useEffect(() => endPress, []);

  const act = (run: (tab: T) => void) => () => {
    if (!tab) return;
    setOpen(false);
    run(tab);
  };
  // Left and right step between the two icons, as they sit side by side.
  const stepAcross = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    const buttons = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('button:not(:disabled)'));
    const at = buttons.indexOf(document.activeElement as HTMLButtonElement);
    buttons[(at + (event.key === 'ArrowRight' ? 1 : -1) + buttons.length) % buttons.length]?.focus();
    event.preventDefault();
  };

  return <Popover.Root open={open && Boolean(tab)} onOpenChange={setOpen}>
    <Popover.Anchor virtualRef={anchor} />
    <div
      className="home__tabs-menu"
      onContextMenu={event => {
        // Only the tabs have this bar; anywhere else keeps the browser's own menu.
        if (openOn(event.target)) event.preventDefault();
      }}
      onPointerDown={event => {
        if (event.pointerType === 'mouse') return;
        endPress();
        const { target: node, clientX, clientY } = event;
        press.current = { timer: window.setTimeout(() => { press.current.fired = openOn(node); }, LONG_PRESS_MS), x: clientX, y: clientY, fired: false };
      }}
      onPointerMove={event => {
        if (Math.hypot(event.clientX - press.current.x, event.clientY - press.current.y) > 8) endPress();
      }}
      onPointerUp={endPress}
      onPointerCancel={endPress}
      // The press that opened the bar isn't also a tap on the tab.
      onClickCapture={event => {
        if (!press.current.fired) return;
        press.current.fired = false;
        event.preventDefault();
        event.stopPropagation();
      }}
    >
      {children}
    </div>
    {tab && <Popover.Content
      className="home-filter-anchor home-filter-anchor--tab"
      side="top"
      align="center"
      sideOffset={target?.gap ?? BAR_GAP}
      collisionPadding={8}
      updatePositionStrategy="always"
      // Focus stays where it was; the bar returns it nowhere when it closes.
      onCloseAutoFocus={event => event.preventDefault()}
    >
      <div className="home-tabbar" role="toolbar" aria-label={`${tab.label} tab`} onKeyDown={stepAcross}>
        <button type="button" className="home-tabbar__button home-tabbar__button--pin" aria-label={tab.pinned ? 'Unpin tab' : 'Pin tab'} onClick={act(onPin)}>
          <PinIcon off={tab.pinned} />
        </button>
        <button type="button" className="home-tabbar__button home-tabbar__button--close" aria-label="Close tab" disabled={!canClose} onClick={act(onClose)}>
          <CloseIcon />
        </button>
      </div>
    </Popover.Content>}
  </Popover.Root>;
}
