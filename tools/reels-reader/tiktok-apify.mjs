import { randomUUID } from 'node:crypto';
import { collectTikTokChannel } from './tiktok-channel.mjs';

const api = 'https://api.apify.com/v2';
const actor = '/acts/serpdata~tiktok-profile-scraper';
const validId = value => typeof value === 'string' && /^[A-Za-z0-9]+$/.test(value);

// A disconnected synchronous call can leave a paid run alive. Recover only the run
// tagged by this import, then read its dataset without submitting another job.
async function recoverDataset(get, requestId, started) {
  let offset = 0;
  for (;;) {
    const list = await get(actor + '/runs?desc=1&limit=50&offset=' + offset);
    const runs = list?.data?.items;
    if (!Array.isArray(runs) || !runs.length) return null;
    for (let run of runs) {
      if (Date.parse(run.startedAt) < started - 60_000) return null;
      if (!validId(run.id) || !validId(run.defaultKeyValueStoreId)) continue;
      const input = await get('/key-value-stores/' + run.defaultKeyValueStoreId + '/records/INPUT');
      if (input?.proovdRequestId !== requestId) continue;
      const runId = run.id;
      while (['READY', 'RUNNING', 'TIMING-OUT', 'ABORTING'].includes(run?.status) && Date.now() - started < 3_660_000) {
        run = (await get('/actor-runs/' + runId + '?waitForFinish=60'))?.data;
      }
      if (run?.status !== 'SUCCEEDED' || !validId(run.defaultDatasetId)) return null;
      return get('/datasets/' + run.defaultDatasetId + '/items');
    }
    offset += runs.length;
    if (offset >= list.data.total || runs.length < 50) return null;
  }
}

/** One normal Actor run per public handle, with all public counters independent of the picker. */
export async function readApifyTikTok(handle, token, fetcher = fetch) {
  if (!token || typeof handle !== 'string' || !/^[\w.]{1,32}$/.test(handle)) return null;
  handle = handle.toLowerCase();
  const headers = { Authorization: 'Bearer ' + token };
  const requestId = randomUUID();
  const started = Date.now();
  const get = async path => {
    const response = await fetcher(api + path, { headers, redirect: 'error', signal: AbortSignal.timeout(75_000) });
    return response.ok ? response.json() : null;
  };
  let chunks;
  try {
    const response = await fetcher(api + actor + '/run-sync-get-dataset-items', {
      method: 'POST', headers: { ...headers, 'Content-Type': 'application/json' }, redirect: 'error',
      body: JSON.stringify({ profiles: ['@' + handle], maxVideosPerProfile: 10_000, proovdRequestId: requestId }),
      signal: AbortSignal.timeout(315_000),
    });
    if (response.ok) chunks = await response.json();
    else if (response.status !== 408 && response.status < 500) {
      console.warn('Apify TikTok account import returned HTTP', response.status);
      return null;
    }
  } catch { /* A lost response can still belong to a running job. */ }
  if (chunks === undefined) {
    try { chunks = await recoverDataset(get, requestId, started); }
    catch { return null; }
  }
  if (!Array.isArray(chunks) || !chunks.length) return null;
  const videos = [];
  let validChunks = true;
  for (const chunk of chunks) {
    if (!Array.isArray(chunk?.videos)) { validChunks = false; continue; }
    for (const video of chunk.videos) {
      videos.push({ id: video?.id, url: video?.url, desc: video?.text, cover: video?.coverUrl, author: video?.author,
        author_stats: { videoCount: video?.author?.videos, followerCount: video?.author?.followers },
        stats: { playCount: video?.stats?.plays, diggCount: video?.stats?.likes, commentCount: video?.stats?.comments } });
    }
  }
  return collectTikTokChannel(handle, () => ({ username: handle, private: false, sort: 'latest', videos,
    count: validChunks ? videos.length : null, more_available: false, next_cursor: null }));
}
