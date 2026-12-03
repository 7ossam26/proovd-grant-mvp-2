import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { founderNotificationWhen } from '@proovd/shared';
import { HomePanel, usePanelClose } from '../founder/FounderHomePanel.js';
import { BellMark } from '../founder/FounderHomeNotifications.js';
import type { HeadNews, HeadPanel, MenuPage } from '../founder/home-kit.js';
import { fetchCreatorNotifications, markCreatorNotificationsRead, type CreatorNotification } from '../creator/api.js';
import type { Invite } from './invite.js';
import { pitchesFor, runningFor, type Pitch } from './pitches.js';

/*
 * The Creator's notifications (2026-11-29, the owner: "add a notifs bell for
 * the affiliate too"): the Founder's bell and list (FounderHomeNotifications),
 * on the Creator's own homepage, just before their picture. A row is the
 * Founder's row: the founder's picture, what happened over a line about it,
 * when, and a blue dot while it is new. Opening the list reads what is new;
 * a row opens the page it is about.
 *
 * A real account's come from `/api/creator/notifications`, read again every
 * half minute as the Founder's are; the sample (and a practice run) has a few
 * of its own, drawn from its campaigns, whose read state lasts the visit.
 */

const EVERY_MS = 30_000;

/** What a row says, and the page it opens. */
function textOf(row: CreatorNotification, pitch: Pitch | undefined): { title: string; line: string; page: MenuPage } {
  const product = row.detail.product ?? pitch?.product ?? 'A campaign';
  const founder = row.detail.founder ?? pitch?.founder ?? 'The founder';
  switch (row.kind) {
    case 'pitch_new': return { title: `New pitch from ${founder}`, line: `${product} is waiting for your answer.`, page: 'pitches' };
    case 'founder_accepted': return { title: `${founder} accepted`, line: `You’re partnered on ${product}. Your link is on its page.`, page: 'management' };
    case 'founder_passed': return { title: `${founder} passed`, line: `${product} went another way this time.`, page: 'pitches' };
    case 'post_passed': return { title: 'Your post was approved', line: `It counts for ${product}.`, page: 'management' };
    case 'post_correction': return { title: 'Your post needs a fix', line: `${product}’s page says what to change.`, page: 'management' };
    case 'post_rejected': return { title: 'Your post wasn’t approved', line: `${product}’s page says why.`, page: 'management' };
    case 'campaign_live': return { title: `${product} is live`, line: 'Your link counts every reservation from now.', page: 'management' };
    case 'partnership_ended': return { title: 'Partnership ended', line: `${product} is off your Management.`, page: 'management' };
  }
}

/** The sample's few, from its own campaigns: the newest two unread. */
function sampleNews(invite: Invite, now: number): CreatorNotification[] {
  const waiting = pitchesFor(invite)[0];
  const [first, second] = runningFor(invite);
  const ago = (minutes: number) => new Date(now - minutes * 60_000).toISOString();
  const row = (kind: CreatorNotification['kind'], pitch: Pitch | undefined, minutes: number, read: boolean): CreatorNotification[] =>
    pitch ? [{ id: `sample:${kind}:${pitch.id}`, kind, createdAt: ago(minutes), read, detail: { associationId: pitch.id, product: pitch.product, founder: pitch.founder } }] : [];
  return [
    ...row('pitch_new', waiting, 12, false),
    ...row('post_passed', first, 135, false),
    ...row('founder_accepted', second, 60 * 26, true),
    ...row('campaign_live', first, 60 * 24 * 3, true),
  ];
}

