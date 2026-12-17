/**
 * Framing a post's picture as a dashboard draws it (2026-12-01, the owner: "add the pic cropping editor to the
 * affiliate and admin side of all pics uploaded"). The picture stands in the frame Live Posts draws it in, to be
 * dragged about; Zoom and two sliders do the same from a keyboard; it can be shown whole instead; Reset puts it back.
 * The framing is the showcase's own (`ThumbnailCrop`, drawn by `cropStyle`, as Admin's crop editor for an affiliate's
 * pictures frames them), so what is framed here is what the Founder's dashboard draws.
 *
 * Drawn as the dashboard draws its own controls (2026-12-02, the owner: "make the sliders better looking and proovd
 * looking ... light grey ... a bit wider ... make the text bigger, just make this entire section feel like proovd"):
 * the picture beside its controls where there is room, a pill to choose how it fills its frame, and sliders on a pale
 * track that fills in mint, under their names.
 */
import { useEffect, useRef, useState, type CSSProperties, type PointerEvent } from 'react';
import { DEFAULT_THUMBNAIL_CROP, MAX_THUMBNAIL_ZOOM, type ThumbnailCrop } from '@proovd/shared';
import { cropStyle } from './ShowcaseThumbnail.js';
import './picture-crop.css';

/**
 * The frames a post's picture is drawn in, as width over height (2026-12-02, the owner: "its not in the correct
 * aspect ratio for the dashboard"). Live Posts: its whole card (a club's picture, a video's still), or the band across
 * the foot of a written card. Active posts: a written card's tall strip at its right, a club's or a wide video's whole
 * wide card, or a video's tall card.
 */
export const PICTURE_FRAMES = {
  square: 1, card: 376 / 556.5, strip: 376 / 259.5, side: 121.55 / 176.8, wide: 325 / 176.8, tall: 379.83 / 681.19,
  // A community's message (2026-12-04): Live Posts' picture panel, or the room under its words where it has some; and
  // Active posts' room under its coloured band.
  panel: 356 / 412.5, under: 356 / 285, band: 325 / 116.8,
} as const;
export type PictureFrame = keyof typeof PICTURE_FRAMES;
/** The two places a dashboard draws a post's picture. */
export type PictureLayout = 'live' | 'tile';
export type LayoutCrops = { live: ThumbnailCrop | null; tile: ThumbnailCrop | null };
export const NO_CROPS: LayoutCrops = { live: null, tile: null };

const WRITTEN = ['newsletter', 'course', 'newsletter_blog_operator', 'course_instructor'];
const CLUBS = ['student', 'student_affiliate'];
const COMMUNITIES = ['community', 'community_owner'];

/**
 * The frames a post's picture is drawn in, in Live Posts and in Active posts, by the channel it went out on, or what
 * its affiliate is where it did not say: the cards FounderHomeCards draws each kind of post with.
 */
