/**
 * The Founder's notifications and settings (2026-11-19): the bell in the
 * homepage's head with what is new counted on it, the list it opens, and the
 * settings behind the Founder's picture.
 *
 *  - A homepage with no account (the Creator's) keeps its plain head.
 *  - The list says each thing in words, marks what is new, reads it as it is
 *    opened, and opens the page a row is about.
 *  - Settings keep each thing as it is changed, say when they could not, and
 *    sign the Founder out.
 *  - A Founder's own comes from Proovd and is kept there; the sample
 *    campaign's is made up, kept for the visit, and never reaches Proovd.
 */
import { useRef, useState, type ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, renderHook, screen, waitFor, within } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import {
  FOUNDER_NOTIFICATIONS_ALL_ON,
  FOUNDER_NOTIFICATION_KINDS,
  founderNotificationPage,
  founderNotificationText,
  founderNotificationWhen,
  type FounderNotificationView,
} from '@proovd/shared';
import * as api from './api.js';
import { FounderHome } from './FounderHome.js';
import { HomeHead } from './FounderHomeHead.js';
import { HomePageNav, backerFace } from './FounderHomeNotifications.js';
import { birthdateWords } from './FounderHomeSettings.js';
import { HomeAccountProvider, sampleNotifications, useFounderAccount, useSampleAccount, type HomeAccount } from './home-account.js';
import { HOME_CREATORS } from './founder-home-data.js';

vi.mock('../founder-flow/referenceWalkthrough.js', async original => ({ ...(await original<Record<string, unknown>>()), PITCH_DEMO: true }));
vi.mock('../founder-flow/squarePhoto.js', () => ({ squarePhoto: vi.fn(async () => 'data:image/webp;base64,AAAA') }));
vi.mock('../auth/api.js', async original => ({ ...(await original<Record<string, unknown>>()), signOut: vi.fn(async () => undefined) }));

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.useRealTimers();
  window.sessionStorage.clear();
  window.localStorage.clear();
});

const NOW = Date.parse('2026-11-19T12:00:00Z');
const row = (id: string, kind: FounderNotificationView['kind'], detail: FounderNotificationView['detail'] = {}, read = false, minutesAgo = 5): FounderNotificationView =>
  ({ id, kind, detail, read, createdAt: new Date(Date.now() - minutesAgo * 60_000).toISOString() });

function account(over: Partial<HomeAccount> = {}): HomeAccount {
  const notifications = over.notifications ?? [
    row('n1', 'backer_new', { who: 'jessica.miller@example.com', plan: 'Creator', amountCents: '900' }, false, 2),
    row('n2', 'affiliate_accepted', { who: '@Alan', associationId: 'a-1' }, false, 50),
    row('n3', 'post_approved', { who: '@Chen', associationId: 'a-2' }, true, 180),
    row('n4', 'payouts_ready', {}, true, 3 * 24 * 60),
  ];
  return {
    notifications,
    unread: notifications.filter(item => !item.read).length,
    faces: { 'a-1': '/x/alan.webp' },
    markRead: vi.fn(),
    preferences: { ...FOUNDER_NOTIFICATIONS_ALL_ON },
    setPreference: vi.fn(async () => undefined),
    details: { name: 'Maya', username: 'maya', phone: '(415) 555-0100', dateOfBirth: '1998-03-12', avatar: null },
    saveDetails: vi.fn(async () => undefined),
    signOut: vi.fn(),
    ...over,
  };
}

/** The head as a page draws it, with whoever's account it is. */
function Head({ value, onPage }: { value: HomeAccount | null; onPage?: (page: string) => void }) {
  const menuButton = useRef<HTMLButtonElement>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const head = <HomeHead campaignId="c-1" shopName="Maya Labs’s Shop" menuButton={menuButton} menuOpen={menuOpen} onOpenMenu={() => setMenuOpen(true)} />;
  const pages: ReactNode = onPage ? <HomePageNav.Provider value={onPage}>{head}</HomePageNav.Provider> : head;
  return <div className="home"><div className="home__pins"><HomeAccountProvider value={value}>{pages}</HomeAccountProvider></div></div>;
}

const bell = () => screen.getByRole('button', { name: /^Notifications/, hidden: true });
const picture = () => screen.getByRole('button', { name: 'Settings', hidden: true });

