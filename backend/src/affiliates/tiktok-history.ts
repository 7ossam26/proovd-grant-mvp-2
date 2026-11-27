import { and, eq, gt, inArray, lt, sql } from 'drizzle-orm';
import type { Database } from '../db/client.js';
import { affiliateProspects, affiliateShowcases, tiktokPublicPosts } from '../db/schema/affiliates.js';
import { auditEvents } from '../db/schema/integrity.js';
import type { PanelActor } from '../founders/panel/service.js';
import { readVideoAddress, type AffiliateShowcase } from './showcase-shape.js';
import { readTiktokGrid } from './tiktok-grid.js';
import { readChannelAddress, type ChannelLookup, type ListedVideo } from './showcase.js';
import { confirmedPublicViews } from './profile-grid.js';

function tikTokHandle(link: string | null) {
  const channel = link && readChannelAddress(link);
  return channel && channel.platform === 'tiktok' ? channel.handle?.toLowerCase() : null;
}

/** A saved creator can leave the editor while its authorized public import is still running. */
export async function finishSavedTikTokViews(db: Database, who: PanelActor, prospectId: string, additionalLinks: string[],
  completion: (handle: string) => Promise<ChannelLookup> | undefined) {
  const [prospect] = await db.select({ link: affiliateProspects.channelReference }).from(affiliateProspects)
    .where(eq(affiliateProspects.id, prospectId));
  if (!prospect) return;
  const handles = new Set([prospect.link, ...additionalLinks].map(tikTokHandle));
  await Promise.all([...handles].map(async handle => {
    if (!handle) return;
    const result = await completion(handle.slice(1));
    if (!result || result.profileRestricted || !result.tiktokAccountId || result.profile.handle?.toLowerCase() !== handle) return;
    const postViews = result.postViews ?? {};
    const totalPosts = result.totalPosts;
    const total = confirmedPublicViews(result.publicPostViewsTotal, totalPosts, postViews);
    if (total === undefined) return;
    await db.transaction(async tx => {
      const [owner] = await tx.select({ link: affiliateProspects.channelReference }).from(affiliateProspects)
        .where(eq(affiliateProspects.id, prospectId)).for('update');
      if (!owner) return;
      const [record] = await tx.select({ reach: affiliateShowcases.reach, channels: affiliateShowcases.channels })
        .from(affiliateShowcases).where(eq(affiliateShowcases.prospectId, prospectId)).for('update');
      let changed = false;
      function apply<T extends Pick<NonNullable<AffiliateShowcase['reach']>, 'lifetimeViews' | 'lifetimeViewsFromPosts' | 'postViews'>>(current: T): T {
        if (current.lifetimeViews !== undefined && !current.lifetimeViewsFromPosts) return current;
        if (current.lifetimeViews === total && Object.keys(current.postViews ?? {}).length === totalPosts &&
            Object.entries(postViews).every(([id, views]) => current.postViews?.[id] === views)) return current;
        changed = true;
        return { ...current, lifetimeViews: total, lifetimeViewsFromPosts: true, postViews };
      }
      const before = record?.reach as AffiliateShowcase['reach'];
      const reach = tikTokHandle(owner.link) === handle ? apply(before ?? {}) : before;
      const channels = ((record?.channels ?? []) as AffiliateShowcase['channels'])
        .map(channel => tikTokHandle(channel.url) === handle ? apply(channel) : channel);
      if (!changed) return;
      const values = { reach: reach ?? null, channels, updatedAt: new Date(), updatedBy: who.actor };
      await tx.insert(affiliateShowcases).values({ prospectId, ...values })
        .onConflictDoUpdate({ target: affiliateShowcases.prospectId, set: values });
      await tx.insert(auditEvents).values({ ...who, targetType: 'affiliate_prospect', targetId: prospectId,
        action: 'affiliate.showcase_set', internalReason: 'Completed the saved TikTok channel import.',
        newValue: { handle, countedPosts: result.totalPosts, publicPostViewsTotal: total } });
    });
  }));
}

