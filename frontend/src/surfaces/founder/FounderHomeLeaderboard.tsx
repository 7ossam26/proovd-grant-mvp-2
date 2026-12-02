import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type RefObject } from 'react';
import { liveGsap, useScrollThumb, type Timeline } from './FounderHomeScreens.js';
import { PODIUM, formatTick, leaderboardFor, type ArtCrop, type LeaderboardCreator, type LeaderboardView } from './founder-home-data.js';
import { useLeaderboard } from './home-kit.js';

const ASSETS = '/assets/founder-home';

/**
 * Each place on the podium, in the card's own units: the design's 2000-wide
 * export of the card, which every measurement here was taken from.
 * Gradient stops are where the drawn highlight starts, peaks and ends.
 */
export type Stops = readonly [number, number, number];

export interface Place {
  rank: 'first' | 'second' | 'third';
  /** `glow` is the highlight's brightest colour. */
  ring: { x: number; y: number; outer: number; photo: number; angle: number; stops: Stops; color: string; glow: string };
  handleX: number;
  handleBase: number;
  /**
   * `ink` is the label's colour; `shimmer` is what it lightens to as a glint
   * crosses it. On the light pills that stops short of white, or the label
   * would vanish into the white highlight behind it.
   */
  pill: { x: number; y: number; width: number; height: number; angle: number; stops: Stops; color: string; glow: string; ink: string; shimmer: string; size: number; base: number };
}

/* Not from the design: a white streak on the dark bronze pill read too harsh, so its highlight is a pale copper. The ring keeps the design's white. */
const BRONZE_GLOW = '#dcae8c';
/* Also not from the design: with its highlight away most of the time, the design's #bebdbb silver pill read as flat grey, so it is lighter and its label darker. */
const SILVER_PILL = '#dddcda';

/** The podium's places, which a Creator's top campaigns on Management also wear. */
export const PLACES: readonly Place[] = [
  {
    rank: 'first',
    ring: { x: 999.5, y: 635, outer: 612.8, photo: 483.4, angle: 124.1, stops: [26.5, 33, 41], color: '#fef390', glow: '#fff' },
    handleX: 1001.2,
    handleBase: 1036.4,
    pill: { x: 996, y: 1176, width: 475, height: 143, angle: 9.9, stops: [12.9, 34.5, 77], color: '#fef390', glow: '#fff', ink: '#cac583', shimmer: '#ebe5a6', size: 76.7, base: 104 },
  },
  {
    rank: 'second',
    ring: { x: 376, y: 901, outer: 465.4, photo: 411.5, angle: 34.2, stops: [60.3, 69.2, 76.5], color: '#bebdbb', glow: '#fff' },
    handleX: 356.7,
    handleBase: 1230.6,
    pill: { x: 357.5, y: 1329.5, width: 408, height: 120.4, angle: 10.2, stops: [20.1, 72.6, 89.9], color: SILVER_PILL, glow: '#fff', ink: '#949393', shimmer: '#c4c4c4', size: 60.2, base: 86.2 },
  },
  {
    rank: 'third',
    ring: { x: 1642, y: 1018, outer: 440.3, photo: 386.4, angle: 124.2, stops: [39.9, 48.7, 55.9], color: '#59341f', glow: '#fff' },
    handleX: 1639.3,
    handleBase: 1334.4,
    pill: { x: 1642, y: 1436, width: 408, height: 120.4, angle: 38.6, stops: [5.8, 15.1, 19.6], color: '#58331e', glow: BRONZE_GLOW, ink: '#cba690', shimmer: '#f4e2d4', size: 60.2, base: 85.7 },
  },
];

/**
 * A highlight band across a flat colour, as the design draws its medal rings
 * and pills. `--glint` slides the band along the gradient without changing its
 * shape; at rest it sits where the design puts it.
 */
export const shine = (angle: number, stops: Stops, color: string, glow: string) => {
  const [from, peak, to] = stops.map(stop => `calc(${stop}% + var(--glint, 0%))`);
  return `linear-gradient(${angle}deg, ${color} ${from}, ${glow} ${peak}, ${color} ${to})`;
};

