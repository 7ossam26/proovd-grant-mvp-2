import { useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react';
import { BONUS_RANGE } from './founder-home-data.js';

/*
 * The rest of the Relationship tab, below the overview: the creator's bonus
 * and booking a call. Positions are reference pixels from this block's
 * top-left, which sits at (470, 713) on the screen when the panel hasn't been
 * scrolled; inside the bonus card they're from the card's top-left.
 */

/** A line of text placed by its baseline, as `home-copy` lays it out. */
const at = (x: number, base: number, size: number, weight: number) => ({ '--x': x, '--b': base, '--s': size, '--w': weight }) as CSSProperties;

/* The slider sits inside the bonus card, 40 in from its sides. */
const TRACK_LEFT = 40;
const TRACK_WIDTH = 960;
const BUBBLE_WIDTH = 201;
const CARD_WIDTH = 1040;
const BUBBLE_MARGIN = 16;
/**
 * Where along the track the design puts 5%: nearer the middle than an even
 * 3–10 scale would. The track is evened out either side of it, so the
 * design's default sits exactly where it was drawn.
 */
const DRAWN_VALUE = 5;
const DRAWN_AT = 0.4856;

/** How far along the track a bonus sits, 0 to 1. */
export function bonusPosition(value: number): number {
  const { min, max } = BONUS_RANGE;
  return value <= DRAWN_VALUE
    ? ((value - min) / (DRAWN_VALUE - min)) * DRAWN_AT
    : DRAWN_AT + ((value - DRAWN_VALUE) / (max - DRAWN_VALUE)) * (1 - DRAWN_AT);
}

/** The whole percent nearest a point along the track. */
export function bonusAt(position: number): number {
  const { min, max } = BONUS_RANGE;
  const raw = position <= DRAWN_AT
    ? min + (position / DRAWN_AT) * (DRAWN_VALUE - min)
    : DRAWN_VALUE + ((position - DRAWN_AT) / (1 - DRAWN_AT)) * (max - DRAWN_VALUE);
  return Math.min(max, Math.max(min, Math.round(raw)));
}

const STEPS = 1000;

function BonusSlider({ value, onChange, locked = false }: { value: number; onChange: (next: number) => void; locked?: boolean }) {
  const thumb = TRACK_LEFT + bonusPosition(value) * TRACK_WIDTH;
  // The bubble follows the thumb but stays within the card; its pointer keeps to the thumb.
  const bubbleLeft = Math.min(CARD_WIDTH - BUBBLE_WIDTH - BUBBLE_MARGIN, Math.max(BUBBLE_MARGIN, thumb - BUBBLE_WIDTH / 2));
  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    const step = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, PageUp: 2, PageDown: -2 }[event.key];
    const jump = { Home: BONUS_RANGE.min, End: BONUS_RANGE.max }[event.key];
    if (step === undefined && jump === undefined) return;
    event.preventDefault();
    onChange(Math.min(BONUS_RANGE.max, Math.max(BONUS_RANGE.min, jump ?? value + step!)));
  };
  return <div className="home-bonus" data-locked={locked || undefined} style={{ '--thumb': thumb, '--bubble': bubbleLeft } as CSSProperties}>
    <span className="home-bonus__bubble" aria-hidden="true"><span className="home-bonus__value">{`${value}%`}</span></span>
    <span className="home-bonus__pointer" aria-hidden="true" />
    <span className="home-copy home-bonus__end" style={at(39.9, 309, 40.8, 400)} aria-hidden="true">{`${BONUS_RANGE.min}%`}</span>
    <span className="home-copy home-bonus__end" style={at(921.1, 309, 40.8, 400)} aria-hidden="true">{`${BONUS_RANGE.max}%`}</span>
    <span className="home-bonus__track" aria-hidden="true"><span className="home-bonus__fill" /></span>
    <span className="home-bonus__thumb" aria-hidden="true" />
    <input
      className="home-bonus__input"
      type="range"
      min={0}
      max={STEPS}
      step={1}
      value={Math.round(bonusPosition(value) * STEPS)}
      aria-label="Creator bonus"
      aria-valuetext={`${value}%`}
      disabled={locked}
      onChange={event => onChange(bonusAt(Number(event.target.value) / STEPS))}
      onKeyDown={onKeyDown}
    />
  </div>;
}

/*
 * The three call apps. Cards keep the design's widths but are set about a
 * fifth smaller than it draws them; icons and labels are placed from each
 * card's top-left.
 */
