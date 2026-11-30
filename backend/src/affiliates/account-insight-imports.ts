import { and, eq, isNull, or, lte, sql } from 'drizzle-orm';
import type { Database } from '../db/client.js';
import { publicAccountInsights as table } from '../db/schema/affiliates.js';
import { accountDataset, tikTokInsights, type SocialAccount } from './account-insights.js';
import { completedTikTokGrid } from './profile-grid.js';
import type { AccountInsights } from './showcase-shape.js';

const providers = {
  instagram: 'automation_craft~instagram-posts-scraper',
  youtube: 'socialscrapers~youtube-channel-scraper',
  x: 'hyperbach~x-tweet-scraper',
};
const id = (raw: unknown): raw is string => typeof raw === 'string' && /^[a-zA-Z0-9]{1,80}$/.test(raw);
type Stored = typeof table.$inferSelect;

/** A public card reads the saved snapshot. Only Admin starts a billable account import.
 * The provider run ID survives a restart, so subsequent requests can retrieve the same run.
 * The token is asked for on each call (2026-11-30): Admin can change it in the panel (`integrations/apify-token.ts`). */
export function accountInsightImports(db: Database, tokenOf: string | undefined | (() => Promise<string | undefined>), fetcher = fetch) {
  const workers = new Map<string, Promise<void>>();
  const currentToken = typeof tokenOf === 'function' ? tokenOf : async () => tokenOf;
  async function api(path: string, body?: object) {
    const token = await currentToken();
    const response = await fetcher('https://api.apify.com/v2/' + path, {
      method: body ? 'POST' : 'GET', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
      ...(body && { body: JSON.stringify(body) }), redirect: 'error', signal: AbortSignal.timeout(body ? 18_000 : 75_000),
    });
    if (!response.ok) throw new Error('Apify returned HTTP ' + response.status);
    return response.json();
  }
  async function dataset(account: SocialAccount, runId: string, publish: (snapshot: AccountInsights) => Promise<void>): Promise<AccountInsights | null> {
    const parsed = accountDataset(account);
    const fields = 'type,dataType,record_type,id,sourceUrl,username,handle,url,userId,ownerUsername,ownerId,profileUsername,isCollab,coauthors,isPrivate,channelId,channelHandle,videoCount,viewCount,playCount,likeCount,likeCountHidden,commentCount,replyCount,author,isRetweet,status,verdict,reachedEndOfGrid,complete,postsDelivered,unreadable';
    let offset = 0;
    let run = (await api('actor-runs/' + runId)).data;
    for (;;) {
      const active = ['READY', 'RUNNING', 'TIMING-OUT', 'ABORTING'].includes(run?.status);
      if (id(run?.defaultDatasetId)) {
        // Datasets append rows as they arrive. A short page is only the current end of a running scan.
        for (;;) {
          const page = await api('datasets/' + run.defaultDatasetId + '/items?limit=500&offset=' + offset + '&fields=' + fields);
          if (!Array.isArray(page)) throw new Error('Invalid Apify dataset');
          page.forEach(parsed.row);
          offset += page.length;
          if (page.length && (active || run.status !== 'SUCCEEDED')) {
            const partial = parsed.finish(false);
            if (partial) await publish({ ...partial, complete: false });
          }
          if (page.length < 500) break;
        }
      }
      if (!active) return run?.status === 'SUCCEEDED' ? parsed.finish() : null;
      run = (await api('actor-runs/' + runId + '?waitForFinish=6')).data;
    }
  }
  async function saveTikTok(handle: string, grid: unknown, scannedAt: Date) {
    const snapshot = tikTokInsights(handle, grid);
    if (!snapshot || !snapshot.likesPosts) return;
    await db.insert(table).values({ url: 'https://www.tiktok.com/@' + handle, snapshot, scannedAt })
      .onConflictDoUpdate({ target: table.url, set: { snapshot, scannedAt, runId: null, progress: null },
        setWhere: or(isNull(table.scannedAt), lte(table.scannedAt, scannedAt)) });
  }
  function resume(account: SocialAccount, runId: string) {
    if (workers.has(account.url)) return;
    const where = and(eq(table.url, account.url), eq(table.runId, runId));
    async function publish(progress: AccountInsights) {
      await db.update(table).set({ progress }).where(and(where,
        sql`coalesce((${table.progress}->>'posts')::int, -1) < ${progress.posts}`));
    }
    async function fail() {
      await db.update(table).set({ runId: '!failed' }).where(where);
    }
    async function work() {
      const snapshot = runId === '!tiktok'
        ? tikTokInsights(account.handle, await completedTikTokGrid(account.handle, () => {}))
        : await dataset(account, runId, publish);
      if (snapshot) await db.update(table).set({ snapshot, scannedAt: new Date(), runId: null, progress: null }).where(where);
      else await fail();
    }
    // Network interruptions leave an Apify run ID intact. A later status read resumes it.
    const worker = work().catch(async error => {
      if (runId === '!tiktok' || /HTTP (401|403|404)/.test(String(error)))
        await fail();
    }).catch(() => {}).finally(() => workers.delete(account.url));
    workers.set(account.url, worker);
  }
  function status(account: SocialAccount, stored?: Stored, resumeRun = false) {
    const running = stored?.runId && stored.runId !== '!failed';
    if (resumeRun && running) resume(account, stored!.runId!);
    return { status: running ? 'running' : stored?.runId === '!failed' ? 'unavailable' : stored?.snapshot ? 'ready' : 'empty',
      snapshot: stored?.snapshot ?? null, progress: stored?.progress ?? null, scannedAt: stored?.scannedAt?.toISOString() ?? null };
  }
  async function read(account: SocialAccount, resumeRun = false) {
    const [row] = await db.select().from(table).where(eq(table.url, account.url));
    return status(account, row, resumeRun);
  }
  return {
    saveTikTok, read,
    async start(account: SocialAccount) {
      if (!await currentToken() || (account.platform === 'tiktok' && !process.env['INSTAGRAM_REELS_READER_URL']))
        return { ...await read(account), status: 'unconfigured' };
      const row = await db.transaction(async tx => {
        await tx.insert(table).values({ url: account.url }).onConflictDoNothing();
        const [current] = await tx.select().from(table).where(eq(table.url, account.url)).for('update');
        if (!current) throw new Error('Missing account import');
        if ((current.runId && current.runId !== '!failed') ||
            (!current.runId && current.scannedAt && current.scannedAt.getTime() > Date.now() - 30 * 60_000)) return current;
        let runId = '!tiktok';
        if (account.platform !== 'tiktok') {
          const input = account.platform === 'instagram' ? { usernames: [account.handle], maxPostsPerProfile: 10_000 } :
            account.platform === 'x' ? { twitterHandles: [account.handle], maxItems: 0 } :
            { startUrls: [account.url], maxVideosPerChannel: 100_000, maxShortsPerChannel: 100_000, maxStreamsPerChannel: 100_000, includeChannelInfo: true };
          const run = await api('acts/' + providers[account.platform] + '/runs', input);
          if (!id(run.data?.id)) throw new Error('Missing Apify run ID');
          runId = run.data.id;
        }
        await tx.update(table).set({ runId, progress: null }).where(eq(table.url, account.url));
        return { ...current, runId, progress: null };
      });
      return status(account, row, true);
    },
  };
}
