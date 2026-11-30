import { useLayoutEffect, useRef, useState } from 'react';
import { founderFlowPath } from '@proovd/shared';
import type { FeeState } from '../founder/api.js';
import { feeBonusTick, feeSummaryIn } from '../../components/anim.js';
import { useFlowNav } from './FlowPage.js';
import { CHECKOUT_PHONE, usePhoneLayout } from './usePhoneLayout.js';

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

/* Phones' bonus marks (2026-11-26): a grey plus while the bonus
   is still there to take, the filled mint check once it is done, and the row
   chevron. Drawn as SVG so they sit on the row's centre line. The text
   glyphs stay for desktop and for a phone held sideways. */
// A plain plus, no ring (the owner asked for the circles to go, 2026-11-26).
const AddMark = () => <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M10 4.5v11M4.5 10h11" /></svg>;
const DoneMark = () => <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="12" /><path d="m7 12 3 3 7-7" /></svg>;
const Chevron = () => <svg viewBox="0 0 7 12" aria-hidden="true"><path d="m1 1 5 5-5 5" /></svg>;

/**
 * `notice`: a cancelled checkout or a payment error (FeeStep's note). On
 * phones it takes the line under the headline, so somebody back from Stripe
 * reads "nothing was charged" without scrolling; elsewhere FeeStep's own note
 * shows it.
 */
