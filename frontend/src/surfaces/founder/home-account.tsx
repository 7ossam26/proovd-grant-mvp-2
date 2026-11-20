import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  FOUNDER_NOTIFICATIONS_ALL_ON,
  avatarSource,
  type FounderNotificationGroup,
  type FounderNotificationKind,
  type FounderNotificationPreferences,
  type FounderNotificationView,
} from '@proovd/shared';
import {
  FounderRequestError,
  fetchFounderDetails,
  fetchFounderNotifications,
  markFounderNotificationsRead,
  saveFounderDetails,
  saveFounderNotificationPreferences,
  type FounderDetailsPatch,
} from './api.js';
import { HOME_CREATORS } from './founder-home-data.js';

/*
 * Whose homepage it is, as a person: what they have been told (the bell), and
 * what they can change about themselves (their picture opens it). A Founder's
 * own comes from Proovd and is kept there; the sample dashboard's is made up
 * and kept for the visit, in this browser, so nothing pressed on it reaches a
 * real campaign. A homepage with no account (the Creator's) draws neither.
 */

/** What a Founder can change about themselves here: what `…/details` keeps. */
export interface AccountDetails {
  /** Shown, never edited here: it is the name on their record. */
  name: string | null;
  username: string | null;
  phone: string | null;
  /** `YYYY-MM-DD`, or null. */
  dateOfBirth: string | null;
  /** `preset:NN`, a photo as a data URL, or null. */
  avatar: string | null;
}

export interface HomeAccount {
  /** Newest first. */
  notifications: readonly FounderNotificationView[];
  unread: number;
  /** An affiliate's picture, by the match a notification names. */
  faces: Readonly<Record<string, string>>;
  /** Marks read the ones named, or all of them. */
  markRead(ids?: readonly string[]): void;
  preferences: FounderNotificationPreferences;
  /** Switches one kind of news on or off. Rejects with words to show when it could not be kept. */
  setPreference(group: FounderNotificationGroup, on: boolean): Promise<void>;
  /** Null until they are read. */
  details: AccountDetails | null;
  /** Keeps what changed. Rejects with words to show when it could not be kept. */
  saveDetails(patch: FounderDetailsPatch): Promise<void>;
  signOut(): void;
  /** The sample's: kept for the visit only, and said so. */
  sample?: boolean;
}

const HomeAccountContext = createContext<HomeAccount | null>(null);
export const HomeAccountProvider = HomeAccountContext.Provider;
/** The account of the homepage being shown, or null where it has none. */
export const useHomeAccount = () => useContext(HomeAccountContext);

/** The server's own words for a refusal, or plain ones. */
function refusal(error: unknown, fallback: string): Error {
  if (error instanceof FounderRequestError) return new Error(error.detail.whatHappened ?? error.detail.title ?? fallback);
  return new Error(fallback);
}

/** How often an open homepage asks whether anything is new. */
export const NOTIFICATIONS_EVERY_MS = 30_000;

/**
 * A Founder's own: their notifications, read from Proovd as the page opens,
 * every half minute while it is in view, and whenever they come back to it;
 * and their details, kept as they are changed.
 */
