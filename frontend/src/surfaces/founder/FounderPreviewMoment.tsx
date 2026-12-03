/**
 * The intro a Founder's preview opens on (2026-11-18, the user's design, two
 * frames of it): the demo "loading", and then (2026-11-19, five frames more)
 * a recap of what happened "while you were gone" (FounderPreviewRecap).
 *
 * On a dark field (#000a04; it was the invitation's sky until the recap took
 * that), a sticker of somebody cranking an hourglass loops in the middle of
 * the window, with "Loading Demo" and a count under it. A moment in, the
 * sticker and its count step aside to the left and a sentence rises in beside
 * them, a word at a time through its own line: that this is how their company
 * could look in two weeks, and that it is there to make them comfortable. The
 * count runs on to 100%, and the sticker and the sentence rise away. Then
 * DEMO (2026-11-30, the owner, then: "white and to stretch up and then up again
 * off the screen not horizontally and make it quicker and make it smoother and
 * make it bigger"): one big white word rises from below the window stretched
 * tall, settles in the middle, and stretches up again off the top. (A flashing
 * version was tried after it, and the owner went back to this one.)
 * Then the dark field itself goes up, off the sky that was under it, and the
 * recap plays there.
 *
 * The load is for show, and always takes the same seven seconds (the user: "a
 * fake load", first five seconds, then "make it 7 seconds"); nothing is measured. Enter, Space or
 * Escape moves the loading on at once, to the recap, and so does its Continue, which only a keyboard reaches. A click
 * does not (2026-12-01, the owner: "when you click on the loading screen it skips that shouldn't happen"). The recap has
 * its own way past, "Skip Recap", and Escape. With motion off the loader
 * stands as it ends up, sticker and sentence side by side, while the count
 * runs, and the recap's parts then stand in turn.
 *
 * All the motion is GSAP's, on one timeline from the first frame to the last.
 */

import { useLayoutEffect, useRef, type KeyboardEvent, type MutableRefObject } from 'react';
import { createPortal } from 'react-dom';
import { motionLive } from '../../components/anim.js';
import { Recap, SkipRecap, addRecap, stillRecap, type Gsap, type PreviewRecap } from './FounderPreviewRecap.js';
import './founder-preview.css';

/** The invitation's sky: clear through the middle, where everything goes, with its clouds at the corners. */
const SKY = '/assets/payment-welcome/sky.webp';
/**
 * The cranking sticker, looping. It is the landing page's crank-load.mp4, which sits on that page's near-black
 * field and has no transparency of its own (a sticker's dark ink cannot be told from a dark field by colour).
 * So this copy carries its own cut-out: the sticker's colour in its top half, and in its bottom half a grey
 * picture of where the sticker is solid. `Crank` draws the one through the other, a frame at a time, and the
 * field is gone in every browser, at a quarter of an animated picture's weight.
 */
const CRANK = '/assets/founder-home/crank-load.mp4';
/** One half of that clip: the size the sticker is drawn at. */
const CRANK_SIZE = { width: 640, height: 500 };
/** How long the load takes, whatever is or is not ready. */
const LOAD_S = 7;
/**
 * How far in the sticker steps aside, and how long that takes: it has landed, with the sentence arriving beside it,
 * by about 30% (the design's second frame), which also leaves the sentence the rest of the load to be read in.
 */
const ASIDE_AT_S = 0.9;
const ASIDE_S = 1.1;
/** The longest the count waits for the sticker's picture before starting without it. */
const PICTURE_WAIT_MS = 1200;
/** Phones and small tablets stack the two rather than set them side by side (founder-preview.css). */
const NARROW = 700;
/** DEMO's beat: in, held, and out, all on the one timeline. */
/** DEMO's one move, from below the window to above it, in seconds. */
const DEMO_S = 0.85;
/**
 * Fast in, slowest through the middle without ever stopping, fast out (2026-11-30, the owner: its pause "comes off
 * more glitchy remove it"). A cubic that is still at the middle, mixed with a straight line so it never quite is:
 * through the middle it moves at about a fifth of an even pace.
 */
