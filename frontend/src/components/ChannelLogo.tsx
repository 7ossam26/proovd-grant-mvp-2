import { channelPlatformOf, showcasePlatform } from '@proovd/shared';
import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';

function SiteIcon({ url, fallback }: { url: string; fallback: ReactNode }) {
  const [loaded, setLoaded] = useState<{ url: string; icon: string } | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    let address: URL;
    try { address = new URL(/^https?:\/\//i.test(url) ? url : `https://${url}`); } catch { return; }
    if (!address.hostname.includes('.') || address.username || address.password) return;
    const timer = setTimeout(async () => {
      try {
        const response = await fetch('/api/affiliate-channel/site-icon?url=' + encodeURIComponent(address.href), { signal: controller.signal, credentials: 'same-origin' });
        if (!response.ok) return;
        const { icon } = await response.json();
        if (!controller.signal.aborted && typeof icon === 'string' && icon.startsWith('data:image/')) setLoaded({ url, icon });
      } catch { /* Keep the platform icon while offline or when a site has no favicon. */ }
    }, 350);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [url]);
  return loaded?.url === url
    ? <img alt="" src={loaded.icon} onError={() => setLoaded(null)} />
    : <>{fallback}</>;
}

/** A site's icon as kept with the affiliate (2026-12-03): drawn as it is, never fetched; a broken one gives way to the mark. */
function KeptIcon({ icon, fallback }: { icon: string; fallback: ReactNode }) {
  const [broken, setBroken] = useState<string | null>(null);
  return broken === icon ? <>{fallback}</> : <img alt="" src={icon} onError={() => setBroken(icon)} />;
}

/** The marks drawn from a community's own file, in its own colour. */
const BRAND_MARKS: Record<string, string> = { x: '#000', facebook: '#1877f2', twitch: '#9742ff', kick: '#1fb80e', reddit: '#ff4500', discord: '#5966f2' };

/**
 * Each channel's own mark, where it has one; a web link's globe for the rest (2026-11-17). A site's own icon is the
 * one kept with the affiliate when `icon` is given (2026-12-03: null where none is kept, which draws the mark), and is
 * read from the site only where it is not (Admin adding a link, Admin's own view).
 */
export function ChannelLogo({ platform, url, kind, icon }: { platform: string | null; url?: string | null; kind?: 'course' | 'community'; icon?: string | null }) {
  const course = kind === 'course' || platform === 'course' || platform === 'course_instructor';
  const community = kind === 'community' || platform === 'community' || platform === 'community_owner';
  const podcast = platform === 'podcast' || platform === 'podcast_host';
  if (platform === 'spotify' || (podcast && (!url || showcasePlatform({ url }) === 'spotify'))) {
    return <img src="/assets/social-spotify.svg" alt="" />;
  }
  if (url && (course || community || platform === 'website' || platform === 'newsletter' || platform === 'newsletter_blog_operator' || (platform && BRAND_MARKS[platform]))) {
    const known = community ? channelPlatformOf(url) : null;
    const fallback = known && known !== 'website' ? known : course ? 'course' : community ? 'community' : platform;
    const mark = <ChannelLogo platform={fallback} />;
    if (icon !== undefined) return icon ? <KeptIcon icon={icon} fallback={mark} /> : mark;
    return <SiteIcon url={url} fallback={mark} />;
  }
  if (course) return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><path d="m2 9 10-5 10 5-10 5L2 9Zm4 2v6q6 5 12 0v-6M22 9v7" /></svg>;
  if (community) return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><circle cx="9" cy="8" r="3" /><path d="M2 20v-2a7 7 0 0 1 14 0v2M16 5a3 3 0 0 1 0 6m2 3a5 5 0 0 1 4 5" /></svg>;
  if (platform === 'instagram') return <img src="/assets/social-instagram.svg" alt="" />;
  if (platform === 'tiktok') return <img src="/assets/community/tiktok.svg" className="creator-matches__tiktok" alt="" />;
  if (platform === 'youtube') return <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="1.5" y="5" width="21" height="14" rx="4" fill="#ff0000" /><path d="m10 9 5.5 3-5.5 3z" fill="#fff" /></svg>;
  // A community's own mark, from its own file, in its own colour.
  const brand = platform ? BRAND_MARKS[platform] : undefined;
  if (brand) return <span className="creator-matches__brand-mark" style={{ '--mark': `url(/assets/community/${platform}.svg)`, '--brand': brand } as CSSProperties} />;
  if (podcast || platform === 'apple') return <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="#8a4dff" strokeWidth="2" strokeLinecap="round"><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21" /></svg>;
  return <img src="/assets/social-website.svg" alt="" />;
}
