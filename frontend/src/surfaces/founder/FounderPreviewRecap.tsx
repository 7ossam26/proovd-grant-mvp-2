/**
 * The recap a Founder's preview plays once its demo has "loaded" (2026-11-19,
 * the user's design, five frames of it): what happened "while you were gone".
 *
 * It plays on the invitation's sky, which the loader's dark field lifts away
 * from (FounderPreviewMoment), in three parts:
 *
 *  A · "While you were gone..." rises a word at a time, and the way past the
 *      recap ("Skip Recap") comes up in the corner, where it stays;
 *  B · the day's three figures. Clicks arrives alone in the middle. Then, in
 *      one move, it steps aside and shrinks as Revenue, the big one, comes in
 *      from the right and on to the middle, and Views follows to its other
 *      side: the design's frame of two of them is that move under way, and
 *      nothing stops there. A card that stays is the same card moved, never
 *      one swapped for another;
 *  C · who did best: their picture and handle, and beside it what they
 *      brought in, a chip at a time, each wiped in from its left.
 *
 * A figure rolls up to its value a digit at a time, each digit in its own
 * column and each column as wide as the digit it lands on, so the figure
 * never changes width or shivers while it counts.
 *
 * All the motion is GSAP's, on the one timeline the loader starts, and it
 * only ever moves, scales and fades: nothing is laid out again while it
 * plays. A card is drawn at the largest it is ever shown and only scaled
 * down from there, so its type stays sharp. With motion off the three parts
 * stand still in turn.
 */

import type { RecapStat } from './founder-home-data.js';

export interface PreviewRecap {
  /** The day the three figures are for, as the cards write it. */
  day: string;
  clicks: RecapStat;
  revenue: RecapStat;
  views: RecapStat;
  /** Who did best, and what they brought in, each as its chip says it. */
  best: { handle: string; role: string; photo: string; views: string; clicks: string; revenue: string };
}

type Vars = Record<string, unknown>;
export interface Timeline {
  fromTo: (target: unknown, from: Vars, to: Vars, at?: number | string) => Timeline;
  to: (target: unknown, vars: Vars, at?: number | string) => Timeline;
  set: (target: unknown, vars: Vars, at?: number | string) => Timeline;
  call: (callback: () => void, params?: unknown[] | null, at?: number | string) => Timeline;
  addLabel: (label: string, at?: number | string) => Timeline;
  play: (from?: number | string) => Timeline;
  pause: () => Timeline;
  time: () => number;
  labels: Record<string, number>;
  kill: () => void;
}
export interface Gsap {
  fromTo: (target: unknown, from: Vars, to: Vars) => unknown;
  to: (target: unknown, vars: Vars) => unknown;
  set: (target: unknown, vars: Vars) => unknown;
  timeline: (vars?: Vars) => Timeline;
  killTweensOf: (target: unknown) => void;
}

/** Phones and small tablets stack the cards rather than set them side by side (founder-preview.css). */
const NARROW = 700;
/** The Clicks card as the design draws it at its largest, which is what one design pixel is read off. */
const CLICKS_WIDTH = 624;
/** How much smaller Clicks is once it has stepped aside, and Revenue once it has taken the middle. */
const SMALL = 0.5785;
const SETTLED = 0.9546;
/**
 * Where a card rests, from where it is laid out, in the design's pixels: beside each other on a wide window,
 * above and below on a phone. The same rests are written in founder-preview.css for when nothing moves
 * (.is-still). `train` is how far from their rests Revenue and Views start when the three move up one place
 * together: a little further than Clicks has to go, which is what keeps Revenue's leading edge clear of
 * Clicks' trailing one for the whole of the move (Clicks is still shrinking as it leaves).
 */
const POSES = {
  wide: { clicks: { x: -616.5, y: -11.5 }, revenue: { x: -213.5, y: -0.5 }, train: { x: 716, y: 0 } },
  narrow: { clicks: { x: 0, y: -541.5 }, revenue: { x: 0, y: 0 }, train: { x: 0, y: 645 } },
};
/** How long each part stands when nothing moves. */
const STILL_MS = { a: 1600, b: 2600, c: 3000 };

/** The digits a column rolls through, counting up to the one it lands on. */
const run = (last: number, length: number): number[] => Array.from({ length }, (_, at) => (((last - (length - 1 - at)) % 10) + 10) % 10);
/**
 * The first column rolls through a few digits and each one after it through one more, so they land in turn.
 * Few enough that a digit is on screen for several frames even at the roll's fastest: more would strobe.
 */