/** The bell's count and its list, for the Creator's homepage head (`HomeKit.head.news`). */
export function useCreatorNews(invite: Invite, onPage: (page: MenuPage) => void): HeadNews {
  const real = !!invite.account && !invite.sample && !invite.practice;
  const [rows, setRows] = useState<readonly CreatorNotification[]>(() => (real ? [] : sampleNews(invite, Date.now())));
  const [serverUnread, setServerUnread] = useState(0);
  const go = useRef(onPage);
  go.current = onPage;
  useEffect(() => {
    if (!real) return;
    let live = true;
    const read = () => fetchCreatorNotifications().then(feed => {
      if (!live) return;
      setRows(feed.notifications);
      setServerUnread(feed.unread);
    }, () => undefined);
    void read();
    const timer = window.setInterval(() => void read(), EVERY_MS);
    return () => { live = false; window.clearInterval(timer); };
  }, [real]);
  const unread = real ? serverUnread : rows.filter(row => !row.read).length;
  const markRead = useCallback((ids?: readonly string[]) => {
    setRows(current => current.map(row => (!ids || ids.includes(row.id) ? { ...row, read: true } : row)));
    if (real) void markCreatorNotificationsRead(ids).then(result => setServerUnread(result.unread), () => undefined);
  }, [real]);
  const pitches = useMemo(() => [...pitchesFor(invite), ...runningFor(invite)], [invite]);
  return useMemo(() => ({
    unread,
    panel: (panel: Omit<HeadPanel, 'picture'>) => <CreatorNotifications {...panel} rows={rows} unread={unread} markRead={markRead} pitches={pitches} onPage={page => go.current(page)} />,
  }), [unread, rows, markRead, pitches]);
}

function CreatorNotifications({ open, onClosed, anchor, rows, unread, markRead, pitches, onPage }: Omit<HeadPanel, 'picture'> & {
  rows: readonly CreatorNotification[];
  unread: number;
  markRead: (ids?: readonly string[]) => void;
  pitches: readonly Pitch[];
  onPage: (page: MenuPage) => void;
}) {
  // As the Founder's: opening reads what is new, and the rows it opened on keep their dot for this look at them.
  const [fresh, setFresh] = useState<ReadonlySet<string>>(() => new Set());
  const wasOpen = useRef(false);
  const readShown = () => {
    const shown = rows.filter(row => !row.read).map(row => row.id);
    if (unread > shown.length) markRead();
    else if (shown.length > 0) markRead(shown);
    return shown;
  };
  useEffect(() => {
    if (open && !wasOpen.current) setFresh(new Set(readShown()));
    wasOpen.current = open;
    // Only the moment of opening reads them.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  return <HomePanel
    open={open}
    anchor={anchor}
    kind="news"
    title="Notifications"
    mark={<BellMark />}
    closeLabel="Close notifications"
    onClosed={() => { readShown(); onClosed(); }}
  >
    <div className="home-panel__body">
      <Rows rows={rows} fresh={fresh} pitches={pitches} onPage={onPage} />
    </div>
  </HomePanel>;
}

function Rows({ rows, fresh, pitches, onPage }: { rows: readonly CreatorNotification[]; fresh: ReadonlySet<string>; pitches: readonly Pitch[]; onPage: (page: MenuPage) => void }) {
  const close = usePanelClose();
  const now = new Date();
  if (rows.length === 0) {
    return <div className="home-news__none" data-panel-row>
      <img src="/assets/envelope.webp" alt="" />
      <p>Nothing yet.</p>
      <p>New pitches, and news about your posts, show up here.</p>
    </div>;
  }
  return <ul className="home-news__list">
    {rows.map(row => {
      const pitch = pitches.find(each => each.id === row.detail.associationId);
      const text = textOf(row, pitch);
      const isNew = !row.read || fresh.has(row.id);
      return <li key={row.id} data-panel-row>
        <button type="button" className="home-fb-backer home-news__row" data-new={isNew || undefined} onClick={() => close(() => onPage(text.page))}>
          <Face pitch={pitch} />
          <span className="home-fb-backer__name">{text.title}</span>
          <span className="home-news__when">{founderNotificationWhen(row.createdAt, now)}</span>
          <span className="home-fb-backer__email">{text.line}</span>
          {isNew && <span className="home-news__dot"><span className="sr-only">New</span></span>}
        </button>
      </li>;
    })}
  </ul>;
}

/** Whose campaign a row is about: the founder's picture, or the piggy bank where there is none. */
function Face({ pitch }: { pitch: Pitch | undefined }): ReactNode {
  return <img className="home-fb-backer__avatar home-news__face" src={pitch?.founderPhoto ?? pitch?.logo ?? '/assets/piggy-mint.webp'} alt="" />;
}
