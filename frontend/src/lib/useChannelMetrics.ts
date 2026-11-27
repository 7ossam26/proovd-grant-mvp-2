import { useEffect, useState } from 'react';
import { channelPlatformOf } from '@proovd/shared';

interface Metrics { lifetimeViews: number | null; audience: string | null }
const empty: Metrics = { lifetimeViews: null, audience: null };
// The editor fields and its live preview request the same figures.
const pending = new Map<string, Promise<Metrics>>();
function read(url: string): Promise<Metrics> {
  const hit = pending.get(url);
  if (hit) return hit;
  const result = fetch('/api/affiliate-channel/metrics?url=' + encodeURIComponent(url), { credentials: 'same-origin' })
    .then(async response => {
      if (!response.ok) return empty;
      const data = await response.json();
      return { lifetimeViews: Number.isSafeInteger(data.lifetimeViews) && data.lifetimeViews >= 0 ? data.lifetimeViews as number : null,
        audience: typeof data.audience === 'string' ? data.audience : null };
    }).catch(() => empty).finally(() => pending.delete(url));
  pending.set(url, result);
  return result;
}

export function useChannelMetrics(urls: readonly (string | null | undefined)[]) {
  const [metrics, setMetrics] = useState<Record<string, Metrics>>({});
  const requested = JSON.stringify([...new Set(urls.filter((url): url is string => {
    if (!url) return false;
    const platform = channelPlatformOf(url);
    return platform === 'youtube' || platform === 'tiktok' || platform === 'instagram';
  }))].sort());
  useEffect(() => {
    let active = true;
    const timer = setTimeout(() => {
      for (const url of JSON.parse(requested) as string[]) {
        void read(url).then(value => { if (active) setMetrics(current => ({ ...current, [url]: value })); });
      }
    }, 400);
    return () => { active = false; clearTimeout(timer); };
  }, [requested]);
  return metrics;
}
