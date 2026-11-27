import { useEffect, useSyncExternalStore } from 'react';
import { channelPlatformOf, type AccountInsights } from '@proovd/shared';

export interface InsightResult {
  status: 'empty' | 'running' | 'ready' | 'unavailable' | 'unconfigured' | 'error';
  snapshot?: AccountInsights | null;
  progress?: AccountInsights | null;
  scannedAt?: string | null;
  reconnecting?: boolean;
}
let results: Record<string, InsightResult> = {};
const listeners = new Set<() => void>();
const checked = new Map<string, number>();
const reads = new Map<string, Promise<void>>();
const starting = new Set<string>();
const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };
const current = () => results;

export function insightUrl(url?: string | null) {
  if (!url?.trim() || !['youtube', 'tiktok', 'instagram', 'x'].includes(channelPlatformOf(url) ?? '')) return '';
  try {
    const parsed = new URL(/^https?:\/\//i.test(url) ? url : 'https://' + url);
    return parsed.pathname.replace(/\/+$/, '') ? parsed.origin + parsed.pathname.replace(/\/+$/, '') : '';
  } catch { return ''; }
}

function update(url: string, value: InsightResult) {
  results = { ...results, [url]: value };
  checked.set(url, Date.now());
  listeners.forEach(fn => fn());
}
export async function loadInsights(url: string, admin = false) {
  if (starting.has(url)) return;
  const key = (admin ? 'admin:' : '') + url;
  const running = reads.get(key);
  if (running) return running;
  const previous = results[url];
  const read = fetch('/api/' + (admin ? 'admin/' : '') + 'affiliate-channel/insights?url=' + encodeURIComponent(url),
    { credentials: 'same-origin', cache: 'no-store', signal: AbortSignal.timeout(15_000) }).then(async response => {
    if (!response.ok) throw new Error(String(response.status));
    const data: InsightResult = await response.json();
    if (data.status && results[url] === previous) update(url, data);
  }).catch(error => {
    if (results[url] === previous) update(url, previous?.status === 'running' && !['401', '403'].includes(error.message)
      ? { ...previous, reconnecting: true } : { ...previous, status: 'error' });
  }).finally(() => reads.delete(key));
  reads.set(key, read);
  return read;
}
export async function importInsights(url: string) {
  if (results[url]?.status === 'running') return;
  starting.add(url);
  update(url, { ...results[url], progress: null, reconnecting: false, status: 'running' });
  try {
    const response = await fetch('/api/admin/affiliate-channel/insights', { method: 'POST', credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ url }) });
    if (!response.ok) throw new Error();
    update(url, await response.json());
  } catch { update(url, { ...results[url], status: 'error' }); }
  finally { starting.delete(url); }
}
export function useAccountInsights(urls: readonly string[], admin = false) {
  const values = useSyncExternalStore(subscribe, current, current);
  const list = JSON.stringify([...new Set(urls.map(insightUrl).filter(Boolean))].sort());
  useEffect(() => {
    const timer = setTimeout(() => {
      for (const url of JSON.parse(list) as string[])
        if (Date.now() - (checked.get(url) ?? 0) > 60_000) void loadInsights(url, admin);
    }, 400);
    return () => clearTimeout(timer);
  }, [list, admin]);
  const running = JSON.stringify((JSON.parse(list) as string[]).filter(url => values[url]?.status === 'running'));
  useEffect(() => {
    const active: string[] = JSON.parse(running);
    if (!active.length) return;
    const timer = setInterval(() => {
      for (const url of active) void loadInsights(url, admin);
    }, 3000);
    return () => clearInterval(timer);
  }, [running, admin]);
  return values;
}
