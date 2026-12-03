import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Dialog } from 'radix-ui';
import { SupportBookReader, type BookOrigin } from './SupportBookReader.js';
import { SingleSupportBook } from './SupportBookshelf.js';
import { CHECKOUT_PHONE, usePhoneLayout } from './usePhoneLayout.js';
import './plans-guide.css';

const book = { page: 'rewards', file: 'plans', cover: '/assets/plans-guide.webp', title: 'Features that sell more', color: '#f0ff83', ink: '#040404', keepSpread: true };

/** `onSettled`: the page behind can be seen — the guide is closing, or the book read from it has closed. */
export function PlansGuide({ campaignId, onSettled }: { campaignId: string; onSettled?: () => void }) {
  const [visible, setVisible] = useState(true);
  const [closing, setClosing] = useState(false);
  const [origin, setOrigin] = useState<BookOrigin | null>(null);
  const dialog = useRef<HTMLDivElement>(null);
  const art = useRef<HTMLImageElement>(null);
  const phone = usePhoneLayout();
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  /*
    Phones (2026-11-26), the owner: closing the guide used to fade the book
    out with the words, and the corner's book then flew in again from the
    left edge through the middle of the screen. Now the book goes straight
    from where it floats to where it rests: the corner's book is set down at
    once, without its own flight, and hidden; a copy of the guide's picture
    flies from the one spot to the other; then the real book shows.
  */
  const flight = useRef<DOMRect | null>(null);
  const [arriving, setArriving] = useState(false);
  const [animateShelf, setAnimateShelf] = useState(false);
  const dismiss = useCallback(() => {
    const img = art.current;
    if (img && !flight.current && !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      flight.current = img.getBoundingClientRect();
      setArriving(true);
    } else if (!flight.current && window.matchMedia?.(CHECKOUT_PHONE).matches) {
      setAnimateShelf(true);
    }
    setClosing(true);
  }, []);
  useEffect(() => {
    if (!visible || origin) return;
    timer.current = setTimeout(dismiss, 8000);
    return () => clearTimeout(timer.current);
  }, [visible, origin, dismiss]);
  useEffect(() => {
    if (!closing) return;
    const exit = setTimeout(() => setVisible(false), 350);
    return () => clearTimeout(exit);
  }, [closing]);
  const settled = closing || (!visible && !origin);
  useEffect(() => { if (settled) onSettled?.(); }, [settled, onSettled]);
  useLayoutEffect(() => {
    if (!arriving) return;
    const img = art.current, from = flight.current;
    const shelf = document.querySelector<HTMLElement>('.plans-guide-shelf .support-shelf');
    const coverOut = shelf && getComputedStyle(shelf).getPropertyValue('--book-rest').trim() === 'cover';
    const front = shelf?.querySelector<HTMLElement>(coverOut ? '[data-book-front]' : '[data-spine-hit="0"]');
    if (!img || !from || !front || !img.naturalWidth || !img.animate) { setArriving(false); return; }
    // The picture as drawn: its box letterboxes it (object-fit: contain).
    const ratio = img.naturalWidth / img.naturalHeight;
    const width = Math.min(from.width, from.height * ratio), height = width / ratio;
    const left = from.left + (from.width - width) / 2, top = from.top + (from.height - height) / 2;
    const to = front.getBoundingClientRect();
    const copy = img.cloneNode() as HTMLImageElement;
    copy.alt = '';
    copy.className = 'plans-guide__flight';
    copy.setAttribute('aria-hidden', 'true');
    Object.assign(copy.style, { left: `${left}px`, top: `${top}px`, width: `${width}px`, height: `${height}px` });
    document.body.appendChild(copy);
    img.style.visibility = 'hidden';
    const x = to.left + to.width / 2 - (left + width / 2), y = to.top + to.height / 2 - (top + height / 2);
    const move = copy.animate(
      [{ transform: 'none' }, { transform: `translate(${x}px, ${y}px) scale(${to.width / width}, ${to.height / height})` }],
      { duration: 620, easing: 'cubic-bezier(.32,.72,0,1)', fill: 'forwards' },
    );
    move.finished.then(() => setArriving(false), () => {});
    return () => { move.cancel(); copy.remove(); };
  }, [arriving]);
  const closeReader = useCallback(() => setOrigin(null), []);
  const returnTarget = useCallback(() => document.querySelector<HTMLElement>('.plans-guide-shelf [data-spine-hit="0"]'), []);
  return <>
    <Dialog.Root open={visible && !origin} onOpenChange={open => { if (!open) dismiss(); }}>
      <Dialog.Portal>
        <Dialog.Overlay className="plans-guide__overlay" data-closing={closing} />
        {/* The content spans the screen (plans-guide.css), so a tap on its own
            empty part closes it, as a tap outside it does. */}
        <Dialog.Content ref={dialog} tabIndex={-1} className="plans-guide" data-closing={closing} aria-describedby="plans-guide-description" onEscapeKeyDown={dismiss} onPointerDownOutside={dismiss} onOpenAutoFocus={event=>{event.preventDefault();dialog.current?.focus();}}
          onClick={event => { if (event.target === event.currentTarget) dismiss(); }}>
          <button className="plans-guide__close" aria-label="Close guide recommendation" onClick={dismiss}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18" /></svg>
          </button>
          <button className="plans-guide__read" aria-label="Read Features that sell more" onClick={event => {
            clearTimeout(timer.current);
            const rect = event.currentTarget.querySelector('img')!.getBoundingClientRect();
            setOrigin({ x: rect.x + rect.width / 2, y: rect.y + rect.height / 2, height: rect.height, spine: false });
            setVisible(false);
          }}>
            <span className="plans-guide__copy">
              <Dialog.Title>You’re about to set your plans,</Dialog.Title>
              <span id="plans-guide-description">we recommend taking a minute to read our guide for higher conversion</span>
              <span className="plans-guide__hint">{phone ? '(tap to read)' : '(click to read)'}</span>
            </span>
            <img ref={art} src="/assets/plans-guide.webp" alt="Features that sell more" />
          </button>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
    {(!visible || arriving) && <div className="plans-guide-shelf" data-arriving={arriving || undefined}><SingleSupportBook book={book} param={campaignId} animate={animateShelf} /></div>}
    {origin && <SupportBookReader book={book} origin={origin} param={campaignId} onClose={closeReader} returnTarget={returnTarget} />}
  </>;
}
