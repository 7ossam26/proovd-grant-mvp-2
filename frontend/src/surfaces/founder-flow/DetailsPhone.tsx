import { Fragment, useRef } from 'react';

export function phoneParts(value: string) {
  const digits = value.replace(/\D/g, '');
  const international = value.trim().startsWith('+') && !value.trim().startsWith('+1');
  const national = !international && (value.trim().startsWith('+1') || (digits.length === 11 && digits.startsWith('1')))
    ? digits.slice(1) : digits;
  return { national, international };
}

/** Keep the digit boxes visible while editing; save only when leaving the group. */
export function DetailsPhone({ value, onChange, onBlur }: {
  value: string; onChange: (value: string) => void; onBlur: () => void;
}) {
  const fields = useRef<Array<HTMLInputElement | null>>([]);
  const { national, international } = phoneParts(value);
  const count = Math.max(international ? national.length + 1 : 10, national.length);
  const focus = (index: number) => fields.current[Math.max(0, Math.min(count - 1, index))]?.focus({ preventScroll: true });
  const update = (digits: string) => onChange(digits ? `${international ? '+' : '+1'}${digits}` : '');
  const paste = (text: string, index: number) => {
    const digits = text.replace(/\D/g, '');
    if (!digits) return;
    if (text.trim().startsWith('+') || digits.length >= 10) {
      const parsed = phoneParts(text);
      if (parsed.national.length > (parsed.international ? 15 : 10)) return;
      onChange(`${parsed.international ? '+' : '+1'}${parsed.national}`);
      focus(parsed.national.length - 1);
    } else {
      const next = national.slice(0, index) + digits + national.slice(index + digits.length);
      if (next.length > (international ? 15 : 10)) return;
      update(next);
      focus(index + digits.length);
    }
  };
  return <div className="ff-hl__phone" role="group" aria-label="Phone number"
    onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) onBlur(); }}>
    <div className="ff-hl__phone-boxes">
      <span aria-hidden="true">{international ? '+' : '+1 ('}</span>
      {Array.from({ length: count }, (_, index) => <Fragment key={index}>
        {!international && index === 3 ? <span aria-hidden="true">)</span> : null}
        {!international && index === 6 ? <span aria-hidden="true">-</span> : null}
        <input ref={element => { fields.current[index] = element; }}
          id={index === 0 ? 'ff-hl-phone' : undefined}
          className="ff-hl__phone-digit" type="tel" inputMode="numeric" autoComplete="off"
          aria-label={index === 0 ? 'Phone Number:' : `Phone digit ${index + 1}`}
          value={national[index] ?? ''}
          onFocus={event => event.currentTarget.select()}
          onPaste={event => { event.preventDefault(); paste(event.clipboardData.getData('text'), index); }}
          onChange={event => {
            const digits = event.target.value.replace(/\D/g, '');
            if (digits.length > 1) { paste(event.target.value, index); return; }
            update(national.slice(0, index) + digits + national.slice(index + 1));
            if (digits) focus(Math.min(index + 1, national.length + 1));
          }}
          onKeyDown={event => {
            if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
              event.preventDefault(); focus(index + (event.key === 'ArrowLeft' ? -1 : 1));
            } else if (event.key === 'Backspace') {
              event.preventDefault();
              const target = national[index] ? index : Math.max(0, Math.min(index - 1, national.length - 1));
              update(national.slice(0, target) + national.slice(target + 1));
              focus(target);
            }
          }} />
      </Fragment>)}
    </div>
  </div>;
}
