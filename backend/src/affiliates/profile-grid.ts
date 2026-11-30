type GridPlatform = 'instagram' | 'tiktok';

/**
 * The Apify token Admin saved in the panel (2026-11-30, `integrations/apify-token.ts`), handed to the reader with each
 * TikTok read so it runs on that token rather than its own environment's. Unset, the reader uses its own.
 */
let readerToken: () => Promise<string | undefined> = async () => undefined;
export function useReaderApifyToken(token: () => Promise<string | undefined>): void {
  readerToken = token;
}

export async function publicProfileGrid(platform: GridPlatform, handle: string, mode: false | true | 'final' | 'latest' = false): Promise<unknown> {
  const origin = process.env['INSTAGRAM_REELS_READER_URL'];
  if (!origin || !(platform === 'instagram' ? /^[\w.]{1,30}$/ : /^[\w.]{1,32}$/).test(handle)) return null;
  try {
    const suffix = typeof mode === 'string' ? '/' + mode : mode ? '/counts' : '';
    const token = platform === 'tiktok' ? await readerToken().catch(() => undefined) : undefined;
    const response = await fetch(new URL('/' + platform + '/' + handle + suffix, origin),
      { signal: AbortSignal.timeout(mode === 'final' ? 465_000 : mode ? 5000 : 48_000), redirect: 'error', ...(token ? { headers: { 'x-apify-token': token } } : {}) });
    return response.ok ? await response.json() : null;
  } catch { return null; }
}

export function gridCounts(raw: unknown, platform: GridPlatform): Record<string, number> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const validId = platform === 'instagram' ? /^[\w-]{5,40}$/ : /^\d{8,25}$/;
  return Object.fromEntries(Object.entries(raw).filter(([id, n]) => validId.test(id) && !Object.hasOwn(Object.prototype, id)
    && Number.isSafeInteger(n) && n >= 0 && n < 1e15));
}

export async function completedTikTokGrid(handle: string, publish?: (grid: unknown) => void) {
  const preview = await publicProfileGrid('tiktok', handle);
  if (!preview || typeof preview !== 'object' || !('counting' in preview) || !preview.counting) return preview;
  if (publish) {
    let latest: unknown = preview;
    let failures = 0;
    publish(preview);
    // Each request reads the running reader job. Large catalogs can take longer than one HTTP request.
    while (failures < 3) {
      await new Promise(resolve => setTimeout(resolve, 2500));
      const grid = await publicProfileGrid('tiktok', handle, 'latest');
      if (!grid || typeof grid !== 'object' || !('handle' in grid) || grid.handle !== handle) { failures++; continue; }
      if (!('counting' in grid) || !grid.counting) return grid;
      failures = 0;
      latest = grid;
      publish(grid);
    }
    return latest;
  }
  const final = await publicProfileGrid('tiktok', handle, 'final');
  return final && typeof final === 'object' && 'handle' in final ? final : preview;
}

export function confirmedPublicViews(reported: unknown, totalPosts: number | null | undefined, exact: Record<string, number>) {
  if (typeof reported !== 'number' || !Number.isSafeInteger(reported) || reported < 0 || reported >= 1e15) return undefined;
  const counts = Object.values(exact);
  return counts.length === totalPosts && counts.reduce((sum, n) => sum + n, 0) === reported ? reported : undefined;
}

export async function profileCountProgress(platform: GridPlatform, handle: string) {
  const grid = await publicProfileGrid(platform, handle, true) as { counting?: boolean; accountId?: string; postViews?: unknown; exactPostViews?: unknown; lifetimeViews?: unknown; totalPosts?: number; verificationRequired?: boolean } | null;
  const totalPosts = grid?.totalPosts;
  const exact = gridCounts(grid?.exactPostViews, platform);
  const lifetimeViews = platform === 'tiktok' ? confirmedPublicViews(grid?.lifetimeViews, totalPosts, exact) : undefined;
  return { counting: grid?.counting === true, postViews: gridCounts(grid?.postViews, platform),
    ...(platform === 'tiktok' && typeof grid?.accountId === 'string' && /^\d{1,25}$/.test(grid.accountId) ? { accountId: grid.accountId } : {}),
    ...(grid?.exactPostViews ? { exactPostViews: exact } : {}),
    ...(lifetimeViews === undefined ? {} : { publicPostViewsTotal: lifetimeViews }),
    ...(typeof totalPosts === 'number' && Number.isSafeInteger(totalPosts) && totalPosts >= 0 ? { totalPosts } : {}),
    ...(grid?.verificationRequired ? { verificationRequired: true } : {}) };
}
