import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react';
import { Dialog } from 'radix-ui';
import './date-wheel.css';

/**
 * A date picked on wheels: a sheet from the bottom of a phone's screen, the
 * way an iPhone app asks for one, and a card in the middle of a wider screen.
 * Month, day and year each turn on their own wheel; the row in the mint band
 * is the one picked; Set keeps it. It comes away with the grabber pulled down
 * (phones), a tap on the shade around it, or Escape.
 */

/** One row of a wheel. */
const ROW = 44;
/** The wheel's window; the rows above and below the band turn away on a drum. */
const VIEW = 238;
const PAD = (VIEW - ROW) / 2;
/** How far each row turns on the drum. */
const STEP = 20 * Math.PI / 180;
const RADIUS = ROW / STEP;
/** Pulled this far down, the sheet goes away when let go. */
const DISMISS = 90;

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

export interface WheelDate { year: string; month: string; day: string }
interface Option { value: string; label: string }

const pad2 = (n: number) => String(n).padStart(2, '0');
export const daysIn = (year: string, month: string) => new Date(Number(year) || 2000, Number(month) || 1, 0).getDate();

export function DateWheelSheet({ open, onOpenChange, title, initial, firstYear, lastYear, problem, onSet }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  /** Where the wheels start. */
  initial: WheelDate;
  firstYear: number;
  lastYear: number;
  /** Why the date on the wheels can't be set, if it can't (Set waits until it can). */
  problem: (date: WheelDate) => string | null;
  onSet: (date: WheelDate) => void;
}) {
  const [drag, setDrag] = useState(0);
  const [settling, setSettling] = useState(false);
  const grab = useRef<{ y: number; id: number } | null>(null);
  useEffect(() => { if (open) { setDrag(0); setSettling(false); } }, [open]);

  const onGrab = (event: PointerEvent<HTMLElement>) => {
    grab.current = { y: event.clientY, id: event.pointerId };
    event.currentTarget.setPointerCapture(event.pointerId);
    setSettling(false);
  };
  const onPull = (event: PointerEvent<HTMLElement>) => {
    if (grab.current?.id !== event.pointerId) return;
    setDrag(Math.max(0, event.clientY - grab.current.y));
  };
  const onLetGo = (event: PointerEvent<HTMLElement>) => {
    if (grab.current?.id !== event.pointerId) return;
    grab.current = null;
    if (drag > DISMISS) onOpenChange(false);
    else { setSettling(true); setDrag(0); }
  };

  return <Dialog.Root open={open} onOpenChange={onOpenChange}>
    <Dialog.Portal>
      <Dialog.Overlay className="date-wheel__shade" />
      <Dialog.Content className="date-wheel" aria-describedby={undefined} data-settling={settling || undefined}
        style={{ '--drag': `${drag}px` } as CSSProperties}>
        <div className="date-wheel__head" onPointerDown={onGrab} onPointerMove={onPull} onPointerUp={onLetGo} onPointerCancel={onLetGo}>
          <span className="date-wheel__grabber" aria-hidden="true" />
          <Dialog.Title className="date-wheel__title">{title}</Dialog.Title>
        </div>
        {/* Mounted with each opening, so the wheels start from the date the field holds. */}
        <SheetWheels initial={initial} firstYear={firstYear} lastYear={lastYear} problem={problem} onSet={onSet} />
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root>;
}

function SheetWheels({ initial, firstYear, lastYear, problem, onSet }: {
  initial: WheelDate; firstYear: number; lastYear: number;
  problem: (date: WheelDate) => string | null; onSet: (date: WheelDate) => void;
}) {
  const [date, setDate] = useState(initial);
  const months = MONTHS.map((label, i) => ({ value: pad2(i + 1), label }));
  const days = Array.from({ length: daysIn(date.year, date.month) }, (_, i) => ({ value: pad2(i + 1), label: String(i + 1) }));
  const years = Array.from({ length: lastYear - firstYear + 1 }, (_, i) => ({ value: String(firstYear + i), label: String(firstYear + i) }));
  const pick = (patch: Partial<WheelDate>) => setDate(current => {
    const next = { ...current, ...patch };
    // A shorter month takes the day back to its last one rather than leaving it empty.
    const last = daysIn(next.year, next.month);
    if (Number(next.day) > last) next.day = pad2(last);
    return next;
  });
  const issue = problem(date);

  return <>
        <div className="date-wheel__wheels">
          <span className="date-wheel__band" aria-hidden="true" />
          <Wheel label="Month" className="date-wheel__wheel--month" options={months} value={date.month} onChange={month => pick({ month })} />
          <Wheel label="Day" className="date-wheel__wheel--day" options={days} value={date.day} onChange={day => pick({ day })} />
          <Wheel label="Year" className="date-wheel__wheel--year" options={years} value={date.year} onChange={year => pick({ year })} />
        </div>
        <p className="date-wheel__problem" role="status">{issue ?? ''}</p>
        <button type="button" className="date-wheel__set" disabled={Boolean(issue)} onClick={() => onSet(date)}>Set</button>
  </>;
}

