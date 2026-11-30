import { createContext, useContext, useEffect, useRef, useState, type RefObject } from 'react';
import {
  founderNotificationGroupOf,
  founderNotificationPage,
  founderNotificationText,
  founderNotificationWhen,
  type FounderNotificationView,
} from '@proovd/shared';
import { liveGsap } from './FounderHomeScreens.js';
import { HomePanel, usePanelClose } from './FounderHomePanel.js';
import type { HomePage } from './FounderHomeMenu.js';
import { useHomeAccount, type HomeAccount } from './home-account.js';
// A row is drawn as a backer's is in the table on Backers Feedback (founder-feedback.css). That sheet comes with the
// homepage itself (FounderHomeFeedback); it is not imported again here, which would move it ahead of the others.

/*
 * The Founder's notifications: a bell in the head with a count of what is new,
 * and the list it opens. The count is the homepage's own blue circle (the
 * menu's); a row is a backer's row from the Backers table, with a blue dot
 * while it is new. What is new stays new until the list has been opened and
 * closed again; the next time, it is just there.
 */

/** Opens one of the homepage's pages; given by the pages themselves, absent where there is one page. */
export const HomePageNav = createContext<((page: HomePage) => void) | null>(null);

/** The bell, drawn as the menu button is: dark green, round-cornered, with its foot filled as the menu's side is. */
export function BellMark() {
  return <svg viewBox="2.6 2.4 18.8 20.4" fill="none" aria-hidden="true">
    <path d="M12 3.6c-3.3 0-5.9 2.6-5.9 5.9v3.4c0 .8-.3 1.6-.8 2.2l-.9 1.1c-.4.5 0 1.2.6 1.2h14c.6 0 1-.7.6-1.2l-.9-1.1c-.5-.6-.8-1.4-.8-2.2V9.5c0-3.3-2.6-5.9-5.9-5.9Z" stroke="#022E10" strokeWidth="1.8" strokeLinejoin="round" />
    <path d="M9.3 19.7h5.4a2.7 2.7 0 0 1-5.4 0Z" fill="#022E10" />
  </svg>;
}

/** The bell in the head. It rings once when something new arrives while the page is open. */
export function HomeBell({ button, open, onOpen, count, className }: {
  button: RefObject<HTMLButtonElement | null>;
  open: boolean;
  onOpen: () => void;
  /** What is new, where it isn't a Founder's account's (a Creator's own, from their kit). */
  count?: number;
  className?: string;
}) {
  const account = useHomeAccount();
  const unread = count ?? account?.unread ?? 0;
  const before = useRef(unread);
  useEffect(() => {
    const rose = unread > before.current;
    before.current = unread;
    const gsap = liveGsap();
    const mark = button.current?.querySelector('svg');
    if (!rose || !gsap || !mark) return;
    // A short ring from its top, settling back: the flow's mail sticker rings the same way.
    const ring = gsap.timeline({ defaults: { ease: 'power2.out', transformOrigin: '50% 8%' } })
      .to(mark, { rotation: -14, duration: 0.12 })
      .to(mark, { rotation: 11, duration: 0.16 })
      .to(mark, { rotation: -7, duration: 0.16 })
      .to(mark, { rotation: 4, duration: 0.14 })
      .to(mark, { rotation: 0, duration: 0.18 });
    return () => ring.kill();
  }, [unread, button]);
  if (!account && count === undefined) return null;
  return <button
    type="button"
    className={className ? `home__bell ${className}` : 'home__bell'}
    ref={button}
    aria-label={unread > 0 ? `Notifications, ${unread} new` : 'Notifications'}
    aria-haspopup="dialog"
    aria-expanded={open}
    onClick={onOpen}
  >
    <BellMark />
    {/* Keyed by the number, so each new one pops in as the menu's counts do. */}
    {unread > 0 && <span key={unread} className="home-menu__count home__bell-count" aria-hidden="true">{unread > 99 ? '99+' : unread}</span>}
  </button>;
}

