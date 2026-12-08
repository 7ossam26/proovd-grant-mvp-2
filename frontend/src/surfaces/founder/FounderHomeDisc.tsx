/**
 * A podcast episode as a CD (2026-12-01, the owner's mockup rounds on the "Podcast CD player" canvas): the episode's
 * art printed on a disc whose middle sits on the card's top edge, as in the widget the owner sent as reference, on a
 * ground that is a smooth gradient of the art's own colour ("the color of the cd but like a very smooth gradient"),
 * lighter than a dark disc and darker than a bright one ("brighter than the CD image or darker if it is bright"),
 * with the words in whichever of black or white reads on it. The disc always turns, slowly ("spin in a loop",
 * "slower"), a little faster while the episode plays; its light stays where the lamp is while the print turns under
 * it, so it reads as metal rather than a flat circle.
 *
 * `DiscCard` is Live Posts' card (and the post viewer's): it plays. The sample's play is shown, not heard: it has no
 * sound of its own. A real episode plays its own sound from the card's play button, the time and the slider following
 * it (2026-12-02, the owner: "make sure this isn't the player that plays I just need the outside thing to have a play
 * button and that plays or stops the pod"); one whose sound was not found opens where it was posted. `DiscTile` is
 * the wide card in Active posts, where a press selects the post for the chart, so it only turns.
 */
import { useEffect, useId, useMemo, useRef, useState, type ChangeEvent, type CSSProperties, type RefObject } from 'react';
import { liveGsap } from './FounderHomeScreens.js';
import type { DiscEpisode } from './founder-home-data.js';
import './founder-home-disc.css';

type Rgb = readonly [number, number, number];
type Tone = 'on-dark' | 'on-light';
export interface DiscGround { glow: Rgb; top: Rgb; mid: Rgb; bot: Rgb; side: Rgb; tone: Tone }

/** Degrees a second. */
const IDLE_SPEED = 36;
const PLAY_SPEED = 60;
/** The waveform mark's bars at rest, as the reference draws them. */
const WAVE = [0.34, 0.6, 1, 0.66, 0.88, 0.52, 0.3];
/** How far the disc comes out of the card's top edge while it plays, in the card's units. */
const OUT = 18;
const PEEK = 8;

const toLinear = (value: number) => {
  const c = value / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};
const toByte = (value: number) => {
  const c = value <= 0.0031308 ? 12.92 * value : 1.055 * value ** (1 / 2.4) - 0.055;
  return Math.round(Math.max(0, Math.min(1, c)) * 255);
};
const luminance = (rgb: Rgb) => 0.2126 * toLinear(rgb[0]) + 0.7152 * toLinear(rgb[1]) + 0.0722 * toLinear(rgb[2]);

/** OKLCH, so lightness can be set while the art's own hue is kept. */
function oklch(rgb: Rgb) {
  const r = toLinear(rgb[0]);
  const g = toLinear(rgb[1]);
  const b = toLinear(rgb[2]);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return { L: 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, C: Math.hypot(A, B), h: Math.atan2(B, A) };
}
function fromOklch(L: number, C: number, h: number): Rgb {
  const A = C * Math.cos(h);
  const B = C * Math.sin(h);
  const l = (L + 0.3963377774 * A + 0.2158037573 * B) ** 3;
  const m = (L - 0.1055613458 * A - 0.0638541728 * B) ** 3;
  const s = (L - 0.0894841775 * A - 1.291485548 * B) ** 3;
  return [
    toByte(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s),
    toByte(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s),
    toByte(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s),
  ];
}

/**
 * The card's ground for an art of this brightness (its average luminance) and backdrop colour: a dark disc gets a
 * light ground and a bright disc a dark one, both in the art's hue, and the words whichever of white or black has
 * the better contrast on it. Neither as far out as it was (2026-12-02, the owner: "make the darker thumbnail podcast
 * gradients lighter and the light ones darker"): the light grounds a step down from near white, the dark ones a step
 * up from near black, so every card sits nearer the page's middle.
 */
