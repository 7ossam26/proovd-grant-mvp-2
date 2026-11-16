import { useLayoutEffect, useRef } from 'react';
import { founderFlowPath } from '@proovd/shared';
import type { FeeState } from '../founder/api.js';
import { feeSummaryIn } from '../../components/anim.js';
import { useFlowNav } from './FlowPage.js';

const rows = [
  ['visuals', 'Visuals', 'Screenshots, mockups or a demo'],
  ['branding', 'Branding', 'Logo, colors and fonts'],
  ['interview', 'Interview', 'A quick call with our team'],
  ['story', 'Story', 'Why you’re building this'],
  ['socials', 'Socials', 'Where people can follow you'],
] as const;
const money = (cents: string) => {
  const value = BigInt(cents);
  const fraction = value % 100n;
  return '$' + String(value / 100n) + (fraction ? '.' + fraction.toString().padStart(2, '0') : '');
};

export function FeeSummary({ fee, busy, onCheckout }: { fee: FeeState; busy: boolean; onCheckout: () => void }) {
  const { leave, leaveToPage, param } = useFlowNav();
  const allDone = fee.completedItems >= rows.length;
  const root = useRef<HTMLElement>(null);
  // The page's entrance, once per arrival.
  useLayoutEffect(() => feeSummaryIn(root.current), []);
  return (
    <section ref={root} className="ff-fee-summary" data-all-done={allDone || undefined} aria-labelledby="fee-summary-title">
      <h1 id="fee-summary-title">Last look.</h1>
      <div className="ff-fee-summary__columns">
        <div>
          <button className="ff-fee-summary__answers" onClick={() => leaveToPage('last-look', -1)}>
            <svg viewBox="0 0 48 48" aria-hidden="true"><path d="m6 25 12 12L42 11" /></svg>
            <span><strong>{allDone ? 'All answers are in' : 'Your answers are in'}</strong><small>Problem, Solution, Positioning{allDone ? ' + 5 bonuses' : ''}</small></span>
            <span className="ff-fee-summary__edit">Edit <span aria-hidden="true">›</span></span>
          </button>
          {!allDone && <><p className="ff-fee-summary__intro">Help your affiliates and your wallet:</p>
          <div className="ff-fee-summary__rows">
            {rows.map(([key, title, description]) => {
              const complete = fee.discountLines.some(line => line.item === key);
              return <button key={key} className="ff-fee-summary__row" data-complete={complete || undefined} onClick={() => leave(`${founderFlowPath(key, param)}?from=fee`, -1)}>
                <span className="ff-fee-summary__plus" aria-label={complete ? 'Completed' : 'Add'}>{complete ? '✓' : '+'}</span>
                <span><strong>{title}</strong><small>{description}</small></span>
                <b>- {money(fee.itemDiscountCents)}</b>
              </button>;
            })}
          </div></>}
        </div>
        <aside className="ff-fee-summary__panel" aria-label="Summary">
          <h2>Summary</h2>
          <dl><div><dt>Listing fee</dt><dd>{money(fee.baseCents)}</dd></div><div><dt>Bonus savings</dt><dd>−{money(fee.discountCents)}</dd></div></dl>
          <div className="ff-fee-summary__total"><strong>Total</strong><span className="ff-fee-summary__prices">{allDone && <del>{money(fee.baseCents)}</del>}<b>{money(fee.subtotalCents)}</b></span></div>
          <progress max={5} value={fee.completedItems} aria-label="Bonus savings progress" />
          <p className="ff-fee-summary__remaining">{allDone ? <><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="12" /><path d="m7 12 3 3 7-7" /></svg>Lowest fee unlocked</> : BigInt(fee.remainingDiscountCents) > 0n ? money(fee.remainingDiscountCents) + ' away from the lowest fee' : 'Lowest fee unlocked'}</p>
          <button className="ff-fee-summary__checkout" disabled={busy} onClick={onCheckout}>{busy ? 'Continuing…' : 'Checkout'}</button>
          <div className="ff-fee-summary__policies">
            <p><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 10a9 9 0 1 1 0 5M3 3v7h7" /></svg><span>Full refund if no Creator accepts within 72 hours.</span></p>
            <p><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="M12 6v6l5 3" /></svg><span>Changed your mind? Cancel within 48 hours, before launch, for a full refund.</span></p>
          </div>
        </aside>
      </div>
    </section>
  );
}