describe('the words', () => {
  it('says every kind of news as a sentence, with a line under it where there is more', () => {
    expect(founderNotificationText({ kind: 'backer_new', detail: { who: 'jo@example.com', plan: 'Creator', amountCents: '900' } })).toEqual({ title: 'You have a new backer', line: 'jo@example.com · Creator · $9' });
    expect(founderNotificationText({ kind: 'backer_new', detail: { amountCents: '1250' } }).line).toBe('$12.50');
    expect(founderNotificationText({ kind: 'backer_canceled', detail: { who: 'jo@example.com', plan: 'Creator' } })).toEqual({ title: 'A backer cancelled', line: 'jo@example.com · Creator' });
    expect(founderNotificationText({ kind: 'threshold_reached', detail: { backers: 120, threshold: 100 } })).toEqual({ title: 'You’ve reached your order threshold', line: '120 backers, and you needed 100.' });
    expect(founderNotificationText({ kind: 'threshold_lost', detail: { backers: 98, threshold: 100 } }).line).toBe('98 of the 100 backers you need.');
    expect(founderNotificationText({ kind: 'affiliate_accepted', detail: { who: '@Alan' } }).title).toBe('@Alan accepted your pitch');
    expect(founderNotificationText({ kind: 'affiliate_passed', detail: {} })).toEqual({ title: 'A creator passed on your pitch', line: null });
    expect(founderNotificationText({ kind: 'post_submitted', detail: { who: '@Chen' } })).toEqual({ title: '@Chen handed in a post', line: 'Proovd is checking it.' });
    expect(founderNotificationText({ kind: 'post_approved', detail: { who: '@Chen' } }).title).toBe('Proovd approved @Chen’s post');
    expect(founderNotificationText({ kind: 'post_approved', detail: {} }).title).toBe('Proovd approved a post');
    expect(founderNotificationText({ kind: 'payouts_attention', detail: { state: 'restricted' } }).title).toBe('Stripe has restricted your payouts');
    expect(founderNotificationText({ kind: 'payouts_attention', detail: { state: 'more_information_required' } }).title).toBe('Stripe needs more from you');
    expect(founderNotificationText({ kind: 'payment_ready', detail: { amountCents: '1225000', dueAt: '2026-12-03T00:00:00Z' } })).toEqual({ title: 'Your payment of $12,250 is approved', line: 'Due December 3.' });
    expect(founderNotificationText({ kind: 'payment_released', detail: { amountCents: '1225000' } }).title).toBe('Your payment of $12,250 was released');
    for (const kind of FOUNDER_NOTIFICATION_KINDS) expect(founderNotificationText({ kind, detail: {} }).title).not.toMatch(/undefined|null|NaN/);
  });

  it('says how long ago in the fewest words, and which page each kind opens', () => {
    const now = new Date(NOW);
    const ago = (ms: number) => founderNotificationWhen(new Date(NOW - ms).toISOString(), now);
    expect([ago(20_000), ago(5 * 60_000), ago(3 * 3_600_000), ago(30 * 3_600_000), ago(5 * 24 * 3_600_000)]).toEqual(['Just now', '5 min ago', '3 hr ago', 'Yesterday', '14 Nov']);
    expect((['backer_new', 'backer_canceled', 'threshold_reached', 'affiliate_accepted', 'post_approved', 'w9_requested'] as const).map(founderNotificationPage)).toEqual(['feedback', 'feedback', 'money', 'reach', 'reach', 'payouts']);
  });

  it('draws a backer as two letters in one of the Backers table’s tints, the same each time', () => {
    expect(backerFace('jessica.miller@example.com').letters).toBe('JM');
    expect(backerFace('tyler@example.com').letters).toBe('TY');
    expect(backerFace(null).letters).toBe('?');
    expect(backerFace('jessica.miller@example.com')).toEqual(backerFace('jessica.miller@example.com'));
    expect(birthdateWords('1998-03-12')).toBe('March 12, 1998');
    expect(birthdateWords(null)).toBeNull();
  });
});