export function pictureFramesOf(channel: string | null | undefined, kind?: string | null, url?: string | null, words = false): Record<PictureLayout, PictureFrame> {
  const said = !channel || channel === 'other' ? kind ?? '' : channel;
  // A community's message: its picture under its words where it has some (`words`), or filling its panel.
  if (COMMUNITIES.includes(said)) return { live: words ? 'under' : 'panel', tile: 'band' };
  if (WRITTEN.includes(said)) return { live: 'strip', tile: 'side' };
  if (CLUBS.includes(said)) return { live: 'card', tile: 'wide' };
  const youtube = /(^|\.)(youtube\.com|youtu\.be)$/.test((() => { try { return new URL(url ?? '').hostname; } catch { return ''; } })());
  if ((said === 'youtube' || youtube) && !/\/shorts\//.test(url ?? '')) return { live: 'card', tile: 'wide' };
  return { live: 'card', tile: 'tall' };
}

/** Live Posts' frame alone, where one is enough. */
export const pictureFrameOf = (channel: string | null | undefined, kind?: string | null): PictureFrame => pictureFramesOf(channel, kind).live;

const LAYOUT_NAMES: Record<PictureLayout, string> = { live: 'Live Posts', tile: 'Active posts' };

/**
 * A picture framed for both places a dashboard draws it (2026-12-02, the owner: "add a crop editor ... for both
 * layouts"): which one is being framed, as a pill of two, then that place's own frame and controls. Each keeps its own
 * framing.
 */
export function LayoutCrop({ src, frames, crops, places = ['live', 'tile'], label = 'Frame the picture', disabled = false, onChange, onSettle, onBroken }: {
  src: string;
  frames: Record<PictureLayout, PictureFrame>;
  crops: LayoutCrops;
  /**
   * Which of the two places are offered: both for Admin; Active posts alone for the affiliate (2026-12-02, the owner:
   * "make the affiliate see only active posts"). With one, there is nothing to switch between.
   */
  places?: readonly PictureLayout[];
  label?: string;
  disabled?: boolean;
  onChange: (layout: PictureLayout, crop: ThumbnailCrop | null) => void;
  onSettle?: (layout: PictureLayout, crop: ThumbnailCrop | null) => void;
  onBroken?: () => void;
}) {
  const [chosen, setLayout] = useState<PictureLayout>(places[0] ?? 'live');
  const layout = places.includes(chosen) ? chosen : places[0] ?? 'live';
  return <div className="layout-crop">
    {places.length > 1 ? <div className="layout-crop__places" role="group" aria-label="Where it shows">
      {places.map(place => <button key={place} type="button" aria-pressed={layout === place} onClick={() => setLayout(place)}>{LAYOUT_NAMES[place]}</button>)}
    </div> : null}
    <PictureCrop
      key={layout}
      src={src}
      crop={crops[layout]}
      frame={frames[layout]}
      label={`${label} for ${LAYOUT_NAMES[layout]}`}
      disabled={disabled}
      onChange={crop => onChange(layout, crop)}
      {...(onSettle ? { onSettle: (crop: ThumbnailCrop | null) => onSettle(layout, crop) } : {})}
      {...(onBroken ? { onBroken } : {})}
    />
  </div>;
}

/** The colour first offered around a picture shown whole: white, until another is chosen. */
const FIRST_COLOUR = '#ffffff';

/** A picture shown whole, with what is around it: a colour, the blurred copy, or the frame's own colour (null). */
const aroundWith = (crop: ThumbnailCrop, backdrop: string | null): ThumbnailCrop => ({
  fit: 'contain', x: crop.x, y: crop.y, zoom: crop.zoom, ...(backdrop ? { backdrop } : {}),
});

const SLIDERS = [
  { key: 'zoom', name: 'Zoom', min: 100, max: MAX_THUMBNAIL_ZOOM, said: (value: number) => `${(value / 100).toFixed(value % 100 === 0 ? 0 : 1)}×` },
  { key: 'x', name: 'Move left or right', min: 0, max: 100, said: (value: number) => (value < 45 ? 'Left' : value > 55 ? 'Right' : 'Middle') },
  { key: 'y', name: 'Move up or down', min: 0, max: 100, said: (value: number) => (value < 45 ? 'Top' : value > 55 ? 'Bottom' : 'Middle') },
] as const;

export function PictureCrop({ src, crop, frame, label = 'Frame the picture', disabled = false, onChange, onSettle, onBroken }: {
  src: string;
  crop: ThumbnailCrop | null | undefined;
  frame: PictureFrame;
  label?: string;
  disabled?: boolean;
  /** Every change, as it happens: the frame follows it. */
  onChange: (crop: ThumbnailCrop | null) => void;
  /** Once a change is let go (a drag ended, a slider released, a choice made): what a screen that saves it sends. */
  onSettle?: (crop: ThumbnailCrop | null) => void;
  /** The picture did not load. */
  onBroken?: () => void;
}) {
  const now = crop ?? DEFAULT_THUMBNAIL_CROP;
  const fill = now.fit === 'cover';
  const drag = useRef<{ x: number; y: number; startX: number; startY: number; overflowX: number; overflowY: number } | null>(null);
  // What was last asked for, so letting go sends it even before the screen has drawn it.
  const latest = useRef<ThumbnailCrop | null>(crop ?? null);
  latest.current = crop ?? null;
  const change = (next: ThumbnailCrop | null) => {
    latest.current = next;
    onChange(next);
  };
  const settle = () => onSettle?.(latest.current);
  // The picture's own shape, once it has loaded: where it already fits the frame one way, moving it that way needs a
  // zoom (2026-12-04, the owner: "up and down doesn't move").
  const [shape, setShape] = useState<number | null>(null);
  const room = (key: 'x' | 'y'): boolean => {
    if (shape === null || now.zoom > 100) return true;
    const frameShape = PICTURE_FRAMES[frame];
    return key === 'x' ? shape > frameShape * 1.002 : shape < frameShape / 1.002;
  };
  // The colour around a picture shown whole follows the picker as it moves, and is kept once the picker is closed.
  const colourInput = useRef<HTMLInputElement>(null);
  const settleRef = useRef(settle);
  settleRef.current = settle;
  const blurred = !fill && now.backdrop === 'blur';
  const coloured = !fill && !!now.backdrop && now.backdrop !== 'blur';
  const lastColour = useRef(coloured ? now.backdrop! : FIRST_COLOUR);
  if (coloured) lastColour.current = now.backdrop!;
  useEffect(() => {
    const input = colourInput.current;
    if (!input) return;
    const kept = () => settleRef.current();
    input.addEventListener('change', kept);
    return () => input.removeEventListener('change', kept);
  }, [coloured]);

  function start(event: PointerEvent<HTMLDivElement>) {
    const box = event.currentTarget;
    const image = box.querySelector('img');
    if (disabled || !fill || !event.isPrimary || event.button !== 0 || !image?.naturalWidth) return;
    const { width, height } = box.getBoundingClientRect();
    const drawn = image.getBoundingClientRect();
    // How much bigger than the frame the picture is drawn, across and down: what a drag has to move through.
    const scale = Math.max(drawn.width / image.naturalWidth, drawn.height / image.naturalHeight);
    drag.current = { x: now.x, y: now.y, startX: event.clientX, startY: event.clientY, overflowX: image.naturalWidth * scale - width, overflowY: image.naturalHeight * scale - height };
    box.setPointerCapture(event.pointerId);
  }
  function move(event: PointerEvent<HTMLDivElement>) {
    const from = drag.current;
    if (!from || disabled || !event.currentTarget.hasPointerCapture(event.pointerId)) return;
    const pan = (position: number, distance: number, overflow: number) =>
      (overflow < 1 ? position : Math.round(Math.max(0, Math.min(100, position - (distance * 100) / overflow))));
    change({ ...now, x: pan(from.x, event.clientX - from.startX, from.overflowX), y: pan(from.y, event.clientY - from.startY, from.overflowY) });
  }
  function end() {
    if (!drag.current) return;
    drag.current = null;
    settle();
  }

  return <div className={`picture-crop picture-crop--${frame}`} role="group" aria-label={label}>
    <div className="picture-crop__body">
      <div
        className={`picture-crop__frame picture-crop__frame--${frame}`}
        data-draggable={(fill && !disabled) || undefined}
        onPointerDown={start}
        onPointerMove={move}
        onPointerUp={end}
        onLostPointerCapture={end}
      >
        {/* The blurred copy while Proovd is making the one it keeps: the picture itself, blurred here. */}
        {blurred && !now.blur ? <img className="picture-crop__backdrop" src={src} alt="" aria-hidden="true" draggable={false} /> : null}
        <img className="picture-crop__picture" src={src} alt="" draggable={false} style={cropStyle(now)} onError={onBroken}
          onLoad={event => { const { naturalWidth, naturalHeight } = event.currentTarget; if (naturalWidth && naturalHeight) setShape(naturalWidth / naturalHeight); }} />
      </div>
      <div className="picture-crop__controls">
        <div className="picture-crop__fit">
          <div className="picture-crop__modes" role="group" aria-label="How it fills the frame">
            <button type="button" aria-pressed={fill} disabled={disabled} onClick={() => { change({ ...now, fit: 'cover' }); settle(); }}>Fill the frame</button>
            <button type="button" aria-pressed={!fill} disabled={disabled} onClick={() => { change({ ...now, fit: 'contain' }); settle(); }}>Show it whole</button>
          </div>
          <button type="button" className="picture-crop__reset" disabled={disabled || !crop} onClick={() => { change(null); settle(); }}>Reset</button>
        </div>
        {fill ? <>
          <p className="picture-crop__hint">Drag the picture to move it, or use the sliders.</p>
          {SLIDERS.map(({ key, name, min, max, said }) => {
            const value = now[key];
            // Fitting the frame that way already, it rests until the picture is zoomed in, and says so.
            const still = key !== 'zoom' && !room(key);
            return <label key={key} className="picture-crop__slider" data-still={still || undefined}>
              <span className="picture-crop__slider-head"><span>{name}</span><span className="picture-crop__value" aria-hidden="true">{still ? 'Zoom in to move it' : said(value)}</span></span>
              <input
                className="picture-crop__range"
                type="range"
                min={min}
                max={max}
                step={1}
                value={value}
                disabled={disabled || still}
                aria-valuetext={key === 'zoom' ? `${value}%` : still ? 'It fits the frame this way: zoom in to move it' : `${said(value)}, ${value}%`}
                style={{ '--fill': `${((value - min) / (max - min)) * 100}%` } as CSSProperties}
                onChange={event => change({ ...now, [key]: Number(event.target.value) })}
                onPointerUp={settle}
                onKeyUp={settle}
              />
            </label>;
          })}
        </> : <>
          {/* What is around it (2026-12-04): a soft blurred copy of the picture, or a colour of Admin's choosing. */}
          <div className="picture-crop__around">
            <span className="picture-crop__around-name">Around the picture</span>
            <div className="picture-crop__around-row">
              <div className="picture-crop__modes" role="group" aria-label="Around the picture">
                <button type="button" aria-pressed={blurred} disabled={disabled} onClick={() => { change(aroundWith(now, blurred ? null : 'blur')); settle(); }}>Blurred picture</button>
                <button type="button" aria-pressed={coloured} disabled={disabled} onClick={() => { change(aroundWith(now, coloured ? null : lastColour.current)); settle(); }}>Colour</button>
              </div>
              {coloured ? <label className="picture-crop__colour">
                <input
                  ref={colourInput}
                  type="color"
                  value={now.backdrop}
                  disabled={disabled}
                  aria-label="Colour around the picture"
                  onChange={event => change(aroundWith(now, event.target.value.toLowerCase()))}
                />
                <span aria-hidden="true">{now.backdrop!.toUpperCase()}</span>
              </label> : null}
            </div>
          </div>
          <p className="picture-crop__hint">{blurred
            ? 'A soft, blurred copy of the picture fills the frame around it.'
            : coloured ? 'The colour you choose fills the frame around the picture.' : 'The whole picture shows, with the frame\'s colour around it.'}</p>
        </>}
      </div>
    </div>
  </div>;
}
