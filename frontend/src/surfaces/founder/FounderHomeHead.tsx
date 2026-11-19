import type { RefObject } from 'react';
import { useHomeKit } from './home-kit.js';

/** The small "opens elsewhere" mark beside links and on selected cards. */
export function OpenIcon() {
  return <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M6.8 2.8H4.2a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h7a2 2 0 0 0 2-2V9.2M9.6 2.2h4.2v4.2M13.6 2.4 7.6 8.4" /></svg>;
}

/**
 * The top of every page of the homepage: the menu button, the shop's name and link, and its picture. A page with
 * something to say of itself (`note`: a demo's Backers Feedback, that it is a demo) says it in the middle.
 */
export function HomeHead({ campaignId, shopName, menuButton, menuOpen, onOpenMenu, note }: {
  campaignId: string;
  shopName: string;
  menuButton: RefObject<HTMLButtonElement | null>;
  menuOpen: boolean;
  onOpenMenu: () => void;
  note?: { title: string; line: string } | undefined;
}) {
  const kit = useHomeKit();
  const own = kit.head;
  return <header className="home__head">
    <button type="button" className="home__toggle" ref={menuButton} aria-label="Open menu" aria-haspopup="dialog" aria-expanded={menuOpen} onClick={onOpenMenu}>
      <img src="/assets/founder-home/sidebar-toggle.svg" alt="" />
    </button>
    <div className="home__shop">
      <p className="home__shop-name">{own?.title ?? shopName}</p>
      {own
        ? own.link && <a className="home__shop-link" href={own.link.href} target="_blank" rel="noreferrer" aria-label={own.link.label}>
            <span>{own.link.text}</span>
            <OpenIcon />
          </a>
        : <a className="home__shop-link" href={`/campaign/${encodeURIComponent(campaignId)}`} target="_blank" rel="noreferrer" aria-label="Open your campaign page">
            <span>https://proovd.co</span>
            <OpenIcon />
          </a>}
    </div>
    <img className="home__avatar" src={own?.avatar ?? kit.avatar ?? '/assets/founder-home/shop-avatar.webp'} alt="" />
    {note && <p className="home__head-note"><b>{note.title}</b> {note.line}</p>}
  </header>;
}