export function useFounderAccount(campaignId: string, options: {
  /** Off for the sample campaign, which has nothing of its own to read. */
  enabled: boolean;
  faces: Readonly<Record<string, string>>;
  /** Their picture changed: the page shows the new one. */
  onAvatar(source: string | null): void;
  onSignOut(): void;
}): HomeAccount {
  const { enabled, faces, onAvatar, onSignOut } = options;
  const [notifications, setNotifications] = useState<readonly FounderNotificationView[]>([]);
  const [unread, setUnread] = useState(0);
  const [preferences, setPreferences] = useState<FounderNotificationPreferences>(FOUNDER_NOTIFICATIONS_ALL_ON);
  const [details, setDetails] = useState<AccountDetails | null>(null);
  // An answer that started before something was marked read must not bring the old count back.
  const marks = useRef(0);

  useEffect(() => {
    if (!enabled) return;
    let gone = false;
    const read = () => {
      const at = marks.current;
      void fetchFounderNotifications(campaignId).then(feed => {
        if (gone || at !== marks.current) return;
        setNotifications(feed.notifications);
        setUnread(feed.unread);
        setPreferences(feed.preferences);
      }, () => undefined);
    };
    read();
    void fetchFounderDetails(campaignId).then(({ details: found }) => {
      if (!gone) setDetails({ name: found.name, username: found.username, phone: found.phone, dateOfBirth: found.dateOfBirth, avatar: found.avatar ?? null });
    }, () => undefined);
    const timer = window.setInterval(() => { if (document.visibilityState === 'visible') read(); }, NOTIFICATIONS_EVERY_MS);
    const back = () => { if (document.visibilityState === 'visible') read(); };
    document.addEventListener('visibilitychange', back);
    window.addEventListener('focus', back);
    return () => {
      gone = true;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', back);
      window.removeEventListener('focus', back);
    };
  }, [campaignId, enabled]);

  const shown = useRef(notifications);
  shown.current = notifications;
  const markRead = useCallback((ids?: readonly string[]) => {
    const named = ids ? new Set(ids) : null;
    const newly = shown.current.filter(row => !row.read && (!named || named.has(row.id)));
    if (newly.length === 0 && named) return;
    marks.current += 1;
    setNotifications(shown.current.map(row => (newly.includes(row) ? { ...row, read: true } : row)));
    // With none named, everything is read, the ones too old to be listed as well.
    setUnread(count => (named ? Math.max(0, count - newly.length) : 0));
    void markFounderNotificationsRead(campaignId, ids).then(result => setUnread(result.unread), () => undefined);
  }, [campaignId]);

  const setPreference = useCallback(async (group: FounderNotificationGroup, on: boolean) => {
    setPreferences(current => ({ ...current, [group]: on }));
    try {
      const saved = await saveFounderNotificationPreferences(campaignId, { [group]: on });
      setPreferences(saved.preferences);
    } catch (error) {
      setPreferences(current => ({ ...current, [group]: !on }));
      throw refusal(error, 'That could not be saved. Nothing has changed.');
    }
  }, [campaignId]);

  const saveDetails = useCallback(async (patch: FounderDetailsPatch) => {
    try {
      const { details: saved } = await saveFounderDetails(campaignId, patch);
      setDetails({ name: saved.name, username: saved.username, phone: saved.phone, dateOfBirth: saved.dateOfBirth, avatar: saved.avatar ?? null });
      if ('avatar' in patch) onAvatar(avatarSource(saved.avatar));
    } catch (error) {
      throw refusal(error, 'That could not be saved. Nothing has changed.');
    }
  }, [campaignId, onAvatar]);

  return useMemo(
    () => ({ notifications, unread, faces, markRead, preferences, setPreference, details, saveDetails, signOut: onSignOut }),
    [notifications, unread, faces, markRead, preferences, setPreference, details, saveDetails, onSignOut],
  );
}

/* ── The sample dashboard's ───────────────────────────────────────────────── */

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

/** Who the sample's affiliates are in its notifications: its own creators, or a preview's. */
export interface SampleCast {
  creators?: readonly { id: string; name: string; image: string }[] | undefined;
  firstName?: string | null | undefined;
}

/**
 * What the sample campaign has been told, two weeks in: backers coming in, its
 * creators answering and posting, its order threshold reached, its payouts set up. Timed
 * from when the page opens, the newest three unread.
 */
export function sampleNotifications(now: number, creators: NonNullable<SampleCast['creators']>): FounderNotificationView[] {
  const affiliate = (index: number) => creators[index % creators.length]!;
  const row = (id: string, kind: FounderNotificationKind, ago: number, detail: FounderNotificationView['detail'], read = true): FounderNotificationView =>
    ({ id: `sample-${id}`, kind, createdAt: new Date(now - ago).toISOString(), read, detail });
  const about = (index: number) => ({ who: affiliate(index).name, associationId: affiliate(index).id });
  return [
    row('backer-3', 'backer_new', 2 * MINUTE, { who: 'jessica.miller@example.com', plan: 'Creator', amountCents: '900' }, false),
    row('accepted', 'affiliate_accepted', 52 * MINUTE, about(0), false),
    row('approved', 'post_approved', 3 * HOUR, about(1), false),
    row('backer-2', 'backer_new', 5 * HOUR, { who: 'tyler.j@example.com', plan: 'Early access', amountCents: '300' }),
    row('handed-in', 'post_submitted', 26 * HOUR, about(1)),
    row('threshold', 'threshold_reached', 3 * 24 * HOUR, { backers: 100, threshold: 100 }),
    row('canceled', 'backer_canceled', 4 * 24 * HOUR, { who: 'sam.ortiz@example.com', plan: 'Early access' }),
    row('payouts', 'payouts_ready', 6 * 24 * HOUR, {}),
  ];
}

