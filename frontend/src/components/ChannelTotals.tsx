import { useEffect, useRef, useState } from 'react';
import { channelPlatformOf, TOTAL_STAT_OPTIONS, type AccountInsights, type CardStatKey, type AffiliateShowcase } from '@proovd/shared';
import { useChannelMetrics } from '../lib/useChannelMetrics.js';
import { isTotalFollowers, manualAudience } from '../lib/audienceStats.js';
import { importInsights, insightUrl, loadInsights, useAccountInsights, type InsightResult } from '../lib/accountInsights.js';

const format = new Intl.NumberFormat('en-US');
const scale: Record<string, number> = { k: 1e3, m: 1e6, b: 1e9 };

function compactTotal(count: bigint, lowerBound = false): string {
  if (count < 1_000n) return format.format(count);
  const millions = count >= (lowerBound ? 1_000_000n : 999_950n);
  const unit = millions ? 1_000_000n : 1_000n;
  const precision = count < 10n * unit ? 100n : 10n;
  // Keep an incomplete total a true lower bound, even after abbreviation.
  const scaled = (count * precision + (lowerBound ? 0n : unit / 2n)) / unit;
  const decimal = (scaled % precision).toString().padStart(precision === 100n ? 2 : 1, '0').replace(/0+$/, '');
  return format.format(scaled / precision) + (decimal ? '.' + decimal : '') + (millions ? 'M' : 'K');
}

function countFollowers(raw?: string | null) {
  const match = /^\s*(~|≈|about\s+)?\s*(\d+(?:,\d{3})*(?:\.\d+)?)\s*([kmb])?(?:\s+(?:(?:youtube|tiktok|instagram|x)\s+)?(?:followers?|subs(?:cribers?)?))?\s*$/i.exec(raw ?? '');
  if (!match) return null;
  const value = Math.round(Number(match[2]!.replaceAll(',', '')) * (scale[match[3]?.toLowerCase() ?? ''] ?? 1));
  return Number.isSafeInteger(value) ? { value, rounded: Boolean(match[1] || match[3]) } : null;
}

function countedPostViews(posts?: Record<string, number>) {
  const counts = Object.values(posts ?? {});
  return counts.length ? { total: counts.reduce((sum, n) => sum + BigInt(n), 0n), posts: counts.length } : null;
}

function reportedViews(postViews?: Record<string, number>, snapshot?: AccountInsights | null) {
  if (snapshot?.instagramPostViews && postViews) {
    let total = BigInt(snapshot.views), posts = snapshot.viewsPosts, additionalPosts = 0;
    for (const [code, views] of Object.entries(postViews)) {
      if (snapshot.instagramPostViews[code] != null) continue;
      if (!Object.hasOwn(snapshot.instagramPostViews, code)) additionalPosts++;
      posts++;
      total += BigInt(views);
    }
    return posts ? { total, posts, additionalPosts } : null;
  }
  const copied = countedPostViews(postViews);
  if (snapshot?.viewsPosts && (!copied || snapshot.viewsPosts >= copied.posts))
    return { total: BigInt(snapshot.views), posts: snapshot.viewsPosts, additionalPosts: 0 };
  return copied && { ...copied, additionalPosts: 0 };
}

