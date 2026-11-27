/**
 * Spotify's Web API, for the whole list of a podcast's episodes (2026-11-19).
 *
 * Spotify's public embed of a show names its latest episode and no more
 * (`showcase.ts`). The list is in the Web API, which answers a developer
 * app's key: with `SPOTIFY_CLIENT_ID` and `SPOTIFY_CLIENT_SECRET` set, a
 * Spotify show's latest episodes are listed from there, newest first, and a
 * Founder hears them in Spotify's own player. Unset, or whenever Spotify
 * turns the key down, the show is looked for on Apple Podcasts as before, and
 * Admin is told why in the listing's note.
 *
 * What Spotify asks of such a key (checked 2026-11-19): since February 2026 an
 * app in Development Mode answers only while its owner has Spotify Premium,
 * and Spotify has said it is moving away from this way of signing in (the
 * client-credentials flow) for catalogue data. So a refusal is expected one
 * day. It is never an error a Founder or Admin meets, only a fallback.
 *
 * Only addresses built here are called: Spotify's token endpoint, and
 * `api.spotify.com/v1/shows/{id}` and its episodes, for an id checked to be
 * one. The key goes only to the token endpoint and the token only to the API;
 * neither is logged or passed on.
 */

import { SPOTIFY_STILL } from './showcase-shape.js';

/** As many of a show's episodes as are listed: its latest, as many as Apple's directory gives. */
export const MOST_SPOTIFY_EPISODES = 200;
/** As many as Spotify gives in one page of a show's episodes. */
const PAGE = 50;
const WAIT_MS = 8000;
/** A token is taken anew this long before Spotify says it runs out. */
const EARLY_MS = 60_000;
const TOKEN_URL = 'https://accounts.spotify.com/api/token';
const API = 'https://api.spotify.com/v1';
const SPOTIFY_ID = /^[A-Za-z0-9]{22}$/;

export interface SpotifyKeys {
  clientId: string;
  clientSecret: string;
  /** The country whose catalogue is read, as two letters: Spotify lists nothing for an app that names none. */
  market: string;
}

/** How the server reaches Spotify. Its own so a test can stand in for the network. */
export type SpotifyFetch = (
  url: string,
  init: { method: 'GET' | 'POST'; headers: Record<string, string>; body?: string },
) => Promise<{ ok: boolean; status: number; text: () => Promise<string> }>;

export interface SpotifyEpisode {
  id: string;
  title: string | null;
  releasedAt: string | null;
  /** Its own art on Spotify's picture host, sized for a list; null where it has none of its own. */
  art: string | null;
}

export interface SpotifyShow {
  id: string;
  description?: string | null;
  name: string | null;
  /** The show's art, largest first, by its addresses. */
  art: string[];
  /** The show's art sized for a list, for an episode with none of its own. */
  still: string | null;
  /** How many episodes Spotify says it has in all. */
  count: number | null;
  /** Its latest episodes, newest first. */
  episodes: SpotifyEpisode[];
}

/** A show, or why Spotify's list of its episodes could not be read, said so it follows "because". */
export type SpotifyAnswer = { ok: true; show: SpotifyShow } | { ok: false; why: string };

export interface SpotifyApi {
  show(id: string): Promise<SpotifyAnswer>;
}

const NO_ANSWER = 'Spotify did not answer';
const WAIT = 'Spotify asked Proovd to wait before asking again';

/** What Spotify said when it refused, in its own words, as plain text and short. */
function saidBy(json: unknown): string | null {
  const body = record(json);
  const nested = record(body?.['error']);
  const said = [nested?.['message'], body?.['error_description'], typeof body?.['error'] === 'string' ? body['error'] : null]
    .find((value): value is string => typeof value === 'string' && value.trim() !== '');
  if (!said) return null;
  // eslint-disable-next-line no-control-regex
  return said.replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 160);
}

const turnedDown = (said: string | null): string => `Spotify turned Proovd’s key down${said ? ` (“${said}”)` : ''}`;

function record(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
}

const text = (value: unknown): string | null => (typeof value === 'string' && value.trim() ? value.trim().replace(/\s+/g, ' ') : null);
const count = (value: unknown): number | null => (typeof value === 'number' && Number.isInteger(value) && value >= 0 ? value : null);

