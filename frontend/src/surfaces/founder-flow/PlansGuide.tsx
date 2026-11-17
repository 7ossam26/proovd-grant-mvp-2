import { useCallback, useEffect, useRef, useState } from 'react';
import { Dialog } from 'radix-ui';
import { SupportBookReader, type BookOrigin } from './SupportBookReader.js';
import { SingleSupportBook } from './SupportBookshelf.js';
import { usePhoneLayout } from './usePhoneLayout.js';
import './plans-guide.css';

const book = { page: 'rewards', file: 'plans', cover: '/assets/plans-guide.png', title: 'Features that sell more', color: '#8915fe' };

/** `onSettled`: the page behind can be seen — the guide is closing, or the book read from it has closed. */
export function PlansGuide({ campaignId, onSettled }: { campaignId: string; onSettled?: () => void }) {
  const [visible, setVisible] = useState(true);
  const [animateShelf, setAnimateShelf] = useState(true);
  const [closing, setClosing] = useState(false);
  const [origin, setOrigin] = useState<BookOrigin | null>(null);
  const dialog = useRef<HTMLDivElement>(null);
  const phone = usePhoneLayout();
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const dismiss = useCallback(() => setClosing(true), []);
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
  const closeReader = useCallback(() => setOrigin(null), []);
  const returnTarget = useCallback(() => document.querySelector<HTMLElement>('.plans-guide-shelf [data-spine-hit="0"]'), []);
  return <>
    <Dialog.Root open={visible && !origin} onOpenChange={open => { if (!open) dismiss(); }}>
      <Dialog.Portal>
        <Dialog.Overlay className="plans-guide__overlay" data-closing={closing} />
        <Dialog.Content ref={dialog} tabIndex={-1} className="plans-guide" data-closing={closing} aria-describedby="plans-guide-description" onEscapeKeyDown={dismiss} onPointerDownOutside={dismiss} onOpenAutoFocus={event=>{event.preventDefault();dialog.current?.focus();}}>
          <button className="plans-guide__close" aria-label="Close guide recommendation" onClick={dismiss}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18" /></svg>
          </button>
          <button className="plans-guide__read" aria-label="Read Features that sell more" onClick={event => {
            clearTimeout(timer.current);
            const rect = event.currentTarget.querySelector('img')!.getBoundingClientRect();
            setOrigin({ x: rect.x + rect.width / 2, y: rect.y + rect.height / 2, height: rect.height, spine: false });
            setAnimateShelf(false);
            setVisible(false);
          }}>
            <span className="plans-guide__copy">
              <Dialog.Title>You’re about to set your plans,</Dialog.Title>
              <span id="plans-guide-description">we recommend taking a minute to read our guide for higher conversion</span>
              <span className="plans-guide__hint">{phone ? '(tap to read)' : '(click to read)'}</span>
            </span>
            <img src="/assets/plans-guide.png" alt="Features that sell more" />
          </button>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
    {!visible && <div className="plans-guide-shelf"><SingleSupportBook book={book} param={campaignId} animate={animateShelf} /></div>}
    {origin && <SupportBookReader book={book} origin={origin} param={campaignId} onClose={closeReader} returnTarget={returnTarget} />}
  </>;
}
