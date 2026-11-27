import { useRef, type ClipboardEvent, type KeyboardEvent } from 'react';
import { phoneParts } from './DetailsPhone.js';

/** The three parts of a US or Canadian number: area code, exchange, line. */
const GROUPS = [
  { start: 0, end: 3, label: 'Phone Number:' },
  { start: 3, end: 6, label: 'Phone number, next three digits' },
  { start: 6, end: 10, label: 'Phone number, last four digits' },
] as const;

/** Ten digits from anything typed, pasted or autofilled: a "+1" or a leading 1 is the country code. */
function wholeNumber(text: string): string {
  const digits = text.replace(/\D/g, '');
  return (digits.length === 11 && digits.startsWith('1') ? digits.slice(1) : digits).slice(0, 10);
}

/**
 * Phones (2026-11-26): the number is always a US or Canadian one, so "+1"
 * and three boxes drawn like the email code's: the area code, the next three
 * digits and the last four. The owner found ten single-digit boxes too thin
 * on a phone and asked for the digits to be grouped like this.
 *
 * Typing fills the boxes in order and moves on when one is full. Backspace in
 * an empty box goes back a box. A whole number, pasted or autofilled into any
 * box, is spread across all three. It writes the same value as the desktop
 * boxes (DetailsPhone): "+1" and the ten digits. It saves when the Founder
 * leaves the group.
 */
export function DetailsPhoneUs({ value, onChange, onBlur }: {
  value: string; onChange: (value: string) => void; onBlur: () => void;
}) {
  const fields = useRef<Array<HTMLInputElement | null>>([]);
  const national = phoneParts(value).national.slice(0, 10);
  // What was last written, ahead of the re-render: a box focused by a keystroke
  // must judge "is an earlier box unfinished?" by the digits just typed.
  const latest = useRef(national);
  latest.current = national;
  const write = (digits: string) => {
    const kept = digits.slice(0, 10);
    latest.current = kept;
    onChange(kept ? `+1${kept}` : '');
  };
  // Put the caret in a box. With `at` omitted it goes to the end of what is there.
  const place = (group: number, at?: number) => {
    const field = fields.current[Math.max(0, Math.min(GROUPS.length - 1, group))];
    if (!field) return;
    field.focus({ preventScroll: true });
    const caret = at ?? field.value.length;
    requestAnimationFrame(() => field.setSelectionRange(caret, caret));
  };
  const groupOf = (length: number) => GROUPS.findIndex(group => length < group.end);
  const fillWhole = (text: string) => {
    const digits = wholeNumber(text);
    write(digits);
    place(digits.length >= 10 ? 2 : groupOf(digits.length));
  };

  return <div className="ff-hl__phone ff-hl__phone--us" role="group" aria-label="Phone number"
    onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) onBlur(); }}>
    <div className="ff-hl__phone-boxes">
      <span className="ff-hl__phone-code" aria-hidden="true">+1</span>
      {GROUPS.map((group, index) => {
        const size = group.end - group.start;
        const shown = national.slice(group.start, group.end);
        return <input key={group.start}
          ref={element => { fields.current[index] = element; }}
          id={index === 0 ? 'ff-hl-phone' : undefined}
          className="ff-hl__phone-group"
          style={{ flexGrow: size }}
          type="tel" inputMode="numeric"
          autoComplete={index === 0 ? 'tel-national' : 'off'}
          enterKeyHint={index === GROUPS.length - 1 ? 'done' : 'next'}
          aria-label={group.label}
          placeholder={'•'.repeat(size)}
          value={shown}
          onFocus={() => {
            // The digits run in order: a box after an unfinished one sends the caret back to it.
            const first = groupOf(latest.current.length);
            if (first >= 0 && first < index) place(first);
          }}
          onPaste={(event: ClipboardEvent<HTMLInputElement>) => {
            const text = event.clipboardData.getData('text');
            if (!/\d/.test(text)) return;
            event.preventDefault();
            if (text.trim().startsWith('+') || wholeNumber(text).length >= 10) { fillWhole(text); return; }
            const digits = text.replace(/\D/g, '');
            const next = (national.slice(0, group.start) + shown + digits + national.slice(group.end)).slice(0, 10);
            write(next);
            place(next.length >= 10 ? 2 : groupOf(next.length));
          }}
          onChange={event => {
            const text = event.target.value;
            const digits = text.replace(/\D/g, '');
            // Autofill, or a whole number typed in one go.
            if (text.trim().startsWith('+') || digits.length > size + 1) { fillWhole(text); return; }
            const next = national.slice(0, group.start) + digits + national.slice(group.end);
            write(next);
            const last = index === GROUPS.length - 1;
            // One digit past a full box carries on into the next box.
            if (digits.length > size && !last) place(index + 1, 1);
            else if (digits.length === size && shown.length < size && !last) place(index + 1, 0);
          }}
          onKeyDown={(event: KeyboardEvent<HTMLInputElement>) => {
            const field = event.currentTarget;
            const atStart = field.selectionStart === 0 && field.selectionEnd === 0;
            if (event.key === 'Backspace' && index > 0 && (shown === '' || atStart)) {
              event.preventDefault();
              write(national.slice(0, group.start - 1) + national.slice(group.start));
              place(index - 1);
            } else if (event.key === 'ArrowLeft' && atStart && index > 0) {
              event.preventDefault(); place(index - 1);
            } else if (event.key === 'ArrowRight' && field.selectionStart === shown.length && index < GROUPS.length - 1) {
              event.preventDefault(); place(index + 1, 0);
            }
          }} />;
      })}
    </div>
  </div>;
}