/** Share recently observed public metrics across admin sessions. A current public account ID is required on every read. */
export async function rememberTikTokPosts(db: Database, fresh: ChannelLookup, seenAt: Date): Promise<ChannelLookup> {
  const accountId = fresh.tiktokAccountId;
  if (fresh.platform !== 'tiktok' || fresh.profileRestricted || !accountId || !/^\d{1,25}$/.test(accountId) || !fresh.videos.length) return fresh;
  const videos = new Map<string, ListedVideo>();
  const counts = { ...fresh.postViews };
  for (const video of fresh.videos) {
    const parsed = readVideoAddress(video.url);
    if (!parsed?.id || parsed.platform !== 'tiktok' || new URL(parsed.url).pathname.split('/')[1]?.toLowerCase() !== fresh.profile.handle?.toLowerCase()) return fresh;
    videos.set(parsed.id, video);
    if (video.views !== null && counts[parsed.id] === undefined) counts[parsed.id] = video.views;
  }
  const rows = [...new Set([...videos.keys(), ...Object.keys(counts)])].map(postId => {
    const post = videos.get(postId);
    return { accountId, postId, views: counts[postId] ?? null, seenAt, video: post ?
      { url: post.url, title: post.title, publishedAt: post.publishedAt, coverSource: post.coverSource ?? null } : null };
  });
  return db.transaction(async tx => {
    await tx.delete(tiktokPublicPosts).where(lt(tiktokPublicPosts.seenAt, new Date(seenAt.getTime() - 7 * 86400_000)));
    // Consistent ordering avoids conflicting lock orders when two admins refresh the same creator.
    rows.sort((a, b) => a.postId.localeCompare(b.postId));
    for (let at = 0; at < rows.length; at += 1000) {
      await tx.insert(tiktokPublicPosts).values(rows.slice(at, at + 1000)).onConflictDoUpdate({
        target: [tiktokPublicPosts.accountId, tiktokPublicPosts.postId],
        set: { views: sql`coalesce(excluded.views, ${tiktokPublicPosts.views})`,
          video: sql`coalesce(excluded.video, ${tiktokPublicPosts.video})`, seenAt: sql`excluded.seen_at` },
        setWhere: sql`excluded.seen_at >= ${tiktokPublicPosts.seenAt}`,
      });
    }
    if (fresh.totalPosts === Object.keys(counts).length && videos.size >= Math.min(30, fresh.totalPosts)) {
      await tx.delete(tiktokPublicPosts).where(and(eq(tiktokPublicPosts.accountId, accountId), lt(tiktokPublicPosts.seenAt, seenAt)));
      return fresh;
    }
    // The current account feed filled the picker. Older imports may contain since-deleted posts.
    if (fresh.counting === false && videos.size >= Math.min(30, fresh.totalPosts ?? 30)) return fresh;
    const saved = await tx.select().from(tiktokPublicPosts).where(eq(tiktokPublicPosts.accountId, accountId));
    let previousImportAt: number | undefined;
    for (const row of saved) {
      const addViews = counts[row.postId] === undefined && row.views !== null;
      const addVideo = !videos.has(row.postId) && row.video && new URL(row.video.url).pathname.split('/')[1]?.toLowerCase() === fresh.profile.handle?.toLowerCase();
      if (!addViews && !addVideo) continue;
      previousImportAt = Math.min(previousImportAt ?? Infinity, row.seenAt.getTime());
      if (addViews) counts[row.postId] = row.views!;
      if (addVideo && row.video) videos.set(row.postId, { ...row.video, platform: 'tiktok', thumbnail: null, likes: null, views: counts[row.postId] ?? null });
    }
    if (!previousImportAt || (fresh.totalPosts !== undefined && Math.max(Object.keys(counts).length, videos.size) > fresh.totalPosts)) return fresh;
    const sorted = [...videos].sort(([a], [b]) => b.length - a.length || b.localeCompare(a)).slice(0, 30).map(([id, video]) => ({ ...video, views: counts[id] ?? null }));
    return { ...fresh, videos: sorted, postViews: counts, previousImportAt, note: 'Includes public posts or views from ' + new Date(previousImportAt).toISOString().slice(0, 10) + '.' };
  });
}

/** An admin's browser can see more public posts than the server. Bind its observation to a recently confirmed creator. */
export async function rememberBrowserTikTokGrid(db: Database, handle: string, raw: unknown) {
  const grid = readTiktokGrid(raw, handle);
  if (grid.profileRestricted || !grid.accountId || !grid.videos.size || grid.videos.size > 30) return false;
  const seenAt = new Date();
  const known = await db.select({ id: tiktokPublicPosts.postId, views: tiktokPublicPosts.views, video: tiktokPublicPosts.video }).from(tiktokPublicPosts).where(and(
    eq(tiktokPublicPosts.accountId, grid.accountId), inArray(tiktokPublicPosts.postId, [...grid.videos.keys()]),
    gt(tiktokPublicPosts.seenAt, new Date(seenAt.getTime() - 60 * 60_000)),
  ));
  if (!known.some(row => row.video && new URL(row.video.url).pathname.split('/')[1]?.toLowerCase() === '@' + handle)) return false;
  const recentCounts = Object.fromEntries(known.flatMap(row => row.views === null ? [] : [[row.id, row.views]]));
  await rememberTikTokPosts(db, { platform: 'tiktok', tiktokAccountId: grid.accountId, listed: true,
    profile: { handle: '@' + handle, name: null, photo: null }, audience: null, videos: [...grid.videos.values()],
    postViews: { ...grid.counts, ...recentCounts, ...grid.exactCounts }, feed: null, note: null, posts: [], suggested: [], sitePictures: [] }, seenAt);
  return true;
}