/** One wheel: a snapping column whose rows turn away on a drum above and below the band. */
function Wheel({ label, className, options, value, onChange }: {
  label: string; className: string; options: Option[]; value: string; onChange: (value: string) => void;
}) {
  const list = useRef<HTMLDivElement>(null);
  const settle = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const frame = useRef(0);
  const index = Math.max(0, options.findIndex(option => option.value === value));
  const id = `date-wheel-${label.toLowerCase()}`;

  // The drum: each row's place on it from how far it is from the band.
  const paint = useCallback(() => {
    frame.current = 0;
    const el = list.current;
    if (!el) return;
    const centre = el.scrollTop + VIEW / 2;
    // Only the words turn: the rows stay put, so the wheel still snaps to whole rows.
    el.querySelectorAll<HTMLElement>('[data-row]').forEach((row, i) => {
      const words = row.firstElementChild as HTMLElement;
      const d = (PAD + i * ROW + ROW / 2 - centre) / ROW;
      const angle = d * STEP;
      if (Math.abs(angle) >= Math.PI / 2 - .05) { words.style.visibility = 'hidden'; return; }
      words.style.visibility = '';
      words.style.transform = `translateY(${RADIUS * Math.sin(angle) - d * ROW}px) rotateX(${-angle}rad)`;
      words.style.opacity = String(Math.max(.15, 1 - Math.abs(d) * .2));
      row.toggleAttribute('data-centre', Math.abs(d) < .5);
    });
  }, []);

  // Turn to the value it is given (on opening, or when a shorter month takes the day back).
  useLayoutEffect(() => {
    const el = list.current;
    if (!el) return;
    if (Math.round(el.scrollTop / ROW) !== index) el.scrollTop = index * ROW;
    paint();
  }, [index, options.length, paint]);
  useEffect(() => () => { clearTimeout(settle.current); cancelAnimationFrame(frame.current); }, []);

  // A mouse wheel turns one row per notch (a trackpad's run of small steps is
  // paced the same way); a finger still swipes the wheel freely.
  useEffect(() => {
    const el = list.current;
    if (!el) return;
    let last = -Infinity;
    const onWheel = (event: WheelEvent) => {
      if (!event.deltaY || event.ctrlKey) return;
      event.preventDefault();
      const now = performance.now();
      if (now - last < 110) return;
      last = now;
      const at = Math.max(0, Math.min(options.length - 1, Math.round(el.scrollTop / ROW) + Math.sign(event.deltaY)));
      el.scrollTo({ top: at * ROW, behavior: 'smooth' });
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [options.length]);

  const turnTo = (i: number) => list.current?.scrollTo({ top: Math.max(0, Math.min(options.length - 1, i)) * ROW, behavior: 'smooth' });
  const onScroll = () => {
    if (!frame.current) frame.current = requestAnimationFrame(paint);
    clearTimeout(settle.current);
    // Once the wheel comes to rest on a row, that row is the pick.
    settle.current = setTimeout(() => {
      const el = list.current;
      if (!el) return;
      const at = Math.max(0, Math.min(options.length - 1, Math.round(el.scrollTop / ROW)));
      if (options[at] && options[at].value !== value) onChange(options[at].value);
    }, 110);
  };
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const moves: Record<string, number> = { ArrowUp: index - 1, ArrowDown: index + 1, Home: 0, End: options.length - 1, PageUp: index - 5, PageDown: index + 5 };
    if (!(event.key in moves)) return;
    event.preventDefault();
    turnTo(moves[event.key]!);
  };

  return <div ref={list} className={`date-wheel__wheel ${className}`} role="listbox" aria-label={label} tabIndex={0}
    aria-activedescendant={`${id}-${index}`} onScroll={onScroll} onKeyDown={onKeyDown}>
    {options.map((option, i) => <div key={option.value} id={`${id}-${i}`} role="option" aria-selected={i === index} data-row
      className="date-wheel__row" onClick={() => turnTo(i)}><span>{option.label}</span></div>)}
  </div>;
}
