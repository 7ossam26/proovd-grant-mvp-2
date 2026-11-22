/**
 * Where somebody last was, kept in this browser, so signing in again opens
 * that page instead of the account's front door.
 *
 * Kept per account, under a short fingerprint of the address rather than the
 * address itself: a shared browser must not open one person's last page for
 * the next person, and the storage should not hold a readable email.
 *
 * It decides a destination and nothing else. The page it names still passes
 * its own guard and its own server checks when it opens.
 */

const KEY = 'proovd:last-place';

/** Addresses that are doors rather than places: never worth coming back to. */
const DOORS = new Set(['/', '/signin', '/admin/signin', '/reset-password', '/campaigns']);

function fingerprint(email: string): string {
  let hash = 5381;
  for (const char of email.trim().toLowerCase()) {
    hash = ((hash << 5) + hash + char.charCodeAt(0)) | 0;
  }
  return (hash >>> 0).toString(36);
}

function read(): Record<string, string> {
  try {
    const raw = window.localStorage.getItem(KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : null;
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, string>) : {};
  } catch {
    return {};
  }
}

const samePagePath = (path: unknown): path is string =>
  typeof path === 'string' &&
  path.startsWith('/') &&
  !path.startsWith('//') &&
  !path.startsWith('/\\');

export function rememberPlace(email: string, path: string): void {
  if (!samePagePath(path) || DOORS.has(path.split('?')[0] ?? path)) return;
  try {
    const places = read();
    // The demo is a visit, not a place: coming back opens the dashboard it leaves to.
    places[fingerprint(email)] = path.replace(/\/home\/practice(?=$|\?)/, '/home');
    window.localStorage.setItem(KEY, JSON.stringify(places));
  } catch {
    // Private windows and blocked storage: signing in opens the front door.
  }
}

export function lastPlace(email: string): string | null {
  const path = read()[fingerprint(email)];
  return samePagePath(path) ? path : null;
}
