import { readInstagramAccount } from './instagram.js';
import { readChannelAddress, readTiktokEmbed, readYoutubeAudience, readYoutubeChannelId, readYoutubeLifetimeViews, type PublicFetch } from './showcase.js';

interface Metrics { lifetimeViews: number | null; audience: string | null }
const empty: Metrics = { lifetimeViews: null, audience: null };

function profile(raw: unknown) {
  if (typeof raw !== 'string' || raw.length > 500) return null;
  const channel = readChannelAddress(raw);
  if (channel?.platform === 'youtube' && channel.youtubePath) return {
    platform: channel.platform, url: 'https://www.youtube.com' + channel.youtubePath + '/about?hl=en', id: channel.youtubeId, handle: channel.handle,
  };
  if (channel?.platform === 'tiktok' && channel.handle) return {
    platform: channel.platform, url: 'https://www.tiktok.com/embed/' + channel.handle, handle: channel.handle, id: null,
  };
  if (channel?.platform === 'instagram' && channel.handle) return {
    platform: channel.platform, url: 'https://www.instagram.com/' + channel.handle.slice(1) + '/embed/', handle: channel.handle, id: null,
  };
  return null;
}

/** Only account-level counts qualify here. Public profile previews contain a sample of the account's posts. */
export function channelMetricsReader(fetcher: PublicFetch = (url, init) => fetch(url, { ...init, signal: AbortSignal.timeout(5500) })) {
  const cache = new Map<string, { expires: number; result: Promise<Metrics> }>();
  async function read(source: NonNullable<ReturnType<typeof profile>>): Promise<Metrics> {
    if (source.platform === 'instagram') {
      const account = await readInstagramAccount(source.handle!.slice(1), async url => {
        const response = await fetcher(url, { headers: { 'accept-language': 'en' } });
        return response.ok ? response.text() : '';
      });
      return { lifetimeViews: null, audience: account?.followers != null ? account.followers.toLocaleString('en-US') + ' followers' : account?.audience ?? null };
    }
    const response = await fetcher(source.url, { headers: { 'accept-language': 'en' } });
    if (!response.ok) return empty;
    const html = await response.text();
    if (source.platform === 'youtube') {
      const id = source.id ?? readYoutubeChannelId(html);
      return { lifetimeViews: id ? readYoutubeLifetimeViews(html, id) : null, audience: readYoutubeAudience(html) };
    }
    const account = readTiktokEmbed(html);
    if (!account || ('handle' in account && account.handle?.toLowerCase() !== source.handle?.toLowerCase())) return empty;
    return { lifetimeViews: null, audience: account.followers == null ? null : account.followers.toLocaleString('en-US') + ' followers' };
  }
  return (raw: unknown): Promise<Metrics> => {
    const source = profile(raw);
    if (!source) return Promise.resolve(empty);
    const cached = cache.get(source.url);
    if (cached && cached.expires > Date.now()) return cached.result;
    if (cache.size >= 512) cache.delete(cache.keys().next().value!);
    const entry = { expires: Date.now() + 60_000, result: read(source).catch(() => empty) };
    cache.set(source.url, entry);
    void entry.result.then(value => {
      if (source.platform === 'youtube' ? value.lifetimeViews !== null : value.audience !== null) entry.expires = Date.now() + 3_600_000;
    });
    return entry.result;
  };
}
