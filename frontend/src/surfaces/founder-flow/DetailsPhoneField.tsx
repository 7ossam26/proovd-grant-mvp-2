import { phoneParts } from './DetailsPhone.js';

/** "(202) 555-0123" as the digits arrive. */
function formatNational(digits: string) {
  if (!digits) return '';
  if (digits.length <= 3) return `(${digits}`;
  if (digits.length <= 6) return `(${digits.slice(0, 3)}) ${digits.slice(3)}`;
  return `(${digits.slice(0, 3)}) ${digits.slice(3, 6)}-${digits.slice(6)}`;
}

/**
 * Phones: the number as one native field, the way an iPhone form asks for it.
 * The phone keypad, autofill from the contact card, and the familiar
 * "(202) 555-0123" shape as it is typed. It writes the same value as the
 * desktop digit boxes (DetailsPhone): "+1" and the national digits, or "+"
 * and the digits for a number outside the US.
 */
export function DetailsPhoneField({ value, onChange, onBlur, labelledBy }: {
  value: string; onChange: (value: string) => void; onBlur: () => void; labelledBy: string;
}) {
  const { national, international } = phoneParts(value);
  const shown = international ? `+${national}` : formatNational(national);
  return <div className="ff-hl__phone-field">
    {international ? null : <span className="ff-hl__phone-prefix" aria-hidden="true">+1</span>}
    <input
      id="ff-hl-phone-field"
      type="tel"
      inputMode="tel"
      autoComplete={international ? 'tel' : 'tel-national'}
      aria-labelledby={labelledBy}
      placeholder="(555) 555-0123"
      value={shown}
      onBlur={onBlur}
      onChange={(event) => {
        const text = event.target.value;
        let digits = text.replace(/\D/g, '');
        if (text.trim().startsWith('+') && !text.trim().startsWith('+1')) {
          onChange(digits ? `+${digits}` : '');
          return;
        }
        if (!international && digits.length === 11 && digits.startsWith('1')) digits = digits.slice(1);
        // Deleting a bracket, space or dash removes the digit before it, so
        // backspace never sticks on the formatting.
        if (digits === national && text.length < shown.length) digits = digits.slice(0, -1);
        onChange(digits ? `${international ? '+' : '+1'}${digits}` : '');
      }}
    />
  </div>;
}