/**
 * The same band across a pill's label. Its brightest colour fades in with
 * `--glint-on` while a glint runs, so at rest the label is the design's flat ink.
 */
export const shimmer = (angle: number, stops: Stops, ink: string, light: string) =>
  shine(angle, stops, ink, `color-mix(in srgb, ${light} calc(var(--glint-on, 0) * 100%), ${ink})`);

/** How far the highlight can slide each way before it has left the ring or pill entirely. */
export const glintData = ([from, , to]: Stops) => ({ 'data-glint-out': 100 - from, 'data-glint-back': to });

/** Places a picture in its circle: covering it, or cut where the design cuts an illustration. */
const cropStyle = (crop?: ArtCrop) => (crop ? { '--aw': crop.width, '--al': crop.left, '--at': crop.top } : {}) as CSSProperties;

/** How fast a ring's highlight travels, in percent of its gradient per second. Each ring gets its own pace in this range. */
export const GLINT_SPEED: readonly [number, number] = [38, 62];

/**
 * One ring's endless sweep: how long a full crossing takes at its own pace,
 * and how far through that crossing it starts, so no two move in step.
 */
export function glintLoop(distance: number, random: () => number = Math.random) {
  const speed = GLINT_SPEED[0] + random() * (GLINT_SPEED[1] - GLINT_SPEED[0]);
  return { duration: distance / speed, phase: random() };
}

/**
 * The pills flash instead: a quick pass every 3 seconds, the highlight
 * waiting off the pill in between. They take turns, a third of a beat apart.
 */
export const PILL_GLINT_EVERY = 3;
export const PILL_GLINT_SWEEP = 0.6;

interface Tween { kill: () => void; progress: (value: number) => unknown }

/**
 * Every ring keeps its highlight sweeping across it at a steady pace: in from
 * one edge, out the far one, round again. Every pill flashes on a beat. It
 * only runs while the podium (or whatever else wears the medals) is on screen.
 * Elsewhere the highlight can rest off a ring between passes (`ringRest`,
 * seconds) and the pills flash less often (`pillEvery`).
 */
export function glintWhileVisible(
  card: HTMLElement,
  ringSelector = '.home-board__ring',
  pillSelector = '.home-board__pill',
  { ringRest = 0, pillEvery = PILL_GLINT_EVERY }: { ringRest?: number; pillEvery?: number } = {},
): () => void {
  const gsap = liveGsap();
  if (!gsap || typeof IntersectionObserver === 'undefined') return () => undefined;
  // Fixed per visit to the page, so each ring keeps its own rhythm.
  const loops = new WeakMap<HTMLElement, ReturnType<typeof glintLoop>>();
  const loopOf = (ring: HTMLElement) => {
    let loop = loops.get(ring);
    if (!loop) {
      loop = glintLoop(Number(ring.dataset.glintOut) + Number(ring.dataset.glintBack));
      loops.set(ring, loop);
    }
    return loop;
  };
  // The medals as they are drawn now: a rank read after the page opened draws its medal late.
  const partsNow = () => [
    Array.from(card.querySelectorAll<HTMLElement>(ringSelector)),
    Array.from(card.querySelectorAll<HTMLElement>(pillSelector)),
  ] as const;
  // Only the glint's own tweens: the entrance animates these same parts.
  let running: Tween[] = [];
  let shiny: HTMLElement[] = [];
  let visible = false;

  /* The highlight starts just off the near edge and ends just off the far one. */
  const sweep = (part: HTMLElement, vars: Record<string, unknown>) => gsap.fromTo(
    part,
    { '--glint': `${-Number(part.dataset.glintBack)}%` },
    { '--glint': `${Number(part.dataset.glintOut)}%`, ease: 'none', repeat: -1, ...vars },
  ) as Tween;

  const start = () => {
    const [rings, pills] = partsNow();
    shiny = [...rings, ...pills];
    rings.forEach(ring => {
      const { duration, phase } = loopOf(ring);
      const loop = sweep(ring, { duration, repeatDelay: ringRest });
      loop.progress(phase);
      running.push(loop);
    });
    pills.forEach((pill, index) => {
      running.push(
        sweep(pill, { duration: PILL_GLINT_SWEEP, repeatDelay: pillEvery - PILL_GLINT_SWEEP, delay: (index * pillEvery) / pills.length }),
        gsap.to(pill, { '--glint-on': 1, duration: 0.3 }) as Tween,
      );
    });
  };
  const stop = () => {
    running.forEach(tween => tween.kill());
    running = [];
    if (shiny.length) gsap.set(shiny, { '--glint': '0%', '--glint-on': 0 });
    shiny = [];
  };

  /*
   * Started when any of it comes on screen and stopped when all of it has left, and on nothing in between
   * (2026-12-02, the owner: "the gradients sheen lags and stops for some reason sometimes on page load"). It was
   * watched for a fifth of it on screen, so as the page's pictures came in and the cards grew past that, it started
   * over: every highlight went back to where the design rests it and the pills sat still for their turn.
   */
  const watch = new IntersectionObserver((entries) => {
    const now = entries[entries.length - 1]?.isIntersecting ?? false;
    if (now === visible) return;
    visible = now;
    stop();
    if (visible) start();
  });
  watch.observe(card);
  // A medal drawn while it runs joins in, and one taken away is let go.
  const redrawn = typeof MutationObserver === 'undefined' ? null : new MutationObserver(() => {
    if (!visible) return;
    const [rings, pills] = partsNow();
    const now = [...rings, ...pills];
    if (now.length === shiny.length && now.every((part, index) => part === shiny[index])) return;
    stop();
    start();
  });
  redrawn?.observe(card, { childList: true, subtree: true });
  return () => {
    watch.disconnect();
    redrawn?.disconnect();
    stop();
  };
}