const throughTheMiddle = (t: number) => {
  const from = 2 * t - 1;
  return 0.18 * t + 0.82 * (0.5 + 0.5 * Math.sign(from) * Math.abs(from) ** 3);
};
/** The design is drawn 2000 × 1239; the sticker and its count move 521 of that to the left. */
const DESIGN = { width: 2000, height: 1239, aside: 521 };

const liveGsap = () => (motionLive() ? (window as unknown as { gsap: Gsap }).gsap : null);

/**
 * The sticker, cut out of its clip (see CRANK) and looping for as long as it shows. With motion off it stands
 * on its first frame. `onReady` is told once there is a frame of it to see. `halt` is given the way to stop it:
 * cutting a frame out reads every pixel of it back, which the recap should not have to share its frames with
 * once the sticker is out of sight.
 */
function Crank({ onReady, halt }: { onReady: () => void; halt: MutableRefObject<() => void> }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const ready = useRef(onReady);
  ready.current = onReady;

  useLayoutEffect(() => {
    const view = canvas.current;
    const clip = video.current;
    // Where nothing is drawn at all (a test's page), there is nothing to cut out.
    if (!view || !clip || typeof ImageData === 'undefined') return;
    const { width, height } = CRANK_SIZE;
    const shown = view.getContext('2d');
    const sheet = document.createElement('canvas');
    sheet.width = width;
    sheet.height = height * 2;
    const read = sheet.getContext('2d', { willReadFrequently: true });
    if (!shown || !read) return;
    const out = shown.createImageData(width, height);
    const half = width * height * 4;
    let told = false;
    const paint = () => {
      // Nothing to draw until the clip has a frame.
      if (clip.readyState < 2) return;
      read.drawImage(clip, 0, 0, width, height * 2);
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
      if (!told) {
        told = true;
        ready.current();
      }
    };

    clip.muted = true;
    clip.addEventListener('loadeddata', paint);
    let alive = true;
    let frameHandle = 0;
    let tickHandle = 0;
    // A frame at a time as the clip shows them, where the browser says when that is; every screen frame otherwise.
    const byFrame = typeof clip.requestVideoFrameCallback === 'function';
    const loop = () => {
      if (!alive) return;
      paint();
      if (byFrame) frameHandle = clip.requestVideoFrameCallback(loop);
      else tickHandle = window.requestAnimationFrame(loop);
    };
    if (motionLive()) {
      // It may be refused (a phone saving power): the first frame still stands.
      void clip.play().catch(() => undefined);
      loop();
    } else paint();
    const stop = () => {
      if (!alive) return;
      alive = false;
      clip.removeEventListener('loadeddata', paint);
      if (byFrame) clip.cancelVideoFrameCallback(frameHandle);
      else window.cancelAnimationFrame(tickHandle);
      clip.pause();
    };
    halt.current = stop;
    return () => {
      stop();
      halt.current = () => undefined;
    };
    // `halt` is a ref: the same one for as long as the sticker is mounted.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return <span className="fp-load__crank" data-crank>
    <canvas ref={canvas} width={CRANK_SIZE.width} height={CRANK_SIZE.height} aria-hidden="true" />
    {/* The clip itself is only read from: it is never what is looked at. */}
    <video ref={video} src={CRANK} muted loop playsInline preload="auto" aria-hidden="true" tabIndex={-1} />
  </span>;
}

export function PreviewMoment({ label, sentence, recap, onGone, fromNight = false }: {
  /** The window is already dark (a phone's word about laptops came first): the night is there, not faded in. */
  fromNight?: boolean;
  /** What the moment is, for a screen reader. */
  label: string;
  /** What is said beside the sticker once it has stepped aside. */
  sentence: string;
  /** What the recap shows once the loading is done. */
  recap: PreviewRecap;
  /** Once it has gone. */
  onGone: () => void;
}) {
  const root = useRef<HTMLElement>(null);
  // The loading's way on (to the recap), and the recap's (to the homepage).
  const advance = useRef<() => void>(() => undefined);
  const skip = useRef<() => void>(() => undefined);
  // What the sticker's first frame starts: the count, once the timeline is built.
  const crankReady = useRef<() => void>(() => undefined);
  // Stops the sticker's loop once it is out of sight (`Crank` fills it in).
  const haltCrank = useRef<() => void>(() => undefined);
  // The latest, so a moment that outlives a render still calls the right one, once.
  const gone = useRef(onGone);
  gone.current = onGone;

  useLayoutEffect(() => {
    const node = root.current;
    if (!node) return;
    node.focus({ preventScroll: true });
    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      gone.current();
    };
    const count = node.querySelector<HTMLElement>('[data-count]');
    const progress = node.querySelector<HTMLElement>('[data-progress]');
    const show = (value: number) => {
      const whole = Math.round(value);
      if (count) count.textContent = `${whole}%`;
      progress?.setAttribute('aria-valuenow', String(whole));
    };

    // Which of the two it is showing; the stylesheet reads the same off the window (data-phase).
    let phase: 'load' | 'recap' | 'gone' = 'load';
    const enterRecap = () => {
      if (phase !== 'load') return;
      phase = 'recap';
      node.dataset.phase = 'recap';
    };

    const g = liveGsap();
    if (!g) {
      // Nothing moves: it stands as it ends up (founder-preview.css, .is-still) while the count runs, then the
      // recap's parts stand in turn, and it goes.
      node.classList.add('is-still');
      const began = Date.now();
      const tick = window.setInterval(() => show(Math.min(100, ((Date.now() - began) / (LOAD_S * 1000)) * 100)), 100);
      let stopRecap = () => undefined as void;
      let timer = 0;
      const toRecap = () => {
        if (phase !== 'load') return;
        window.clearInterval(tick);
        window.clearTimeout(timer);
        enterRecap();
        haltCrank.current();
        stopRecap = stillRecap(node, finish);
      };
      timer = window.setTimeout(toRecap, LOAD_S * 1000);
      advance.current = toRecap;
      skip.current = () => {
        if (phase !== 'recap') return;
        phase = 'gone';
        stopRecap();
        finish();
      };
      return () => {
        window.clearInterval(tick);
        window.clearTimeout(timer);
        stopRecap();
      };
    }

    const all = (selector: string) => Array.from(node.querySelectorAll<HTMLElement>(selector));
    const sky = all('[data-sky]');
    const night = all('[data-night]');
    const load = all('[data-load]');
    const crank = all('[data-crank]');
    const row = all('[data-row]');
    const words = all('[data-word]');
    const say = all('[data-say]');
    const recapStage = all('[data-recap]');
    const demo = all('[data-demo]');
    const word = all('[data-demo-word]');
    const skipButton = all('[data-skip]');

    // The night comes up over the page. The sky waits under it, close, for the recap: out of sight until the
    // night is whole, or it would show through as the night arrives.
    if (fromNight) g.set(night, { autoAlpha: 1 });
    else g.fromTo(night, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.5, ease: 'power2.out' });
    g.set(sky, { autoAlpha: 0, scale: 1.1 });

    // Aside is to the left of the sentence on a wide window, and above it on a phone, where they stack.
    const unit = Math.min(window.innerWidth / DESIGN.width, window.innerHeight / DESIGN.height);
    const aside = window.innerWidth <= NARROW ? { y: -Math.round(window.innerHeight * 0.13) } : { x: -DESIGN.aside * unit };

    // Out of sight until their turn, from the first frame.
    g.set([...crank, ...row], { autoAlpha: 0 });
    g.set(words, { yPercent: 118 });
    g.set(demo, { autoAlpha: 0 });
    // DEMO starts below the window and leaves above it: a little over half the window's height from the middle.
    const below = Math.round(window.innerHeight * 0.75);
    // How far the sticker and its count rise as they go.
    const rise = Math.round(window.innerHeight * 0.14);

    const loaded = { value: 0 };
    const tl = g.timeline({ paused: true, onComplete: finish });
    // The sticker pops in where it loads, and its count under it; the count starts with them.
    tl.fromTo(crank, { autoAlpha: 0, scale: 0.9, y: 18 }, { autoAlpha: 1, scale: 1, y: 0, duration: 0.55, ease: 'power3.out' }, 0)
      .fromTo(row, { autoAlpha: 0, y: 14 }, { autoAlpha: 1, y: 0, duration: 0.45, ease: 'power2.out' }, 0.08)
      // At one steady pace from 0 to 100: a count that slows and hurries reads as a stall.
      .to(loaded, { value: 100, duration: LOAD_S, ease: 'none', onUpdate: () => show(loaded.value) }, 0)
      // They step aside in one long, soft move, and the sentence rises in beside them as they land.
      .to(load, { ...aside, duration: ASIDE_S, ease: 'power3.inOut' }, ASIDE_AT_S)
      .fromTo(words, { yPercent: 118 }, { yPercent: 0, duration: 0.95, ease: 'power3.out', stagger: 0.04 }, ASIDE_AT_S + ASIDE_S * 0.45)
      // Loaded: a beat at 100%, and the sentence and the sticker rise away, the words up out of their lines and
      // the sticker with its count up and out of sight.
      .addLabel('out', LOAD_S + 0.35)
      .to(words, { yPercent: -118, duration: 0.42, ease: 'power3.in', stagger: 0.01 }, 'out')
      .to(load, { y: `-=${rise}`, autoAlpha: 0, duration: 0.45, ease: 'power3.in' }, 'out')
      // The sky is made ready under the night while the count runs, once the night is whole: drawn for the first
      // time here, its picture would cost the rise and DEMO a frame (2026-11-30).
      .set(sky, { autoAlpha: 1 }, fromNight ? 0.2 : 0.6)
      // As the last word leaves: everything is going up, so DEMO rising after it reads as one move.
      .addLabel('demo', `out+=${0.42 + 0.01 * words.length - 0.05}`)
      // The sticker stops being cut out once it is out of sight, so DEMO, the lift and the recap after it have
      // every frame to themselves.
      .call(() => haltCrank.current(), null, 'demo')
      // DEMO, one word moving as one, in one move: up from below the window stretched tall, through the middle at
      // its slowest and its own size, and stretching tall again up off the top. No stop anywhere (throughTheMiddle).
      .set(demo, { autoAlpha: 1 }, 'demo')
      .fromTo(word, { y: below }, { y: -below, duration: DEMO_S, ease: throughTheMiddle, force3D: true }, 'demo')
      // The stretch lets go on the way in, so the word reads as it passes, and takes hold again on the way out.
      .fromTo(word, { scaleY: 3.6 }, { scaleY: 1, duration: DEMO_S / 2, ease: 'power3.out', force3D: true }, 'demo')
      .to(word, { scaleY: 4, duration: DEMO_S / 2, ease: 'power3.in', force3D: true }, `demo+=${DEMO_S / 2}`)
      .set(demo, { autoAlpha: 0 }, `demo+=${DEMO_S}`)
      // As DEMO goes, the night goes up after it, off the sky that has been waiting under it: the same way, so the
      // word riding up on it only speeds it on.
      .addLabel('sheet', `demo+=${DEMO_S * 0.78}`)
      .call(enterRecap, null, 'sheet')
      .to(night, { yPercent: -100, duration: 0.9, ease: 'power2.inOut' }, 'sheet')
      // The sky settles once and then rests: a picture this size that keeps drifting shimmers.
      .fromTo(sky, { scale: 1.1 }, { scale: 1, duration: 2.4, ease: 'power2.out' }, 'sheet')
      .set(night, { autoAlpha: 0 }, 'sheet+=0.9');
    // The recap plays on from there, and ends the timeline (FounderPreviewRecap).
    const recapParts = addRecap(g, tl, node, 'sheet');

    // The count starts once the sticker is there to be seen (`Crank` says), or after a short wait without it.
    let alive = true;
    let leaving = false;
    const begin = () => {
      if (alive && !leaving && phase === 'load') tl.play();
    };
    crankReady.current = begin;
    const waited = window.setTimeout(begin, PICTURE_WAIT_MS);

    // The loading moved on by hand: from wherever it has got to, what is on the night fades and lifts at once,
    // and the night goes up after it, as it would have.
    advance.current = () => {
      const out = tl.labels['out'];
      if (phase !== 'load' || leaving || (out !== undefined && tl.time() >= out)) return;
      leaving = true;
      tl.pause();
      g.to([...load, ...say], {
        autoAlpha: 0,
        y: '-=14',
        duration: 0.3,
        ease: 'power2.in',
        onComplete: () => {
          if (!alive) return;
          haltCrank.current();
          // DEMO still has its moment, then the night goes up.
          tl.play('demo');
        },
      });
    };
    // The recap skipped: whatever of it is showing fades at once, and the sky after it.
    skip.current = () => {
      if (phase !== 'recap') return;
      phase = 'gone';
      tl.pause();
      g.to([...recapStage, ...skipButton, ...night], { autoAlpha: 0, duration: 0.3, ease: 'power2.in' });
      g.to(sky, { autoAlpha: 0, scale: 1.06, duration: 0.45, delay: 0.12, ease: 'power2.inOut', onComplete: finish });
    };

    // "Skip Recap" leans towards where it goes while it is pointed at.
    const skipIcon = all('[data-skip-icon]');
    const lean = (by: number) => () => g.to(skipIcon, { x: by * (skipButton[0]?.offsetHeight ?? 0), duration: 0.2, ease: 'power2.out' });
    const leanIn = lean(0.12);
    const leanBack = lean(0);
    skipButton.forEach(button => {
      button.addEventListener('pointerenter', leanIn);
      button.addEventListener('pointerleave', leanBack);
    });

    return () => {
      alive = false;
      window.clearTimeout(waited);
      crankReady.current = () => undefined;
      skipButton.forEach(button => {
        button.removeEventListener('pointerenter', leanIn);
        button.removeEventListener('pointerleave', leanBack);
      });
      tl.kill();
      g.killTweensOf([...sky, ...night, ...load, ...say, ...demo, ...word, ...recapParts, ...skipIcon, loaded]);
    };
    // The intro is mounted for what it says and plays once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const onKeyDown = (event: KeyboardEvent) => {
    if (root.current?.dataset.phase === 'recap') {
      // From anywhere in the recap only Escape leaves it; Enter and Space are its own button's to answer.
      if (event.key !== 'Escape') return;
      event.preventDefault();
      skip.current();
      return;
    }
    if (event.key !== 'Enter' && event.key !== ' ' && event.key !== 'Escape') return;
    event.preventDefault();
    advance.current();
  };

  return createPortal(<section className="fp-moment" ref={root} aria-label={label} tabIndex={-1} data-phase="load" onKeyDown={onKeyDown}>
    <div className="fp-moment__sky" data-sky><img src={SKY} alt="" /></div>
    {/* The recap is on the sky from the start, under the night, so that the night lifting is what shows it. */}
    <Recap data={recap} />
    <div className="fp-moment__night" data-night>
      <div className="fp-load" data-load>
        <Crank onReady={() => crankReady.current()} halt={haltCrank} />
        {/* What it is doing, and how far along: the count is its own to say, so the number shown is not read twice. */}
        <p className="fp-load__row" data-row data-progress role="progressbar" aria-label="Loading demo" aria-valuemin={0} aria-valuemax={100} aria-valuenow={0}>
          <span>Loading Demo</span>
          <span className="fp-load__count" data-count aria-hidden="true">0%</span>
        </p>
      </div>
      <p className="fp-moment__say" data-say>
        {/* A space after each word, outside its mask, so the sentence still wraps and reads as one. */}
        {sentence.split(/\s+/).filter(Boolean).map((word, index) => <span key={index}><span className="fp-w"><span className="fp-w__in" data-word>{word}</span></span>{' '}</span>)}
      </p>
      {/* DEMO, between the loading and the recap: one word, moving as one. */}
      <p className="fp-demo" data-demo aria-hidden="true"><span data-demo-word>DEMO</span></p>
    </div>
    <button type="button" className="fp-moment__next" onClick={() => advance.current()}>Continue</button>
    <SkipRecap onSkip={() => skip.current()} />
  </section>, document.body);
}
