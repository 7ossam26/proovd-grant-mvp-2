import { useState, type CSSProperties } from 'react';
import { DEFAULT_THUMBNAIL_CROP, type ShowcaseVideo, type ThumbnailCrop } from '@proovd/shared';
import { isBandedStill, thumbnailSources } from '../lib/postStill.js';
import './showcase-thumbnail.css';

export function cropStyle(crop: ThumbnailCrop = DEFAULT_THUMBNAIL_CROP, extraScale = 1): CSSProperties {
  const fit = crop.fit === 'contain';
  const position = fit ? '50% 50%' : `${crop.x}% ${crop.y}%`;
  return { objectFit: crop.fit, objectPosition: position, transformOrigin: position,
    transform: `scale(${fit ? 1 : extraScale * crop.zoom / 100})`, ...(fit ? backdropStyle(crop) : {}) };
}

/**
 * What fills the frame around a picture shown whole (2026-12-04, the owner: "for show it whole I wanna decide the
 * background color or make me be able to choose a gradient soft smooth blurred version of the pic"): painted behind
 * the picture on its own frame, so every card that draws a framed picture draws it. A colour, or the soft blurred copy
 * Proovd made of the picture, stretched to fill; nothing, and the frame's own colour shows.
 */
export function backdropStyle(crop: Pick<ThumbnailCrop, 'backdrop' | 'blur'>): CSSProperties {
  if (crop.backdrop === 'blur' && crop.blur && /^data:image\/webp;base64,[A-Za-z0-9+/=]+$/.test(crop.blur)) {
    return { backgroundImage: `url("${crop.blur}")`, backgroundSize: 'cover', backgroundPosition: '50% 50%', backgroundRepeat: 'no-repeat' };
  }
  return crop.backdrop && /^#[0-9a-f]{6}$/i.test(crop.backdrop) ? { backgroundColor: crop.backdrop } : {};
}

export function GalleryPicture({ src, crop, alt }: { src: string; crop?: ThumbnailCrop | null; alt: string }) {
  return <span className="gallery-picture"><img src={src} alt={alt} draggable={false} style={cropStyle(crop ?? undefined)} /></span>;
}

/** The crop editor and the founder card must frame the same image, including YouTube's fallbacks. */
export function ShowcaseThumbnail({ video }: { video: ShowcaseVideo }) {
  const [at, setAt] = useState(0);
  const sources = thumbnailSources(video);
  if (!sources.length) return null;
  const last = sources.length - 1;
  const src = sources[Math.min(at, last)]!;
  const next = () => setAt(now => Math.min(now + 1, last));
  return <img className="showcase-thumbnail" src={src} alt="" draggable={false}
    style={cropStyle(video.crop, isBandedStill(src) ? 1.34 : 1)}
    onError={next}
    onLoad={event => { if (at < last && event.currentTarget.naturalWidth <= 120) next(); }}
  />;
}
