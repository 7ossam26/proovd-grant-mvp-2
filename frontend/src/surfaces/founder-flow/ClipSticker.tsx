/** A sticker that moves, cut out of its clip the way the demo's loader cuts out its crank (FounderPreviewMoment). */
import { useEffect, useLayoutEffect, useRef, type CSSProperties } from 'react';
import { motionLive } from '../../components/anim.js';

/** The longest the clip waits for its sticker to come on screen before leaving the still standing. */
const SHOW_WAIT_MS = 6000;
/**
 * The problem's and the solution's stickers: clips cut off their black field and played once. The problem's
 * talks into a phone at 1.2x its speed; the solution's lights up at 3x. Each keeps the old problem picture's
 * margins round its sticker at rest, which are the founder flow's heading spacing; the solution's rays run out
 * into them. The founder flow heads its two answers with them, and the affiliate's pitch puts them in the
 * corner of the same two cards.
 */
export const ANSWER_STICKERS = {
  problem: {
    clip: '/assets/sticker-problem-talking.mp4',
    still: '/assets/sticker-problem-talking.webp',
    width: 284,
    height: 352,
  },
  solution: {
    clip: '/assets/sticker-solution-burst.mp4',
    still: '/assets/sticker-solution-burst.webp',
    width: 272,
    height: 352,
  },
} as const;

/** The clip is read from, never looked at; wherever it is used, whatever stylesheets that page has. */
const HIDDEN_CLIP: CSSProperties = { position: 'absolute', width: 2, height: 2, opacity: 0, pointerEvents: 'none' };

/**
 * The clip is packed like crank-load.mp4: the sticker's colour in its top half and, in its bottom half, a grey
 * picture of where the sticker is solid. The canvas shows the one through the other, a frame at a time, so the
 * field is gone in every browser. `still` is its first frame with its own transparency: it stands until the clip
 * plays, and it is all there is with motion off (or where a phone refuses to play).
 *
 * It plays once and rests on its last frame. It starts when the sticker is actually seen, not when it mounts:
 * the page's entrance pops the sticker in late (about a second in on a phone), and a single play that began
 * while it was hidden would be half over before anyone saw it.
 */
export function ClipSticker({ clip, still, width, height, className, replay = 0 }: {
  clip: string;
  still: string;
  /** One half of the clip: the size the sticker is drawn at. */
  width: number;
  height: number;
  className: string;
  /** Each time this grows, the clip plays once more from its start (the head's bell, as something new arrives). */
  replay?: number;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const moving = motionLive();
  const playAgain = useRef<(() => void) | null>(null);
  const played = useRef(replay);

  useEffect(() => {
    if (replay <= played.current) return;
    played.current = replay;
    playAgain.current?.();
  }, [replay]);

  useLayoutEffect(() => {
    const view = canvas.current;
    // Where nothing is drawn at all (a test's page), there is nothing to cut out.
    if (!view || typeof ImageData === 'undefined') return;
    const shown = view.getContext('2d');
    if (!shown) return;
    let alive = true;
    let fromClip = false;

    const picture = new Image();
    picture.onload = () => {
      if (!alive || fromClip) return;
      shown.clearRect(0, 0, width, height);
      shown.drawImage(picture, 0, 0, width, height);
    };
    picture.src = still;

    const source = video.current;
    if (!source) return () => { alive = false; };
    const sheet = document.createElement('canvas');
    sheet.width = width;
    sheet.height = height * 2;
    const read = sheet.getContext('2d', { willReadFrequently: true });
    if (!read) return () => { alive = false; };
    const out = shown.createImageData(width, height);
    const half = width * height * 4;
    const paint = () => {
      if (source.readyState < 2) return;
      read.drawImage(source, 0, 0, width, height * 2);
      const frame = read.getImageData(0, 0, width, height * 2).data;
      const pixels = out.data;
      for (let at = 0; at < half; at += 4) {
        pixels[at] = frame[at]!;
        pixels[at + 1] = frame[at + 1]!;
        pixels[at + 2] = frame[at + 2]!;
        // The grey half says how solid: a video's black and white are a little short of 0 and 255.
        const solid = frame[half + at]!;
        pixels[at + 3] = solid < 12 ? 0 : solid > 243 ? 255 : solid;
      }
      shown.putImageData(out, 0, 0);
      fromClip = true;
    };

    // Seen: laid out (the heading renders the sticker twice and CSS shows one), not hidden, and most of the way
    // through the entrance's pop (which scales it up from nothing and fades it in).
    const seen = () => {
      if (view.getClientRects().length === 0) return false;
      const style = getComputedStyle(view);
      if (style.visibility === 'hidden' || Number(style.opacity) < 0.5) return false;
      return view.getBoundingClientRect().width >= view.offsetWidth * 0.6;
    };

    source.muted = true;
    let frameHandle = 0;
    let tickHandle = 0;
    // Between a play's start and its end: what keeps the frames coming.
    let running = false;
    // A frame at a time as the clip shows them, where the browser says when that is; every screen frame otherwise.
    const byFrame = typeof source.requestVideoFrameCallback === 'function';
    const loop = () => {
      if (!alive || !running) return;
      paint();
      if (byFrame) frameHandle = source.requestVideoFrameCallback(loop);
      else tickHandle = window.requestAnimationFrame(loop);
    };
    // The last frame is the one it rests on.
    const onEnded = () => {
      running = false;
      if (alive) paint();
    };
    source.addEventListener('ended', onEnded);

    /** Once from the start, as soon as the sticker is seen. */
    const play = () => {
      if (byFrame) source.cancelVideoFrameCallback(frameHandle);
      window.cancelAnimationFrame(tickHandle);
      const giveUpAt = performance.now() + SHOW_WAIT_MS;
      const wait = () => {
        if (!alive) return;
        if (!seen()) {
          // Never shown (the copy for the other layout): the still stands.
          if (performance.now() < giveUpAt) tickHandle = window.requestAnimationFrame(wait);
          return;
        }
        if (source.currentTime > 0) source.currentTime = 0;
        running = true;
        // It may be refused (a phone saving power): the still stands.
        void source.play().catch(() => undefined);
        loop();
      };
      tickHandle = window.requestAnimationFrame(wait);
    };
    play();
    playAgain.current = play;

    return () => {
      alive = false;
      running = false;
      playAgain.current = null;
      source.removeEventListener('ended', onEnded);
      if (byFrame) source.cancelVideoFrameCallback(frameHandle);
      window.cancelAnimationFrame(tickHandle);
      source.pause();
    };
  }, [still, width, height, moving]);

  return <>
    <canvas ref={canvas} className={className} width={width} height={height} aria-hidden="true" />
    {/* The clip itself is only read from: it is never what is looked at. */}
    {moving && <video ref={video} className="ff-prob__clip" src={clip} muted playsInline preload="auto"
      aria-hidden="true" tabIndex={-1} style={HIDDEN_CLIP} />}
  </>;
}