const TONES = ['purple', 'orange', 'green', 'yellow', 'blue'] as const;
/** A backer by their email: two letters and one of the Backers table's five tints, the same each time. */
export function backerFace(email: string | null | undefined): { letters: string; tone: (typeof TONES)[number] } {
  const name = (email ?? '').split('@')[0] ?? '';
  const parts = name.split(/[^a-z0-9]+/i).filter(Boolean);
  const letters = ((parts.length > 1 ? `${parts[0]![0]}${parts[1]![0]}` : name.slice(0, 2)) || '?').toUpperCase();
  let sum = 0;
  for (const letter of email ?? '') sum += letter.charCodeAt(0);
  return { letters, tone: TONES[sum % TONES.length]! };
}

/** Who or what a row is about: a backer's letters, an affiliate's picture, or one of Proovd's stickers. */
function Face({ row, faces }: { row: FounderNotificationView; faces: HomeAccount['faces'] }) {
  const group = founderNotificationGroupOf(row.kind);
  if (row.kind === 'backer_new' || row.kind === 'backer_canceled') {
    const face = backerFace(row.detail.who);
    return <span className={`home-fb-backer__avatar is-${face.tone}`} aria-hidden="true">{face.letters}</span>;
  }
  if (group === 'affiliates' || group === 'posts') {
    return <img className="home-fb-backer__avatar home-news__face" src={faces[row.detail.associationId ?? ''] ?? '/assets/avatar.webp'} alt="" />;
  }
  return <img className="home-fb-backer__avatar home-news__sticker" src={group === 'payouts' ? '/assets/cash-hand.webp' : '/assets/piggy.webp'} alt="" />;
}

function Rows({ rows, fresh }: { rows: readonly FounderNotificationView[]; fresh: ReadonlySet<string> }) {
  const account = useHomeAccount()!;
  const openPage = useContext(HomePageNav);
  const close = usePanelClose();
  const now = new Date();
  if (rows.length === 0) {
    return <div className="home-news__none" data-panel-row>
      <img src="/assets/mail.webp" alt="" />
      <p>Nothing yet.</p>
      <p>When someone backs you, it shows up here.</p>
    </div>;
  }
  return <ul className="home-news__list">
    {rows.map(row => {
      const text = founderNotificationText(row);
      const page = founderNotificationPage(row.kind);
      const isNew = !row.read || fresh.has(row.id);
      return <li key={row.id} data-panel-row>
        {/* The Backers table's row: who, then what happened over a line about it; when, and a dot while it is new, down its right. */}
        <button
          type="button"
          className={`home-fb-backer home-news__row${text.line ? '' : ' is-one-line'}`}
          data-new={isNew || undefined}
          // The list folds away first; the page it is about opens after, as the menu does it.
          onClick={() => close(openPage ? () => openPage(page) : undefined)}
        >
          <Face row={row} faces={account.faces} />
          <span className="home-fb-backer__name">{text.title}</span>
          <span className="home-news__when">{founderNotificationWhen(row.createdAt, now)}</span>
          {text.line && <span className="home-fb-backer__email">{text.line}</span>}
          {isNew && <span className="home-news__dot"><span className="sr-only">New</span></span>}
        </button>
      </li>;
    })}
  </ul>;
}

export function HomeNotifications({ open, onClosed, anchor }: {
  open: boolean;
  onClosed: () => void;
  anchor: RefObject<HTMLButtonElement | null>;
}) {
  const account = useHomeAccount();
  // Seen is read: opening the list reads what is new, so the bell's count is gone by the time the bell is back.
  // The rows it opened on keep their dot for this look at them.
  const [fresh, setFresh] = useState<ReadonlySet<string>>(() => new Set());
  const wasOpen = useRef(false);
  const readShown = () => {
    if (!account) return [];
    const shown = account.notifications.filter(row => !row.read).map(row => row.id);
    // More unread than the list holds: they are older than what it shows, and go with the rest.
    if (account.unread > shown.length) account.markRead();
    else if (shown.length > 0) account.markRead(shown);
    return shown;
  };
  useEffect(() => {
    if (open && !wasOpen.current) setFresh(new Set(readShown()));
    wasOpen.current = open;
    // Only the moment of opening reads them.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  if (!account) return null;
  return <HomePanel
    open={open}
    anchor={anchor}
    kind="news"
    title="Notifications"
    mark={<BellMark />}
    closeLabel="Close notifications"
    onClosed={() => {
      // Anything that arrived while the list was open was seen in it too.
      readShown();
      onClosed();
    }}
  >
    <div className="home-panel__body">
      <Rows rows={account.notifications} fresh={fresh} />
    </div>
  </HomePanel>;
}
