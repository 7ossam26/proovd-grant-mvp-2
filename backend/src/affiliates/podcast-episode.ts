/**
 * A podcast episode an affiliate hands in, read for its card on a Founder's dashboard (2026-12-02, the owner: "remove
 * the title and caption and grab them automatically from spotify and make sure has the min time", and "I just need the
 * outside thing to have a play button and that plays or stops the pod").
 *
 * Spotify's own embed of an episode says its title, its show, how long it is and when it came out, but gives only a
 * half-minute preview of its sound. The show's public feed has the whole episode, and Apple's podcast directory names
 * it for each episode: the same episode is found there by its show's name and its title. A link to Apple's own page
 * of an episode is read from Apple alone.
 */
import { refusedTarget } from './public-web.js';

/** An episode as it is kept on the post it was handed in as. */
export interface KeptEpisode {
  title: string;
  /** The show it is an episode of: `Machine Learning Street Talk (MLST)`. */
  show: string | null;
  /** How long it runs. */
  seconds: number | null;
  /** The whole episode's sound, from its show's own feed; null where it was not found. */
  audio: string | null;
  /** Its art, or its show's. */
  art: string | null;
  releasedAt: string | null;
}

const object = (value: unknown): Record<string, unknown> => (value && typeof value === 'object' ? (value as Record<string, unknown>) : {});
const text = (value: unknown, most = 300): string | null => (typeof value === 'string' && value.trim() ? value.trim().slice(0, most) : null);
const when = (value: unknown): string | null => (typeof value === 'string' && Number.isFinite(Date.parse(value)) ? new Date(value).toISOString() : null);
const secondsOf = (milliseconds: unknown): number | null =>
  typeof milliseconds === 'number' && Number.isFinite(milliseconds) && milliseconds > 0 && milliseconds < 86_400_000 ? Math.round(milliseconds / 1000) : null;

/** A public https address no longer than an address is, or null. */
function publicAddress(value: unknown): string | null {
  if (typeof value !== 'string' || value.length > 2048) return null;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password && !refusedTarget(url.toString()) ? url.toString() : null;
  } catch {
    return null;
  }
}

/** A show's name, or an episode's title, as it is compared: case, punctuation and spacing aside. */
export const plainTitle = (value: string | null | undefined): string => (value ?? '').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

/** The episode a Spotify link is to, by its id; null for anything else (a show, a track). */
export function spotifyEpisodeId(raw: string): string | null {
  try {
    const url = new URL(raw);
    if (url.hostname !== 'open.spotify.com') return null;
    return /^\/(?:intl-[a-z-]+\/)?episode\/([A-Za-z0-9]{22})(?:\/|$)/.exec(url.pathname)?.[1] ?? null;
  } catch {
    return null;
  }
}

/** The show and episode an Apple Podcasts link is to; null for anything else. */
export function appleEpisodeAddress(raw: string): { show: string; episode: string } | null {
  try {
    const url = new URL(raw);
    if (url.hostname !== 'podcasts.apple.com') return null;
    const show = /\/id(\d{3,15})(?:\/|$)/.exec(url.pathname)?.[1];
    const episode = url.searchParams.get('i');
    return show && episode && /^\d{3,20}$/.test(episode) ? { show, episode } : null;
  } catch {
    return null;
  }
}

/** Whether a post's link is one episode's, on Spotify or Apple. */
export const isEpisodeAddress = (raw: string): boolean => spotifyEpisodeId(raw) !== null || appleEpisodeAddress(raw) !== null;

/** What Spotify's embed of one episode says of it; null where the page is not an episode's. */
export function readSpotifyEpisode(html: string): Omit<KeptEpisode, 'audio'> | null {
  const raw = /<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/.exec(html)?.[1];
  if (!raw) return null;
  let entity: Record<string, unknown>;
  try {
    entity = object(object(object(object(object(JSON.parse(raw)).props).pageProps).state).data).entity as Record<string, unknown>;
  } catch {
    return null;
  }
  entity = object(entity);
  const title = text(entity['name']) ?? text(entity['title']);
  if (entity['type'] !== 'episode' || !title) return null;
  // The largest of its pictures: the episode's own, else its show's.
  const largest = (value: unknown): string | null => {
    const all = (Array.isArray(value) ? value : []).map(object).sort((a, b) => Number(b['maxWidth'] ?? 0) - Number(a['maxWidth'] ?? 0));
    return all.map((entry) => publicAddress(entry['url'])).find((url): url is string => url !== null) ?? null;
  };
  return {
    title,
    show: text(entity['subtitle']),
    seconds: secondsOf(entity['duration']),
    art: largest(object(entity['visualIdentity'])['image']) ?? largest(entity['relatedEntityCoverArt']),
    releasedAt: when(object(entity['releaseDate'])['isoString']),
  };
}

/**
 * One episode in what Apple's lookup of a show answers: the one with this id, or else the one with this title. With
 * its whole sound, how long it runs, and its art. Null where none is it.
 */
export function readAppleEpisode(json: unknown, wanted: { id?: string; title?: string | null }): KeptEpisode | null {
  const entries = (Array.isArray(object(json)['results']) ? (object(json)['results'] as unknown[]) : []).map(object);
  const show = entries.find((entry) => entry['wrapperType'] === 'track' && entry['kind'] === 'podcast');
  const episodes = entries.filter((entry) => entry['wrapperType'] === 'podcastEpisode');
  const title = plainTitle(wanted.title);
  const found = (wanted.id ? episodes.find((entry) => String(entry['trackId']) === wanted.id) : undefined)
    ?? (title ? episodes.find((entry) => plainTitle(text(entry['trackName'])) === title) : undefined);
  const name = found ? text(found['trackName']) : null;
  if (!found || !name) return null;
  const art = [found['artworkUrl600'], found['artworkUrl160'], show?.['artworkUrl600']].map(publicAddress).find((url): url is string => url !== null) ?? null;
  return {
    title: name,
    show: text(found['collectionName']) ?? (show ? text(show['collectionName']) : null),
    seconds: secondsOf(found['trackTimeMillis']),
    audio: publicAddress(found['episodeUrl']),
    art,
    releasedAt: when(found['releaseDate']),
  };
}

/** An episode as it was kept, or null where what is held is not one. */
export function keptEpisode(held: unknown): KeptEpisode | null {
  const value = object(held);
  const title = text(value['title']);
  if (!title) return null;
  return {
    title,
    show: text(value['show']),
    seconds: typeof value['seconds'] === 'number' && value['seconds'] > 0 ? Math.round(value['seconds']) : null,
    audio: publicAddress(value['audio']),
    art: publicAddress(value['art']),
    releasedAt: when(value['releasedAt']),
  };
}
