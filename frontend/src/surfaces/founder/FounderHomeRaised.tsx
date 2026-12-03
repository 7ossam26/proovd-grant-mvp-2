import { useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from 'react';
import { FounderHomeFilter, RANGE_ROWS } from './FounderHomeFilter.js';
import { Copy, liveGsap, type Timeline } from './FounderHomeScreens.js';
import { useHomeKit, useOwnCreators, useRealPosts } from './home-kit.js';
import { HOME_CHANNELS, MONEY_QUICK_LINKS, QUICK_FACTS, RAISED_POINTS, formatTick, postOwner, raisedPointTime, stillLook, type QuickLinkId, type Range } from './founder-home-data.js';

/*
 * Money Raised's chart screen: money raised over the range picked, as a green
 * area that climbs across a dark card, with the range's total beside it; and
 * three quick links to the parts of Reach that show the best channel, creator
 * and post. Chart positions are reference pixels from the card's top-left.
 */

type Vars = Record<string, unknown>;
interface Gsap {
  to: (target: unknown, vars: Vars) => unknown;
  fromTo: (target: unknown, from: Vars, to: Vars) => unknown;
  timeline: (vars: Vars) => Timeline;
}
const gsapNow = () => liveGsap() as unknown as Gsap | null;

/** The card, in reference pixels: the chart's coordinates. */
const CARD_SIZE = { width: 1474.5, height: 863.5 };
/** The plot's left and right ends, where the line starts and where it reaches the range's total. */
const PLOT = { left: 107, right: 939.5 };
/** The x axis, which the area stands on. */
const AXIS_Y = 733;
/** Where each tick sits, nought up to six steps: the design's own spacing, which isn't quite even. */
const TICK_Y = [AXIS_Y, 659, 571.5, 484, 396.5, 308.5, 221] as const;
/** Each tick label's baseline; nought sits a little apart, as drawn. */
const TICK_BASE = [732.5, 669.5, 582, 494.5, 406.5, 319.5, 231.5] as const;
/** The dates under the chart start at the axis and spread to its end. */
const X_LABELS = { left: 107.5, span: 776.4, base: 793.5 };

const ART = '/assets/founder-home';

/** A value's height on the chart, between the ticks either side of it; past the top it carries on at the last step's spacing. */
function yFor(value: number, step: number): number {
  const ticks = value / step;
  const index = Math.min(TICK_Y.length - 2, Math.max(0, Math.floor(ticks)));
  const below = TICK_Y[index]!;
  const above = TICK_Y[index + 1]!;
  return below + (above - below) * (ticks - index);
}

function points(values: readonly number[], step: number): { x: number; y: number }[] {
  const gap = (PLOT.right - PLOT.left) / (values.length - 1);
  return values.map((value, index) => ({ x: PLOT.left + gap * index, y: yFor(value, step) }));
}

/**
 * A smooth line through the points that never overshoots between them
 * (Fritsch–Carlson), written with the same commands for every range so one
 * line can turn into another.
 */
export function raisedPath(values: readonly number[], step: number): string {
  const at = points(values, step);
  const gap = at.length > 1 ? at[1]!.x - at[0]!.x : 1;
  const secants = at.slice(1).map((point, index) => (point.y - at[index]!.y) / gap);
  const slopes = at.map((_, index) => {
    if (index === 0) return secants[0] ?? 0;
    if (index === at.length - 1) return secants[index - 1] ?? 0;
    const before = secants[index - 1]!;
    const after = secants[index]!;
    return before * after <= 0 ? 0 : (before + after) / 2;
  });
  secants.forEach((secant, index) => {
    if (secant === 0) {
      slopes[index] = 0;
      slopes[index + 1] = 0;
      return;
    }
    const a = slopes[index]! / secant;
    const b = slopes[index + 1]! / secant;
    const size = Math.hypot(a, b);
    if (size > 3) {
      slopes[index] = (3 / size) * a * secant;
      slopes[index + 1] = (3 / size) * b * secant;
    }
  });
  const f = (value: number) => value.toFixed(2);
  return at.reduce((path, point, index) => {
    if (index === 0) return `M${f(point.x)} ${f(point.y)}`;
    const from = at[index - 1]!;
    return `${path} C${f(from.x + gap / 3)} ${f(from.y + (slopes[index - 1]! * gap) / 3)} ${f(point.x - gap / 3)} ${f(point.y - (slopes[index]! * gap) / 3)} ${f(point.x)} ${f(point.y)}`;
  }, '');
}

/** How far each quick link's photo leans, in degrees, as the design draws them. */
const PHOTO_TILT: Record<Exclude<QuickLinkId, 'channel'>, number> = { creator: -12.8, post: -13.2 };

/** The area under the line, closed down to the x axis: what the chart fills. */
export function raisedArea(values: readonly number[], step: number): string {
  return `${raisedPath(values, step)} L${PLOT.right.toFixed(2)} ${AXIS_Y.toFixed(2)} L${PLOT.left.toFixed(2)} ${AXIS_Y.toFixed(2)} Z`;
}

/** The reveal's sweep runs a little past the plot on both sides, so the area's pale edge is never cut. */
const SWEEP = { x: PLOT.left - 20, width: PLOT.right - PLOT.left + 40 };

export function RaisedChart() {
  const { money: { series: MONEY_RAISED, seriesWord, seriesVerb }, day } = useHomeKit();
  const [range, setRange] = useState<Range>('week');
  const [hovered, setHovered] = useState<number | null>(null);
  const series = MONEY_RAISED[range];
  const line = raisedPath(series.values, series.step);
  const area = raisedArea(series.values, series.step);
  const at = points(series.values, series.step);
  const card = useRef<HTMLDivElement>(null);
  const plot = useRef<SVGSVGElement>(null);
  // On a touch screen the point shown stays until a tap that is not on the chart.
  useEffect(() => {
    const putAway = (event: PointerEvent) => {
      if (event.pointerType === 'mouse' || plot.current?.contains(event.target as Node)) return;
      setHovered(null);
    };
    document.addEventListener('pointerdown', putAway);
    return () => document.removeEventListener('pointerdown', putAway);
  }, []);
  const shown = useRef({ range, line, area, total: series.total });
  // Ids for the area's clip and glow, safe to use inside url().
  const id = `raised${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;

  // A new range: the area bends into its new shape, the total counts across and
  // the axis labels hand over to the new ones.
  useLayoutEffect(() => {
    const before = shown.current;
    if (before.range === range || !card.current) return;
    shown.current = { range, line, area, total: series.total };
    const gsap = gsapNow();
    if (!gsap) return;
    const node = card.current;
    const glide = { duration: 0.7, ease: 'power3.inOut' };
    gsap.fromTo(node.querySelectorAll('.home-raised__shape'), { attr: { d: before.area } }, { attr: { d: area }, ...glide });
    gsap.fromTo(node.querySelectorAll('.home-raised__curve'), { attr: { d: before.line } }, { attr: { d: line }, ...glide });
    const total = node.querySelector<HTMLElement>('.home-raised__total');
    const count = { value: before.total };
    if (total) gsap.to(count, { value: series.total, ...glide, onUpdate: () => { total.textContent = `$${Math.round(count.value)}`; } });
    gsap.fromTo(node.querySelectorAll('.home-raised__tick-label, .home-raised__date'), { autoAlpha: 0, y: 10 }, { autoAlpha: 1, y: 0, duration: 0.45, stagger: 0.025, ease: 'power3.out' });
  }, [range, line, area, series.total]);

  // Hovering the chart picks out the nearest point: a guide drops from it to
  // the axis and a tooltip says what had been raised by then.
  const pointAt = (clientX: number): number | null => {
    const box = plot.current?.getBoundingClientRect();
    if (!box || box.width === 0) return null;
    const x = ((clientX - box.left) / box.width) * CARD_SIZE.width;
    const gap = (PLOT.right - PLOT.left) / (RAISED_POINTS - 1);
    return Math.min(RAISED_POINTS - 1, Math.max(0, Math.round((x - PLOT.left) / gap)));
  };
  const point = hovered === null ? null : at[hovered]!;
  // The marker glides from point to point rather than jumping.
  const markerAt = useRef<{ x: number; y: number } | null>(null);
  useLayoutEffect(() => {
    const was = markerAt.current;
    markerAt.current = point;
    const gsap = gsapNow();
    if (!point || !was || !gsap || !card.current) return;
    const glide = { duration: 0.22, ease: 'power3.out', overwrite: 'auto' };
    gsap.fromTo(card.current.querySelector('.home-raised__guide'), { attr: { x1: was.x, x2: was.x, y1: was.y } }, { attr: { x1: point.x, x2: point.x, y1: point.y }, ...glide });
    gsap.fromTo(card.current.querySelector('.home-raised__point'), { attr: { cx: was.x, cy: was.y } }, { attr: { cx: point.x, cy: point.y }, ...glide });
  }, [point]);

  const rangeName = RANGE_ROWS.find(row => row.value === range)?.label.toLowerCase() ?? range;
  // The tooltip turns to keep inside the card at the far end of the chart.
  const tipAlign = point && point.x > PLOT.right - 110 ? 'end' : point && point.x < PLOT.left + 110 ? 'start' : 'middle';

  return <div className="home-raised" ref={card}>
    <div className="home-raised__card" role="img" aria-label={`Money ${seriesVerb}, ${rangeName}: $${series.total} ${seriesWord}`}>
      <svg
        className="home-raised__plot"
        ref={plot}
        viewBox={`0 0 ${CARD_SIZE.width} ${CARD_SIZE.height}`}
        aria-hidden="true"
        // A finger does not hover: a tap shows the point under it, and it stays (a lifted finger "leaves" at once)
        // until a tap somewhere else puts it away (the effect above, 2026-11-20).
        onPointerDown={event => { if (event.pointerType !== 'mouse') setHovered(pointAt(event.clientX)); }}
        onPointerMove={event => setHovered(pointAt(event.clientX))}
        onPointerLeave={event => { if (event.pointerType === 'mouse' || !event.pointerType) setHovered(null); }}
      >
        <defs>
          <clipPath id={`${id}-area`}><path className="home-raised__shape" d={area} /></clipPath>
          <clipPath id={`${id}-sweep`}><rect className="home-raised__sweep" x={SWEEP.x} y={0} width={SWEEP.width} height={CARD_SIZE.height} /></clipPath>
          <filter id={`${id}-glow`} x="-5%" y="-5%" width="110%" height="110%"><feGaussianBlur stdDeviation="3.5" /></filter>
          <filter id={`${id}-soft`} x="-5%" y="-5%" width="110%" height="110%"><feGaussianBlur stdDeviation="1.2" /></filter>
        </defs>
        {/* Somewhere for the pointer over the whole plot, the empty dark above the area included. */}
        <rect className="home-raised__catch" x={PLOT.left} y={150} width={PLOT.right - PLOT.left} height={AXIS_Y - 150} />
        <g clipPath={`url(#${id}-sweep)`}>
          <path className="home-raised__shape home-raised__fill" d={area} />
          {/* The pale edge runs just inside the area's outline and melts into the green; it's broadest along the top. */}
          <g clipPath={`url(#${id}-area)`}>
            <path className="home-raised__shape home-raised__glow" d={area} filter={`url(#${id}-glow)`} />
            <path className="home-raised__curve home-raised__crest-glow" d={line} filter={`url(#${id}-glow)`} />
            <path className="home-raised__shape home-raised__band" d={area} />
            <path className="home-raised__curve home-raised__crest" d={line} />
            <path className="home-raised__shape home-raised__edge" d={area} filter={`url(#${id}-soft)`} />
          </g>
        </g>
        <line className="home-raised__axis home-raised__axis--y" x1={107} x2={107} y1={190} y2={734} />
        <line className="home-raised__axis home-raised__axis--x" x1={105} x2={945} y1={AXIS_Y} y2={AXIS_Y} />
        <g className={`home-raised__marker${point ? ' is-shown' : ''}`}>
          <line className="home-raised__guide" x1={point?.x ?? 0} x2={point?.x ?? 0} y1={point?.y ?? AXIS_Y} y2={AXIS_Y} />
          <circle className="home-raised__point" cx={point?.x ?? 0} cy={point?.y ?? AXIS_Y} r={9} />
        </g>
      </svg>
      <div
        className={`home-raised__tip home-raised__tip--${tipAlign}${point ? ' is-shown' : ''}`}
        style={{ '--tx': point?.x ?? 0, '--ty': point?.y ?? AXIS_Y } as CSSProperties}
        aria-hidden="true"
      >
        <strong>{hovered === null ? '' : `$${series.values[hovered]}`}</strong>
        <span>{hovered === null ? '' : `${seriesVerb} by ${raisedPointTime(range, hovered, day)}`}</span>
      </div>
      {TICK_Y.map((_, index) => <Copy
        key={`${range}-${index}`}
        base={TICK_BASE[index]!}
        size={26}
        weight={400}
        className={`home-raised__tick-label${index === 0 ? ' is-zero' : ''}`}
      >{formatTick(index * series.step)}</Copy>)}
      {series.labels.map((label, index) => <Copy
        key={`${range}-${label}`}
        x={X_LABELS.left + (series.labels.length > 1 ? (X_LABELS.span * index) / (series.labels.length - 1) : 0)}
        base={X_LABELS.base}
        size={18.6}
        weight={500}
        className="home-raised__date"
      >{label}</Copy>)}
    </div>
    <div className="home-raised__stat">
      <FounderHomeFilter kind="range" pillClass="home-pill home-pill--range home-raised__pill" label="Time range" value={range} rows={RANGE_ROWS} onPick={setRange} />
      <Copy x={1008} base={504.5} size={77.5} weight={500} className="home-raised__total" countTo={series.total}>{`$${series.total}`}</Copy>
      <Copy x={1009} base={610} size={77.5} weight={500} className="home-raised__word">{seriesWord}</Copy>
    </div>
  </div>;
}

/** The three quick links: the best channel, creator and post, each opening the part of Reach that shows it. */
export function RaisedLinks({ onLink }: { onLink: (section: (typeof MONEY_QUICK_LINKS)[number]['section']) => void }) {
  // Who each link is about, as Quick Facts names them: in a Founder's preview, their own affiliates.
  const own = useOwnCreators();
  const best = own[0];
  // On a real campaign's own homepage: the channel its best seller posts on, and the first accepted post (Quick Facts).
  const real = useRealPosts();
  const bestPost = real?.[0];
  const poster = bestPost ? { handle: bestPost.handle } : postOwner(own, 'consulting');
  const channelName = real ? HOME_CHANNELS.find(entry => entry.id === (best?.channel ?? bestPost?.channel))?.name ?? QUICK_FACTS.channel.name : QUICK_FACTS.channel.name;
  const detail: Record<QuickLinkId, string> = {
    channel: channelName,
    creator: best?.handle ?? QUICK_FACTS.creator.handle,
    post: poster ? `${poster.handle}’s Post` : QUICK_FACTS.post.link.replace(/^Go to /, ''),
  };
  // A card lifts a little under the pointer and its photo straightens a touch.
  const lift = (event: ReactPointerEvent<HTMLButtonElement>, up: boolean) => {
    const gsap = gsapNow();
    if (!gsap || event.pointerType !== 'mouse') return;
    gsap.to(event.currentTarget, { y: up ? -6 : 0, duration: 0.45, ease: up ? 'back.out(2)' : 'power3.out', overwrite: 'auto' });
    const photo = event.currentTarget.querySelector('.home-raised__photo img');
    if (photo) gsap.to(photo, { scale: up ? 1.07 : 1, duration: 0.5, ease: 'power3.out', overwrite: 'auto' });
  };
  return <div className="home-raised__links">
    <p className="home-raised__intro">Here are some quick links if you need a closer look on best creators, posts, and channels in terms of payment</p>
    {MONEY_QUICK_LINKS.map(link => <button
      key={link.id}
      type="button"
      className={`home-raised__link home-raised__link--${link.id}`}
      aria-label={`${link.title.join(' ')}: ${detail[link.id]}. Open it in Reach`}
      onClick={() => onLink(link.section)}
      onPointerEnter={event => lift(event, true)}
      onPointerLeave={event => lift(event, false)}
    >
      <span className="home-raised__link-title" aria-hidden="true">{link.title.map(line => <span key={line}>{line}</span>)}</span>
      {link.id === 'channel'
        ? <span className="home-raised__chip" aria-hidden="true">{channelName.split(' ').map(word => <span key={word}>{word}</span>)}</span>
        : <span
          className={`home-raised__photo home-raised__photo--${link.id}${(link.id === 'creator' && best) || (link.id === 'post' && bestPost) ? ' is-own' : ''}${link.id === 'post' && bestPost && !bestPost.still ? ' is-blank' : ''}`}
          aria-hidden="true"
          data-tilt={PHOTO_TILT[link.id]}
          style={{ '--tilt': `${PHOTO_TILT[link.id]}deg` } as CSSProperties}
        >
          {(link.id === 'creator' || !bestPost || bestPost.still) && <img src={link.id === 'creator' ? best?.image ?? `${ART}/creator-sofia.webp` : bestPost?.still ?? `${ART}/demo-post-consulting.webp`} alt="" style={link.id === 'post' ? stillLook(bestPost?.stillX, bestPost?.still) : undefined} />}
        </span>}
    </button>)}
  </div>;
}

/**
 * The screen's arrival, paused until it's reached: the card rises, the axes
 * draw out from their corner, then the green fills in left to right with the
 * total counting alongside, as the money came in. The quick links slide in
 * from the right, their photos dropping into their tilt.
 */
export function buildRaisedReveal(section: HTMLElement): Timeline | null {
  const gsap = gsapNow();
  if (!gsap) return null;
  const all = (selector: string) => Array.from(section.querySelectorAll<HTMLElement | SVGElement>(selector));
  const total = section.querySelector<HTMLElement>('.home-raised__total');
  // From the data, not the text: building twice would otherwise read back the nought the first build wrote.
  const to = Number(total?.dataset.to ?? 0);
  const count = { value: 0 };
  const draw = 1.25;
  const timeline = gsap.timeline({ paused: true, defaults: { ease: 'expo.out' } })
    .fromTo(all('.home-raised__card'), { autoAlpha: 0, y: 60, scale: 0.97 }, { autoAlpha: 1, y: 0, scale: 1, duration: 0.8 }, 0)
    .fromTo(all('.home-raised__axis--y'), { attr: { y1: 734 } }, { attr: { y1: 190 }, duration: 0.7, ease: 'power3.out' }, 0.2)
    .fromTo(all('.home-raised__axis--x'), { attr: { x2: 105 } }, { attr: { x2: 945 }, duration: 0.7, ease: 'power3.out' }, 0.2)
    .fromTo(all('.home-raised__tick-label'), { autoAlpha: 0, x: -10 }, { autoAlpha: 1, x: 0, duration: 0.5, stagger: 0.05 }, 0.3)
    .fromTo(all('.home-raised__date'), { autoAlpha: 0, y: 10 }, { autoAlpha: 1, y: 0, duration: 0.5, stagger: 0.05 }, 0.4)
    .fromTo(all('.home-raised__sweep'), { attr: { width: 0 } }, { attr: { width: SWEEP.width }, duration: draw, ease: 'power2.inOut' }, 0.55)
    .fromTo(count, { value: 0 }, { value: to, duration: draw, ease: 'power2.inOut', onUpdate: () => { if (total) total.textContent = `$${Math.round(count.value)}`; } }, 0.55)
    .fromTo(all('.home-raised__pill, .home-raised__word'), { autoAlpha: 0, y: 16 }, { autoAlpha: 1, y: 0, duration: 0.6, stagger: 0.08 }, 0.4)
    .fromTo(all('.home-raised__total'), { autoAlpha: 0, y: 16 }, { autoAlpha: 1, y: 0, duration: 0.6 }, 0.48)
    .fromTo(all('.home-raised__intro'), { autoAlpha: 0, y: 14 }, { autoAlpha: 1, y: 0, duration: 0.6 }, 0.35)
    .fromTo(all('.home-raised__link'), { autoAlpha: 0, x: 60 }, { autoAlpha: 1, x: 0, duration: 0.75, stagger: 0.1 }, 0.45)
    .fromTo(all('.home-raised__chip'), { autoAlpha: 0, y: 30 }, { autoAlpha: 1, y: 0, duration: 0.6, ease: 'back.out(1.6)' }, 0.75)
    .fromTo(all('.home-raised__photo'), { autoAlpha: 0, x: 60, y: 50, rotation: 6 }, {
      autoAlpha: 1,
      x: 0,
      y: 0,
      rotation: (_: number, photo: HTMLElement) => Number(photo.dataset.tilt ?? 0),
      duration: 0.8,
      stagger: 0.1,
      ease: 'back.out(1.4)',
    }, 0.8);
  return timeline;
}
