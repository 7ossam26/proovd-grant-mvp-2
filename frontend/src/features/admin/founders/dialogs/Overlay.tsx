/**
 * The one overlay shell every dialog in the Founder panel renders inside.
 *
 * The reference authors this once and reuses it for all ten of its sheets, and
 * so does this: `.overlay` is the scrim, `.dialog` is the sheet, and the close
 * control is `.close-button`. Writing the pair out ten times would be ten
 * chances for one of them to lose its dismissal.
 *
 * ── mousedown, not click ────────────────────────────────────────────────────
 * The reference closes on the scrim's `onMouseDown` and stops propagation on
 * the sheet's. That is not an arbitrary choice: with `onClick`, a drag that
 * STARTS inside the sheet (selecting the text of a reason, dragging a textarea's
 * resize grip) and ENDS on the scrim fires a click whose target is the scrim —
 * and the dialog closes, discarding what was being written. Listening on
 * mousedown makes the gesture's origin decide, which is the honest reading of
 * "the person pressed outside the sheet".
 */

import { useEffect, useRef, type ReactNode, type RefObject } from 'react';

interface Props {
  /** The accessible name — the sheet's own h2, said again for the dialog. */
  label: string;
  onClose: () => void;
  children: ReactNode;
}

/**
 * Phones: how much of the screen's foot the on-screen keyboard covers, kept on the scrim as `--kb`.
 *
 * A sheet is anchored to the bottom of the screen, which is exactly where a keyboard comes up, so a reason was
 * typed with its "Save" underneath the keys. The stylesheet's phone rules lift the sheet by `--kb`, which puts
 * its last line (the buttons) on top of the keyboard, and the sheet scrolls inside what is left.
 *
 * Only a keyboard counts: a browser's own bars sliding in and out move the viewport by far less than 120px.
 * Where there is no keyboard (any desktop) the value stays `0px` and nothing reads it.
 */
function useKeyboardInset(scrim: RefObject<HTMLDivElement | null>): void {
  useEffect(() => {
    const viewport = window.visualViewport;
    const el = scrim.current;
    if (!viewport || !el) return;
    let seen = '';
    const place = () => {
      // A page pinched larger also has a smaller visible part; that is not a keyboard.
      const pinched = Math.abs((viewport.scale ?? 1) - 1) > 0.01;
      const covered = pinched ? 0 : window.innerHeight - viewport.height - viewport.offsetTop;
      const next = covered > 120 ? `${Math.round(covered)}px` : '0px';
      if (next === seen) return;
      seen = next;
      el.style.setProperty('--kb', next);
      // While it is up the scrim says so, and the sheet's buttons hold to its last line as the rest scrolls.
      if (next === '0px') el.removeAttribute('data-keyboard');
      else el.setAttribute('data-keyboard', 'up');
      // The field being typed in stays in sight inside the shorter sheet.
      const typing = document.activeElement;
      if (next !== '0px' && typing instanceof HTMLElement && el.contains(typing)) {
        typing.scrollIntoView?.({ block: 'nearest' });
      }
    };
    place();
    viewport.addEventListener('resize', place);
    viewport.addEventListener('scroll', place);
    return () => {
      viewport.removeEventListener('resize', place);
      viewport.removeEventListener('scroll', place);
    };
  }, [scrim]);
}

export function Overlay({ label, onClose, children }: Props) {
  const scrim = useRef<HTMLDivElement>(null);
  useKeyboardInset(scrim);

  return (
    <div className="overlay" ref={scrim} onMouseDown={onClose}>
      <section
        className="dialog"
        role="dialog"
        aria-modal="true"
        aria-label={label}
        onMouseDown={(event) => event.stopPropagation()}
      >
        <button className="close-button" type="button" onClick={onClose}>
          Close
        </button>
        {children}
      </section>
    </div>
  );
}

/**
 * The two keyboard facts the whole panel shares, plus the topbar's trigger.
 *
 * ── Escape closes ANY overlay ───────────────────────────────────────────────
 * One `window` listener, not one per dialog: a per-dialog listener is a dialog
 * that can be added without one, and the first time that happens the sheet a
 * person cannot dismiss is the one with unsaved writing in it.
 *
 * ── The topbar trigger is bound here rather than in the topbar ──────────────
 * `FoundersPanel` owns `header.topbar` and renders the reference's
 * `.search-trigger` verbatim. The search corpus, however, is built from the
 * data THIS subtree has loaded — the directory list and the open record — so
 * the state that opens the sheet cannot live in the topbar without hoisting the
 * whole payload above it. Binding the existing button by its own class is the
 * narrow alternative, and it is preferable to the only other options: a topbar
 * button that does nothing (the one thing §1.4 forbids outright) or a second
 * trigger rendered next to the first.
 */
export function useOverlayShortcuts(options: {
  onSearch: () => void;
  onEscape: () => void;
}): void {
  const { onSearch, onEscape } = options;

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        onSearch();
      }
      if (event.key === 'Escape') onEscape();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onSearch, onEscape]);

  useEffect(() => {
    const trigger = document.querySelector<HTMLButtonElement>('.search-trigger');
    if (!trigger) return;
    const open = () => onSearch();
    trigger.addEventListener('click', open);
    return () => trigger.removeEventListener('click', open);
  }, [onSearch]);
}
