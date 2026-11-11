import { useState, type CSSProperties } from 'react';
import { Copy, liveGsap, type Timeline } from './FounderHomeScreens.js';
import { useHomeKit } from './home-kit.js';
import {
  STRIPE_PAYOUTS_URL,
  dollars,
  withdrawalDay,
  type PayoutBalance,
} from './founder-payouts-data.js';

/*
 * Payouts' first screen: how much is the founder's. What they're projected to
 * get, what's in their Stripe balance now, and what they've already sent to
 * their bank, in the style of the rest of the page: a question and its answer,
 * the figures set like the split's percentages, a bar like the split's, and the
 * withdrawals in a soft card like the timeline's. Reference pixels, as drawn
 * for the screens around it.
 */

type Vars = Record<string, unknown>;
interface Gsap { timeline: (vars?: Vars) => Timeline }
const gsapNow = () => liveGsap() as unknown as Gsap | null;

type Part = keyof PayoutBalance;

const FIGURES: readonly { id: Part; label: string; caption: string; x: number }[] = [
  { id: 'projected', label: 'Projected', caption: '', x: 207 },
  { id: 'available', label: 'Available', caption: 'In your Stripe balance, ready now.', x: 727 },
  { id: 'withdrawn', label: 'Withdrawn', caption: 'Sent on to your bank so far.', x: 1247 },
];

const BAR_PARTS: readonly { id: Exclude<Part, 'projected'>; label: string }[] = [
  { id: 'withdrawn', label: 'Withdrawn' },
  { id: 'available', label: 'Available' },
  { id: 'toCome', label: 'Still to come' },
];

/* The bar spans the page's 207–1733, its parts 6 apart, each at least wide enough for its words. */
const BAR_LEFT = 207;
const BAR_WIDTH = 1526;
const BAR_GAP = 6;
const BAR_MIN = 250;

/** Each part's width: its share of the projection, but never under the minimum; the rest share what's left. */
export function barWidths(amounts: readonly number[], width = BAR_WIDTH - BAR_GAP * (amounts.length - 1), min = BAR_MIN): number[] {
  const floored = new Set<number>();
  for (;;) {
    const free = width - floored.size * min;
    const total = amounts.reduce((sum, amount, index) => (floored.has(index) ? sum : sum + amount), 0);
    const widths = amounts.map((amount, index) => (floored.has(index) ? min : total > 0 ? (amount / total) * free : free / (amounts.length - floored.size)));
    const under = widths.findIndex((part, index) => part < min && !floored.has(index));
    if (under === -1) return widths;
    floored.add(under);
  }
}

function ArrowUpRight() {
  return <svg viewBox="0 0 12 12" aria-hidden="true"><path d="M2.5 9.5 9.5 2.5M4 2.5h5.5V8" /></svg>;
}

function Status({ status }: { status: 'in-transit' | 'paid' }) {
  return status === 'paid'
    ? <span className="home-pay__status is-paid"><svg viewBox="0 0 14 14" aria-hidden="true"><path d="m3 7.4 2.6 2.6L11 4.6" /></svg>Paid</span>
    : <span className="home-pay__status is-moving"><span className="home-pay__dot" aria-hidden="true" />In transit</span>;
}