const SAMPLE_DETAILS: AccountDetails = { name: 'Mohab', username: 'mohab', phone: '(415) 555-0172', dateOfBirth: '1998-03-12', avatar: null };

interface SampleKept {
  read?: string[];
  preferences?: Partial<FounderNotificationPreferences>;
  details?: Partial<AccountDetails>;
}

function kept(key: string): SampleKept {
  try {
    const saved = JSON.parse(window.sessionStorage.getItem(key) ?? 'null') as SampleKept | null;
    return saved && typeof saved === 'object' ? saved : {};
  } catch {
    return {};
  }
}

function keep(key: string, change: SampleKept) {
  try {
    window.sessionStorage.setItem(key, JSON.stringify({ ...kept(key), ...change }));
  } catch {
    // Kept on the page for this visit only.
  }
}

/**
 * The sample dashboard's account: sample notifications and sample details,
 * with what is read and what is changed kept for the visit in this browser.
 * Nothing reaches Proovd, so nothing pressed here touches a real campaign.
 */
export function useSampleAccount(campaignId: string, options: {
  enabled: boolean;
  cast?: SampleCast | undefined;
  onAvatar?(source: string | null): void;
  onSignOut(): void;
}): HomeAccount {
  const { enabled, cast, onAvatar, onSignOut } = options;
  const key = `proovd:founder-home:${campaignId}:account`;
  const creators = cast?.creators?.length ? cast.creators : HOME_CREATORS;
  const opened = useRef(Date.now());
  const [state, setState] = useState<SampleKept>(() => (enabled ? kept(key) : {}));

  const notifications = useMemo(() => {
    const read = new Set(state.read ?? []);
    return sampleNotifications(opened.current, creators).map(row => (read.has(row.id) ? { ...row, read: true } : row));
  }, [creators, state.read]);
  const faces = useMemo(() => Object.fromEntries(creators.map(creator => [creator.id, creator.image])), [creators]);
  const preferences = useMemo(() => ({ ...FOUNDER_NOTIFICATIONS_ALL_ON, ...state.preferences }), [state.preferences]);
  const details = useMemo<AccountDetails>(
    () => ({ ...SAMPLE_DETAILS, ...(cast?.firstName ? { name: cast.firstName } : {}), ...state.details }),
    [cast?.firstName, state.details],
  );

  const change = useCallback((next: SampleKept) => {
    setState(current => ({ ...current, ...next }));
    keep(key, next);
  }, [key]);

  const markRead = useCallback((ids?: readonly string[]) => {
    change({ read: [...new Set([...(kept(key).read ?? []), ...(ids ?? sampleNotifications(0, creators).map(row => row.id))])] });
  }, [change, creators, key]);
  const setPreference = useCallback(async (group: FounderNotificationGroup, on: boolean) => {
    change({ preferences: { ...kept(key).preferences, [group]: on } });
  }, [change, key]);
  const saveDetails = useCallback(async (patch: FounderDetailsPatch) => {
    change({ details: { ...kept(key).details, ...patch } });
    if ('avatar' in patch) onAvatar?.(avatarSource(patch.avatar ?? null));
  }, [change, key, onAvatar]);

  return useMemo(
    () => ({
      notifications,
      unread: notifications.filter(row => !row.read).length,
      faces,
      markRead,
      preferences,
      setPreference,
      details,
      saveDetails,
      signOut: onSignOut,
      sample: true,
    }),
    [notifications, faces, markRead, preferences, setPreference, details, saveDetails, onSignOut],
  );
}
