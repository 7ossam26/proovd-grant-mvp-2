/**
 * Pasting a picture into the Admin panel (2026-11-19).
 *
 * The ask, in the user's words: "any admin input field I need to be able to
 * paste a pic directly into it like I can paste it in like a whatsapp or any
 * text box cause I copy from the founders profiles". A picture copied from a
 * page, a screenshot tool or the file manager is on the clipboard; Ctrl+V here
 * puts it into a picture field as if it had been chosen through "Upload".
 *
 * It is one listener for the whole panel rather than a handler on each field:
 * every picture field in the panel is an `<input type="file">` whose own
 * `onChange` reads `event.target.files`, so handing the field the pasted file
 * and firing `change` runs exactly what choosing a file runs: the same
 * checks, the same squaring, the same saving, the same refusals. A field
 * added later takes pastes without knowing about any of this.
 *
 * Which field a paste is for, in order:
 *
 *  1. the field the keyboard is on (it, or the button it is dressed as);
 *  2. the field being pointed at: reading outwards from what is under the
 *     pointer, the first part of the page that has a picture field in it, if
 *     it has just the one;
 *  3. the same reading from wherever the keyboard is;
 *  4. the only picture field there is.
 *
 * If none of those settles it (several fields, none pointed at), nothing is
 * guessed: a picture in the wrong field replaces somebody's logo. The panel
 * says to point at the field and paste again.
 *
 * A paste that carries words into a place words can be typed is left alone:
 * that one is the text box's. With a dialog open, only its fields count. A
 * field that is switched off, or that does not take pictures (a recording, a
 * transcript), is never a destination.
 */

import { useEffect, useState } from 'react';

/** How long the panel says where to point, and how long a field shows that the picture went into it. */
const NOTE_MS = 4200;
const MARK_MS = 1600;

/** What the panel says when a paste could be for more than one field. */
export const POINT_AT_ONE = 'Point at the picture field you want, then paste again.';

/** The pictures on a clipboard: files first (a copied file, a screenshot), then whatever else is offered as a file. */
export function picturesIn(data: DataTransfer | null): File[] {
  if (!data) return [];
  const files = Array.from(data.files ?? []);
  if (files.length === 0) {
    for (const item of Array.from(data.items ?? [])) {
      const file = item.kind === 'file' ? item.getAsFile() : null;
      if (file) files.push(file);
    }
  }
  return files.filter((file) => file.type.startsWith('image/'));
}

/** Whether a field's own `accept` takes this file. A field that names no types is not treated as a picture field. */
export function takes(input: HTMLInputElement, file: File): boolean {
  const type = file.type.toLowerCase();
  const name = file.name.toLowerCase();
  return input.accept
    .split(',')
    .map((part) => part.trim().toLowerCase())
    .filter(Boolean)
    .some((part) => (part.startsWith('.') ? name.endsWith(part) : part.endsWith('/*') ? type.startsWith(part.slice(0, -1)) : part === type));
}

/** The open dialog, when there is one: what is behind it cannot be reached, by a paste either. */
const openDialog = (root: Document): Element | null => Array.from(root.querySelectorAll('[role="dialog"][aria-modal="true"]')).pop() ?? null;

/** Every field a pasted picture could go into right now. */
export function pictureFields(root: Document, file: File): HTMLInputElement[] {
  const within: ParentNode = openDialog(root) ?? root;
  return Array.from(within.querySelectorAll<HTMLInputElement>('input[type="file"]')).filter(
    // `hidden` on the field itself is how several are dressed (a button stands in for them); on something round it, it is put away.
    (input) => !input.disabled && takes(input, file) && !input.parentElement?.closest('[hidden], [inert], [aria-hidden="true"]'),
  );
}

/** Reading outwards from an element: the first part of the page with a picture field in it, if it has just the one. */
function nearest(fields: readonly HTMLInputElement[], from: Element | null): HTMLInputElement | null {
  for (let at = from; at; at = at.parentElement) {
    const inside = fields.filter((field) => at.contains(field));
    if (inside.length === 1) return inside[0]!;
    if (inside.length > 1) return null;
  }
  return null;
}

/** The field a paste is for (see the order at the top), or null when it could be more than one. */
export function fieldFor(fields: readonly HTMLInputElement[], focused: Element | null, pointed: Element | null): HTMLInputElement | null {
  const own = focused ? fields.find((field) => field === focused || !!field.closest('label')?.contains(focused)) : undefined;
  return own ?? nearest(fields, pointed) ?? nearest(fields, focused) ?? (fields.length === 1 ? fields[0]! : null);
}