export function YourMoney() {
  const { balance, withdrawals: PAYOUT_WITHDRAWALS, projectedCaption } = useHomeKit().payouts;
  const [lit, setLit] = useState<Part | null>(null);
  const widths = barWidths(BAR_PARTS.map(part => balance[part.id]));
  const lefts = widths.map((_, index) => BAR_LEFT + widths.slice(0, index).reduce((sum, width) => sum + width + BAR_GAP, 0));
  const point = (id: Part) => ({ onPointerEnter: () => setLit(id), onPointerLeave: () => setLit(null) });

  return <>
    <Copy x={201} base={201} size={20.9} weight={400} className="home-pay__kicker">“How much do I have?”</Copy>
    <h2 className="home-pay__title">{`${dollars(balance.available)} ready to withdraw.`}</h2>
    <a className="home-pay__stripe" href={STRIPE_PAYOUTS_URL} target="_blank" rel="noreferrer">Withdraw<ArrowUpRight /></a>
    <Copy x={207} base={348} size={22.4} weight={400} className="home-pay__sub">It waits in your Stripe balance until you move it to your bank.</Copy>

    <ul className="home-pay__figures" aria-label="Your money">
      {FIGURES.map(figure => <li
        key={figure.id}
        className={`home-pay__figure${lit === figure.id ? ' is-lit' : ''}`}
        style={{ '--x': figure.x } as CSSProperties}
        {...point(figure.id)}
      >
        <Copy x={0} base={50} size={51.2} weight={700} className="home-pay__amount">
          <span className="home-pay__amount-num" data-to={balance[figure.id]}>{dollars(balance[figure.id])}</span>
          <span className="home-pay__amount-word">{figure.label}</span>
        </Copy>
        <Copy x={0} base={98} size={20.4} weight={400} className="home-pay__caption">{figure.id === 'projected' ? projectedCaption : figure.caption}</Copy>
      </li>)}
    </ul>

    <div className="home-pay__bar home-pay__bar--money" role="img" aria-label={BAR_PARTS.map(part => `${part.label} ${dollars(balance[part.id])}`).join(', ')}>
      {BAR_PARTS.map((part, index) => <span
        key={part.id}
        className={`home-pay__part home-pay__part--${part.id}${lit === part.id || lit === 'projected' ? ' is-lit' : ''}`}
        style={{ '--x': lefts[index], '--w': widths[index], '--grow': balance[part.id] } as CSSProperties}
        {...point(part.id)}
      >
        <Copy x={index === 0 ? 28 : 24} base={index === 0 ? 52 : 50} size={index === 0 ? 22.9 : 21.7} weight={700} className="home-pay__part-label">{`${part.label} ${dollars(balance[part.id])}`}</Copy>
      </span>)}
    </div>

    <div className="home-pay__history">
      <h3 className="home-pay__history-title">Withdrawal history</h3>
      <a className="home-pay__history-all" href={STRIPE_PAYOUTS_URL} target="_blank" rel="noreferrer">All payouts in Stripe<ArrowUpRight /></a>
      <ol className="home-pay__withdrawals" aria-label="Withdrawal history">
        {PAYOUT_WITHDRAWALS.length === 0 && <li className="home-pay__withdrawal home-pay__withdrawal--none">Nothing withdrawn yet.</li>}
        {PAYOUT_WITHDRAWALS.map(withdrawal => <li key={withdrawal.id} className="home-pay__withdrawal">
          <span className="home-pay__withdrawal-day">{withdrawalDay(withdrawal.date)}</span>
          <span className="home-pay__withdrawal-bank">{`To ${withdrawal.bank}`}</span>
          <span className="home-pay__withdrawal-amount">{dollars(withdrawal.amount, 'always')}</span>
          <Status status={withdrawal.status} />
        </li>)}
      </ol>
    </div>
  </>;
}

/**
 * The screen's arrival: the question and its answer rise, the figures count up
 * one after another, the bar fills left to right, and the history card swells
 * in with its withdrawals following, newest first.
 */
export function buildMoneyReveal(screen: HTMLElement): Timeline | null {
  const gsap = gsapNow();
  if (!gsap) return null;
  const all = (selector: string) => Array.from(screen.querySelectorAll<HTMLElement>(selector));
  const timeline = gsap.timeline({ paused: true, defaults: { ease: 'expo.out' } });
  timeline
    .fromTo(all('.home-pay__kicker, .home-pay__title, .home-pay__sub'), { autoAlpha: 0, y: 20 }, { autoAlpha: 1, y: 0, duration: 0.7, stagger: 0.07, clearProps: 'transform' }, 0)
    .fromTo(all('.home-pay__stripe'), { autoAlpha: 0, scale: 0.8 }, { autoAlpha: 1, scale: 1, duration: 0.6, ease: 'back.out(2.4)', clearProps: 'transform' }, 0.2)
    .fromTo(all('.home-pay__figure'), { autoAlpha: 0, y: 26 }, { autoAlpha: 1, y: 0, duration: 0.7, stagger: 0.12, clearProps: 'transform' }, 0.3)
    .fromTo(all('.home-pay__part'), { scaleX: 0 }, { scaleX: 1, duration: 0.7, stagger: 0.12, ease: 'power3.out', clearProps: 'transform' }, 0.6)
    .fromTo(all('.home-pay__part-label'), { autoAlpha: 0, x: -10 }, { autoAlpha: 1, x: 0, duration: 0.45, stagger: 0.12, clearProps: 'transform' }, 0.85)
    .fromTo(all('.home-pay__history'), { autoAlpha: 0, y: 40, scale: 0.97 }, { autoAlpha: 1, y: 0, scale: 1, duration: 0.8, clearProps: 'transform' }, 0.75)
    .fromTo(all('.home-pay__withdrawal'), { autoAlpha: 0, x: -24 }, { autoAlpha: 1, x: 0, duration: 0.55, stagger: 0.09, clearProps: 'transform' }, 1.0);
  all('.home-pay__amount-num').forEach((node, index) => {
    const to = Number(node.dataset.to);
    const state = { value: 0 };
    node.textContent = dollars(0);
    timeline.fromTo(state, { value: 0 }, { value: to, duration: 1.1, ease: 'power2.out', onUpdate: () => { node.textContent = state.value >= to ? dollars(to) : dollars(Math.floor(state.value)); } }, 0.35 + index * 0.12);
  });
  return timeline;
}
