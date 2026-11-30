/**
 * The Admin's box for a Founder's phone number (2026-11-30).
 *
 * The owner, of the Founder's details page telling them "Your saved phone number has extra digits": "make it so the
 * admin can't put in a number that is wrong also give the admin the option to leave it blank when setting up". So the
 * wrong number never gets typed in the first place. A Founder's number is a US or Canadian one, so the box takes only
 * what one can be: ten digits after +1, whose area code and next three digits don't start with 0 or 1. A keystroke or
 * a paste that would make anything else is not taken, and the line under the box says why. It shapes the number as it
 * is typed ("+1 (212) 555-0148") and it may stay empty: a Founder can add their number themselves.
 *
 * The value it hands back is the digits alone; `founderPhone` turns them into what is saved ("+12125550148").
 */

import { useState } from 'react';

/** The digits a US or Canadian number holds after +1, or null when the text can't be one. */
export function usPhoneDigits(raw: string): string | null {
  const text = raw.trim();
  // Another country's code.
  if (text.startsWith('+') && !text.startsWith('+1')) return null;
  let digits = (text.startsWith('+1') ? text.slice(2) : text).replace(/\D/g, '');
  // A whole number pasted with its country code: "1 212 555 0148".
  if (!text.startsWith('+1') && digits.length === 11 && digits.startsWith('1')) digits = digits.slice(1);
  if (digits.length > 10) return null;
  // No area code, and no exchange, starts with 0 or 1.
  if (/^[01]/.test(digits) || /^\d{3}[01]/.test(digits)) return null;
  return digits;
}

/** As it reads while it is typed: "+1 (212", "+1 (212) 555", "+1 (212) 555-0148". */
export function formatUsPhone(digits: string): string {
  if (!digits) return '';
  if (digits.length <= 3) return `+1 (${digits}`;
  if (digits.length <= 6) return `+1 (${digits.slice(0, 3)}) ${digits.slice(3)}`;
  return `+1 (${digits.slice(0, 3)}) ${digits.slice(3, 6)}-${digits.slice(6)}`;
}

/** What is saved for the digits: "+1" and all ten, or nothing. */
export const founderPhone = (digits: string) => (digits ? `+1${digits}` : '');

export const PHONE_HINT = 'Optional. A US or Canada number: 10 digits after +1.';
export const PHONE_REFUSED = 'That is not a US or Canada number. They have 10 digits after +1.';
export const PHONE_SHORT = 'Enter all 10 digits, or leave the phone number empty.';

export function FounderPhoneInput({ id, className, digits, onDigits, problem, hintId }: {
  id: string;
  className?: string;
  digits: string;
  onDigits: (digits: string) => void;
  /** A refusal from the form (a number left part-written), shown in place of the hint. */
  problem?: string;
  hintId: string;
}) {
  const [refused, setRefused] = useState(false);
  const note = problem || (refused ? PHONE_REFUSED : PHONE_HINT);
  return (
    <>
      <input
        id={id}
        className={className}
        type="tel"
        inputMode="tel"
        // Somebody else's number: never offer the Admin's own.
        autoComplete="off"
        placeholder="+1 (212) 555-0148"
        value={formatUsPhone(digits)}
        aria-invalid={!!problem || undefined}
        aria-describedby={hintId}
        onChange={(event) => {
          const next = usPhoneDigits(event.target.value);
          setRefused(next === null);
          if (next !== null) onDigits(next);
        }}
      />
      <small id={hintId} role={problem || refused ? 'alert' : undefined}>{note}</small>
    </>
  );
}