/** `2026-11-15`, `2026-11` or `2026`, as Spotify dates an episode, as an instant. */
function released(value: unknown): string | null {
  if (typeof value !== 'string' || !/^\d{4}(-\d{2}(-\d{2})?)?$/.test(value)) return null;
  const time = Date.parse(value.length === 4 ? `${value}-01-01` : value.length === 7 ? `${value}-01` : value);
  return Number.isFinite(time) ? new Date(time).toISOString() : null;
}

/** Spotify's pictures of a show or episode, largest first, by their addresses. */
function pictures(value: unknown): { url: string; width: number }[] {
  return (Array.isArray(value) ? value : [])
    .map((entry) => record(entry))
    .filter((entry): entry is Record<string, unknown> => entry !== null && typeof entry['url'] === 'string' && entry['url'].startsWith('https://'))
    .map((entry) => ({ url: entry['url'] as string, width: typeof entry['width'] === 'number' ? entry['width'] : 0 }))
    .sort((a, b) => b.width - a.width);
}

/** The one sized for a list: the smallest that is not a thumbnail, on Spotify's own picture host. */
function listSized(value: unknown): string | null {
  const drawable = pictures(value).filter((picture) => SPOTIFY_STILL.test(picture.url));
  const fit = [...drawable].reverse().find((picture) => picture.width === 0 || picture.width >= 200);
  return (fit ?? drawable[0])?.url ?? null;
}

function episodeOf(value: unknown): SpotifyEpisode | null {
  // Spotify answers null in place of an episode it cannot give in that country.
  const entry = record(value);
  const id = entry && typeof entry['id'] === 'string' && SPOTIFY_ID.test(entry['id']) ? entry['id'] : null;
  if (!entry || !id) return null;
  return { id, title: text(entry['name']), releasedAt: released(entry['release_date']), art: listSized(entry['images']) };
}

/** One page of a show's episodes: those Spotify gives, how many places the page held, and how many the show has. */
function pageOf(value: unknown): { episodes: SpotifyEpisode[]; length: number; total: number | null } {
  const page = record(value);
  const items = Array.isArray(page?.['items']) ? (page['items'] as unknown[]) : [];
  return { episodes: items.map(episodeOf).filter((episode): episode is SpotifyEpisode => episode !== null), length: items.length, total: count(page?.['total']) };
}

/** Whether a page of episodes runs oldest first, as a serial show's may. */
function oldestFirst(episodes: readonly SpotifyEpisode[]): boolean {
  const dated = episodes.filter((episode) => episode.releasedAt !== null);
  return dated.length >= 2 && dated[0]!.releasedAt! < dated[dated.length - 1]!.releasedAt!;
}

