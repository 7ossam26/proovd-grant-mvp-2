/**
 * Spotify's Web API, read with Proovd's own key (2026-11-19): a show's latest
 * episodes, newest first; the key's token held, and taken anew; and why, in
 * words, when Spotify turns the key down. No network: Spotify is a stand-in
 * that answers with the shapes its Web API documents.
 */

import { describe, expect, it } from 'vitest';
import { createSpotifyApi, type SpotifyFetch } from '../affiliates/spotify-api.js';

const SHOW = '2MAi0BvDc6GTFvKFPXnkCL';
const KEYS = { clientId: 'test-client-id', clientSecret: 'test-client-secret', market: 'US' };
const TOKEN_URL = 'https://accounts.spotify.com/api/token';

/** Spotify's pictures of one thing, largest first, as its Web API names them: 40 hex digits on i.scdn.co. */
const images = (n: number) => {
  const tail = n.toString(16).padStart(24, '0');
  return [
    { url: `https://i.scdn.co/image/ab6765630000ba8a${tail}`, width: 640, height: 640 },
    { url: `https://i.scdn.co/image/ab67656300005f1f${tail}`, width: 300, height: 300 },
    { url: `https://i.scdn.co/image/ab6765630000f68d${tail}`, width: 64, height: 64 },
  ];
};
/** The id of an episode, by how many before the newest it is. */
const episodeId = (back: number) => `ep${String(back).padStart(20, '0')}`;
/** The day an episode came out, by how many before the newest it is: one a day, the newest on 19 November. */
const day = (back: number) => new Date(Date.UTC(2026, 10, 19) - back * 86_400_000).toISOString().slice(0, 10);

type Asked = { url: string; method: string; authorization: string | undefined; body: string | undefined };
const reply = (status: number, body: unknown) => ({ ok: status >= 200 && status < 300, status, text: async () => JSON.stringify(body) });

/** A stand-in for Spotify: a show with this many episodes, every other one with art of its own. */
function spotify({ total, oldestFirst = false }: { total: number; oldestFirst?: boolean }): { fetch: SpotifyFetch; asked: Asked[] } {
  const asked: Asked[] = [];
  let tokens = 0;
  const newestFirst = Array.from({ length: total }, (_, back) => ({
    id: episodeId(back),
    name: `Episode ${total - back}`,
    release_date: day(back),
    release_date_precision: 'day',
    images: back % 2 === 1 ? images(back) : [],
    type: 'episode',
  }));
  const listed = oldestFirst ? [...newestFirst].reverse() : newestFirst;
  const page = (offset: number, limit: number) => ({ limit, offset, total, items: listed.slice(offset, offset + limit) });
  const fetch: SpotifyFetch = async (url, init) => {
    asked.push({ url, method: init.method, authorization: init.headers['authorization'], body: init.body });
    if (url === TOKEN_URL) {
      tokens += 1;
      return reply(200, { access_token: `token-${tokens}`, token_type: 'Bearer', expires_in: 3600 });
    }
    const parsed = new URL(url);
    if (parsed.pathname === `/v1/shows/${SHOW}`) return reply(200, { id: SHOW, name: '  Money   Talks ', description: 'Spotify weekly listeners: 4000.', images: images(999), total_episodes: total, episodes: page(0, 50) });
    if (parsed.pathname === `/v1/shows/${SHOW}/episodes`) return reply(200, page(Number(parsed.searchParams.get('offset')), Number(parsed.searchParams.get('limit'))));
    return reply(404, { error: { status: 404, message: 'Non existing id' } });
  };
  return { fetch, asked };
}

/** A stand-in for Spotify that answers the key, or the API, with what it is told to. */
function answering(token: [number, unknown] | null, api: [number, unknown] | 'throw'): { fetch: SpotifyFetch; asked: string[] } {
  const asked: string[] = [];
  const fetch: SpotifyFetch = async (url) => {
    asked.push(url);
    if (url === TOKEN_URL) return token ? reply(...token) : reply(200, { access_token: 'token-1', token_type: 'Bearer', expires_in: 3600 });
    if (api === 'throw') throw new Error('socket hang up');
    return reply(...api);
  };
  return { fetch, asked };
}