function AccountStatsField({ url, disabled, importedViews, result, additionalPosts }: {
  url: string; disabled?: boolean; importedViews?: number; result?: InsightResult; additionalPosts: number;
}) {
  const snapshot = result?.progress ?? result?.snapshot;
  const running = result?.status === 'running';
  const lastImport = useRef({ url, importedViews });
  useEffect(() => {
    const previous = lastImport.current;
    lastImport.current = { url, importedViews };
    if (!url || importedViews === undefined || (url === previous.url && importedViews === previous.importedViews)) return;
    void loadInsights(url, true);
  }, [url, importedViews]);
  if (!url) return null;
  return <div className="affiliate-lifetime-field">
    <button type="button" disabled={disabled || running} onClick={() => void importInsights(url)}>
      {running ? 'Importing account stats…' : snapshot ? 'Refresh account stats' : 'Import account stats'}
    </button>
    <small aria-live="polite">{running ? (result?.reconnecting ? 'Reconnecting to the current import.' :
      result?.progress ? 'Counted ' + format.format(result.progress.posts) + ' public posts so far.' : 'Waiting for the first posts from this import.') :
      result?.status === 'unconfigured' ? 'Add an Apify token in Admin’s Settings to import this account.' :
      result?.status === 'unavailable' && result.progress ? 'Import stopped. Showing the posts counted so far.' :
      result?.status === 'unavailable' || result?.status === 'error' ? 'Account stats are unavailable. You can retry the import.' :
      'Imports public views, likes and engagement using Apify credits.'}</small>
    {snapshot && <small>{snapshot.accountViews !== undefined ? format.format(snapshot.accountViews) + ' channel views' :
      snapshot.viewsPosts ? format.format(snapshot.views) + ' views across ' + format.format(snapshot.viewsPosts) + ' posts' : 'Views unavailable'} · {
      snapshot.likesPosts ? format.format(snapshot.likes) + ' likes across ' + format.format(snapshot.likesPosts) + ' posts' : 'Likes unavailable'} · {
      snapshot.engagementViews ? (100 * snapshot.interactions / snapshot.engagementViews).toFixed(2) + '% engagement across ' +
        format.format(snapshot.engagementPosts) + ' posts' : 'Engagement unavailable'}{snapshot.complete || running ? '.' : '. Public history is partial.'}
      {!result?.progress && result?.scannedAt && ' Scanned ' + new Date(result.scannedAt).toLocaleDateString() + '.'}</small>}
    {!!additionalPosts && <small>The views above also include {format.format(additionalPosts)} {additionalPosts === 1 ? 'reel' : 'reels'} outside the imported grid.
      Likes and engagement use the grid posts with reported counts.</small>}
  </div>;
}