/** A call that gives up, and never throws: null is "it did not answer". */
async function call(fetcher: SpotifyFetch, url: string, init: Parameters<SpotifyFetch>[1]): Promise<{ ok: boolean; status: number; json: unknown } | null> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const response = await Promise.race([
      fetcher(url, init),
      new Promise<null>((resolve) => {
        timer = setTimeout(() => resolve(null), WAIT_MS);
      }),
    ]);
    if (!response) return null;
    const body = await response.text().catch(() => '');
    let json: unknown = null;
    try {
      json = body ? JSON.parse(body) : null;
    } catch {
      json = null;
    }
    return { ok: response.ok, status: response.status, json };
  } catch {
    return null;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

const networkFetch: SpotifyFetch = (url, init) => fetch(url, { ...init, redirect: 'error' });

export interface SpotifyApiOptions {
  fetch?: SpotifyFetch;
  now?: () => number;
  /** Told when Spotify refuses, with why, so whoever runs Proovd can see it. Never given the key or a token. */
  warn?: (message: string) => void;
}

/** Spotify's Web API, read with Proovd's own key. Holds one token at a time, taken anew before it runs out. */
export function createSpotifyApi(keys: SpotifyKeys, options: SpotifyApiOptions = {}): SpotifyApi {
  const fetcher = options.fetch ?? networkFetch;
  const now = options.now ?? Date.now;
  const market = /^[A-Z]{2}$/.test(keys.market) ? keys.market : 'US';
  let held: { token: string; until: number } | null = null;
  let asking: Promise<{ token: string } | { why: string }> | null = null;

  async function askForToken(): Promise<{ token: string } | { why: string }> {
    const basic = Buffer.from(`${keys.clientId}:${keys.clientSecret}`).toString('base64');
    const answer = await call(fetcher, TOKEN_URL, {
      method: 'POST',
      headers: { authorization: `Basic ${basic}`, 'content-type': 'application/x-www-form-urlencoded', accept: 'application/json' },
      body: 'grant_type=client_credentials',
    });
    if (!answer) return { why: NO_ANSWER };
    const body = record(answer.json);
    const token = typeof body?.['access_token'] === 'string' && body['access_token'] ? body['access_token'] : null;
    if (!answer.ok || !token) return { why: answer.status === 429 ? WAIT : answer.status >= 500 ? NO_ANSWER : turnedDown(saidBy(answer.json)) };
    const seconds = typeof body?.['expires_in'] === 'number' && body['expires_in'] > 0 ? body['expires_in'] : 3600;
    held = { token, until: now() + seconds * 1000 };
    return { token };
  }

  /** The token held, or a new one; one request for it at a time. */
  async function token(): Promise<{ token: string } | { why: string }> {
    if (held && held.until - EARLY_MS > now()) return { token: held.token };
    asking ??= askForToken().finally(() => {
      asking = null;
    });
    return asking;
  }

  async function get(path: string): Promise<{ json: unknown } | { why: string }> {
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const bearer = await token();
      if ('why' in bearer) return bearer;
      const answer = await call(fetcher, `${API}${path}`, { method: 'GET', headers: { authorization: `Bearer ${bearer.token}`, accept: 'application/json' } });
      if (!answer) return { why: NO_ANSWER };
      if (answer.ok) return { json: answer.json };
      // A token Spotify stopped taking before its time: once more, with a new one.
      if (answer.status === 401 && attempt === 0) {
        held = null;
        continue;
      }
      if (answer.status === 400 || answer.status === 404) return { why: `Spotify does not list that show for listeners in ${market}` };
      if (answer.status === 429) return { why: WAIT };
      if (answer.status === 401 || answer.status === 403) return { why: turnedDown(saidBy(answer.json)) };
      return { why: NO_ANSWER };
    }
    return { why: NO_ANSWER };
  }

  async function readShow(id: string): Promise<SpotifyAnswer> {
    if (!SPOTIFY_ID.test(id)) return { ok: false, why: `Spotify does not list that show for listeners in ${market}` };
    const found = await get(`/shows/${id}?market=${market}`);
    if ('why' in found) return { ok: false, why: found.why };
    const show = record(found.json);
    if (!show) return { ok: false, why: NO_ANSWER };

    // The show comes with its first page of episodes. Where it does not, that page is asked for on its own.
    let first = pageOf(show['episodes']);
    if (first.length === 0 && (count(show['total_episodes']) ?? 0) > 0) {
      const asked = await get(`/shows/${id}/episodes?market=${market}&limit=${PAGE}&offset=0`);
      if (!('why' in asked)) first = pageOf(asked.json);
    }
    const total = first.total ?? count(show['total_episodes']) ?? first.length;
    // A show that lists its oldest first, as a serial show may, is read from its end.
    const fromEnd = oldestFirst(first.episodes);
    const from = fromEnd ? Math.max(first.length, total - MOST_SPOTIFY_EPISODES) : first.length;
    const to = fromEnd ? total : Math.min(total, MOST_SPOTIFY_EPISODES);
    const offsets: number[] = [];
    for (let at = from; at < to; at += PAGE) offsets.push(at);
    const pages = await Promise.all(offsets.map((at) => get(`/shows/${id}/episodes?market=${market}&limit=${PAGE}&offset=${at}`)));
    const all = [...first.episodes];
    // A page that did not come is left out: the rest are still the show's.
    for (const page of pages) if (!('why' in page)) all.push(...pageOf(page.json).episodes);
    const seen = new Set<string>();
    const episodes = all
      .filter((episode) => {
        if (seen.has(episode.id)) return false;
        seen.add(episode.id);
        return true;
      })
      .sort((a, b) => (b.releasedAt ?? '').localeCompare(a.releasedAt ?? ''))
      .slice(0, MOST_SPOTIFY_EPISODES);
    if (episodes.length === 0) return { ok: false, why: `Spotify lists no episodes of that show for listeners in ${market}` };
    return {
      ok: true,
      show: {
        id,
        name: text(show['name']),
        ...(show['id'] === id && typeof show['description'] === 'string' ? { description: show['description'] } : {}),
        art: pictures(show['images']).map((picture) => picture.url),
        still: listSized(show['images']),
        count: count(show['total_episodes']) ?? first.total,
        episodes,
      },
    };
  }

  return {
    async show(id) {
      const answer = await readShow(id);
      if (!answer.ok) options.warn?.(`Spotify’s list of a show’s episodes was not read: ${answer.why}.`);
      return answer;
    },
  };
}
