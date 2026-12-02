/**
 * A post, big, over the dashboard (2026-12-01). The owner asked for a way to open a post from its small card ("these
 * are small so I want the thing to open them like the icon to be bigger"), on the page, and for it to look like
 * Proovd rather than "a weird tacky viewer that looks more like a gallery app". So the post stands as its own card
 * does in Live Posts, only large, on the night the demo opens on; under it, a bar in the page's off-white with the
 * mint ring Proovd draws instead of a shadow names it, offers the way to where it went out, and closes it. It rises
 * in and settles back out with the dashboard's own easing.
 */
import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { Dialog } from 'radix-ui';
import type { PostAbout } from '../../components/PostContent.js';
import { liveGsap } from './FounderHomeScreens.js';
import './founder-home-stage.css';

export interface StageItem {
  /** What it is, as its card names it: "@Alans’s TikTok". */
  name: string;
  /** The post itself, big. */
  face: ReactNode;
  /** Its frame: Live Posts' card, a wide video, or Active posts' wide card. */
  frame: 'card' | 'video' | 'wide';
  /** The card frame's own look, as Live Posts draws that post (outlined, Discord's). */
  look?: string;
  /** Where it went out, for the way there: "TikTok". */
  where?: string | null;
  url?: string | null;
  /** The words of the way there where it is not a place to name: a file they handed in. */
  link?: string;
  /** What its affiliate wrote about it that its card does not show, beside it at the upper right. */
  about?: PostAbout | null;
  /** Who wrote that: "@aiclubpenn". */
  by?: string | null;
  /** Something to do with it besides seeing it: reading an article. */
  action?: ReactNode;
}

function OpenMark() {
  return <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M6.8 2.8H4.2a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h7a2 2 0 0 0 2-2V9.2M9.6 2.2h4.2v4.2M13.6 2.4 7.6 8.4" /></svg>;
}

export function PostStage({ item, onClose }: { item: StageItem | null; onClose: () => void }) {
  return <Dialog.Root open={item !== null} onOpenChange={open => { if (!open) onClose(); }}>
    <Dialog.Portal>{item ? <StageBody item={item} onClose={onClose} /> : null}</Dialog.Portal>
  </Dialog.Root>;
}

function StageBody({ item, onClose }: { item: StageItem; onClose: () => void }) {
  const overlay = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLDivElement>(null);
  const below = useRef<HTMLDivElement>(null);
  const aside = useRef<HTMLElement>(null);
  const leaving = useRef(false);
  const about = item.about?.caption || item.about?.description ? item.about : null;

  useLayoutEffect(() => {
    const gsap = liveGsap();
    if (!gsap) return;
    gsap.fromTo(overlay.current, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.3, ease: 'power2.out' });
    gsap.fromTo(frame.current, { autoAlpha: 0, y: 48, scale: 0.94 }, { autoAlpha: 1, y: 0, scale: 1, duration: 0.75, ease: 'expo.out' });
    gsap.fromTo(below.current, { autoAlpha: 0, y: 18 }, { autoAlpha: 1, y: 0, duration: 0.6, ease: 'expo.out', delay: 0.12 });
    // What they wrote comes in from beside the post, just after it.
    if (aside.current) gsap.fromTo(aside.current, { autoAlpha: 0, x: -18 }, { autoAlpha: 1, x: 0, duration: 0.7, ease: 'expo.out', delay: 0.18 });
  }, []);

  const close = () => {
    const gsap = liveGsap();
    if (leaving.current) return;
    if (!gsap) { onClose(); return; }
    leaving.current = true;
    gsap.to([frame.current, below.current, aside.current].filter(Boolean), { autoAlpha: 0, y: 20, scale: 0.97, duration: 0.22, ease: 'power2.in' });
    gsap.to(overlay.current, { autoAlpha: 0, duration: 0.26, ease: 'power2.in', onComplete: onClose });
  };

  return <>
    <Dialog.Overlay className="home-stage__overlay" ref={overlay} />
    <Dialog.Content
      className={`home-stage home-stage--${item.frame}${about ? ' has-about' : ''}`}
      aria-describedby={undefined}
      onEscapeKeyDown={event => { event.preventDefault(); close(); }}
      // The night around the post closes it, wherever it shows between the parts.
      onClick={event => { if (event.target === event.currentTarget || (event.target as HTMLElement).classList.contains('home-stage__set')) close(); }}
    >
      <div className="home-stage__set">
        <div className="home-stage__main">
          <div className={`home-stage__frame home-stage__frame--${item.frame}`} ref={frame}>
            {item.frame === 'card' ? <div className={`home-live__media home-stage__media${item.look ? ` ${item.look}` : ''}`}>{item.face}</div> : item.face}
          </div>
          <div className="home-stage__below" ref={below}>
            <div className="home-stage__bar">
              <Dialog.Title className="home-stage__name">{item.name}</Dialog.Title>
              {item.action}
              {item.url ? <a className="home-stage__link" href={item.url} target="_blank" rel="noopener noreferrer">{item.link ?? (item.where ? `Open on ${item.where}` : 'Open where it was posted')}<OpenMark /></a> : null}
              <button type="button" className="home-stage__close" aria-label="Close" onClick={close}>
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 6.5l11 11M17.5 6.5l-11 11" /></svg>
              </button>
            </div>
          </div>
        </div>
        {/* What its affiliate wrote about it (2026-12-01, the owner: "add descriptions upper right next to the opened
            post"): at the post's upper right, in the bar's off-white with its mint ring. Under the post on a phone. */}
        {about ? <aside className="home-stage__about" ref={aside} aria-label={item.by ? `What ${item.by} wrote about it` : 'What they wrote about it'}>
          {item.by ? <p className="home-stage__by">From {item.by}</p> : null}
          {about.caption ? <p className="home-stage__caption">{about.caption}</p> : null}
          {about.description ? <p className="home-stage__description">{about.description}</p> : null}
        </aside> : null}
      </div>
    </Dialog.Content>
  </>;
}
