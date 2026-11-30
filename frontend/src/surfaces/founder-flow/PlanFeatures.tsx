import { useLayoutEffect, useRef } from 'react';
import { joinPerk, splitPerk } from './perkLine.js';

const descriptionPlaceholder = 'Optional description';

export function PlanFeatures({ body, previousPlan, inlineLabels, onChange }: {
  body: string;
  previousPlan?: string;
  inlineLabels: boolean;
  onChange: (body: string) => void;
}) {
  const lines = body.split('\n');
  const rows = lines[lines.length - 1]?.trim() ? [...lines, ''] : lines;
  const lastRow = useRef<HTMLDivElement>(null);
  const previousRowCount = useRef(rows.length);
  useLayoutEffect(() => {
    const appended = rows.length > previousRowCount.current;
    previousRowCount.current = rows.length;
    const row = lastRow.current;
    if (!inlineLabels || !appended || !row?.animate || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const opening = row.animate([
      { height: '0px', opacity: 0, transform: 'translateY(-6px)', overflow: 'clip' },
      { height: `${row.offsetHeight}px`, opacity: 1, transform: 'translateY(0)', overflow: 'clip' },
    ], { duration: 240, easing: 'cubic-bezier(.2,.75,.25,1)' });
    return () => opening.cancel();
  }, [inlineLabels, rows.length]);
  const update = (index: number, name: string, detail: string) => {
    const next = [...lines];
    next[index] = joinPerk(name, detail);
    onChange(next.join('\n'));
  };

  const includes = previousPlan ? `All ${previousPlan} perks, plus` : 'What’s included';
  return <section className="plan-features" aria-label={includes} onBlur={event => {
    if (event.currentTarget.contains(event.relatedTarget)) return;
    const kept = lines.filter(line => splitPerk(line).name.trim()).join('\n');
    if (kept !== body) onChange(kept);
  }}>
    {!inlineLabels && <h2>{includes}</h2>}
    {rows.map((line, i) => {
      const { name, detail } = splitPerk(line);
      const named = Boolean(name.trim());
      const nameProps = {
        required: i === 0, 'data-plan-field': 'feature', 'aria-label': `Feature ${i + 1}`,
        placeholder: i === 0 ? 'Feature name' : 'Another feature…', value: name,
      };
      const description = <textarea className="plan-features__description" aria-label={`Feature ${i + 1} description`}
        disabled={!named} placeholder={descriptionPlaceholder} rows={1} value={detail}
        onChange={event => update(i, name, event.target.value)} />;
      return <div className="plan-features__item" key={i} ref={i === rows.length - 1 ? lastRow : undefined}
        data-named={named || undefined} data-described={Boolean(detail.trim()) || undefined}>
        {inlineLabels ? <>
          <span aria-hidden="true" className="plan-features__marker" />
          <div className="plan-features__name-field">
            <textarea {...nameProps} className="plan-features__name" rows={1}
              onChange={event => update(i, event.target.value.replace(/[\r\n]+/g, ' '), detail)} />
            <div className="plan-features__underline" aria-hidden="true"><span>{name || nameProps.placeholder}</span></div>
          </div>
          <div className="plan-features__detail"><div>
            <div className="plan-features__description-field">
              {description}
              <div className="plan-features__underline" aria-hidden="true"><span>{detail || descriptionPlaceholder}</span></div>
            </div>
          </div></div>
        </> : <>
          <input {...nameProps} placeholder={i === 0 ? 'Feature name' : 'Add another feature'}
            onChange={event => update(i, event.target.value, detail)} />
          {Boolean(named || detail) && description}
        </>}
      </div>;
    })}
  </section>;
}