const runLength = (column: number): number => 4 + column;

/** A line that rises a word at a time, each word through its own line (as the loader's sentence does). */
function Rising({ text, mark }: { text: string; mark: string }) {
  return <>
    {/* A space after each word, outside its mask, so the line still wraps and reads as one. */}
    {text.split(/\s+/).filter(Boolean).map((word, index) => <span key={index}><span className="fp-w"><span className="fp-w__in" data-rise={mark}>{word}</span></span>{' '}</span>)}
  </>;
}

/** One of the day's figures: what it counts and when, over the figure itself, stretched tall as the design has it. */
function Card({ kind, stat, day }: { kind: 'clicks' | 'revenue' | 'views'; stat: RecapStat; day: string }) {
  const digits = String(stat.value).split('');
  return <div className={`fp-card fp-card--${kind}`} data-card={kind}>
    <p className="fp-card__label">{stat.label} {day}</p>
    <p className="fp-card__figure">
      {/* The figure as it is read; what is looked at is its columns, which roll. */}
      <span className="sr-only">{stat.prefix}{stat.value}{stat.suffix}</span>
      <span className="fp-card__num" aria-hidden="true">
        {stat.prefix && <span className="fp-d fp-d--plain">{stat.prefix}</span>}
        {digits.map((digit, column) => <span className="fp-d" key={column}>
          {/* The column is as wide as the digit it lands on. */}
          <span className="fp-d__size">{digit}</span>
          <span className="fp-d__strip" data-strip>
            {run(Number(digit), runLength(column)).map((value, at) => <span key={at}>{value}</span>)}
          </span>
        </span>)}
        {stat.suffix && <span className="fp-d fp-d--plain">{stat.suffix}</span>}
      </span>
    </p>
  </div>;
}

/** The recap's three parts, laid out where each ends up (founder-preview.css); `addRecap` plays them. */
export function Recap({ data }: { data: PreviewRecap }) {
  const { best } = data;
  return <div className="fp-recap" data-recap aria-live="polite">
    <div className="fp-recap__beat fp-recap__beat--a">
      <h2 className="fp-recap__head"><Rising text="While you were gone..." mark="head" /></h2>
    </div>
    <div className="fp-recap__beat fp-recap__beat--b">
      <Card kind="clicks" stat={data.clicks} day={data.day} />
      <Card kind="revenue" stat={data.revenue} day={data.day} />
      <Card kind="views" stat={data.views} day={data.day} />
    </div>
    <div className="fp-recap__beat fp-recap__beat--c">
      <div className="fp-aff" data-aff>
        <span className="fp-aff__photo"><img src={best.photo} alt="" data-aff-photo /></span>
        <p className="fp-aff__role" data-aff-line>{best.role}</p>
        <p className="fp-aff__handle" data-aff-line>{best.handle}</p>
      </div>
      <div className="fp-best">
        <h3 className="fp-best__head"><Rising text="Best Performing Affiliate" mark="best" /></h3>
        <ul className="fp-best__chips">
          {([['views', best.views], ['clicks', best.clicks], ['revenue', best.revenue]] as const).map(([kind, says]) => <li className={`fp-chip fp-chip--${kind}`} key={kind}>
            <span className="fp-chip__in" data-chip><span className="fp-chip__hold" data-chip-hold>{says}</span></span>
          </li>)}
        </ul>
      </div>
    </div>
  </div>;
}

/** The way past the recap: there for as long as it plays, in the corner the design gives it. */
export function SkipRecap({ onSkip }: { onSkip: () => void }) {
  return <button
    type="button"
    className="fp-skip"
    data-skip
    onClick={event => {
      // The window behind it is the loader's own way on, which this is not.
      event.stopPropagation();
      onSkip();
    }}
  >
    <span>Skip Recap</span>
    <svg viewBox="0 0 49 48" aria-hidden="true" data-skip-icon>
      <path d="M1.5 1.5 33 24 1.5 46.5Z" fill="currentColor" stroke="currentColor" strokeWidth="3" strokeLinejoin="round" />
      <rect x="43" y="0" width="6" height="48" rx="1" fill="currentColor" />
    </svg>
    <span className="fp-skip__line" data-skip-line />
  </button>;
}

/**
 * Adds the recap to the loader's timeline, starting at `from` (the moment the dark field begins to lift), and
 * ending with the sky going. Returns what it moves, for the timeline's owner to let go of.
 */