export const MEET_APPS: readonly { id: string; label: string; card: { x: number; width: number }; icon: { x: number; y: number; width: number; height: number }; art: ReactNode }[] = [
  {
    id: 'google-meet',
    label: 'Google Meet',
    card: { x: 22, width: 284 },
    icon: { x: 24, y: 18, width: 43, height: 36 },
    art: <svg viewBox="0 0 54 45" aria-hidden="true">
      <path fill="#ea4335" d="M12 1 1 12h11z" />
      <path fill="#fbbc04" d="M12 1h26a4 4 0 0 1 4 4v17l-12 8V13H12z" />
      <path fill="#4285f4" d="M1 12h11v19H1z" />
      <path fill="#1967d2" d="M1 31h11v12H5a4 4 0 0 1-4-4z" />
      <path fill="#34a853" d="M12 31h18l12-9v17a4 4 0 0 1-4 4H12z" />
      <path fill="#188038" d="M30 31 42 22v9z" />
      <path fill="#34a853" d="M42 22 54 8v30L42 30z" />
    </svg>,
  },
  {
    id: 'zoom',
    label: 'Zoom',
    card: { x: 400, width: 283 },
    icon: { x: 24, y: 17, width: 40, height: 39 },
    art: <svg viewBox="0 0 50 49" aria-hidden="true">
      <rect width="50" height="49" rx="12" fill="#478aff" />
      <rect x="11" y="15" width="18" height="18" rx="3.5" fill="#fff" />
      <path fill="#fff" d="M31 20.5 38 16v17l-7-4.5z" />
    </svg>,
  },
  {
    id: 'teams',
    label: 'Teams',
    card: { x: 776, width: 284 },
    icon: { x: 29, y: 22, width: 30, height: 25 },
    art: <svg viewBox="0 0 38 31" aria-hidden="true">
      <rect x="1" y="7" width="27" height="23" rx="4" fill="#5b5bc7" />
      <path fill="#fff" d="M7 12h14v4h-5v9h-4v-9H7z" />
      <circle cx="31" cy="7" r="6.5" fill="#7f81ea" />
    </svg>,
  },
];

/** `nudge` moves a label off its slot's centre, as the design sets two of them. */
export const TIMES: readonly { label: string; x: number; width: number; nudge: number }[] = [
  { label: 'Tue 10:00', x: 22, width: 211, nudge: 0 },
  { label: 'Wed 14:00', x: 293, width: 213, nudge: 2 },
  { label: 'Thu 09:30', x: 566, width: 211, nudge: -2.5 },
  { label: 'Fri 16:00', x: 858, width: 192, nudge: 0 },
];

/**
 * Why to give a bonus. The design writes Charles's line as it stands ("so he
 * more excited"); for creators who aren't "he" it reads "they’re … want".
 */
export function bonusPitch(name: string, pronoun: string): string {
  const he = pronoun === 'he’s';
  return `Give ${name} a thank you bonus so ${he ? 'he' : 'they’re'} more excited to perform and ${he ? 'wants' : 'want'} to keep working with you after the campaign ends`;
}

/**
 * Everything below the overview. The bonus and whether it was gifted belong to
 * the parent, which keeps them for each creator.
 *
 * Gift Bonus (2026-11-17) asks once — "Gift Charles 5%" or Cancel — and then
 * the card says it is done: the slider holds the gifted amount, and Undo takes
 * it back. On the sample homepage it stays for the visit, like the rest.
 */
