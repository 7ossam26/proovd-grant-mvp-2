import { useId, useLayoutEffect, useRef } from 'react';

/** Native touch/trackpad scrolling keeps the selected row inside the shared slot. */
export function InterviewWheel({ label, options, value, disabled, onChange }: {
  label: string;
  options: { value: string; label: string; accessibleLabel?: string }[];
  value: string | null;
  disabled: boolean;
  onChange: (value: string | null) => void;
}) {
  const id = useId();
  const wheel = useRef<HTMLDivElement>(null);
  const emitted = useRef(value);
  const current = useRef(value);
  current.current = value;
  const keys = options.map((option) => option.value).join('|');
  const index = options.findIndex((option) => option.value === value) + 1;
  const rowHeight = () => wheel.current?.firstElementChild?.getBoundingClientRect().height ?? 0;

  useLayoutEffect(() => {
    const element = wheel.current;
    if (!element || disabled) return;
    let lastStep = -Infinity;
    const step = (event: WheelEvent) => {
      if (!event.deltaY || event.ctrlKey) return;
      event.preventDefault();
      // A large mouse-wheel delta must not skip several dates. Rate-limit
      // trackpad momentum too, while leaving native touch swipes intact.
      const now = performance.now();
      if (now - lastStep < 125) return;
      lastStep = now;
      const height = rowHeight();
      const target = Math.max(0, Math.min(options.length, Math.round(element.scrollTop / height) + Math.sign(event.deltaY)));
      element.scrollTo({ top:target * height, behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
    };
    element.addEventListener('wheel', step, { passive:false });
    return () => element.removeEventListener('wheel', step);
  }, [disabled, keys]);

  useLayoutEffect(() => {
    // External changes (timezone, loaded booking) reposition the wheel. Scroll
    // selections already occupy the slot, so don't interrupt native momentum.
    if (emitted.current !== value && wheel.current) {
      wheel.current.scrollTop = index * rowHeight();
      emitted.current = value;
    }
  }, [value, index]);

  useLayoutEffect(() => {
    const element = wheel.current;
    if (!element) return;
    const align = () => {
      const selected = options.findIndex((option) => option.value === current.current) + 1;
      element.scrollTop = selected * rowHeight();
    };
    align();
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(align);
    observer?.observe(element);
    return () => observer?.disconnect();
  }, [keys]);

  function moveTo(next: number) {
    if (disabled || !wheel.current) return;
    const target = Math.max(0, Math.min(options.length, next));
    wheel.current.scrollTo({ top: target * rowHeight(), behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
  }

  return <div className="ff-interview__wheel" role="group" aria-label={label}>
    <div ref={wheel} className="ff-interview__options" role="listbox" aria-label={label}
      aria-disabled={disabled} aria-activedescendant={index ? `${id}-${index}` : undefined}
      tabIndex={disabled ? -1 : 0}
      onScroll={() => {
        if (disabled || !wheel.current) return;
        const height = rowHeight();
        if (!height) return;
        const nearest = Math.max(0, Math.min(options.length, Math.round(wheel.current.scrollTop / height)));
        const selected = options[nearest - 1]?.value ?? null;
        if (emitted.current !== selected) {
          emitted.current = selected;
          onChange(selected);
        }
      }}
      onKeyDown={(event) => {
        const next = event.key === 'ArrowDown' ? index + 1 : event.key === 'ArrowUp' ? index - 1 : event.key === 'Home' ? 1 : event.key === 'End' ? options.length : null;
        if (next !== null) { event.preventDefault(); moveTo(next); }
      }}>
      {/* Nothing booked: the band shows what to pick rather than an empty box. */}
      <div className="ff-interview__wheel-row" aria-hidden="true" data-blank={label} />
      {options.map((option, position) => <div key={option.value} id={`${id}-${position + 1}`}
        className="ff-interview__wheel-row" role="option" aria-label={option.accessibleLabel ?? option.label}
        aria-selected={value === option.value} onClick={() => moveTo(position + 1)}>{option.label}</div>)}
    </div>
  </div>;
}
