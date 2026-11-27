import { useLayoutEffect, useRef, useState } from 'react';
import { COMMUNITY_NAMES, readVideoAddress, type AffiliateShowcase, type ShowcaseVideo } from '@proovd/shared';
import { applySlideOrder, showcaseSlides, slideKey, type ShowcaseSlide } from '../../../lib/showcaseOrder.js';
import { GalleryPicture } from '../../../components/ShowcaseThumbnail.js';

const sources = { youtube: 'YouTube', tiktok: 'TikTok', instagram: 'Instagram', apple: 'Apple Podcasts', spotify: 'Spotify', other: 'Video' };

function videoTitle(video: ShowcaseVideo) {
  if (video.title) return video.title;
  const address = readVideoAddress(video.url);
  if (address?.id) {
    const kind = video.platform === 'instagram' && /\/reels?\//.test(video.url) ? 'Reel' :
      video.platform === 'apple' || video.platform === 'spotify' ? 'Episode' : 'Video';
    return `${kind} · ${address.id}`;
  }
  return video.url.replace(/^https?:\/\/(www\.)?/, '');
}

function describe(item: ShowcaseSlide) {
  switch (item.kind) {
    case 'video': return { source: sources[item.video.platform], title: videoTitle(item.video), image: item.video.thumbnail };
    case 'post': return { source: item.post.site || 'Article', title: item.post.title, image: item.post.cover };
    case 'message': {
      const attachment = item.message.media?.[0];
      return { source: COMMUNITY_NAMES[item.message.community], title: item.message.text || 'X post',
        image: (attachment?.type === 'photo' ? attachment.url : attachment?.poster) ?? item.message.photo };
    }
    case 'picture': return { source: 'Gallery', title: item.caption || `Picture ${item.number}`, image: item.src };
    case 'course': return { source: 'Course', title: item.title || 'Course cover', image: item.cover };
  }
}

export function PostOrder({ value, onChange, disabled }: { value: AffiliateShowcase; onChange: (next: AffiliateShowcase) => void; disabled: boolean }) {
  const slides = showcaseSlides(value);
  const [dragged, setDragged] = useState<string | null>(null);
  const [over, setOver] = useState<number | null>(null);
  const [notice, setNotice] = useState('');
  const [removed, setRemoved] = useState<{ item: ShowcaseSlide; at: number; remaining: string[] } | null>(null);
  const canUndo = removed && slides.length === removed.remaining.length && slides.every((item, at) => slideKey(item) === removed.remaining[at]);
  const list = useRef<HTMLOListElement>(null);
  const undo = useRef<HTMLButtonElement>(null);
  const focusAt = useRef<number | null>(null);
  useLayoutEffect(() => {
    if (focusAt.current === null) return;
    const row = list.current?.children[focusAt.current];
    (row?.querySelector<HTMLElement>('select:enabled, button:enabled') ?? undo.current)?.focus({ preventScroll: true });
    focusAt.current = null;
  }, [value]);

  function move(from: number, to: number) {
    if (disabled || from < 0 || from === to) return;
    const item = slides[from]!;
    const next = [...slides];
    next.splice(from, 1);
    next.splice(to, 0, item);
    focusAt.current = to;
    setRemoved(null);
    setNotice(`Moved ${describe(item).title} to position ${to + 1}.`);
    onChange(applySlideOrder(value, next));
  }

  function remove(at: number) {
    const item = slides[at]!;
    const next = slides.filter((_, index) => index !== at);
    setRemoved({ at, item, remaining: next.map(slideKey) });
    focusAt.current = Math.max(0, Math.min(at, next.length - 1));
    setNotice(`Removed ${describe(item).title}.`);
    onChange(applySlideOrder(value, next));
  }

  return <section className="showcase-part post-order" aria-labelledby="showcase-order-title">
    <div className="showcase-part__head">
      <h3 id="showcase-order-title" tabIndex={-1}>Post order <span>({slides.length})</span></h3>
      <p>{slides.length ? 'Founders see these from top to bottom. Drag a row or choose its position.' : 'Choose a post or add a picture to start the list.'}</p>
    </div>
    {slides.length > 0 && <ol ref={list} className="post-order__list" aria-label="Posts in founder viewing order">
      {slides.map((item, at) => {
        const key = slideKey(item);
        const { source, title, image } = describe(item);
        return <li key={key} data-drop={dragged !== null && over === at || undefined}
          onDragOver={event => { if (dragged && !disabled) { event.preventDefault(); setOver(at); } }}
          onDrop={event => {
            if (!dragged || disabled) return;
            event.preventDefault();
            move(slides.findIndex(slide => slideKey(slide) === dragged), at);
            setDragged(null); setOver(null);
          }}>
          <span className="post-order__handle" aria-hidden="true" title="Drag to reorder" draggable={!disabled && slides.length > 1}
            onDragStart={event => { event.dataTransfer.setData('text/plain', String(at + 1)); event.dataTransfer.effectAllowed = 'move'; setDragged(key); }}
            onDragEnd={() => { setDragged(null); setOver(null); }}>⠿</span>
          <select aria-label={`Position for ${title}`} value={at + 1} disabled={disabled || slides.length < 2}
            onChange={event => move(at, Number(event.target.value) - 1)}>
            {slides.map((_, index) => <option key={index} value={index + 1}>{index + 1}</option>)}
          </select>
          {item.kind === 'picture' ? <span className="post-order__thumb"><GalleryPicture src={item.src} crop={item.crop} alt="" /></span> :
            image ? <img className="post-order__thumb" alt="" src={image} loading="lazy" /> : <span className="post-order__thumb" aria-hidden="true" />}
          <div className="post-order__text"><small>{source}</small><strong title={title}>{title}</strong></div>
          <button type="button" disabled={disabled} aria-label={`Remove ${title} from post order`} onClick={() => remove(at)}>Remove</button>
        </li>;
      })}
    </ol>}
    <div className="post-order__feedback">
      <span role="status" className={canUndo ? undefined : 'sr-only'}>{notice}</span>
      {canUndo && <button type="button" ref={undo} disabled={disabled} onClick={() => {
        const next = [...slides];
        next.splice(removed.at, 0, removed.item);
        focusAt.current = removed.at;
        setRemoved(null); setNotice('Removal undone.');
        onChange(applySlideOrder(value, next));
      }}>Undo removal</button>}
    </div>
  </section>;
}
