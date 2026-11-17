import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import './founder-home-waiting.css';

/**
 * The homepage before there is anything to count (2026-11-17): "Your creators
 * are [Posting]", with the creators doing it joined to the word by dashed
 * lines, then "[Writing]" with theirs, and so on. Shown until an affiliate has
 * submitted a post; the dashboard opens with the first views, clicks or backers.
 *
 * Each turn draws the lines out of the word first, then the pictures come out
 * at their ends; a beat later they go and the next word comes in. With reduced
 * motion the first word stays, drawn in full.
 *
 * Positions are the design's (a 2000 × 1239 frame in `--p`, like the rest of
 * the homepage). The lines are measured from where the word and the pictures
 * actually are, so a longer word or fewer pictures still join up.
 */

export type WaitingTone = 'mint' | 'sun' | 'sky' | 'lilac';

export interface WaitingGroup {
  word: string;
  tone: WaitingTone;
  photos: readonly { src: string; alt: string }[];
}

type Slot = { x: number; y: number; w: number; h: number };

/** The design's places: three above and right of the word ("Posting"), or two higher up ("Writing"). */
const SLOTS: readonly (readonly Slot[])[] = [
  [{ x: 942, y: 427, w: 107, h: 126 }, { x: 1266, y: 342, w: 107, h: 127 }, { x: 1590, y: 622, w: 127, h: 108 }],
  [{ x: 1198, y: 508, w: 107, h: 127 }, { x: 1499, y: 306, w: 107, h: 127 }, { x: 1590, y: 622, w: 127, h: 108 }],
];

const FRAME_W = 2000;
const FRAME_H = 1239;
/** One word's turn, in ms: in, held, out. */
const TURN = 4200;
const LEAVE = 380;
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

export function HomeWaiting({ groups, head, dock }: { groups: readonly WaitingGroup[]; head?: ReactNode; dock?: ReactNode }) {
  const list = groups.length ? groups : [{ word: 'Posting', tone: 'mint' as const, photos: [] }];
  const [turn, setTurn] = useState(0);
  const [leaving, setLeaving] = useState(false);
  const [paths, setPaths] = useState<string[]>([]);
  const frame = useRef<HTMLDivElement>(null);
  const pill = useRef<HTMLSpanElement>(null);
  const still = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;
  const group = list[turn % list.length]!;
  const slots = SLOTS[turn % SLOTS.length]!;
  const shown = group.photos.slice(0, slots.length);

  // One word after another, each leaving before the next comes in.
  useEffect(() => {
    if (still || list.length < 2) return;
    const out = setTimeout(() => setLeaving(true), TURN - LEAVE);
    const next = setTimeout(() => { setLeaving(false); setTurn(value => value + 1); }, TURN);
    return () => { clearTimeout(out); clearTimeout(next); };
  }, [turn, still, list.length]);

  // The lines start where the word actually is.
  useLayoutEffect(() => {
    const box = frame.current?.getBoundingClientRect();
    const word = pill.current?.getBoundingClientRect();
    if (!box || !word || !box.width) { setPaths([]); return; }
    const k = FRAME_W / box.width;
    const at = { left: (word.left - box.left) * k, right: (word.right - box.left) * k, top: (word.top - box.top) * k, bottom: (word.bottom - box.top) * k };
    const above = shown.map((_, i) => slots[i]!).filter(slot => slot.x <= at.right);
    setPaths(shown.map((_, i) => {
      const slot = slots[i]!;
      return lineTo(slot, at, above.indexOf(slot), above.length);
    }));
  }, [turn, shown.length, slots]);

  return <section className="home-wait" data-tone={group.tone} data-leaving={leaving || undefined} aria-label="Your dashboard">
    {head}
    <div className="home-wait__frame" ref={frame}>
      <svg className="home-wait__lines" viewBox={`0 0 ${FRAME_W} ${FRAME_H}`} aria-hidden="true" key={`lines-${turn}`}>
        <defs>
          {paths.map((d, i) => <mask id={`home-wait-mask-${turn}-${i}`} key={i} maskUnits="userSpaceOnUse" x="0" y="0" width={FRAME_W} height={FRAME_H}>
            <path className="home-wait__reveal" d={d} pathLength={1} style={{ '--i': i } as CSSProperties} />
          </mask>)}
        </defs>
        {paths.map((d, i) => <path key={i} className="home-wait__line" d={d} mask={`url(#home-wait-mask-${turn}-${i})`} />)}
      </svg>
      {shown.map((photo, i) => {
        const slot = slots[i]!;
        return <img key={`${turn}-${i}`} className="home-wait__photo" src={photo.src} alt={photo.alt}
          style={{ '--x': slot.x, '--y': slot.y, '--w': slot.w, '--h': slot.h, '--i': i } as CSSProperties} />;
      })}
      <h1 className="home-wait__title">
        <span>Your creators are</span>{' '}
        <span className="home-wait__pill" ref={pill}>
          {/* Every word sits in the pill at once, unseen, so it is as wide as the longest and nothing shifts. */}
          {list.map((item, i) => <span key={item.word} className="home-wait__word" aria-hidden={i !== turn % list.length} data-current={i === turn % list.length || undefined}>{item.word}</span>)}
        </span>
      </h1>
      <p className="home-wait__line-copy">once you have any views, clicks, or backers your dashboard will be available</p>
    </div>
    {dock}
  </section>;
}