export function FeeSummary({ fee, busy, onCheckout, notice = null }: { fee: FeeState; busy: boolean; onCheckout: () => void; notice?: string | null }) {
  const { leave, leaveToPage, param } = useFlowNav();
  const allDone = fee.completedItems >= rows.length;
  const root = useRef<HTMLElement>(null);
  const phone = usePhoneLayout(CHECKOUT_PHONE);
  /* The 600px phone layout the phone stylesheet is written for. A phone held
     sideways also matches CHECKOUT_PHONE, but it keeps the earlier layout. */
  const narrow = usePhoneLayout();
  const pendingKey = `proovd:fee-bonus:${param}`;
  const [receipt, setReceipt] = useState<{ key: string; text: string } | null>(null);
  useLayoutEffect(() => {
    if (!phone) return;
    const key = sessionStorage.getItem(pendingKey);
    if (!key) return;
    sessionStorage.removeItem(pendingKey);
    const line = fee.discountLines.find(item => item.item === key);
    const title = rows.find(row => row[0] === key)?.[1];
    if (line && title) setReceipt({ key, text: `${title} saved you ${money(line.discountCents)}` });
  }, [phone, pendingKey, fee.discountLines]);
  const saved = BigInt(fee.discountCents) > 0n;
  const canStillSave = BigInt(fee.remainingDiscountCents) > 0n;
  const phoneTitle = canStillSave
    ? `You can still save ${money(fee.remainingDiscountCents)}`
    : saved ? `You’ve saved ${money(fee.discountCents)}` : 'Your listing fee';
  // The page's entrance, once per arrival.
  useLayoutEffect(() => feeSummaryIn(root.current), []);
  /* Done bonuses up top, the ones still to do under them, each group in its usual order (2026-12-01, the owner:
     "group the done ones up and the not done ones down"). */
  const isDone = (key: string) => fee.discountLines.some(line => line.item === key);
  const ordered = [...rows].sort((a, b) => Number(isDone(b[0])) - Number(isDone(a[0])));
  // Phones: the bonus just finished draws its check as the page arrives.
  useLayoutEffect(() => (narrow && receipt ? feeBonusTick(root.current) : undefined), [narrow, receipt]);
  return (
    <section ref={root} className="ff-fee-summary" data-all-done={allDone || undefined} aria-labelledby="fee-summary-title">
      {/* Phones (2026-11-26): the owner asked for the savings in place of
          "Last look.": what is still there to take, or, once there is nothing
          left to take, what was saved. */}
      <h1 id="fee-summary-title">{narrow ? phoneTitle : 'Last look.'}</h1>
      {phone && !narrow && receipt && <p className="ff-fee-summary__receipt" role="status">{receipt.text}</p>}
      <div className="ff-fee-summary__columns">
        <div>
          {/* Phones: the owner asked for this line to go. (Back here goes to how
              Creators are paid; the answers are further back in the flow.) */}
          {!narrow && <button className="ff-fee-summary__answers" onClick={() => leaveToPage('last-look', -1)}>
            <svg viewBox="0 0 48 48" aria-hidden="true"><path d="m6 25 12 12L42 11" /></svg>
            <span><strong>{allDone ? 'All answers are in' : 'Your answers are in'}</strong><small>Problem, Solution, Positioning{allDone ? ' + 5 bonuses' : ''}</small></span>
            <span className="ff-fee-summary__edit">Edit <span aria-hidden="true">›</span></span>
          </button>}
          {/* Phones: a line under the headline only when there is news: a
              cancelled checkout or payment error first, then a saving just
              made, or, once all five are in, the lowest fee. The standing "Each
              bonus you finish takes $2 off" line went (the owner, 2026-11-26). */}
          {narrow
            ? (notice || receipt || allDone) && <p className="ff-fee-summary__intro ff-fee-summary__intro--phone">
                {notice
                  ? <span className="ff-fee-summary__notice" role="status">{notice}</span>
                  : receipt
                  ? <span className="ff-fee-summary__receipt" role="status">{receipt.text}</span>
                  : <span className="ff-fee-summary__receipt ff-fee-summary__receipt--unlocked">Lowest fee unlocked</span>}
              </p>
            : !allDone && <p className="ff-fee-summary__intro">Help your affiliates and your wallet:</p>}
          {/* Phones keep the five bonuses once all are done: the checks are the reward. */}
          {(narrow || !allDone) && <div className="ff-fee-summary__rows" role="group" aria-label="Optional bonuses">
            {ordered.map(([key, title, description]) => {
              const complete = isDone(key);
              return <button key={key} className="ff-fee-summary__row" data-complete={complete || undefined} data-just-done={(narrow && receipt?.key === key) || undefined} onClick={() => {
                if (phone && !complete) sessionStorage.setItem(pendingKey, key);
                leave(`${founderFlowPath(key, param)}?from=fee`, -1);
              }}>
                <span className="ff-fee-summary__plus" role={narrow ? 'img' : undefined} aria-label={complete ? 'Completed' : 'Add'}>{narrow ? (complete ? <DoneMark /> : <AddMark />) : complete ? '✓' : '+'}</span>
                <span><strong>{title}</strong><small>{description}</small></span>
                {/* Phones: grey while it is there to take, "Saved" once taken, nothing once no more can come off. */}
                {/* Desktop (2026-12-01): a done one's "- $2" in Proovd green; one still to do says what doing it is worth, short ("Save $2"). */}
                <b data-offer={(!narrow && !complete) || undefined}>{narrow ? (complete ? `Saved ${money(fee.itemDiscountCents)}` : canStillSave ? `−${money(fee.itemDiscountCents)}` : '') : complete ? `- ${money(fee.itemDiscountCents)}` : canStillSave ? `Save ${money(fee.itemDiscountCents)}` : ''}</b>
                {narrow && <span className="ff-fee-summary__go" aria-hidden="true"><Chevron /></span>}
              </button>;
            })}
          </div>}
        </div>
        <aside className="ff-fee-summary__panel" aria-label="Summary">
          <h2>Summary</h2>
          {/* Phones (2026-11-26): no "Listing fee" line; once something is saved,
              one "Discount" line over the total, with no rule between them. */}
          {narrow
            ? saved && <dl><div><dt>Discount</dt><dd>−{money(fee.discountCents)}</dd></div></dl>
            : <dl><div><dt>Listing fee</dt><dd>{money(fee.baseCents)}</dd></div><div><dt>Bonus savings</dt><dd>−{money(fee.discountCents)}</dd></div></dl>}
          <div className="ff-fee-summary__total"><strong>Total</strong><span className="ff-fee-summary__prices">{allDone && !narrow && <del>{money(fee.baseCents)}</del>}<b>{money(fee.subtotalCents)}</b></span></div>
          <progress max={5} value={fee.completedItems} aria-label="Bonus savings progress" />
          {!(narrow && allDone) && <p className="ff-fee-summary__remaining">{allDone ? <><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="12" /><path d="m7 12 3 3 7-7" /></svg>Lowest fee unlocked</> : BigInt(fee.remainingDiscountCents) > 0n ? money(fee.remainingDiscountCents) + ' away from the lowest fee' : 'Lowest fee unlocked'}</p>}
          <button className="ff-fee-summary__checkout" disabled={busy} onClick={onCheckout}>{busy ? 'Continuing…' : 'Checkout'}</button>
          {/* Phones (2026-11-26): the owner asked for the two refund lines as one
              short line as wide as the button (both conditions kept), and then
              for it under Checkout again. */}
          {narrow && <div className="ff-fee-summary__policies">
            <p><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 10a9 9 0 1 1 0 5M3 3v7h7" /></svg><span>Full refund: no Creator in 72h, or cancel in 48h before launch.</span></p>
          </div>}
          {!narrow && <div className="ff-fee-summary__policies">
            <p><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 10a9 9 0 1 1 0 5M3 3v7h7" /></svg><span>Full refund if no Creator accepts within 72 hours.</span></p>
            <p><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="M12 6v6l5 3" /></svg><span>Changed your mind? Cancel within 48 hours, before launch, for a full refund.</span></p>
          </div>}
        </aside>
      </div>
    </section>
  );
}