export function addRecap(g: Gsap, tl: Timeline, node: HTMLElement, from: string): HTMLElement[] {
  const all = (selector: string) => Array.from(node.querySelectorAll<HTMLElement>(selector));
  const recap = all('[data-recap]');
  const sky = all('[data-sky]');
  const skip = all('[data-skip]');
  const skipLine = all('[data-skip-line]');
  const headWords = all('[data-rise="head"]');
  const clicks = all('[data-card="clicks"]');
  const revenue = all('[data-card="revenue"]');
  const views = all('[data-card="views"]');
  const aff = all('[data-aff]');
  const affPhoto = all('[data-aff-photo]');
  const affLines = all('[data-aff-line]');
  const bestWords = all('[data-rise="best"]');
  const chips = all('[data-chip]');
  const chipHolds = all('[data-chip-hold]');
  const strips = all('[data-strip]');

  // One design pixel on this window, read off the stage itself, so it cannot disagree with the stylesheet's.
  const unit = (clicks[0]?.offsetWidth ?? 0) / CLICKS_WIDTH || 1;
  const px = (design: number) => design * unit;
  const pose = window.innerWidth <= NARROW ? POSES.narrow : POSES.wide;

  // Out of sight until their turn, from the first frame.
  g.set([...headWords, ...bestWords], { yPercent: 120 });
  g.set([...clicks, ...revenue, ...views, ...aff, ...affLines, ...skip], { autoAlpha: 0 });
  // A chip's colour waits off its left edge, and its words as far to the right of that, which is where they stand.
  g.set(chips, { xPercent: -101 });
  g.set(chipHolds, { xPercent: 101 });
  // A column stands on its first digit, and is moved by its own height from there (the sheet rests it on its last).
  g.set(strips, { x: 0, y: 0, xPercent: -50, yPercent: 0 });
  g.set(skipLine, { scaleX: 0, transformOrigin: '0% 50%' });

  /** A card's figure rolls up, its columns landing one after the other. */
  const roll = (card: HTMLElement[], at: number) => {
    card.flatMap(one => Array.from(one.querySelectorAll<HTMLElement>('[data-strip]'))).forEach((strip, column) => {
      const steps = strip.childElementCount;
      tl.fromTo(strip, { yPercent: 0 }, { yPercent: -((steps - 1) / steps) * 100, duration: 0.9 + column * 0.12, ease: 'power2.out' }, at + column * 0.03);
    });
  };

  const start = tl.labels[from] ?? 0;

  // A · the line rises as the dark field's edge passes it, and the way past comes up in its corner.
  const a = start + 0.45;
  tl.addLabel('a', a)
    .fromTo(headWords, { yPercent: 120 }, { yPercent: 0, duration: 0.7, ease: 'power4.out', stagger: 0.065 }, a)
    .fromTo(skip, { autoAlpha: 0, y: px(14) }, { autoAlpha: 1, y: 0, duration: 0.45, ease: 'power3.out' }, a + 0.55)
    .fromTo(skipLine, { scaleX: 0 }, { scaleX: 1, duration: 0.5, ease: 'power3.out' }, a + 0.65)
    .to(headWords, { yPercent: -120, duration: 0.45, ease: 'power2.in', stagger: 0.03 }, a + 1.95);

  // B1 · Clicks, alone in the middle.
  const b1 = a + 2.3;
  tl.addLabel('b1', b1)
    .fromTo(clicks, { autoAlpha: 0, x: 0, y: px(28), scale: 0.9 }, { autoAlpha: 1, y: 0, scale: 1, duration: 0.6, ease: 'back.out(1.2)' }, b1);
  roll(clicks, b1 + 0.05);

  // B2 · the three of them, in one move with no stop on the way. The design's frame of Clicks aside and Revenue
  // right of the middle is a moment of this move, not a place it rests (the user, 2026-11-19, of a first build
  // that held there: "it gets stuck here... I was just illustrating that its animating"). They move up one
  // place together, as a train does: Clicks steps aside, the same card, shrinking as it goes; Revenue comes in
  // behind it from the right, through where that frame has it and on to the middle, easing down to its size
  // there; Views comes in behind Revenue. One pace for all three, each a touch after the one in front, so the
  // gaps between them only open on the way and no card ever crosses another.
  const b2 = b1 + 1.6;
  const glide = { duration: 0.95, ease: 'power3.inOut' };
  const arrive = { autoAlpha: 1, duration: 0.3, ease: 'power1.out' };
  tl.addLabel('b2', b2)
    .to(clicks, { x: px(pose.clicks.x), y: px(pose.clicks.y), scale: SMALL, ...glide }, b2)
    .fromTo(revenue, { x: px(pose.revenue.x + pose.train.x), y: px(pose.revenue.y + pose.train.y), scale: 1 }, { x: px(pose.revenue.x), y: px(pose.revenue.y), scale: SETTLED, ...glide }, b2 + 0.08)
    .fromTo(revenue, { autoAlpha: 0 }, arrive, b2 + 0.08)
    .fromTo(views, { x: px(pose.train.x), y: px(pose.train.y), scale: 1 }, { x: 0, y: 0, scale: 1, ...glide }, b2 + 0.16)
    .fromTo(views, { autoAlpha: 0 }, arrive, b2 + 0.16);
  roll(revenue, b2 + 0.4);
  roll(views, b2 + 0.55);
  // All three at rest, to be read.
  tl.addLabel('b3', b2 + 2);

  // The three lift out, one after the other, a short beat after their figures land (about b2 + 1.75). The owner
  // twice found them staying too long (2026-11-30): first 2.15s of rest, then 1.6s; now about 0.6s.
  const bOut = b2 + 2.35;
  tl.to(clicks, { autoAlpha: 0, y: px(pose.clicks.y - 44), duration: 0.4, ease: 'power2.in' }, bOut)
    .to(revenue, { autoAlpha: 0, y: px(pose.revenue.y - 44), duration: 0.4, ease: 'power2.in' }, bOut + 0.06)
    .to(views, { autoAlpha: 0, y: px(-44), duration: 0.4, ease: 'power2.in' }, bOut + 0.12);

  // C · who did best: their picture settles in its frame as the card rises, then what they brought, a chip at a time.
  const c = bOut + 0.5;
  tl.addLabel('c', c)
    .fromTo(aff, { autoAlpha: 0, y: px(70), scale: 0.96 }, { autoAlpha: 1, y: 0, scale: 1, duration: 0.8, ease: 'power3.out' }, c)
    .fromTo(affPhoto, { scale: 1.12 }, { scale: 1, duration: 1.6, ease: 'power2.out' }, c)
    .fromTo(affLines, { autoAlpha: 0, y: px(14) }, { autoAlpha: 1, y: 0, duration: 0.5, ease: 'power3.out', stagger: 0.08 }, c + 0.35)
    .fromTo(bestWords, { yPercent: 120 }, { yPercent: 0, duration: 0.7, ease: 'power4.out', stagger: 0.065 }, c + 0.3)
    // The two halves of a wipe, in step: the colour comes in from the left as its words give the same ground back.
    .fromTo(chips, { xPercent: -101 }, { xPercent: 0, duration: 0.6, ease: 'power3.out', stagger: 0.16 }, c + 0.75)
    .fromTo(chipHolds, { xPercent: 101 }, { xPercent: 0, duration: 0.6, ease: 'power3.out', stagger: 0.16 }, c + 0.75);

  // It all lifts away, and the sky after it: the homepage is next. As with the three, a short beat after its last
  // chip lands (about c + 1.7): 0.8s of rest, down from 2.2s and then 1.6s (2026-11-30, the owner).
  const end = c + 2.5;
  tl.addLabel('end', end)
    .to(recap, { autoAlpha: 0, y: px(-24), duration: 0.45, ease: 'power2.in' }, end)
    .to(skip, { autoAlpha: 0, duration: 0.3, ease: 'power2.in' }, end)
    .to(sky, { autoAlpha: 0, scale: 1.06, duration: 0.6, ease: 'power2.inOut' }, end + 0.25);

  return [...recap, ...skip, ...skipLine, ...headWords, ...clicks, ...revenue, ...views, ...aff, ...affPhoto, ...affLines, ...bestWords, ...chips, ...chipHolds, ...strips];
}

/**
 * The recap with nothing moving: its three parts stand in turn, each as it ends up (founder-preview.css shows
 * the one `data-beat` names), and then it is done. Returns how to stop it.
 */
export function stillRecap(node: HTMLElement, done: () => void): () => void {
  node.dataset.beat = 'a';
  const timers = [
    window.setTimeout(() => { node.dataset.beat = 'b'; }, STILL_MS.a),
    window.setTimeout(() => { node.dataset.beat = 'c'; }, STILL_MS.a + STILL_MS.b),
    window.setTimeout(done, STILL_MS.a + STILL_MS.b + STILL_MS.c),
  ];
  return () => timers.forEach(timer => window.clearTimeout(timer));
}