export function RelationshipExtras({ bonus, onBonus, gifted, onGift, name, pronoun, final = false, problem = null }: {
  bonus: number; onBonus: (next: number) => void;
  /** The percent gifted to this creator, or null. */
  gifted: number | null; onGift: (percent: number | null) => void;
  name: string; pronoun: string;
  /** A real campaign's (2026-11-29): the affiliate is told of a gift at once, so it has no Undo. */
  final?: boolean;
  /** Why the last gift did not save. */
  problem?: string | null;
}) {
  const [app, setApp] = useState<string | null>(null);
  const [time, setTime] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const first = name.split(' ')[0] || name;
  // A real campaign's gift can be raised, never lowered (2026-11-29, the owner: "when I increase the bonus for an
  // affiliate it doesn't show in the affiliate dashboard"): the slider moves again from what was gifted, up, and a
  // higher amount is raised to with the same one confirmation a gift has.
  const raising = final && gifted !== null;
  const shown = gifted === null ? bonus : raising ? Math.max(bonus, gifted) : gifted;
  const higher = raising && shown > gifted!;
  const failed = Boolean(problem && !confirming);
  return <div className="home-extras">
    {/*
      The bonus is its own card, so it reads as one piece as the panel scrolls
      past rather than loose parts between the overview and the booking.
    */}
    <section className="home-bonus-card" aria-label="Creator bonus" data-gifted={gifted !== null || undefined}>
      <h3 className="home-copy home-extras__heading" style={at(40, 64, 34, 400)}>Creator Bonus</h3>
      {failed && <p className="home-extras__pitch home-extras__problem" role="alert">{problem}</p>}
      <p className="home-extras__pitch" hidden={failed}>{confirming && final
        ? gifted !== null
          ? `${first} goes from an extra ${gifted}% to an extra ${shown}% on their own sales, and sees it on their dashboard right away. A bonus can be raised, never lowered.`
          : `${first} gets an extra ${bonus}% on their own sales only, and sees it on their dashboard right away. Once gifted, it stays until the campaign ends.`
        : gifted !== null
          ? `${name} gets an extra ${gifted}% on every sale they bring in, from now until the campaign ends.${raising && !higher ? ' Slide it up to raise it.' : ''}`
          : bonusPitch(name, pronoun)}</p>
      <BonusSlider value={shown} onChange={raising ? next => onBonus(Math.max(next, gifted!)) : onBonus} locked={gifted !== null && !raising} />
      {confirming ? (
        <div className="home-extras__confirm" role="group" aria-label={gifted !== null ? 'Confirm the raise' : 'Confirm the bonus'}>
          <button type="button" className="home-extras__cancel" onClick={() => setConfirming(false)}>Cancel</button>
          <button type="button" className="home-extras__gift home-extras__gift--confirm" autoFocus onClick={() => { setConfirming(false); onGift(gifted !== null ? shown : bonus); }}>
            {gifted !== null ? `Raise ${first} to ${shown}%` : `Gift ${first} ${bonus}%`}
          </button>
        </div>
      ) : higher ? (
        <button type="button" className="home-extras__gift" onClick={() => setConfirming(true)}>Raise to {shown}%</button>
      ) : gifted !== null ? (
        <div className="home-extras__gifted" role="status">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5" /></svg>
          <span>{gifted}% bonus gifted to {first}</span>
          {!final && <button type="button" className="home-extras__undo" onClick={() => onGift(null)}>Undo</button>}
        </div>
      ) : (
        <button type="button" className="home-extras__gift" onClick={() => setConfirming(true)}>Gift Bonus</button>
      )}
    </section>

    {/* Booking sits a section's gap below the bonus card. */}
    <div className="home-extras__booking">
      <h3 className="home-copy home-extras__talk" style={at(19.5, 560, 34, 400)}>Talk to your Creator</h3>
      <div role="group" aria-label="Call with">
        {MEET_APPS.map(option => <button
          key={option.id}
          type="button"
          className="home-extras__app"
          aria-pressed={app === option.id}
          style={{ '--cx': option.card.x, '--cw': option.card.width } as CSSProperties}
          onClick={() => setApp(current => (current === option.id ? null : option.id))}
        >
          <span className="home-extras__icon" style={{ '--ix': option.icon.x, '--iy': option.icon.y, '--iw': option.icon.width, '--ih': option.icon.height } as CSSProperties}>{option.art}</span>
          <span className="home-copy" style={at(24, 94.6, 22, 600)}>{option.label}</span>
        </button>)}
      </div>

      <p className="home-copy home-extras__pick" style={at(22.4, 766, 24, 400)}>Pick a time</p>
      <div role="group" aria-label="Pick a time">
        {TIMES.map(option => <button
          key={option.label}
          type="button"
          className="home-extras__time"
          aria-pressed={time === option.label}
          style={{ '--cx': option.x, '--cw': option.width, '--nudge': option.nudge } as CSSProperties}
          onClick={() => setTime(current => (current === option.label ? null : option.label))}
        ><span className="home-extras__time-label">{option.label}</span></button>)}
      </div>

      {/* Only offered once there's something to book. */}
      {app && time && <button type="button" className="home-extras__book" aria-disabled="true">Book Meeting</button>}
      <button type="button" className="home-extras__terminate" aria-disabled="true">Terminate Relationship</button>
    </div>
  </div>;
}