/** The podium card: the three best sellers (the dash's own, or a campaign's on a Creator's page), or an empty stand while there are none. */
export function Podium({ creators = PODIUM }: { creators?: readonly LeaderboardCreator[] }) {
  const card = useRef<HTMLDivElement>(null);
  useEffect(() => (card.current ? glintWhileVisible(card.current) : undefined), []);
  return <div className="home-board__card" ref={card}>
    <img className="home-board__sky" src={`${ASSETS}/leaderboard-sky.webp`} alt="" />
    <img className="home-board__stand" src={`${ASSETS}/leaderboard-podium.webp`} alt="" />
    <ol className="home-board__places" aria-label="Top sellers">
      {creators.slice(0, PLACES.length).map((creator, index) => {
        const place = PLACES[index]!;
        const { ring, pill } = place;
        return <li
          key={creator.id}
          className={`home-board__place home-board__place--${place.rank}`}
          aria-label={`${index + 1}. ${creator.handle}, ${creator.sold} sold`}
        >
          <span
            className="home-board__ring"
            {...glintData(ring.stops)}
            style={{ '--x': ring.x, '--y': ring.y, '--outer': ring.outer, '--photo': ring.photo, background: shine(ring.angle, ring.stops, ring.color, ring.glow) } as CSSProperties}
          >
            <span className={`home-board__photo${creator.crop ? ' is-art' : ''}`} style={cropStyle(creator.crop?.podium)}><img src={creator.image} alt="" /></span>
          </span>
          <p className={`home-board__handle${creator.own ? ' is-own' : ''}`} style={{ '--x': place.handleX, '--b': place.handleBase } as CSSProperties} aria-hidden="true">{creator.handle}</p>
          <p
            className="home-board__pill"
            {...glintData(pill.stops)}
            style={{
              '--x': pill.x, '--y': pill.y, '--w': pill.width, '--h': pill.height, '--s': pill.size, '--b': pill.base,
              background: shine(pill.angle, pill.stops, pill.color, pill.glow),
              color: pill.ink,
            } as CSSProperties}
            aria-hidden="true"
          >
            {/* Covers the whole pill, so its band lines up with the pill's own. */}
            <span className="home-board__ink" style={{ backgroundImage: shimmer(pill.angle, pill.stops, pill.ink, pill.shimmer) }}>
              <span className="home-board__count" data-to={creator.sold}>{creator.sold}</span> SOLD
            </span>
          </p>
        </li>;
      })}
    </ol>
  </div>;
}