/** Somewhere words can be typed. */
function typesText(element: Element): boolean {
  if (element instanceof HTMLTextAreaElement) return true;
  if (element instanceof HTMLInputElement) return !['file', 'button', 'submit', 'reset', 'checkbox', 'radio', 'range', 'color', 'image'].includes(element.type);
  return element instanceof HTMLElement && element.isContentEditable;
}

/** Hands a field its files and tells it so, which is all that choosing them through the field does. */
export function give(input: HTMLInputElement, files: readonly File[]): void {
  if (typeof DataTransfer === 'function') {
    const carried = new DataTransfer();
    for (const file of files) carried.items.add(file);
    input.files = carried.files;
  } else {
    // Where there is no DataTransfer to build a list with (a test's page), the field is simply told what it holds.
    Object.defineProperty(input, 'files', { configurable: true, value: files });
  }
  input.dispatchEvent(new Event('change', { bubbles: true }));
}

/** What shows that a field took the picture: the button it is dressed as, or the part of the page it belongs to. */
const markOf = (field: HTMLInputElement): Element | null => field.closest('label') ?? field.closest('section, fieldset, form') ?? field.parentElement;

/**
 * Listens for pasted pictures for as long as the panel is up. Returns what the panel has to say about the last
 * one, which is nothing unless it could not tell which field was meant.
 */
export function usePastedPictures(): string {
  const [note, setNote] = useState('');

  useEffect(() => {
    let pointer: { x: number; y: number; on: Element | null } | null = null;
    let noteTimer = 0;
    const marks = new Map<Element, number>();

    const onMove = (event: PointerEvent) => {
      pointer = { x: event.clientX, y: event.clientY, on: event.target instanceof Element ? event.target : null };
    };
    /** What the pointer is on now: the page may have scrolled under it since it last moved. */
    const pointed = (): Element | null => {
      if (!pointer) return null;
      const now = typeof document.elementFromPoint === 'function' ? document.elementFromPoint(pointer.x, pointer.y) : null;
      return now ?? (pointer.on?.isConnected ? pointer.on : null);
    };
    const say = (words: string) => {
      setNote(words);
      window.clearTimeout(noteTimer);
      noteTimer = window.setTimeout(() => setNote(''), NOTE_MS);
    };
    const mark = (field: HTMLInputElement) => {
      const shown = markOf(field);
      if (!shown) return;
      shown.setAttribute('data-pasted-here', '');
      window.clearTimeout(marks.get(shown));
      marks.set(shown, window.setTimeout(() => {
        shown.removeAttribute('data-pasted-here');
        marks.delete(shown);
      }, MARK_MS));
      // A field off the screen took it: bring it to where that can be seen.
      const box = shown.getBoundingClientRect();
      const offScreen = box.height > 0 && (box.bottom < 0 || box.top > window.innerHeight);
      if (offScreen && !shown.closest('.add-affiliate-form') && typeof shown.scrollIntoView === 'function') shown.scrollIntoView({ block: 'center', behavior: 'smooth' });
    };

    const onPaste = (event: ClipboardEvent) => {
      if (event.defaultPrevented) return;
      const pictures = picturesIn(event.clipboardData);
      if (pictures.length === 0) return;
      const focused = document.activeElement instanceof HTMLElement && document.activeElement !== document.body ? document.activeElement : null;
      // Words on the clipboard and somewhere to type them: that paste is the text box's (a spreadsheet's cells
      // come with a picture of themselves).
      if (focused && typesText(focused) && event.clipboardData?.getData('text/plain').trim()) return;
      const fields = pictureFields(document, pictures[0]!);
      if (fields.length === 0) return;

      event.preventDefault();
      const field = fieldFor(fields, focused, pointed());
      if (!field) {
        say(POINT_AT_ONE);
        return;
      }
      setNote('');
      give(field, field.multiple ? pictures.filter((picture) => takes(field, picture)) : [pictures[0]!]);
      mark(field);
    };

    document.addEventListener('paste', onPaste);
    document.addEventListener('pointermove', onMove, { passive: true });
    return () => {
      document.removeEventListener('paste', onPaste);
      document.removeEventListener('pointermove', onMove);
      window.clearTimeout(noteTimer);
      for (const [shown, timer] of marks) {
        window.clearTimeout(timer);
        shown.removeAttribute('data-pasted-here');
      }
    };
  }, []);

  return note;
}

/**
 * What the panel says about a paste it could not place. The toast's own shape, on the accent the reference keeps
 * for "needs attention", and at the other foot of the window from the panels' own confirmations so the two never
 * sit on each other.
 */
export function PasteNote({ message }: { message: string }) {
  if (!message) return null;
  return (
    <div className="toast toast--attention" role="status">
      {message}
    </div>
  );
}
