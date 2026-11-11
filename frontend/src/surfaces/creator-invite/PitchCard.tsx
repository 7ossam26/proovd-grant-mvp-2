import type { CSSProperties } from 'react';
import { inviteGsap } from './InviteChrome.js';
import { FounderFace } from './PitchStep.js';
import { aboutFor, type Pitch } from './pitches.js';
import './pitch-card.css';

/*
 * A founder's pitch on the Pitches page, every one the same quiet card: the
 * founder's face in Proovd's green ring (as a picked creator's is on the
 * founder's side), the product and who made it, one visual from the campaign,
 * a line on what the startup does, and a green bar across the foot that opens
 * the pitch. The only colour is the campaign's own and that green, and nothing
 * leaves the card. The visual is the best thing the founder gave: their
 * interview, else the product shots in a row, else a board in the brand's
 * colours with its name set large.
 */

/** What a visual sits on when the campaign gives no colour of its own. */
const QUIET_GROUND = '#e4e9e6';

export function PitchCard({ pitch, onOpen }: { pitch: Pitch; onOpen: () => void }) {
  const about = aboutFor(pitch);
  return <article className="ci-pcard">
    <div className="ci-pcard__who">
      <span className="ci-pcard__face"><FounderFace pitch={pitch} /></span>
      <div>
        <h2 className="ci-pcard__name">{pitch.product}</h2>
        {pitch.founder && <p className="ci-pcard__founder">{pitch.founder}<span className="ci-pcard__dots" data-land aria-hidden="true" /></p>}
      </div>
    </div>
    <div className="ci-pcard__frame" aria-hidden="true">
      {pitch.interview ? <Interview pitch={pitch} /> : pitch.shots.length > 0 ? <Shots shots={pitch.shots} /> : <Board pitch={pitch} />}
    </div>
    {about && <p className="ci-pcard__about">{about}</p>}
    {/* The whole card opens the pitch; this is what a keyboard or screen reader finds. */}
    <button type="button" className="ci-pcard__go" onClick={onOpen} aria-label={`View ${pitch.product}’s pitch`}>
      <span>View pitch</span>
      <svg viewBox="0 0 34 24" aria-hidden="true"><path d="M2 12h28M20 3l10 9-10 9" /></svg>
    </button>
  </article>;
}

/** The founder's interview, filling the frame, marked as something to play. */
function Interview({ pitch }: { pitch: Pitch }) {
  return <>
    <img className="ci-pcard__hero" src={pitch.interview!} alt="" />
    <span className="ci-pcard__play"><svg viewBox="0 0 20 22"><path d="M3 2.6v16.8L17.6 11Z" /></svg></span>
  </>;
}

/** Up to three product shots standing in a row. */
function Shots({ shots }: { shots: readonly string[] }) {
  return <span className="ci-pcard__shots">
    {shots.slice(0, 3).map(shot => <img key={shot} src={shot} alt="" />)}
  </span>;
}

/** No pictures: the brand's first colour as the ground, its name set large in the colour that reads best on it, the rest as swatches. */
function Board({ pitch }: { pitch: Pitch }) {
  const [first, ...rest] = pitch.colors;
  const ground = first ?? QUIET_GROUND;
  return <div className="ci-pcard__board" style={{ '--board': ground, '--board-ink': readableOn(ground, rest) } as CSSProperties}>
    {pitch.tones.length > 0 && <span className="ci-pcard__tones">
      {pitch.tones.map(tone => <span key={tone.label} style={{ '--tone': tone.color } as CSSProperties}>{tone.label}</span>)}
    </span>}
    {rest.length > 0 && <span className="ci-pcard__swatches">
      {rest.map(color => <span key={color} style={{ '--swatch': color } as CSSProperties} />)}
    </span>}
    <span className="ci-pcard__brand" style={{ '--chars': pitch.product.length } as CSSProperties}>{pitch.product}</span>
  </div>;
}

/* ── Where each sits ─────────────────────────────────────────────────── */

/**
 * Three to a row, and every row filled: when the last row would be short,
 * its cards share it (the last two side by side, or the last four as two and
 * two). One pitch on its own sits in the middle at its usual size.
 */
export function pitchSpan(index: number, count: number): '' | 'is-wide' | 'is-alone' {
  if (count === 1) return 'is-alone';
  const rest = count % 3;
  if (rest === 2 && index >= count - 2) return 'is-wide';
  if (rest === 1 && index >= count - 4) return 'is-wide';
  return '';
}

/* ── Arriving ─────────────────────────────────────────────────────────── */

type Vars = Record<string, unknown>;
interface Split { chars: Element[]; lines: Element[]; revert: () => void }
/** GSAP's SplitText, loaded with GSAP; null where it isn't. */
const splitText = (target: Element, vars: Vars): Split | null =>
  (window as unknown as { SplitText?: { create: (target: Element, vars: Vars) => Split } }).SplitText?.create(target, vars) ?? null;

/**
 * The pitches arrive in one motion language: everything rises into place
 * from behind its own edge, in reading order, on one long ease. The cards
 * come up one after another, and in each the founder's face lands, the name
 * rises letter by letter, the founder's name follows and the dots run out
 * under it, a curtain lifts off the picture as it settles into focus, what
 * the startup does rises line by line, and the way in comes last, its arrow
 * sliding home. All of it as the page opens: nothing waits to be scrolled to.
 * Returns what undoes it.
 */