/* From here on, positions are reference pixels from the top-left of the table's column. */
const VIEWS: readonly { value: LeaderboardView; label: string; x: number }[] = [
  { value: 'top', label: 'Top 4', x: 29.6 },
  { value: 'all', label: 'All', x: 137.5 },
  { value: 'hot', label: 'hot', x: 202 },
  { value: 'lowest', label: 'lowest performance', x: 275.2 },
];

/**
 * The design steps each row down in size from first to fourth; every row
 * after that keeps the fourth's. Measured from the top of the row.
 */
const ROW_STEPS = [
  { height: 177, avatar: 113, avatarY: 88.5, textX: 165, label: 18.7, labelBase: 79.3, handle: 27.4, handleBase: 109.5, figure: 44, figureBase: 105 },
  { height: 169, avatar: 105, avatarY: 85, textX: 157, label: 17.3, labelBase: 75, handle: 24.7, handleBase: 105.2, figure: 40.2, figureBase: 100 },
  { height: 162, avatar: 98, avatarY: 81.5, textX: 148.5, label: 17.1, labelBase: 73.1, handle: 24, handleBase: 100.5, figure: 36, figureBase: 95 },
  { height: 161.5, avatar: 90, avatarY: 80, textX: 147, label: 14.5, labelBase: 71, handle: 21.4, handleBase: 97.9, figure: 32.3, figureBase: 93 },
] as const;

const COLUMNS = [
  { label: 'Sold', center: 546, value: (creator: LeaderboardCreator) => String(creator.sold) },
  { label: 'CTR', center: 650, value: (creator: LeaderboardCreator) => `${creator.ctr}%` },
  { label: 'Views', center: 763.5, value: (creator: LeaderboardCreator) => formatTick(creator.views) },
  { label: 'Clicks', center: 883.5, value: (creator: LeaderboardCreator) => String(creator.clicks) },
];

function Row({ creator, place }: { creator: LeaderboardCreator; place: number }) {
  const step = ROW_STEPS[Math.min(place, ROW_STEPS.length - 1)]!;
  return <li
    className="home-board__row"
    data-creator={creator.id}
    style={{
      '--rh': step.height, '--d': step.avatar, '--ay': step.avatarY, '--tx': step.textX,
      '--ls': step.label, '--lb': step.labelBase, '--hs': step.handle, '--hb': step.handleBase, '--fs': step.figure, '--fb': step.figureBase,
    } as CSSProperties}
  >
    <span className={`home-board__avatar${creator.crop ? ' is-art' : ''}`} style={cropStyle(creator.crop?.row)}><img src={creator.image} alt="" /></span>
    <span className="home-board__role">{creator.role}</span>
    <span className={`home-board__name${creator.own ? ' is-own' : ''}`}>{creator.handle}</span>
    {COLUMNS.map(column => <span key={column.label} className="home-board__figure" style={{ '--c': column.center } as CSSProperties}>
      <span className="home-board__figure-label">{`${column.label} `}</span>{column.value(creator)}
    </span>)}
  </li>;
}