export function groundFor(light: number, tint: Rgb): DiscGround {
  const t = oklch(tint);
  const darkDisc = light < 0.2;
  const chroma = t.C < 0.003 ? 0 : darkDisc ? Math.min(Math.max(t.C * 1.6, 0.016), 0.034) : Math.min(Math.max(t.C * 0.6, 0.025), 0.05);
  const L = darkDisc ? { glow: 0.9, top: 0.855, mid: 0.82, bot: 0.77, side: 0.84 } : { glow: 0.58, top: 0.5, mid: 0.445, bot: 0.38, side: 0.47 };
  const at = (lightness: number) => fromOklch(lightness, chroma, t.h);
  const mid = at(L.mid);
  const y = luminance(mid);
  return { glow: at(L.glow), top: at(L.top), mid, bot: at(L.bot), side: at(L.side), tone: 1.05 / (y + 0.05) >= (y + 0.05) / 0.05 ? 'on-dark' : 'on-light' };
}
/** An art that could not be read stands on a quiet light grey. */
const NEUTRAL = groundFor(0.1, [128, 128, 128]);

/**
 * How bright an episode's art is and the colour of its backdrop, read from the art: the print's average luminance,
 * and the mean colour down its two sides. Null where the picture cannot be read (another site that does not allow
 * it, or no canvas).
 */
async function readArt(src: string): Promise<{ light: number; tint: Rgb } | null> {
  try {
    const picture = new Image();
    if (/^https?:/i.test(src) && !src.startsWith(window.location.origin)) picture.crossOrigin = 'anonymous';
    picture.src = src;
    await picture.decode();
    const size = 48;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const context = canvas.getContext('2d');
    if (!context) return null;
    context.drawImage(picture, 0, 0, size, size);
    const { data } = context.getImageData(0, 0, size, size);
    let light = 0;
    let lit = 0;
    const side = [0, 0, 0];
    let sides = 0;
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const i = (y * size + x) * 4;
        const rgb: Rgb = [data[i]!, data[i + 1]!, data[i + 2]!];
        const reach = Math.hypot(x - 23.5, y - 23.5) / 24;
        if (reach > 0.26 && reach < 0.98) { light += luminance(rgb); lit++; }
        if ((x < 8 || x >= size - 8) && y < size * 0.6) { side[0]! += rgb[0]; side[1]! += rgb[1]; side[2]! += rgb[2]; sides++; }
      }
    }
    if (!lit || !sides) return null;
    return { light: light / lit, tint: [side[0]! / sides, side[1]! / sides, side[2]! / sides] };
  } catch {
    return null;
  }
}

/** The ground for an episode: known for the sample, read from a real episode's art once it has loaded. */
export function useDiscGround(episode: DiscEpisode): DiscGround {
  const known = useMemo(() => (episode.light !== undefined && episode.tint ? groundFor(episode.light, episode.tint) : null), [episode.light, episode.tint]);
  const [read, setRead] = useState<DiscGround | null>(null);
  useEffect(() => {
    if (known || !episode.art) return undefined;
    let live = true;
    void readArt(episode.art).then(found => { if (live && found) setRead(groundFor(found.light, found.tint)); });
    return () => { live = false; };
  }, [episode.art, known]);
  return known ?? read ?? NEUTRAL;
}

const groundStyle = (ground: DiscGround) => ({
  '--g-glow': ground.glow.join(' '),
  '--g-top': ground.top.join(' '),
  '--g-mid': ground.mid.join(' '),
  '--g-bot': ground.bot.join(' '),
  '--g-side': ground.side.join(' '),
}) as CSSProperties;

