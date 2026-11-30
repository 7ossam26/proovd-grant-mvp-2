import { useRef, useState, type RefObject } from 'react';
import { campaignPagePath, useHomeKit } from './home-kit.js';
import { useHomeAccount } from './home-account.js';
import { HomeBell, HomeNotifications } from './FounderHomeNotifications.js';
import { HomeSettings } from './FounderHomeSettings.js';
import { initialPicture } from '../../lib/initialPicture.js';

/** The small "opens elsewhere" mark beside links and on selected cards. */
export function OpenIcon() {
  return <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M6.8 2.8H4.2a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h7a2 2 0 0 0 2-2V9.2M9.6 2.2h4.2v4.2M13.6 2.4 7.6 8.4" /></svg>;
}

/**
 * The top of every page of the homepage: the menu button, the shop's name and link, and its picture. A page with
 * something to say of itself (`note`: a demo's Backers Feedback, that it is a demo) says it in the middle.
 *
 * The link under the shop's name opens the campaign page as a backer sees it (2026-11-20): a live campaign's own
 * public address (`publicPage`), and before it is live the Founder's own view of the same page
 * (`FounderCampaignPage`); in a Founder's demo, which runs on the sample campaign, still theirs (`pageOf`).
 *
 * Where the homepage is somebody's own (a Founder's, `home-account`), a bell sits before the shop's name with what
 * is new counted on it, and the picture is a button: the bell opens their notifications, the picture their settings
 * (2026-11-19). A homepage with no account (the Creator's) has no bell; it is no shop's either, so it has no name
 * and no link, only the picture (2026-11-20). That picture opens their own settings, which its kit draws
 * (`head.settings`, creator-invite/CreatorHomeSettings): the way to change what is on file, and to sign out.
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
  const account = useHomeAccount();
  // The Creator's settings, where the homepage is theirs; a Founder's come from their account.
  const settings = account ? undefined : own?.settings;
  const bell = useRef<HTMLButtonElement>(null);
  const me = useRef<HTMLButtonElement>(null);
  const [panel, setPanel] = useState<'news' | 'me' | null>(null);
  const picture = own?.avatar ?? kit.avatar ?? initialPicture(shopName);
  return <>
    <header className="home__head">
      <button type="button" className="home__toggle" ref={menuButton} aria-label="Open menu" aria-haspopup="dialog" aria-expanded={menuOpen} onClick={onOpenMenu}>
        <img src="/assets/founder-home/sidebar-toggle.svg" alt="" />
      </button>
      {!own && <div className="home__shop">
        {account && <HomeBell button={bell} open={panel === 'news'} onOpen={() => setPanel('news')} />}
        <p className="home__shop-name">{shopName}</p>
        <a className="home__shop-link" href={kit.publicPage ?? campaignPagePath(kit.pageOf ?? campaignId, kit.pageOf !== undefined)} target="_blank" rel="noreferrer" aria-label="Open your campaign page as a backer sees it">
          <span>https://proovd.co</span>
          <OpenIcon />
        </a>
      </div>}
      {/* A Creator's own bell, just before their picture (2026-11-29). */}
      {own?.news && <HomeBell button={bell} open={panel === 'news'} onOpen={() => setPanel('news')} count={own.news.unread} className="home__bell--own" />}
      {account || settings
        ? <button type="button" className="home__me" ref={me} aria-label="Settings" aria-haspopup="dialog" aria-expanded={panel === 'me'} onClick={() => setPanel('me')}>
            <img className="home__avatar" src={picture} alt="" />
          </button>
        : <img className="home__avatar" src={picture} alt="" />}
      {note && <p className="home__head-note"><b>{note.title}</b> {note.line}</p>}
    </header>
    {account && <HomeNotifications open={panel === 'news'} onClosed={() => setPanel(null)} anchor={bell} />}
    {account && <HomeSettings open={panel === 'me'} onClosed={() => setPanel(null)} anchor={me} picture={picture} />}
    {settings?.({ open: panel === 'me', onClosed: () => setPanel(null), anchor: me, picture })}
    {own?.news?.panel({ open: panel === 'news', onClosed: () => setPanel(null), anchor: bell })}
  </>;
}