export function revealPitches(list: HTMLElement): () => void {
  const gsap = inviteGsap();
  const cards = Array.from(list.querySelectorAll<HTMLElement>('.ci-pcard'));
  if (!gsap || !cards.length) return () => undefined;
  const splits: Split[] = [];
  const moved = new Set<Element>();
  let settled = false;
  const finish = () => {
    if (settled) return;
    settled = true;
    splits.forEach(split => split.revert());
    gsap.set([...moved], { clearProps: 'transform,opacity,visibility,clipPath,filter,display' });
  };
  const intro = gsap.timeline({ defaults: { ease: 'expo.out' }, onComplete: finish });
  const add = (target: Element | readonly Element[] | null | undefined, from: Vars, to: Vars, at: number) => {
    const targets = (Array.isArray(target) ? target : [target]).filter((item): item is Element => !!item);
    if (!targets.length) return;
    targets.forEach(item => moved.add(item));
    intro.fromTo(targets, from, to, at);
  };

  cards.forEach((card, index) => {
    const at = 0.03 + index * 0.06;
    const part = (selector: string) => card.querySelector(selector);
    add(card, { y: 48, autoAlpha: 0, scale: 0.975 }, { y: 0, autoAlpha: 1, scale: 1, duration: 0.85 }, at);
    add(part('.ci-pcard__face'), { scale: 0.5, rotation: -16 }, { scale: 1, rotation: 0, duration: 0.75, ease: 'back.out(1.6)' }, at + 0.06);
    const name = part('.ci-pcard__name');
    const nameSplit = name ? splitText(name, { type: 'chars', mask: 'chars' }) : null;
    if (nameSplit) {
      splits.push(nameSplit);
      add(nameSplit.chars, { yPercent: 115 }, { yPercent: 0, duration: 0.7, stagger: 0.018 }, at + 0.1);
    }
    add(part('.ci-pcard__founder'), { yPercent: 60, autoAlpha: 0 }, { yPercent: 0, autoAlpha: 1, duration: 0.6 }, at + 0.18);
    add(part('.ci-pcard__dots'), { clipPath: 'inset(0 100% 0 0)' }, { clipPath: 'inset(0 0% 0 0)', duration: 0.55, ease: 'power2.inOut' }, at + 0.28);
    const frame = part('.ci-pcard__frame');
    add(frame, { clipPath: 'inset(100% 0% 0% 0%)' }, { clipPath: 'inset(0% 0% 0% 0%)', duration: 0.75, ease: 'expo.inOut' }, at + 0.1);
    add(frame?.firstElementChild, { scale: 1.3, filter: 'blur(14px)' }, { scale: 1, filter: 'blur(0px)', duration: 1 }, at + 0.1);
    const about = part('.ci-pcard__about');
    if (about) {
      // Out of its line clamp while it's in lines (it's three at most), so each line can rise from behind its own edge.
      gsap.set(about, { display: 'block' });
      moved.add(about);
      const lines = splitText(about, { type: 'lines', mask: 'lines' });
      if (lines) {
        splits.push(lines);
        add(lines.lines, { yPercent: 105 }, { yPercent: 0, duration: 0.75, stagger: 0.05 }, at + 0.28);
      }
    }
    const go = part('.ci-pcard__go');
    add(go, { y: 34, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 0.75 }, at + 0.36);
    add(go?.querySelector('svg'), { x: -18, autoAlpha: 0 }, { x: 0, autoAlpha: 1, duration: 0.6 }, at + 0.5);
  });

  return () => {
    intro.kill();
    finish();
  };
}

/* ── Which brand colour the name is set in ─────────────────────────────── */

const channels = (hex: string) => [1, 3, 5].map(at => parseInt(hex.slice(at, at + 2), 16) / 255) as [number, number, number];

function luminance(hex: string): number {
  const [r, g, b] = channels(hex).map(value => (value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4)) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

const contrast = (a: string, b: string) => {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (light + 0.05) / (dark + 0.05);
};

function saturation(hex: string): number {
  const values = channels(hex);
  const max = Math.max(...values);
  const min = Math.min(...values);
  const lightness = (max + min) / 2;
  return max === min ? 0 : (max - min) / (1 - Math.abs(2 * lightness - 1));
}

const isHex = (color: string) => /^#[0-9a-f]{6}$/i.test(color);

/**
 * The brand's own colour when one reads well enough on the ground for large
 * type (3:1), so the board looks like the brand; otherwise whichever of its
 * colours, or near-white or near-black, reads best.
 */
function readableOn(ground: string, others: readonly string[]): string {
  if (!isHex(ground)) return '#001407';
  const valid = others.filter(isHex);
  const best = (list: readonly string[]) => list.reduce((pick, color) => (contrast(ground, color) > contrast(ground, pick) ? color : pick));
  const vivid = valid.filter(color => saturation(color) > 0.35 && contrast(ground, color) >= 3);
  return vivid.length ? best(vivid) : best([...valid, '#fafafa', '#001407']);
}
