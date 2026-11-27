import { useId, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { Dialog } from 'radix-ui';
import { motionLive } from '../../components/anim.js';
import './showcase-image-viewer.css';

interface Tween { kill(): void }
interface Motion {
  fromTo(target: Element, from: object, to: object): Tween;
  to(target: Element, to: object): Tween;
}
const motion = () => motionLive() ? (window as unknown as { gsap: Motion }).gsap : null;
const stops = [0.1, 0.25, 0.5, 0.75, 1, 1.5, 2, 3, 4];

export function ExpandImageIcon() {
  return <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path d="M4 9V4h5m6 0h5v5m0 6v5h-5M9 20H4v-5" />
  </svg>;
}

interface Props {
  src: string;
  title: string;
  showTitle: boolean;
  description: string;
  origin: HTMLImageElement | null;
  trigger: RefObject<HTMLButtonElement | null>;
  onClose: () => void;
}

export function ShowcaseImageViewer({ src, title, showTitle, description, origin, trigger, onClose }: Props) {
  const panel = useRef<HTMLDivElement>(null);
  const [area, setArea] = useState<HTMLDivElement | null>(null);
  const descriptionId = useId();
  const image = useRef<HTMLImageElement>(null);
  const footer = useRef<HTMLDivElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const exit = useRef<Tween | null>(null);
  const returnImage = useRef<Tween | null>(null);
  const entered = useRef(false);
  const pan = useRef<{ x: number; y: number; left: number; top: number } | null>(null);
  const [viewport, setViewport] = useState({ width: 0, height: 0 });
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [error, setError] = useState(false);
  const [zoom, setZoom] = useState<number | null>(null);
  const fit = size.width && viewport.width ? Math.min(1, viewport.width / size.width, viewport.height / size.height) : 1;
  const scale = zoom ?? fit;
  const levels = [...new Set([...stops, fit])].sort((a, b) => a - b);
  const smaller = levels.filter(level => level < scale - 0.001).pop();
  const larger = levels.find(level => level > scale + 0.001);
  const ready = size.width > 0 && viewport.width > 0;

  useLayoutEffect(() => {
    if (!area) return;
    const measure = () => setViewport({ width: area.clientWidth, height: area.clientHeight });
    measure();
    const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(measure) : null;
    observer?.observe(area);
    window.addEventListener('resize', measure);
    const gsap = motion();
    const curtain = panel.current && gsap?.fromTo(panel.current, { opacity: 0 }, { opacity: 1, duration: 0.24, ease: 'power2.out' });
    const bar = footer.current && gsap?.fromTo(footer.current, { y: 12, opacity: 0 }, { y: 0, opacity: 1, duration: 0.45, ease: 'power3.out' });
    return () => { observer?.disconnect(); window.removeEventListener('resize', measure); curtain?.kill(); bar?.kill(); exit.current?.kill(); returnImage.current?.kill(); };
  }, [area]);

  useLayoutEffect(() => {
    const img = image.current;
    if (!ready || !area || !img) return;
    const width = size.width * scale;
    const gsap = motion();
    const centerX = (area.scrollLeft + area.clientWidth / 2) / area.scrollWidth;
    const centerY = (area.scrollTop + area.clientHeight / 2) / area.scrollHeight;
    const center = () => {
      area.scrollLeft = area.scrollWidth * centerX - area.clientWidth / 2;
      area.scrollTop = area.scrollHeight * centerY - area.clientHeight / 2;
    };
    if (entered.current && gsap) {
      const tween = gsap.to(img, { width, duration: 0.24, ease: 'power3.out', onUpdate: center });
      return () => tween.kill();
    }
    img.style.width = `${width}px`;
    center();
    if (!entered.current && gsap && origin) {
      entered.current = true;
      const from = origin.getBoundingClientRect();
      const to = img.getBoundingClientRect();
      if (!to.width || !to.height) return;
      const tween = gsap.fromTo(img, {
        x: from.left + from.width / 2 - to.left - to.width / 2,
        y: from.top + from.height / 2 - to.top - to.height / 2,
        scale: Math.min(from.width / to.width, from.height / to.height), opacity: 0.45,
      }, { x: 0, y: 0, scale: 1, opacity: 1, duration: 0.46, ease: 'expo.out', clearProps: 'transform,opacity' });
      return () => { tween.kill(); img.style.removeProperty('transform'); img.style.removeProperty('opacity'); };
    }
    entered.current = true;
  }, [area, ready, scale, size.width, origin]);

  function close() {
    if (exit.current) return;
    const gsap = motion();
    if (gsap && panel.current) {
      if (image.current && origin && ready) {
        const from = image.current.getBoundingClientRect();
        const to = origin.getBoundingClientRect();
        if (from.width && from.height) returnImage.current = gsap.to(image.current, {
          x: to.left + to.width / 2 - from.left - from.width / 2,
          y: to.top + to.height / 2 - from.top - from.height / 2,
          scale: Math.min(to.width / from.width, to.height / from.height), duration: 0.32, ease: 'power3.inOut', overwrite: true,
        });
      }
      exit.current = gsap.to(panel.current, { opacity: 0, delay: 0.04, duration: 0.28, ease: 'power2.inOut', overwrite: 'auto', onComplete: onClose });
    } else onClose();
  }

  return <Dialog.Root open onOpenChange={open => { if (!open) close(); }}>
    <Dialog.Portal>
      <Dialog.Overlay className="showcase-viewer-backdrop" />
      <Dialog.Content className="showcase-viewer" ref={panel} aria-describedby={description ? descriptionId : undefined}
        onOpenAutoFocus={event => { event.preventDefault(); closeButton.current?.focus(); }}
        onCloseAutoFocus={event => { event.preventDefault(); trigger.current?.focus({ preventScroll: true }); }}
        onEscapeKeyDown={event => { event.preventDefault(); event.stopPropagation(); close(); }}
        onKeyDown={event => {
          if (event.ctrlKey || event.metaKey || event.altKey || !ready) return;
          if (event.key === '+' || event.key === '=') { event.preventDefault(); setZoom(larger ?? scale); }
          if (event.key === '-') { event.preventDefault(); setZoom(smaller ?? scale); }
          if (event.key === '0') { event.preventDefault(); setZoom(null); }
        }}>
        <header className="showcase-viewer__head">
          <Dialog.Title className={showTitle ? undefined : 'showcase-viewer__accessible-title'}>{title}</Dialog.Title>
          <button type="button" ref={closeButton} className="showcase-viewer__close" onClick={close} aria-label="Close full-screen image">Close <span aria-hidden="true">×</span></button>
        </header>
        <div className="showcase-viewer__stage" ref={setArea} tabIndex={0} aria-label="Image area" role="region"
          data-pan={ready && scale > fit || undefined}
          onPointerDown={event => {
            if (event.pointerType !== 'mouse' || event.button !== 0 || scale <= fit) return;
            const area = event.currentTarget;
            pan.current = { x: event.clientX, y: event.clientY, left: area.scrollLeft, top: area.scrollTop };
            area.setPointerCapture(event.pointerId);
          }}
          onPointerMove={event => {
            if (!pan.current) return;
            event.currentTarget.scrollLeft = pan.current.left + pan.current.x - event.clientX;
            event.currentTarget.scrollTop = pan.current.top + pan.current.y - event.clientY;
          }}
          onLostPointerCapture={() => { pan.current = null; }}>
          <div className="showcase-viewer__canvas">
            {error ? <p role="status">This image could not be opened.</p> : <img ref={image} src={src} alt={title} draggable={false}
              onLoad={event => setSize({ width: event.currentTarget.naturalWidth, height: event.currentTarget.naturalHeight })}
              onError={() => setError(true)} />}
          </div>
        </div>
        <div className="showcase-viewer__foot" ref={footer}>
          <div className="showcase-viewer__details">
            {description && <Dialog.Description id={descriptionId}>{description}</Dialog.Description>}
            {ready && <small>{size.width} × {size.height} px</small>}
          </div>
          <div className="showcase-viewer__tools" role="group" aria-label="Image zoom">
            <button type="button" aria-label="Zoom out" disabled={!ready || smaller === undefined} onClick={() => setZoom(smaller!)}>−</button>
            <output aria-label="Image scale">{ready ? `${Math.round(scale * 100)}%` : '—'}</output>
            <button type="button" aria-label="Zoom in" disabled={!ready || larger === undefined} onClick={() => setZoom(larger!)}>+</button>
            <button type="button" className="showcase-viewer__mode" disabled={!ready} aria-pressed={zoom === null} onClick={() => setZoom(null)}>Fit</button>
            <button type="button" className="showcase-viewer__mode" disabled={!ready} aria-label="Original size" aria-pressed={zoom === 1} onClick={() => setZoom(1)}>1:1</button>
          </div>
        </div>
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root>;
}
