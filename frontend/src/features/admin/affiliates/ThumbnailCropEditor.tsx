import { useId, useRef, useState, type PointerEvent } from 'react';
import { DEFAULT_THUMBNAIL_CROP, MAX_THUMBNAIL_ZOOM, type ShowcaseVideo, type ThumbnailCrop } from '@proovd/shared';
import { cropStyle, ShowcaseThumbnail } from '../../../components/ShowcaseThumbnail.js';

interface Props {
  disabled: boolean;
  onChange: (crop: ThumbnailCrop | undefined) => void;
}

type Media = { video: ShowcaseVideo; picture?: never; pictureCrop?: never } |
  { video?: never; picture: string; pictureCrop?: ThumbnailCrop | null };

export function ThumbnailCropEditor({ video, picture, pictureCrop, disabled, onChange }: Props & Media) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const drag = useRef<{ x: number; y: number; startX: number; startY: number; overflowX: number; overflowY: number } | null>(null);
  const saved = video?.crop ?? pictureCrop;
  const crop = saved ?? DEFAULT_THUMBNAIL_CROP;
  const fill = crop.fit === 'cover';

  function start(event: PointerEvent<HTMLDivElement>) {
    const frame = event.currentTarget;
    const image = frame.querySelector('img');
    if (disabled || !fill || !event.isPrimary || event.button !== 0 || !image?.naturalWidth) return;
    const { width, height } = frame.getBoundingClientRect();
    const scaled = image.getBoundingClientRect();
    const scale = Math.max(scaled.width / image.naturalWidth, scaled.height / image.naturalHeight);
    drag.current = {
      x: crop.x, y: crop.y, startX: event.clientX, startY: event.clientY,
      overflowX: image.naturalWidth * scale - width, overflowY: image.naturalHeight * scale - height,
    };
    frame.setPointerCapture(event.pointerId);
  }

  function move(event: PointerEvent<HTMLDivElement>) {
    const from = drag.current;
    if (!from || disabled || !event.currentTarget.hasPointerCapture(event.pointerId)) return;
    const pan = (position: number, distance: number, overflow: number) =>
      overflow < 1 ? position : Math.round(Math.max(0, Math.min(100, position - distance * 100 / overflow)));
    onChange({ ...crop, x: pan(from.x, event.clientX - from.startX, from.overflowX), y: pan(from.y, event.clientY - from.startY, from.overflowY) });
  }

  return <div className="thumbnail-crop">
    <span className="inline-actions">
      <button type="button" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>{video ? 'Adjust thumbnail crop' : 'Edit crop'}</button>
    </span>
    {open && <div id={id} className="thumbnail-crop__panel">
      <div className="thumbnail-crop__frame" data-draggable={(fill && !disabled) || undefined}
        data-episode={video?.platform === 'spotify' || video?.platform === 'apple' || undefined}
        onPointerDown={start} onPointerMove={move} onLostPointerCapture={() => { drag.current = null; }}>
        {video ? <ShowcaseThumbnail key={video.thumbnail} video={video} /> :
          <img className="showcase-thumbnail" src={picture} alt="Crop preview" draggable={false} style={cropStyle(crop)} />}
      </div>
      <fieldset className="thumbnail-crop__controls" disabled={disabled} aria-label={video ? 'Thumbnail framing' : 'Picture framing'}>
        <label>Framing
          <select value={crop.fit} onChange={event => onChange({ ...crop, fit: event.target.value === 'contain' ? 'contain' : 'cover' })}>
            <option value="cover">Fill the frame</option>
            <option value="contain">{video ? 'Fit whole thumbnail' : 'Fit whole picture'}</option>
          </select>
        </label>
        {fill && <>
          <p>Drag the image to reposition it, or use the sliders.</p>
          {(['zoom', 'x', 'y'] as const).map(key => {
            const label = { zoom: 'Zoom', x: 'Horizontal position', y: 'Vertical position' }[key];
            return <label key={key}>
              <span>{label} <span aria-hidden="true">{crop[key]}%</span></span>
              <input type="range" aria-label={label} aria-valuetext={`${crop[key]}%`}
                min={key === 'zoom' ? 100 : 0} max={key === 'zoom' ? MAX_THUMBNAIL_ZOOM : 100} value={crop[key]}
                onChange={event => onChange({ ...crop, [key]: Number(event.target.value) })} />
            </label>;
          })}
        </>}
        <span className="inline-actions"><button type="button" disabled={!saved} onClick={() => onChange(undefined)}>Reset crop</button></span>
      </fieldset>
    </div>}
  </div>;
}