export function Leaderboard({ sectionRef }: { sectionRef: RefObject<HTMLElement | null> }) {
  const [view, setView] = useState<LeaderboardView>('top');
  // The sample's creators, with a Founder's own affiliates in the top places in their preview (home-kit).
  const board = useLeaderboard().creators;
  const creators = useMemo(() => leaderboardFor(view, board), [view, board]);
  const podium = useMemo(() => board.slice(0, PLACES.length), [board]);
  const rows = useRef<HTMLOListElement>(null);
  const thumb = useRef<HTMLSpanElement>(null);
  // The bar only shows when there are more rows than fit, as under All.
  const placeThumb = useScrollThumb(rows, thumb, [view]);

  // A new list starts from its top and its rows come in one after another.
  const shownView = useRef(view);
  useLayoutEffect(() => {
    if (shownView.current === view || !rows.current) return;
    shownView.current = view;
    rows.current.scrollTop = 0;
    placeThumb();
    liveGsap()?.fromTo(rows.current.children, { autoAlpha: 0, y: 26 }, { autoAlpha: 1, y: 0, duration: 0.6, stagger: 0.05, ease: 'expo.out' });
  }, [view, placeThumb]);

  return <section className="home-board" ref={sectionRef} aria-label="Creator leaderboard">
    <Podium creators={podium} />

    <div className="home-board__list">
      <div className="home-board__views" role="tablist" aria-label="Leaderboard">
        {VIEWS.map(option => <button
          key={option.value}
          type="button"
          role="tab"
          aria-selected={option.value === view}
          className={`home-board__view${option.value === view ? ' is-current' : ''}`}
          style={{ '--x': option.x } as CSSProperties}
          onClick={() => setView(option.value)}
        >{option.label}</button>)}
      </div>

      <div className="home-board__table" role="tabpanel" aria-label={VIEWS.find(option => option.value === view)?.label}>
        <div className="home-board__head" aria-hidden="true">
          <span className="home-board__head-creator">Creator</span>
          {COLUMNS.map(column => <span key={column.label} className="home-board__head-figure" style={{ '--c': column.center } as CSSProperties}>{column.label}</span>)}
        </div>
        <ol className="home-board__rows" ref={rows} onScroll={placeThumb}>
          {creators.map((creator, place) => <Row key={creator.id} creator={creator} place={place} />)}
        </ol>
        <span className="home-board__rail" aria-hidden="true"><span className="home-board__thumb" ref={thumb} /></span>
      </div>
    </div>
  </section>;
}

const COUNT_START = 0.95;

/** One paused timeline, played the first time the screen is reached. */
export function buildLeaderboardReveal(section: HTMLElement): Timeline | null {
  const gsap = liveGsap();
  if (!gsap) return null;
  const all = (selector: string) => Array.from(section.querySelectorAll<HTMLElement>(selector));
  // The third place lands first and the winner last.
  const byRank = (selector: string) => ['third', 'second', 'first'].flatMap(rank => all(`.home-board__place--${rank} ${selector}`));

  const timeline = gsap.timeline({ paused: true, defaults: { ease: 'expo.out' } })
    .fromTo(all('.home-board__card'), { autoAlpha: 0, y: 70, scale: 0.95 }, { autoAlpha: 1, y: 0, scale: 1, duration: 1.05 }, 0)
    .fromTo(all('.home-board__stand'), { yPercent: 14 }, { yPercent: 0, duration: 1.1 }, 0.12)
    .fromTo(byRank('.home-board__ring'), { autoAlpha: 0, y: -60, scale: 0.7 }, { autoAlpha: 1, y: 0, scale: 1, duration: 0.95, stagger: 0.14, ease: 'back.out(1.5)' }, 0.35)
    .fromTo(byRank('.home-board__handle'), { autoAlpha: 0, y: 16 }, { autoAlpha: 1, y: 0, duration: 0.7, stagger: 0.14 }, 0.6)
    .fromTo(byRank('.home-board__pill'), { autoAlpha: 0, scale: 0.6 }, { autoAlpha: 1, scale: 1, duration: 0.8, stagger: 0.14, ease: 'back.out(2)' }, 0.7)
    .fromTo(all('.home-board__view'), { autoAlpha: 0, y: 22 }, { autoAlpha: 1, y: 0, duration: 0.7, stagger: 0.06 }, 0.1)
    .fromTo(all('.home-board__table'), { autoAlpha: 0, y: 50 }, { autoAlpha: 1, y: 0, duration: 0.95 }, 0.18)
    .fromTo(all('.home-board__head > *'), { autoAlpha: 0, y: 12 }, { autoAlpha: 1, y: 0, duration: 0.55, stagger: 0.04 }, 0.4)
    .fromTo(all('.home-board__row'), { autoAlpha: 0, y: 34 }, { autoAlpha: 1, y: 0, duration: 0.8, stagger: 0.07 }, 0.45)
    .fromTo(all('.home-board__rail'), { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.5 }, 0.8);

  // Each place's tally counts up as its pill arrives.
  byRank('.home-board__count').forEach((node, index) => {
    const to = Number(node.dataset.to);
    const state = { value: 0 };
    timeline.fromTo(state, { value: 0 }, { value: to, duration: 1, ease: 'power2.out', onUpdate: () => { node.textContent = String(Math.round(state.value)); } }, COUNT_START + index * 0.14);
  });
  return timeline;
}