export function LifetimeViewsField({ label, value, fromPosts, postViews, disabled, onChange, channelUrl, onAutomatic, onPostViews, coverage }: {
  label: string; value?: number; fromPosts?: boolean; postViews?: Record<string, number>; disabled?: boolean; onChange: (views: number | undefined) => void;
  onPostViews?: (counts: Record<string, number>) => void;
  channelUrl?: string | null; onAutomatic?: (views: number, postViews?: Record<string, number>) => void;
  coverage?: { totalPosts?: number; previousImportAt?: number } | null;
}) {
  const metrics = useChannelMetrics(value == null && channelUrl && channelPlatformOf(channelUrl) === 'youtube' ? [channelUrl] : []);
  const views = channelUrl ? metrics[channelUrl]?.lifetimeViews : null;
  const apply = useRef(onAutomatic ?? onChange);
  apply.current = onAutomatic ?? onChange;
  const filled = useRef(false);
  useEffect(() => { filled.current = false; }, [channelUrl]);
  useEffect(() => {
    if (value === undefined && views != null && !filled.current) {
      filled.current = true;
      apply.current(views);
    }
  }, [channelUrl, value, views]);
  const currentCounts = useRef({ postViews, onPostViews });
  currentCounts.current = { postViews, onPostViews };
  const platform = channelUrl && channelPlatformOf(channelUrl);
  const statsUrl = insightUrl(channelUrl);
  const result = useAccountInsights([statsUrl], true)[statsUrl];
  const trackPublicGrid = value == null && !!onPostViews && !!postViews && platform === 'instagram';
  const [counting, setCounting] = useState(false);
  const [polledPosts, setReportedPosts] = useState<number>();
  const reportedPosts = polledPosts ?? coverage?.totalPosts;
  useEffect(() => { setCounting(false); setReportedPosts(undefined); }, [channelUrl]);
  useEffect(() => {
    if (!trackPublicGrid || !channelUrl) return;
    let handle: string;
    try {
      const path = new URL(/^https?:\/\//i.test(channelUrl) ? channelUrl : 'https://' + channelUrl).pathname;
      handle = /^\/([\w.]{1,30})(?:\/reels)?\/?$/i.exec(path)?.[1] ?? '';
    } catch { return; }
    if (!handle) return;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    async function poll() {
      try {
        const response = await fetch('/api/admin/affiliate-channel/' + platform + '-counts/' + encodeURIComponent(handle),
          { signal: controller.signal, credentials: 'same-origin' });
        if (!response.ok) { setCounting(false); return; }
        const reply = await response.json();
        if (controller.signal.aborted) return;
        const { postViews: known, onPostViews: update } = currentCounts.current;
        const counts: Record<string, number> = reply.postViews ?? {};
        const exact: Record<string, number> = reply.exactPostViews ?? {};
        if (Object.keys(counts).some(id => known?.[id] === undefined) || Object.entries(exact).some(([id, n]) => known?.[id] !== n)) {
          update?.({ ...counts, ...known, ...exact });
        }
        setCounting(reply.counting === true);
        if (Number.isSafeInteger(reply.totalPosts) && reply.totalPosts >= 0) setReportedPosts(reply.totalPosts);
        if (reply.counting) timer = setTimeout(poll, 3500);
      } catch { if (!controller.signal.aborted) setCounting(false); }
    }
    timer = setTimeout(poll, 600);
    return () => { controller.abort(); clearTimeout(timer); };
  }, [channelUrl, platform, trackPublicGrid]);
  const copied = reportedViews(postViews, platform === 'instagram' ? result?.progress ?? result?.snapshot : null);
  const tikTok = platform === 'tiktok' || fromPosts === true;
  const publicTotal = fromPosts ? value : undefined;
  const accountTotal = publicTotal === undefined ? value : undefined;
  const countedValue = !tikTok && copied ? format.format(copied.total) : '';
  const coverageText = reportedPosts !== undefined && copied && reportedPosts >= copied.posts ? ' of ' + format.format(reportedPosts) : ' counted';
  const countStatus = coverage?.previousImportAt !== undefined ? 'Includes figures from ' + new Date(coverage.previousImportAt).toLocaleDateString() + '.' :
    counting ? 'Counting older public reels…' : '';
  const [editing, setEditing] = useState(false);
  return <><label className="affiliate-lifetime-field">
    <span>{label}</span>
    <input inputMode="numeric" type="text" aria-label={label} placeholder={countedValue || 'All-time views'} autoComplete="off" disabled={disabled}
      onFocus={() => setEditing(true)} onBlur={() => setEditing(false)}
      value={accountTotal !== undefined ? format.format(accountTotal) : editing ? '' : countedValue}
      onChange={event => {
        const digits = event.target.value.replace(/[\s,]/g, '');
        if (/^\d{0,15}$/.test(digits)) onChange(digits ? Number(digits) : undefined);
      }} />
    {publicTotal !== undefined ? <small>{format.format(publicTotal)} views across all publicly listed posts at import.</small> :
      copied && <small>{format.format(copied.total)} reported views across {format.format(copied.posts)}{coverageText} {(reportedPosts ?? copied.posts) === 1 ? 'post' : 'posts'}. {countStatus}</small>}
    {tikTok && accountTotal === undefined && <small>Enter video views from account analytics covering the creator’s full history.</small>}
  </label><AccountStatsField url={statsUrl} result={result} additionalPosts={copied?.additionalPosts ?? 0} importedViews={publicTotal} disabled={disabled} /></>;
}

export function useChannelTotalRows({ audience, primaryUrl, primaryType, showcase }: {
  audience: string | null; primaryUrl?: string | null; primaryType?: string | null; showcase?: AffiliateShowcase;
}) {
  const enteredFollowers = manualAudience(showcase?.stats, 'Followers', channelPlatformOf(primaryUrl ?? '') ?? primaryType);
  const accounts = [{ url: primaryUrl ?? '', type: primaryType, audience: enteredFollowers?.value.trim() ?? showcase?.reach?.audience ?? audience, lifetimeViews: showcase?.reach?.lifetimeViews, lifetimeViewsFromPosts: showcase?.reach?.lifetimeViewsFromPosts, postViews: showcase?.reach?.postViews },
    ...(showcase?.channels ?? []).filter(channel => channel.url.trim()).map(channel => ({ ...channel, type: channel.kind ?? channel.platform }))];
  const showViews = showcase?.reach?.showViews !== false;
  const showFollowers = showcase?.reach?.showFollowers !== false;
  const insights = useAccountInsights(accounts.map(account => account.url));
  const live = useChannelMetrics(accounts.filter(account =>
    (showViews && account.lifetimeViews == null && channelPlatformOf(account.url) === 'youtube') ||
    (showFollowers && !account.audience?.trim())).map(account => account.url));
  let views = 0n;
  let followers = 0n;
  let hasViews = false;
  let hasFollowers = false;
  let missingViews = false;
  let countedPosts = 0;
  let includesTikTokPublicTotal = false;
  let includesPublicViews = false;
  let missingFollowers = false;
  let rounded = false;
  let likes = 0n, likesPosts = 0, eligiblePosts = 0, scannedPosts = 0;
  let interactions = 0n, engagementViews = 0n;
  let partialLikes = false, scannedAccounts = 0, supportedAccounts = 0;
  const seen = new Set<string>();
  for (const account of accounts) {
    const publicMetrics = live[account.url];
    const platform = channelPlatformOf(account.url) ?? account.type;
    const social = ['youtube', 'tiktok', 'instagram', 'x', 'twitch', 'kick'].includes(platform ?? '');
    const url = insightUrl(account.url);
    const result = insights[url];
    const snapshot = result?.snapshot ?? result?.progress;
    const identity = snapshot ? platform + '/' + snapshot.accountId : url;
    if (identity && seen.has(identity)) continue;
    if (identity) seen.add(identity);
    const copied = reportedViews(account.postViews, snapshot);
    if (url) supportedAccounts++;
    if (snapshot) {
      scannedAccounts++;
      scannedPosts += snapshot.posts;
      likes += BigInt(snapshot.likes);
      likesPosts += snapshot.likesPosts;
      eligiblePosts += snapshot.engagementPosts;
      interactions += BigInt(snapshot.interactions);
      engagementViews += BigInt(snapshot.engagementViews);
      partialLikes ||= !snapshot.complete || snapshot.likesPosts < snapshot.posts || !!copied?.additionalPosts;
    } else if (url) partialLikes = true;
    const completeViews = snapshot?.complete && snapshot.viewsPosts === snapshot.posts && !copied?.additionalPosts;
    const count = (account.lifetimeViewsFromPosts ? undefined : account.lifetimeViews) ?? snapshot?.accountViews ??
      publicMetrics?.lifetimeViews ?? (completeViews ? snapshot!.views : undefined) ?? account.lifetimeViews;
    if (count != null) {
      views += BigInt(count);
      hasViews = true;
      const countedPublicly = !!account.lifetimeViewsFromPosts || (account.lifetimeViews == null && snapshot?.accountViews == null && publicMetrics?.lifetimeViews == null && !!completeViews);
      includesPublicViews ||= countedPublicly;
      includesTikTokPublicTotal ||= countedPublicly && platform === 'tiktok';
    }
    else {
      if (copied) { views += copied.total; hasViews = true; countedPosts += copied.posts; }
      if (social || copied) missingViews = true;
    }
    const raw = account.audience?.trim() || publicMetrics?.audience;
    // A course enrolment or podcast listener is a different unit. Explicit subscriber counts can come from any channel.
    const follower = social || (account === accounts[0] && enteredFollowers) || /followers?|subs(?:cribers?)?/i.test(raw ?? '') || (!account.type && !account.url)
      ? countFollowers(raw) : null;
    if (follower) { followers += BigInt(follower.value); hasFollowers = true; rounded ||= follower.rounded; }
    else if (social) missingFollowers = true;
  }
  const rows: { key: CardStatKey; label: string; value: string; title: string }[] = [];
  if (showFollowers) {
    const enteredTotal = showcase?.stats.find(stat => isTotalFollowers(stat.label) && stat.value.trim())?.value.trim();
    rows.push({ ...TOTAL_STAT_OPTIONS[0], value: enteredTotal || (hasFollowers ? (rounded ? '≈ ' : '') + compactTotal(followers) : '—'),
      title: enteredTotal ? 'Total followers entered for this affiliate.' :
        hasFollowers ? (rounded ? 'Approximately ' : '') + format.format(followers) + ' followers and subscribers.' + (missingFollowers ? ' Some accounts have no reported figure.' : '') : 'No follower count is available yet.' });
  }
  if (showViews) {
    const recorded = showcase?.stats.find(stat => /^total\s+all[-\s]+time\s+views$/i.test(stat.label.trim()))?.value.trim();
    const recordedCount = recorded && /^[\d,]+$/.test(recorded) ? BigInt(recorded.replaceAll(',', '') || '0') : null;
    const useRecorded = Boolean(recorded) && (!hasViews || missingViews || includesTikTokPublicTotal);
    const value = useRecorded ? (recordedCount != null ? compactTotal(recordedCount) : recorded!) :
      hasViews ? compactTotal(views, missingViews) + (missingViews ? '+' : '') : '—';
    const title = useRecorded ? recorded + ' all-time views entered for this affiliate.' : !hasViews ? 'No all-time view count is available yet.' :
      format.format(views) + (missingViews ? ' known views. Some posts or accounts have no reported view count.' :
        includesPublicViews ? ' reported views, including the public posts available at import.' : ' all-time views.') +
      (countedPosts ? ' Includes public counts from ' + format.format(countedPosts) + (countedPosts === 1 ? ' post.' : ' posts.') + ' Some counts may be rounded.' : '') +
      (includesTikTokPublicTotal ? ' TikTok views cover all publicly listed posts at the time of import.' : '');
    const label = !useRecorded && hasViews && (missingViews || includesTikTokPublicTotal)
      ? (includesTikTokPublicTotal && !missingViews && accounts.length === 1 ? 'Total Views' : 'Known views') : TOTAL_STAT_OPTIONS[1].label;
    rows.push({ ...TOTAL_STAT_OPTIONS[1], label: scannedAccounts ? 'Total Views' : label, value, title });
  }
  if (scannedAccounts) {
    const knownLikes = likesPosts > 0 || !partialLikes;
    rows.push({ key: 'stat:total likes', label: 'Total Likes', value: knownLikes ? compactTotal(likes, partialLikes) + (partialLikes ? '+' : '') : '—',
      title: knownLikes ? format.format(likes) + ' likes across ' + format.format(likesPosts) + ' public posts.' +
        (partialLikes ? ' Some posts or accounts have no reported likes.' : '') : 'No public likes were available.' });
    rows.push({ key: 'stat:engagement rate', label: 'Engagement rate',
      value: engagementViews ? (100 * Number(interactions) / Number(engagementViews)).toFixed(2) + '%' : '—',
      title: 'Likes and comments (replies on X) divided by views on the same posts. ' +
        format.format(eligiblePosts) + ' of ' + format.format(scannedPosts) + ' scanned posts qualified across ' +
        scannedAccounts + ' of ' + supportedAccounts + ' linked social accounts scanned.' });
  }
  return rows;
}