describe('the head', () => {
  it('keeps its plain picture and no bell where the homepage has no account', () => {
    render(<Head value={null} />);
    expect(screen.queryByRole('button', { name: /^Notifications/, hidden: true })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Settings', hidden: true })).toBeNull();
    expect(document.querySelector('img.home__avatar')).toBeTruthy();
    expect(document.querySelector('.home__me')).toBeNull();
  });

  it('counts what is new on the bell, in the menu’s own count, and says it', () => {
    render(<Head value={account()} />);
    expect(bell().getAttribute('aria-label')).toBe('Notifications, 2 new');
    const count = document.querySelector('.home__bell-count')!;
    expect(count.textContent).toBe('2');
    expect(count.classList.contains('home-menu__count')).toBe(true);
    cleanup();
    render(<Head value={account({ notifications: [row('n1', 'backer_new', {}, true)] })} />);
    expect(bell().getAttribute('aria-label')).toBe('Notifications');
    expect(document.querySelector('.home__bell-count')).toBeNull();
    cleanup();
    render(<Head value={account({ unread: 140 })} />);
    expect(document.querySelector('.home__bell-count')!.textContent).toBe('99+');
  });
});

describe('the list', () => {
  it('opens from the bell as the menu’s twin, with each thing in words and what is new marked', () => {
    const mine = account();
    render(<Head value={mine} />);
    fireEvent.click(bell());
    const list = within(screen.getByRole('dialog', { name: 'Notifications' }));
    // The menu's own overlay, and the bell again as the way to close it.
    expect(document.querySelector('.home-menu__overlay')).toBeTruthy();
    expect(list.getByRole('button', { name: 'Close notifications' })).toBeTruthy();
    const rows = Array.from(document.querySelectorAll('.home-news__row'));
    expect(rows.map(item => item.querySelector('.home-fb-backer__name')!.textContent)).toEqual([
      'You have a new backer',
      '@Alan accepted your pitch',
      'Proovd approved @Chen’s post',
      'Your payouts are set up',
    ]);
    expect(rows[0]!.querySelector('.home-fb-backer__email')!.textContent).toBe('jessica.miller@example.com · Creator · $9');
    expect(rows.slice(0, 3).map(item => item.querySelector('.home-news__when')!.textContent)).toEqual(['2 min ago', '50 min ago', '3 hr ago']);
    expect(rows.map(item => item.hasAttribute('data-new'))).toEqual([true, true, false, false]);
    // A backer's letters, an affiliate's own picture (or the neutral one), one of Proovd's stickers.
    expect(rows[0]!.querySelector('.home-fb-backer__avatar')!.textContent).toBe('JM');
    expect(rows[1]!.querySelector('img')!.getAttribute('src')).toBe('/x/alan.webp');
    expect(rows[2]!.querySelector('img')!.getAttribute('src')).toBe('/assets/avatar.webp');
    expect(rows[3]!.querySelector('img')!.getAttribute('src')).toBe('/assets/dollar-sticker.webp');
  });

  it('reads what is new as it opens, and keeps the dots for that look at it', () => {
    const mine = account();
    const { rerender } = render(<Head value={mine} />);
    fireEvent.click(bell());
    expect(mine.markRead).toHaveBeenCalledTimes(1);
    expect(mine.markRead).toHaveBeenCalledWith(['n1', 'n2']);
    // Read now, on the page and on the bell behind the list; the rows it opened on still show as new.
    rerender(<Head value={{ ...mine, unread: 0, notifications: mine.notifications.map(item => ({ ...item, read: true })) }} />);
    expect(Array.from(document.querySelectorAll('.home-news__row')).map(item => item.hasAttribute('data-new'))).toEqual([true, true, false, false]);
    fireEvent.click(screen.getByRole('button', { name: 'Close notifications' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(mine.markRead).toHaveBeenCalledTimes(1);
    // Opened again, nothing is new.
    fireEvent.click(bell());
    expect(Array.from(document.querySelectorAll('.home-news__row')).some(item => item.hasAttribute('data-new'))).toBe(false);
  });

  it('reads all of them when more are unread than it holds', () => {
    const mine = account({ unread: 60 });
    render(<Head value={mine} />);
    fireEvent.click(bell());
    expect(mine.markRead).toHaveBeenCalledWith();
  });

  it('opens the page a row is about once it has folded away', () => {
    const onPage = vi.fn();
    render(<Head value={account()} onPage={onPage} />);
    fireEvent.click(bell());
    fireEvent.click(screen.getByText('You have a new backer'));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(onPage).toHaveBeenCalledWith('feedback');
    fireEvent.click(bell());
    fireEvent.click(screen.getByText('Your payouts are set up'));
    expect(onPage).toHaveBeenLastCalledWith('payouts');
  });

  it('says so when there is nothing yet', () => {
    const mine = account({ notifications: [] });
    render(<Head value={mine} />);
    fireEvent.click(bell());
    expect(screen.getByText('Nothing yet.')).toBeTruthy();
    expect(screen.getByText('When someone backs you, it shows up here.')).toBeTruthy();
    expect(mine.markRead).not.toHaveBeenCalled();
  });
});

describe('settings', () => {
  it('opens from the Founder’s picture with what is on record', () => {
    render(<Head value={account()} />);
    fireEvent.click(picture());
    const panel = within(screen.getByRole('dialog', { name: 'Settings' }));
    expect(panel.getByText('Maya')).toBeTruthy();
    expect((panel.getByLabelText('Username') as HTMLInputElement).value).toBe('maya');
    expect((panel.getByLabelText('Phone') as HTMLInputElement).value).toBe('(415) 555-0100');
    expect(panel.getByRole('button', { name: /Birthdate/ }).textContent).toContain('March 12, 1998');
    expect(panel.getAllByRole('checkbox').map(box => (box as HTMLInputElement).checked)).toEqual([true, true, true, true]);
    // In the words a Founder reads everywhere else: creators, never the code's own name for them.
    expect(['Backers', 'Creators', 'Posts', 'Payouts'].every(label => panel.getByText(label))).toBe(true);
    expect(panel.queryByText(/affiliate|goal/i)).toBeNull();
    // The picture again, over the head's own, is the way to close it.
    fireEvent.click(panel.getByRole('button', { name: 'Close settings' }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('keeps a field as it is left, only when it changed, and says Saved', async () => {
    const mine = account();
    render(<Head value={mine} />);
    fireEvent.click(picture());
    const username = screen.getByLabelText('Username');
    fireEvent.blur(username);
    expect(mine.saveDetails).not.toHaveBeenCalled();
    fireEvent.change(username, { target: { value: '  maya.builds ' } });
    fireEvent.blur(username);
    expect(mine.saveDetails).toHaveBeenCalledWith({ username: 'maya.builds' });
    expect((await screen.findByRole('status')).textContent).toBe('Saved');
    // Emptied, it is cleared rather than kept as spaces.
    const phone = screen.getByLabelText('Phone');
    fireEvent.change(phone, { target: { value: '   ' } });
    fireEvent.blur(phone);
    expect(mine.saveDetails).toHaveBeenLastCalledWith({ phone: null });
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe('Saved'));
  });

  it('says in Proovd’s own words when something could not be kept', async () => {
    const mine = account({ saveDetails: vi.fn(async () => { throw new Error('That username is taken.'); }) });
    render(<Head value={mine} />);
    fireEvent.click(picture());
    const username = screen.getByLabelText('Username');
    fireEvent.change(username, { target: { value: 'taken' } });
    fireEvent.blur(username);
    expect((await screen.findByRole('alert')).textContent).toBe('That username is taken.');
    expect(screen.getByRole('status').textContent).toBe('');
  });

  it('switches a kind of news off and on as its box is pressed', async () => {
    const mine = account({ preferences: { ...FOUNDER_NOTIFICATIONS_ALL_ON, posts: false } });
    render(<Head value={mine} />);
    fireEvent.click(picture());
    const boxes = screen.getAllByRole('checkbox') as HTMLInputElement[];
    expect(boxes.map(box => box.checked)).toEqual([true, true, false, true]);
    fireEvent.click(boxes[0]!);
    expect(mine.setPreference).toHaveBeenCalledWith('backers', false);
    fireEvent.click(boxes[2]!);
    expect(mine.setPreference).toHaveBeenLastCalledWith('posts', true);
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe('Saved'));
  });

  it('changes the picture to a photo cropped square, and signs out', async () => {
    const mine = account();
    render(<Head value={mine} />);
    fireEvent.click(picture());
    const file = screen.getByLabelText('Your picture') as HTMLInputElement;
    fireEvent.change(file, { target: { files: [new File(['x'], 'me.png', { type: 'image/png' })] } });
    await waitFor(() => expect(mine.saveDetails).toHaveBeenCalledWith({ avatar: 'data:image/webp;base64,AAAA' }));
    fireEvent.click(screen.getByRole('button', { name: 'Sign out' }));
    expect(mine.signOut).toHaveBeenCalledTimes(1);
  });

  it('says of the sample’s that they are example details', () => {
    render(<Head value={account({ sample: true })} />);
    fireEvent.click(picture());
    expect(screen.getByRole('status').textContent).toBe('Example details');
  });
});

describe('a Founder’s own account', () => {
  const feed = (rows: FounderNotificationView[], unread = rows.filter(item => !item.read).length) => ({ notifications: rows, unread, preferences: { ...FOUNDER_NOTIFICATIONS_ALL_ON } });
  const details = { name: 'Maya', username: 'maya', phone: null, dateOfBirth: null, avatar: 'preset:03', avatarSuggestion: null, affiliateMatches: null, affiliateType: null, affiliateTypes: null };
  let onAvatar: ReturnType<typeof vi.fn>;
  beforeEach(() => { onAvatar = vi.fn(); });
  const mount = () => renderHook(() => useFounderAccount('c-1', { enabled: true, faces: {}, onAvatar, onSignOut: () => undefined }));

  it('reads the list and their details from Proovd, and again when they come back to the page', async () => {
    const read = vi.spyOn(api, 'fetchFounderNotifications').mockResolvedValue(feed([row('n1', 'backer_new')]));
    vi.spyOn(api, 'fetchFounderDetails').mockResolvedValue({ details });
    const { result } = mount();
    await waitFor(() => expect(result.current.unread).toBe(1));
    expect(result.current.details).toEqual({ name: 'Maya', username: 'maya', phone: null, dateOfBirth: null, avatar: 'preset:03' });
    read.mockResolvedValue(feed([row('n2', 'threshold_reached'), row('n1', 'backer_new')]));
    act(() => { window.dispatchEvent(new Event('focus')); });
    await waitFor(() => expect(result.current.unread).toBe(2));
    expect(result.current.notifications.map(item => item.id)).toEqual(['n2', 'n1']);
  });

  it('asks again every half minute while the page is in view', async () => {
    vi.useFakeTimers();
    const read = vi.spyOn(api, 'fetchFounderNotifications').mockResolvedValue(feed([]));
    vi.spyOn(api, 'fetchFounderDetails').mockResolvedValue({ details });
    const { unmount } = mount();
    const first = read.mock.calls.length;
    await act(async () => { await vi.advanceTimersByTimeAsync(61_000); });
    expect(read.mock.calls.length).toBe(first + 2);
    unmount();
    await act(async () => { await vi.advanceTimersByTimeAsync(61_000); });
    expect(read.mock.calls.length).toBe(first + 2);
  });

  it('marks read at once on the page and tells Proovd, by id or all', async () => {
    vi.spyOn(api, 'fetchFounderNotifications').mockResolvedValue(feed([row('n1', 'backer_new'), row('n2', 'backer_new'), row('n3', 'backer_new', {}, true)]));
    vi.spyOn(api, 'fetchFounderDetails').mockResolvedValue({ details });
    const mark = vi.spyOn(api, 'markFounderNotificationsRead').mockResolvedValue({ unread: 1 });
    const { result } = mount();
    await waitFor(() => expect(result.current.unread).toBe(2));
    act(() => result.current.markRead(['n1']));
    expect(result.current.notifications.map(item => item.read)).toEqual([true, false, true]);
    expect(result.current.unread).toBe(1);
    expect(mark).toHaveBeenCalledWith('c-1', ['n1']);
    // One already read is not told again.
    act(() => result.current.markRead(['n3']));
    expect(mark).toHaveBeenCalledTimes(1);
    mark.mockResolvedValue({ unread: 0 });
    act(() => result.current.markRead());
    expect(result.current.unread).toBe(0);
    expect(mark).toHaveBeenLastCalledWith('c-1', undefined);
    await waitFor(() => expect(result.current.notifications.every(item => item.read)).toBe(true));
  });

  it('keeps a preference, and puts it back with Proovd’s words when it could not be kept', async () => {
    vi.spyOn(api, 'fetchFounderNotifications').mockResolvedValue(feed([]));
    vi.spyOn(api, 'fetchFounderDetails').mockResolvedValue({ details });
    const save = vi.spyOn(api, 'saveFounderNotificationPreferences').mockResolvedValue({ preferences: { ...FOUNDER_NOTIFICATIONS_ALL_ON, posts: false } });
    const { result } = mount();
    await waitFor(() => expect(result.current.details).not.toBeNull());
    await act(() => result.current.setPreference('posts', false));
    expect(save).toHaveBeenCalledWith('c-1', { posts: false });
    expect(result.current.preferences.posts).toBe(false);
    save.mockRejectedValue(new api.FounderRequestError({ error: 'invalid', status: 400, title: 'Not saved', whatHappened: 'Each notification setting is either on or off.', next: '' }));
    let said = '';
    await act(async () => { await result.current.setPreference('backers', false).catch((error: Error) => { said = error.message; }); });
    expect(said).toBe('Each notification setting is either on or off.');
    expect(result.current.preferences.backers).toBe(true);
  });

  it('keeps their details, and shows a changed picture on the page', async () => {
    vi.spyOn(api, 'fetchFounderNotifications').mockResolvedValue(feed([]));
    vi.spyOn(api, 'fetchFounderDetails').mockResolvedValue({ details });
    const save = vi.spyOn(api, 'saveFounderDetails').mockResolvedValue({ details: { ...details, username: 'maya.builds', avatar: 'preset:07' } });
    const { result } = mount();
    await waitFor(() => expect(result.current.details).not.toBeNull());
    await act(() => result.current.saveDetails({ username: 'maya.builds' }));
    expect(save).toHaveBeenCalledWith('c-1', { username: 'maya.builds' });
    expect(result.current.details?.username).toBe('maya.builds');
    expect(onAvatar).not.toHaveBeenCalled();
    await act(() => result.current.saveDetails({ avatar: 'preset:07' }));
    expect(onAvatar).toHaveBeenCalledWith('/assets/avatars/avatar-07.webp');
  });
});

describe('the sample campaign’s account', () => {
  const mount = () => renderHook(() => useSampleAccount('reference', { enabled: true, onSignOut: () => undefined }));

  it('has sample news two weeks in, the newest three unread, about the sample’s own creators', () => {
    const rows = sampleNotifications(NOW, HOME_CREATORS);
    expect(rows.map(item => [item.kind, item.read])).toEqual([
      ['backer_new', false], ['affiliate_accepted', false], ['post_approved', false],
      ['backer_new', true], ['post_submitted', true], ['threshold_reached', true], ['backer_canceled', true], ['payouts_ready', true],
    ]);
    // Newest first, and every affiliate named is one the sample shows, with their picture to hand.
    expect(rows.map(item => Date.parse(item.createdAt))).toEqual([...rows.map(item => Date.parse(item.createdAt))].sort((a, b) => b - a));
    const { result } = mount();
    expect(result.current.sample).toBe(true);
    expect(result.current.unread).toBe(3);
    for (const item of result.current.notifications.filter(entry => entry.detail.associationId)) {
      expect(result.current.faces[item.detail.associationId!]).toMatch(/^\/assets\/founder-home\//);
      expect(HOME_CREATORS.some(creator => creator.name === item.detail.who)).toBe(true);
    }
    // A preview says it of the Founder's own creators.
    const own = renderHook(() => useSampleAccount('reference', { enabled: true, cast: { creators: [{ id: 'x', name: '@mine', image: '/mine.webp' }], firstName: 'Dana' }, onSignOut: () => undefined }));
    expect(own.result.current.notifications.find(item => item.kind === 'affiliate_accepted')!.detail.who).toBe('@mine');
    expect(own.result.current.details?.name).toBe('Dana');
  });

  it('keeps what is read and what is changed for the visit, and never reaches Proovd', async () => {
    const calls = [
      vi.spyOn(api, 'fetchFounderNotifications'),
      vi.spyOn(api, 'markFounderNotificationsRead'),
      vi.spyOn(api, 'saveFounderNotificationPreferences'),
      vi.spyOn(api, 'saveFounderDetails'),
    ];
    const { result, unmount } = mount();
    act(() => result.current.markRead(['sample-backer-3']));
    expect(result.current.unread).toBe(2);
    act(() => result.current.markRead());
    expect(result.current.unread).toBe(0);
    await act(() => result.current.setPreference('payouts', false));
    await act(() => result.current.saveDetails({ username: 'someone.else' }));
    expect(result.current.preferences.payouts).toBe(false);
    expect(result.current.details?.username).toBe('someone.else');
    // Still there after a reload in the same visit.
    unmount();
    const again = mount();
    expect(again.result.current.unread).toBe(0);
    expect(again.result.current.preferences.payouts).toBe(false);
    expect(again.result.current.details?.username).toBe('someone.else');
    for (const call of calls) expect(call).not.toHaveBeenCalled();
  });
});

describe('on the homepage itself', () => {
  const open = (path: string) => {
    const router = createMemoryRouter(
      [{ path: 'campaigns/:campaignId/home', element: <FounderHome /> }, { path: 'signin', element: <p>Sign in page</p> }],
      { initialEntries: [path] },
    );
    render(<RouterProvider router={router} />);
    return router;
  };

  it('shows a Founder what Proovd has for them, and signs them out from their settings', async () => {
    vi.spyOn(api, 'fetchWorkspace').mockResolvedValue({ workspace: { businessName: 'Maya Labs' } } as never);
    vi.spyOn(api, 'fetchFounderDetails').mockResolvedValue({ details: { name: 'Maya', username: 'maya', phone: null, dateOfBirth: null, avatar: 'preset:03', avatarSuggestion: null } } as never);
    vi.spyOn(api, 'fetchCreatorPosts').mockResolvedValue({ posts: [] } as never);
    vi.spyOn(api, 'fetchMatches').mockResolvedValue({ matches: [{ associationId: 'a-1', handle: '@cam', photo: '/x/cam.webp', platform: 'youtube', state: 'matched' }] } as never);
    const read = vi.spyOn(api, 'fetchFounderNotifications').mockResolvedValue({
      notifications: [row('n1', 'affiliate_accepted', { who: '@cam', associationId: 'a-1' }), row('n2', 'backer_new', { who: 'jo@example.com' }, true)],
      unread: 1,
      preferences: { ...FOUNDER_NOTIFICATIONS_ALL_ON },
    });
    const mark = vi.spyOn(api, 'markFounderNotificationsRead').mockResolvedValue({ unread: 0 });
    const router = open('/campaigns/c-1/home');
    await waitFor(() => expect(document.querySelector('.home__bell-count')?.textContent).toBe('1'));
    expect(read).toHaveBeenCalledWith('c-1');
    fireEvent.click(bell());
    // The affiliate's own picture, from the campaign's matches.
    expect(document.querySelector('.home-news__row img')!.getAttribute('src')).toBe('/x/cam.webp');
    expect(mark).toHaveBeenCalledWith('c-1', ['n1']);
    await waitFor(() => expect(document.querySelector('.home__bell-count')).toBeNull());
    fireEvent.click(screen.getByRole('button', { name: 'Close notifications' }));

    fireEvent.click(picture());
    fireEvent.click(screen.getByRole('button', { name: 'Sign out' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/signin'));
  });

  it('shows the sample campaign sample news, and asks Proovd for none of it', () => {
    const read = vi.spyOn(api, 'fetchFounderNotifications');
    const mark = vi.spyOn(api, 'markFounderNotificationsRead');
    open('/campaigns/reference/home');
    expect(document.querySelector('.home__bell-count')!.textContent).toBe('3');
    fireEvent.click(bell());
    expect(document.querySelectorAll('.home-news__row')).toHaveLength(8);
    expect(document.querySelectorAll('.home-news__row[data-new]')).toHaveLength(3);
    expect(document.querySelector('.home__bell-count')).toBeNull();
    expect(read).not.toHaveBeenCalled();
    expect(mark).not.toHaveBeenCalled();
    expect(JSON.parse(window.sessionStorage.getItem('proovd:founder-home:reference:account')!).read).toEqual(['sample-backer-3', 'sample-accepted', 'sample-approved']);
  });
});
