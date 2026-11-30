import { useId, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { motionLive } from '../../components/anim.js';
import './founder-home-waiting.css';

/**
 * A page of the homepage before there is anything to count on it (2026-11-17):
 * "Your creators are [Posting]", with the creators doing it joined to the word
 * by dashed lines, then "[Writing]" with theirs, and so on. Shown until Proovd
 * has approved an affiliate's first post; the dashboard opens after that. The
 * other pages that count things say their own (2026-11-19): what backers are
 * doing, joined to a sticker or two of Proovd's own.
 *
 * ── How a turn moves (2026-11-19, GSAP) ────────────────────────────────────
 * The word's box is as wide as the word in it, and springs from one width to
 * the next. The word comes up into it a letter at a time. Then a line is drawn
 * out of the box to each picture, which pops out at its end and floats there.
 * A beat later the pictures go, the lines draw back in, the letters leave
 * upward, and the next word takes its turn. The first turn brings the whole
 * sentence in. With reduced motion, or with no motion engine, the first word
 * stays, drawn in full.
 *
 * Positions are the design's (a 2000 × 1239 frame in `--p`, like the rest of
 * the homepage). The lines are measured from where the box and the pictures
 * actually are, so a longer word or fewer pictures still join up.
 */

export type WaitingTone = 'mint' | 'sun' | 'sky' | 'lilac';

export interface WaitingGroup {
  word: string;
  tone: WaitingTone;
  /** Who, or what, is joined to the word. A sticker is drawn whole, not cropped to a frame as a picture is. */
  photos: readonly { src: string; alt: string; sticker?: boolean }[];
}

type Slot = { x: number; y: number; w: number; h: number };

/** The design's places: three above and right of the word ("Posting"), or two higher up ("Writing"). */
const SLOTS: readonly (readonly Slot[])[] = [
  [{ x: 942, y: 427, w: 107, h: 126 }, { x: 1266, y: 342, w: 107, h: 127 }, { x: 1590, y: 622, w: 127, h: 108 }],
  [{ x: 1198, y: 508, w: 107, h: 127 }, { x: 1499, y: 306, w: 107, h: 127 }, { x: 1590, y: 622, w: 127, h: 108 }],
];
const MOST = 3;

const FRAME_W = 2000;
const FRAME_H = 1239;
/** How long a word holds, in seconds, from its first letter to the pictures leaving. */
const HOLD = 3.6;
const RADIUS = 12;

/** A right-angled path with rounded corners through the given points. */
function rounded(points: readonly [number, number][]): string {
  let d = `M${points[0]![0]} ${points[0]![1]}`;
  for (let i = 1; i < points.length - 1; i++) {
    const [px, py] = points[i - 1]!, [x, y] = points[i]!, [nx, ny] = points[i + 1]!;
    const r = Math.min(RADIUS, Math.hypot(x - px, y - py) / 2, Math.hypot(nx - x, ny - y) / 2);
    const ax = x - Math.sign(x - px) * r, ay = y - Math.sign(y - py) * r;
    const bx = x + Math.sign(nx - x) * r, by = y + Math.sign(ny - y) * r;
    d += ` L${ax} ${ay} Q${x} ${y} ${bx} ${by}`;
  }
  const [lx, ly] = points[points.length - 1]!;
  return `${d} L${lx} ${ly}`;
}

/**
 * From the word to a picture: up out of the word's top edge for a picture
 * above it, out of its right edge for one beside it. `pill` is in frame units.
 */
function lineTo(slot: Slot, pill: { left: number; top: number; right: number; bottom: number }, at: number, of: number): string {
  if (slot.x > pill.right) {
    const y = pill.top + (pill.bottom - pill.top) * 0.74;
    const elbow = slot.x - 45;
    return rounded([[pill.right, y], [elbow, y], [elbow, slot.y + slot.h / 2], [slot.x, slot.y + slot.h / 2]]);
  }
  const x = pill.left + ((pill.right - pill.left) * (at + 1)) / (of + 1);
  const shelf = slot.y + slot.h + 22;
  const cx = slot.x + slot.w / 2;
  return rounded([[x, pill.top], [x, shelf], [cx, shelf], [cx, slot.y + slot.h]]);
}

type Vars = Record<string, unknown>;
interface Moves {
  fromTo: (target: unknown, from: Vars, to: Vars, at?: number | string) => Moves;
  to: (target: unknown, vars: Vars, at?: number | string) => Moves;
  call: (callback: () => void, params?: unknown[], at?: number | string) => Moves;
  kill: () => void;
}
interface Engine {
  timeline: (vars?: Vars) => Moves;
  to: (target: unknown, vars: Vars) => { kill: () => void };
  set: (target: unknown, vars: Vars) => void;
}
const engine = (): Engine | null => (motionLive() ? (window as unknown as { gsap: Engine }).gsap : null);

export function HomeWaiting({ groups, lead = 'Your creators are', line = 'once you have any views, clicks, or backers your dashboard will be available', head, dock }: {
  groups: readonly WaitingGroup[];
  /** The words before the box. */
  lead?: string;
  /** What opens this page, said under them. */
  line?: string;
  head?: ReactNode;
  dock?: ReactNode;
}) {
  const list = groups.length ? groups : [{ word: 'Posting', tone: 'mint' as const, photos: [] }];
  const [turn, setTurn] = useState(0);
  const frame = useRef<HTMLDivElement>(null);
  const pill = useRef<HTMLSpanElement>(null);
  /** How wide the box was for the word before this one, to spring from. */
  const width = useRef<number | null>(null);
  /** Whether the sentence has arrived: said only once it has, so a turn undone before then arrives again. */
  const arrived = useRef(false);
  const masks = useId().replace(/[^\w-]/g, '');
  const group = list[turn % list.length]!;
  const slots = SLOTS[turn % SLOTS.length]!;
  const shown = group.photos.slice(0, slots.length);

  useLayoutEffect(() => {
    const root = frame.current;
    const box = pill.current;
    if (!root || !box) return;
    const gsap = engine();
    const all = <T extends Element>(selector: string) => Array.from(root.querySelectorAll<T>(selector));
    const drawn = all<SVGPathElement>('.home-wait__line');
    const reveals = all<SVGPathElement>('.home-wait__reveal');
    const photos = all<HTMLElement>('.home-wait__photo');
    const letters = all<HTMLElement>('.home-wait__letter');
    // The box at rest, as wide as its word: the lines start from where it will stand.
    gsap?.set(box, { clearProps: 'width,transform' });
    const frameBox = root.getBoundingClientRect();
    const word = box.getBoundingClientRect();
    const used: SVGPathElement[] = [];
    /** Where each picture's line arrives: under it for a picture above the word, at its left for one beside it. */
    const ends: string[] = [];
    if (frameBox.width) {
      const k = FRAME_W / frameBox.width;
      const at = { left: (word.left - frameBox.left) * k, right: (word.right - frameBox.left) * k, top: (word.top - frameBox.top) * k, bottom: (word.bottom - frameBox.top) * k };
      const above = shown.map((_, i) => slots[i]!).filter(slot => slot.x <= at.right);
      for (let i = 0; i < MOST; i++) {
        const slot = i < shown.length ? slots[i]! : null;
        const d = slot ? lineTo(slot, at, above.indexOf(slot), above.length) : '';
        drawn[i]?.setAttribute('d', d);
        reveals[i]?.setAttribute('d', d);
        if (slot && reveals[i]) used.push(reveals[i]!);
        if (slot) ends.push(slot.x > at.right ? '0% 50%' : '50% 100%');
      }
    }
    if (!gsap) return;

    const first = !arrived.current;
    const from = width.current ?? word.width;
    width.current = word.width;
    const sentence = [...all('.home-wait__lead'), box, ...all('.home-wait__line-copy')];
    const moves = gsap.timeline({ defaults: { ease: 'power3.out' } });
    if (first) {
      moves.call(() => { arrived.current = true; }, [], 1.2);
      // The sentence arrives: its words up from under, the box out of nothing, what is said beneath after them.
      moves
        .fromTo(all('.home-wait__lead'), { yPercent: 70, autoAlpha: 0 }, { yPercent: 0, autoAlpha: 1, duration: 0.8, ease: 'expo.out' }, 0)
        .fromTo(box, { scale: 0.4, rotate: -8, autoAlpha: 0 }, { scale: 1, rotate: 0, autoAlpha: 1, duration: 0.95, ease: 'elastic.out(1, 0.6)', clearProps: 'transform,opacity,visibility' }, 0.12)
        .fromTo(all('.home-wait__line-copy'), { y: 18, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 0.8, ease: 'expo.out' }, 0.5);
    } else {
      // The box springs to its new word's width, with a small shrug as it takes it.
      moves
        .fromTo(box, { width: from }, { width: word.width, duration: 0.75, ease: 'elastic.out(1, 0.75)', clearProps: 'width' }, 0)
        .fromTo(box, { rotate: -2.5, scaleY: 0.9 }, { rotate: 0, scaleY: 1, duration: 0.85, ease: 'elastic.out(1, 0.5)', clearProps: 'transform' }, 0);
    }
    const start = first ? 0.3 : 0.08;
    moves
      // The word, a letter at a time, up from under the box's foot.
      .fromTo(letters, { yPercent: 120, rotate: 10, autoAlpha: 0 }, { yPercent: 0, rotate: 0, autoAlpha: 1, duration: 0.65, ease: 'back.out(2.2)', stagger: 0.035 }, start)
      // A line drawn out of the box to each picture (the dash runs 1 → 0 along the path, so GSAP must not round it
      // to whole pixels: rounded, the line jumped from hidden to whole halfway through, owner 2026-11-29)…
      .fromTo(used, { strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: 0.8, ease: 'power2.inOut', stagger: 0.16, autoRound: false }, start + 0.55);
    // …and the moment it reaches its picture, the picture bounces out of the line's end.
    photos.forEach((photo, i) => {
      moves.fromTo(photo, { scale: 0, rotate: i % 2 ? 14 : -14, autoAlpha: 0, transformOrigin: ends[i] ?? '50% 100%' },
        { scale: 1, rotate: 0, autoAlpha: 1, duration: 0.9, ease: 'elastic.out(1.1, 0.45)' }, start + 0.55 + 0.74 + i * 0.16);
    });
    // At rest, each picture floats a little, out of step with the others.
    const floats = photos.map((photo, i) => gsap.to(photo, { y: i % 2 ? 7 : -7, rotate: i % 2 ? 1.5 : -1.5, duration: 2.1 + i * 0.35, ease: 'sine.inOut', yoyo: true, repeat: -1, delay: start + 2.35 + i * 0.2 }));
    if (list.length > 1) {
      // The turn ends as it began, backwards: the pictures go, the lines draw back in, the letters leave upward.
      const end = start + HOLD;
      moves
        .call(() => floats.forEach(float => float.kill()), [], end)
        .to(photos, { scale: 0.5, autoAlpha: 0, duration: 0.28, ease: 'back.in(2)', stagger: 0.05 }, end)
        .to(used, { strokeDashoffset: 1, duration: 0.36, ease: 'power2.in', stagger: 0.05, autoRound: false }, end + 0.12)
        .to(letters, { yPercent: -120, rotate: -8, autoAlpha: 0, duration: 0.32, ease: 'power2.in', stagger: 0.022 }, end + 0.34)
        .call(() => setTurn(value => value + 1), [], end + 0.74);
    }
    return () => {
      moves.kill();
      floats.forEach(float => float.kill());
      // Nothing of a turn cut short stays on the sentence: it is at rest for whatever comes next.
      gsap.set(sentence, { clearProps: 'all' });
    };
    // One turn's moves, built when its word is in place.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [turn]);

  return <section className="home-wait" data-tone={group.tone} aria-label="Your dashboard">
    {head}
    <div className="home-wait__frame" ref={frame}>
      <svg className="home-wait__lines" viewBox={`0 0 ${FRAME_W} ${FRAME_H}`} aria-hidden="true">
        <defs>
          {Array.from({ length: MOST }, (_, i) => <mask id={`${masks}-${i}`} key={i} maskUnits="userSpaceOnUse" x="0" y="0" width={FRAME_W} height={FRAME_H}>
            <path className="home-wait__reveal" pathLength={1} />
          </mask>)}
        </defs>
        {Array.from({ length: MOST }, (_, i) => <path key={i} className="home-wait__line" mask={`url(#${masks}-${i})`} />)}
      </svg>
      {shown.map((photo, i) => {
        const slot = slots[i]!;
        return <img key={`${turn}-${i}`} className="home-wait__photo" data-sticker={photo.sticker || undefined} src={photo.src} alt={photo.alt}
          style={{ '--x': slot.x, '--y': slot.y, '--w': slot.w, '--h': slot.h } as CSSProperties} />;
      })}
      <h1 className="home-wait__title">
        <span className="home-wait__lead">{lead}</span>{' '}
        <span className="home-wait__pill" ref={pill}>
          {/* Read as the one word it is; drawn a letter at a time, so each can come in by itself. */}
          <span className="home-wait__word" key={turn}>
            <span className="home-wait__said">{group.word}</span>
            <span aria-hidden="true">{[...group.word].map((letter, i) => <span key={i} className="home-wait__letter">{letter === ' ' ? ' ' : letter}</span>)}</span>
          </span>
        </span>
      </h1>
      <p className="home-wait__line-copy">{line}</p>
    </div>
    {dock}
  </section>;
}