const clock = (seconds: number) => `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;

/**
 * Turns the print (and the ring of ticks round its middle) for as long as the disc is on the page: slowly, and a
 * little faster while `playing`. It rests while the disc is out of sight, and does not turn at all where motion is
 * off (reduced motion, or tests).
 */
function useDiscSpin(root: RefObject<HTMLElement | null>, spin: RefObject<HTMLElement | null>, ticks: RefObject<HTMLElement | null>, playing: boolean) {
  const motion = useRef({ speed: 0 });
  useEffect(() => {
    const gsap = liveGsap();
    const ticker = gsap?.ticker;
    if (!gsap || !ticker) return undefined;
    let angle = 0;
    let seen = true;
    const watch = typeof IntersectionObserver === 'function' && root.current
      ? new IntersectionObserver(entries => { seen = entries.some(entry => entry.isIntersecting); })
      : null;
    if (watch && root.current) watch.observe(root.current);
    const turn = (_time: number, deltaMs: number) => {
      const speed = motion.current.speed;
      if (!seen || !speed) return;
      angle = (angle + (speed * Math.min(deltaMs || 16, 100)) / 1000) % 360;
      const turned = `rotate(${angle.toFixed(3)}deg)`;
      if (spin.current) spin.current.style.transform = turned;
      if (ticks.current) ticks.current.style.transform = turned;
    };
    ticker.add(turn);
    return () => {
      ticker.remove(turn);
      gsap.killTweensOf(motion.current);
      watch?.disconnect();
    };
  }, [root, spin, ticks]);
  useEffect(() => {
    liveGsap()?.to(motion.current, { speed: playing ? PLAY_SPEED : IDLE_SPEED, duration: playing ? 1.4 : 2, ease: playing ? 'power2.inOut' : 'power2.out', overwrite: 'auto' });
  }, [playing]);
}

/** The disc itself: its clear middle, the print, and the light on it. */
function Disc({ art, disc, spin, ticks }: { art: string | null; disc?: RefObject<HTMLSpanElement | null>; spin: RefObject<HTMLSpanElement | null>; ticks: RefObject<HTMLSpanElement | null> }) {
  return <span className="home-disc__cd" ref={disc} aria-hidden="true">
    <span className="home-disc__layer home-disc__body" />
    <span className="home-disc__layer home-disc__silver" />
    <span className="home-disc__layer home-disc__clear" />
    <span className="home-disc__layer home-disc__spin" ref={spin}>{art ? <img className="home-disc__print" src={art} alt="" draggable={false} /> : <span className="home-disc__print home-disc__print--none" />}</span>
    <span className="home-disc__layer home-disc__fin home-disc__metal" />
    <span className="home-disc__layer home-disc__fin home-disc__shade" />
    <span className="home-disc__layer home-disc__fin home-disc__spec" />
    <span className="home-disc__layer home-disc__tracks" />
    <span className="home-disc__layer home-disc__band" />
    <span className="home-disc__layer home-disc__ticks" ref={ticks} />
    <span className="home-disc__layer home-disc__lines" />
    <span className="home-disc__layer home-disc__gloss" />
    <span className="home-disc__layer home-disc__rim" />
  </span>;
}

function Wave({ wave }: { wave?: RefObject<HTMLSpanElement | null> }) {
  return <span className="home-disc__wave" ref={wave} aria-hidden="true">{WAVE.map((rest, index) => <i key={index} style={{ '--r': rest } as CSSProperties} />)}</span>;
}

/** The card that is playing just now: starting one stops any other, as one radio plays at a time. */
const NOW_PLAYING = 'proovd:disc-playing';

/** Stops every disc on the page: the Founder's matches do when an answer moves the page on (2026-12-08). */
export const stopDiscs = () => window.dispatchEvent(new CustomEvent(NOW_PLAYING, { detail: null }));

export function DiscCard({ episode, label, href, onPlaying }: {
  episode: DiscEpisode;
  /** What its play button names: the episode. */
  label: string;
  /** A real episode whose sound was not found opens where it was posted. */
  href?: string | null;
  /** Told when it starts and stops, for a page that waits while it plays (the matches' own slideshow). */
  onPlaying?: (playing: boolean) => void;
}) {
  const ground = useDiscGround(episode);
  const root = useRef<HTMLDivElement>(null);
  const disc = useRef<HTMLSpanElement>(null);
  const spin = useRef<HTMLSpanElement>(null);
  const ticks = useRef<HTMLSpanElement>(null);
  const wave = useRef<HTMLSpanElement>(null);
  const audio = useRef<HTMLAudioElement>(null);
  const self = useId();
  const sound = episode.audio ?? null;
  const [playing, setPlaying] = useState(false);
  const [second, setSecond] = useState(0);
  const [heardLength, setHeardLength] = useState<number | null>(null);
  const elapsed = useRef(0);
  const length = episode.seconds ?? heardLength;
  useDiscSpin(root, spin, ticks, playing);
  const told = useRef(onPlaying);
  told.current = onPlaying;
  useEffect(() => { told.current?.(playing); }, [playing]);

  // A real episode's sound plays and stops with the card; starting it stops any other card's.
  useEffect(() => {
    const player = audio.current;
    if (!player) return;
    if (!playing) { player.pause(); return; }
    window.dispatchEvent(new CustomEvent(NOW_PLAYING, { detail: self }));
    // Not every browser answers with a promise; one that refuses to play leaves the card stopped.
    try {
      const started = player.play() as Promise<void> | undefined;
      started?.catch(() => setPlaying(false));
    } catch {
      setPlaying(false);
    }
  }, [playing, self]);
  useEffect(() => {
    const other = (event: Event) => { if ((event as CustomEvent<string>).detail !== self) setPlaying(false); };
    window.addEventListener(NOW_PLAYING, other);
    return () => window.removeEventListener(NOW_PLAYING, other);
  }, [self]);

  // The sample's clock: its play is shown, not heard. A real episode's time is its sound's own.
  useEffect(() => {
    if (!playing || sound || !length) return undefined;
    let last = performance.now();
    const timer = window.setInterval(() => {
      const now = performance.now();
      elapsed.current = Math.min(length, elapsed.current + (now - last) / 1000);
      last = now;
      setSecond(Math.floor(elapsed.current));
      if (elapsed.current >= length) setPlaying(false);
    }, 250);
    return () => window.clearInterval(timer);
  }, [playing, sound, length]);

  // Playing, the disc comes further out of the edge and the waveform talks; paused, both settle back.
  useEffect(() => {
    const gsap = liveGsap();
    const bars = Array.from(wave.current?.children ?? []) as HTMLElement[];
    if (!gsap) return undefined;
    if (disc.current) gsap.to(disc.current, { '--slide': playing ? OUT : 0, duration: 1.1, ease: playing ? 'back.out(1.5)' : 'power3.inOut', delay: playing ? 0 : 0.2, overwrite: 'auto' });
    let live = true;
    const starts: number[] = [];
    bars.forEach((bar, index) => {
      gsap.killTweensOf(bar);
      if (!playing) {
        gsap.to(bar, { scaleY: WAVE[index]!, duration: 0.8, ease: 'back.out(2.4)', delay: index * 0.04 });
        return;
      }
      const step = () => {
        if (!live) return;
        gsap.to(bar, { scaleY: 0.16 + Math.random() * 0.84, duration: 0.12 + Math.random() * 0.22, ease: 'sine.inOut', onComplete: step });
      };
      starts.push(window.setTimeout(step, index * 50));
    });
    return () => {
      live = false;
      starts.forEach(start => window.clearTimeout(start));
    };
  }, [playing]);

  const toggle = () => {
    if (!playing && length && elapsed.current >= length - 0.5) {
      elapsed.current = 0;
      setSecond(0);
      if (audio.current) audio.current.currentTime = 0;
    }
    setPlaying(now => !now);
  };
  const press = () => { liveGsap()?.to(root.current, { scale: 0.985, duration: 0.18, ease: 'power2.out', overwrite: 'auto' }); };
  const release = () => { liveGsap()?.to(root.current, { scale: 1, duration: 0.8, ease: 'back.out(2.6)', overwrite: 'auto' }); };
  const peek = (out: boolean) => {
    if (playing || !disc.current) return;
    liveGsap()?.to(disc.current, { '--slide': out ? PEEK : 0, duration: out ? 0.9 : 0.8, ease: out ? 'back.out(2)' : 'power3.out', overwrite: 'auto' });
  };
  const seek = (event: ChangeEvent<HTMLInputElement>) => {
    elapsed.current = Number(event.target.value) || 0;
    setSecond(elapsed.current);
    if (audio.current) audio.current.currentTime = elapsed.current;
  };

  return <div ref={root} className={`home-disc ${ground.tone}${playing ? ' is-playing' : ''}`} style={groundStyle(ground)}>
    {sound
      ? <audio
          ref={audio}
          src={sound}
          preload="none"
          onLoadedMetadata={event => { const seconds = event.currentTarget.duration; if (Number.isFinite(seconds) && seconds > 0) setHeardLength(Math.round(seconds)); }}
          onTimeUpdate={event => { elapsed.current = event.currentTarget.currentTime; setSecond(Math.floor(elapsed.current)); }}
          onEnded={() => setPlaying(false)}
        />
      : null}
    {href && !sound
      ? <a className="home-disc__hit" href={href} target="_blank" rel="noopener noreferrer" aria-label={`Open ${label} where it was posted, in a new tab`} />
      : <button
          type="button"
          className="home-disc__hit"
          aria-label={`${playing ? 'Pause' : 'Play'} ${label}`}
          aria-pressed={playing}
          onClick={toggle}
          onPointerDown={press}
          onPointerUp={release}
          onPointerCancel={release}
          onPointerEnter={event => { if (event.pointerType === 'mouse') peek(true); }}
          onPointerLeave={() => { release(); peek(false); }}
        />}
    <Disc art={episode.art} disc={disc} spin={spin} ticks={ticks} />
    <span className="home-disc__info">
      <Wave wave={wave} />
      <span className="home-disc__by">{episode.by}</span>
      <span className="home-disc__title">{episode.title}</span>
      {length ? <>
        <input
          className="home-disc__seek"
          type="range"
          min={0}
          max={length}
          step={1}
          value={second}
          onChange={seek}
          aria-label="Where you are in the episode"
          aria-valuetext={`${clock(second)} of ${clock(length)}`}
          style={{ '--pct': `${(second / length) * 100}%` } as CSSProperties}
        />
        <span className="home-disc__time"><span className="home-disc__now">{clock(second)}</span><span className="home-disc__total"> / {clock(length)}</span></span>
      </> : null}
    </span>
  </div>;
}

/** The wide card in Active posts: the disc out of its right edge, the episode's words at its left. It only turns. */
export function DiscTile({ episode }: { episode: DiscEpisode }) {
  const ground = useDiscGround(episode);
  const root = useRef<HTMLSpanElement>(null);
  const spin = useRef<HTMLSpanElement>(null);
  const ticks = useRef<HTMLSpanElement>(null);
  useDiscSpin(root, spin, ticks, false);
  return <span ref={root} className={`home-disc home-disc--tile ${ground.tone}`} style={groundStyle(ground)}>
    <Disc art={episode.art} spin={spin} ticks={ticks} />
    <span className="home-disc__info">
      <Wave />
      <span className="home-disc__by">{episode.by}</span>
      <span className="home-disc__title">{episode.title}</span>
      {episode.seconds ? <>
        <span className="home-disc__dash" aria-hidden="true" />
        <span className="home-disc__time"><span className="home-disc__now">00:00</span><span className="home-disc__total"> / {clock(episode.seconds)}</span></span>
      </> : null}
    </span>
  </span>;
}