describe('a show’s episodes, from Spotify’s Web API', () => {
  it('lists a show’s latest 200, newest first, asking Spotify for a token once and only its own addresses', async () => {
    const { fetch, asked } = spotify({ total: 441 });
    const api = createSpotifyApi(KEYS, { fetch, now: () => 0 });
    const answer = await api.show(SHOW);
    if (!answer.ok) throw new Error(answer.why);
    expect(answer.show).toMatchObject({ id: SHOW, name: 'Money Talks', count: 441, description: 'Spotify weekly listeners: 4000.' });
    // The show's art, largest first, and the one sized for a list: the smallest that is not a thumbnail.
    expect(answer.show.art).toEqual(images(999).map((picture) => picture.url));
    expect(answer.show.still).toBe(images(999)[1]!.url);
    expect(answer.show.episodes).toHaveLength(200);
    expect(answer.show.episodes[0]).toEqual({ id: episodeId(0), title: 'Episode 441', releasedAt: '2026-11-19T00:00:00.000Z', art: null });
    expect(answer.show.episodes[1]).toEqual({ id: episodeId(1), title: 'Episode 440', releasedAt: '2026-11-18T00:00:00.000Z', art: images(1)[1]!.url });
    expect(answer.show.episodes[199]!.title).toBe('Episode 242');

    // The key goes only to the token endpoint, the token only to the API, for the show's country.
    expect(asked.map((call) => call.url)).toEqual([
      TOKEN_URL,
      `https://api.spotify.com/v1/shows/${SHOW}?market=US`,
      `https://api.spotify.com/v1/shows/${SHOW}/episodes?market=US&limit=50&offset=50`,
      `https://api.spotify.com/v1/shows/${SHOW}/episodes?market=US&limit=50&offset=100`,
      `https://api.spotify.com/v1/shows/${SHOW}/episodes?market=US&limit=50&offset=150`,
    ]);
    expect(asked[0]).toEqual({
      url: TOKEN_URL,
      method: 'POST',
      authorization: `Basic ${Buffer.from('test-client-id:test-client-secret').toString('base64')}`,
      body: 'grant_type=client_credentials',
    });
    expect(asked.slice(1).every((call) => call.method === 'GET' && call.authorization === 'Bearer token-1' && call.body === undefined)).toBe(true);

    // A second show within the hour is read with the same token.
    expect((await api.show(SHOW)).ok).toBe(true);
    expect(asked.filter((call) => call.url === TOKEN_URL)).toHaveLength(1);
  });

  it('reads a show that lists its oldest first from its end, so the latest are the ones listed', async () => {
    const { fetch, asked } = spotify({ total: 230, oldestFirst: true });
    const answer = await createSpotifyApi(KEYS, { fetch }).show(SHOW);
    if (!answer.ok) throw new Error(answer.why);
    expect(asked.slice(2).map((call) => new URL(call.url).searchParams.get('offset'))).toEqual(['50', '100', '150', '200']);
    expect(answer.show.episodes.map((episode) => episode.title)).toEqual(Array.from({ length: 200 }, (_, back) => `Episode ${230 - back}`));
  });

  it('takes a new token when Spotify stops taking the one it gave, and before one runs out', async () => {
    const { fetch: base, asked } = spotify({ total: 3 });
    let turnedAway = false;
    const fetch: SpotifyFetch = async (url, init) => {
      if (!turnedAway && url.startsWith('https://api.spotify.com/')) {
        turnedAway = true;
        return reply(401, { error: { status: 401, message: 'The access token expired' } });
      }
      return base(url, init);
    };
    let clock = 0;
    const api = createSpotifyApi(KEYS, { fetch, now: () => clock });
    const first = await api.show(SHOW);
    expect(first.ok && first.show.episodes.map((episode) => episode.title)).toEqual(['Episode 3', 'Episode 2', 'Episode 1']);
    expect(asked.filter((call) => call.url === TOKEN_URL)).toHaveLength(2);
    expect(asked.at(-1)?.authorization).toBe('Bearer token-2');

    // Within a minute of the hour Spotify gave it, the token is taken anew.
    clock = 59 * 60_000 + 1_000;
    expect((await api.show(SHOW)).ok).toBe(true);
    expect(asked.filter((call) => call.url === TOKEN_URL)).toHaveLength(3);
    expect(asked.at(-1)?.authorization).toBe('Bearer token-3');
  });

  it('says why, in words, when Spotify turns the key down, and tells whoever runs Proovd without the key', async () => {
    const warned: string[] = [];
    const why = async (fetch: SpotifyFetch) => {
      const answer = await createSpotifyApi(KEYS, { fetch, warn: (message) => warned.push(message) }).show(SHOW);
      return answer.ok ? null : answer.why;
    };
    expect(await why(answering([400, { error: 'invalid_client', error_description: 'Invalid client' }], [200, {}]).fetch)).toBe('Spotify turned Proovd’s key down (“Invalid client”)');
    expect(await why(answering(null, [403, { error: { status: 403, message: 'Active premium subscription required for the owner of the app' } }]).fetch)).toBe(
      'Spotify turned Proovd’s key down (“Active premium subscription required for the owner of the app”)',
    );
    expect(await why(answering(null, [429, { error: { status: 429, message: 'API rate limit exceeded' } }]).fetch)).toBe('Spotify asked Proovd to wait before asking again');
    expect(await why(answering(null, [404, { error: { status: 404, message: 'Non existing id' } }]).fetch)).toBe('Spotify does not list that show for listeners in US');
    expect(await why(answering(null, [500, 'oops']).fetch)).toBe('Spotify did not answer');
    expect(await why(answering(null, 'throw').fetch)).toBe('Spotify did not answer');
    expect(await why(answering(null, [200, { id: SHOW, name: 'Quiet', images: [], total_episodes: 0, episodes: { total: 0, items: [] } }]).fetch)).toBe(
      'Spotify lists no episodes of that show for listeners in US',
    );
    expect(warned).toHaveLength(7);
    expect(warned[1]).toBe('Spotify’s list of a show’s episodes was not read: Spotify turned Proovd’s key down (“Active premium subscription required for the owner of the app”).');
    expect(warned.some((message) => message.includes('test-client-secret') || message.includes('token-1'))).toBe(false);
  });

  it('asks Spotify nothing for an id that is not a show’s, and keeps out what Spotify cannot give', async () => {
    const { fetch, asked } = answering(null, [200, {}]);
    const api = createSpotifyApi(KEYS, { fetch });
    expect(await api.show('../../me')).toEqual({ ok: false, why: 'Spotify does not list that show for listeners in US' });
    expect(asked).toEqual([]);

    // Spotify answers null for an episode it cannot give in that country, and an id that is not one is passed over.
    const odd = answering(null, [200, {
      id: SHOW,
      name: 'Money Talks',
      images: [{ url: 'http://i.scdn.co/image/insecure', width: 640 }, { url: 'https://elsewhere.example/art.jpg', width: 300 }],
      total_episodes: 3,
      episodes: { total: 3, items: [null, { id: 'not an id', name: 'Odd' }, { id: episodeId(2), name: 'Kept', release_date: '2026-11', images: [] }] },
    }]);
    const answer = await createSpotifyApi(KEYS, { fetch: odd.fetch }).show(SHOW);
    expect(answer).toEqual({
      ok: true,
      show: {
        id: SHOW,
        name: 'Money Talks',
        // Only https art is kept; and none here is Spotify's own still, so there is none for a list.
        art: ['https://elsewhere.example/art.jpg'],
        still: null,
        count: 3,
        episodes: [{ id: episodeId(2), title: 'Kept', releasedAt: '2026-11-01T00:00:00.000Z', art: null }],
      },
    });
  });
});
