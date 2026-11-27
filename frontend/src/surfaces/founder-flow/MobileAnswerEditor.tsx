import { useCallback, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { problemEditorTransition } from '../../components/anim.js';

export function MobileAnswerEditor({ value, label, review, origin, message, onChange, onDone, toolbar, footer, placeholder, autoFocus = true, readOnly = false, onFinish, doneDisabled = false }: {
  doneDisabled?: boolean;
  toolbar?: ReactNode;
  footer?: ReactNode;
  placeholder?: string;
  autoFocus?: boolean;
  readOnly?: boolean;
  onFinish?: () => void;
  value: string;
  label: string;
  review: HTMLElement;
  origin: DOMRect;
  message: string | null;
  onChange: (value: string) => void;
  onDone: () => void;
}) {
  const sheet = useRef<HTMLDivElement>(null);
  const text = useRef<HTMLTextAreaElement>(null);
  const scrollTrack = useRef<HTMLDivElement>(null);
  const scrollThumb = useRef<HTMLSpanElement>(null);
  const stop = useRef<() => void>(() => {});
  const [closing, setClosing] = useState(false);
  const updateScrollbar = useCallback(() => {
    const input = text.current, track = scrollTrack.current, thumb = scrollThumb.current;
    if (!input || !track || !thumb) return;
    const overflow = input.scrollHeight - input.clientHeight;
    track.hidden = overflow <= 1 || input.clientHeight <= 16;
    if (track.hidden) return;
    const height = track.clientHeight;
    const thumbHeight = Math.min(height,Math.max(24,height * input.clientHeight / input.scrollHeight));
    const progress = Math.max(0,Math.min(1,input.scrollTop / overflow));
    thumb.style.height = `${thumbHeight}px`;
    thumb.style.transform = `translateY(${progress * (height - thumbHeight)}px)`;
  }, []);

  useLayoutEffect(() => {
    const input = text.current!;
    let frame = 0, disposed = false;
    const schedule = () => {
      if (disposed) return;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(updateScrollbar);
    };
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(schedule);
    observer?.observe(input);
    input.addEventListener('scroll',schedule,{passive:true});
    input.addEventListener('input',schedule);
    document.fonts?.addEventListener('loadingdone',schedule);
    void document.fonts?.ready.then(schedule);
    schedule();
    return () => {
      disposed = true; cancelAnimationFrame(frame); observer?.disconnect();
      input.removeEventListener('scroll',schedule);
      input.removeEventListener('input',schedule);
      document.fonts?.removeEventListener('loadingdone',schedule);
    };
  }, [updateScrollbar]);
  useLayoutEffect(updateScrollbar, [value, updateScrollbar]);

  useLayoutEffect(() => {
    const el = sheet.current!;
    const previousOverflow = document.body.style.overflow;
    const wasInert = review.inert;
    review.inert = true;
    document.body.style.overflow = 'hidden';
    const viewport = window.visualViewport;
    let fitFrame = 0;
    const fit = () => {
      const height = viewport?.height ?? window.innerHeight;
      el.style.setProperty('--editor-top', `${viewport?.offsetTop ?? 0}px`);
      el.style.setProperty('--editor-height', `${height}px`);
      el.dataset.compact = String(height < 430);
    };
    const scheduleFit = () => {
      cancelAnimationFrame(fitFrame);
      fitFrame = requestAnimationFrame(fit);
    };
    fit();
    viewport?.addEventListener('resize', scheduleFit);
    viewport?.addEventListener('scroll', scheduleFit);
    window.addEventListener('resize', scheduleFit);
    stop.current = problemEditorTransition(review, el, origin, true);
    const input = text.current;
    if (input && autoFocus) {
      input.focus({ preventScroll: true });
      input.setSelectionRange(input.value.length, input.value.length);
      input.scrollTop = input.scrollHeight;
    }
    return () => {
      stop.current();
      document.body.style.overflow = previousOverflow;
      review.inert = wasInert;
      cancelAnimationFrame(fitFrame);
      viewport?.removeEventListener('resize', scheduleFit);
      viewport?.removeEventListener('scroll', scheduleFit);
      window.removeEventListener('resize', scheduleFit);
    };
  }, [review, origin, autoFocus]);

  function done() {
    if (closing || doneDisabled) return;
    onFinish?.();
    setClosing(true);
    text.current?.blur();
    stop.current();
    const target = review.querySelector('[data-prob-part="panel"]')?.getBoundingClientRect() ?? origin;
    stop.current = problemEditorTransition(review, sheet.current!, target, false, onDone);
  }

  return (
    <div className="ff-note" ref={sheet} role="dialog" aria-modal="true" aria-label={`Edit: ${label}`}
      onKeyDown={event => {
        if (event.key === 'Escape') { event.preventDefault(); done(); }
        if (event.key === 'Tab') {
          const items = Array.from(sheet.current?.querySelectorAll<HTMLElement>('button:not(:disabled), textarea:not([readonly])') ?? []);
          const index = items.indexOf(document.activeElement as HTMLElement);
          event.preventDefault();
          items[(index + (event.shiftKey ? -1 : 1) + items.length) % items.length]?.focus({ preventScroll: true });
        }
      }}>
      {footer && <div className="ff-note__frame" data-note-frame="" aria-hidden="true" />}
      <div className="ff-note__toolbar" data-note-content="">
        {toolbar}
        <button type="button" className="ff-note__done" onPointerDown={event => event.preventDefault()} onClick={done} disabled={closing || doneDisabled}>Done</button>
      </div>
      {message && <p className="ff-note__message" role="alert" data-note-content="">{message}</p>}
      <div className="ff-note__text-wrap" data-note-content="">
        <textarea className="ff-note__text" ref={text} value={value} readOnly={readOnly} aria-label={label} placeholder={placeholder}
          onChange={event => onChange(event.target.value)} spellCheck />
        <div className="ff-note__scroll-track" ref={scrollTrack} aria-hidden="true" hidden><span ref={scrollThumb} /></div>
      </div>
      {footer && <div className="ff-note__footer" data-note-content="">{footer}</div>}
    </div>
  );
}
