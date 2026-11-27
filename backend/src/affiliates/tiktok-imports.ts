import type { ChannelLookup } from './showcase.js';

function status(handle: string, counting: boolean, note: string): ChannelLookup {
  return { platform: 'tiktok', profile: { handle: '@' + handle, name: null, photo: null }, audience: null,
    counting, listed: false, videos: [], suggested: [], sitePictures: [], posts: [], feed: null, note };
}

/** One job per public creator per API process. Polling observes jobs and never starts provider work. */
export function tikTokImports(scan: (handle: string, publish: (result: ChannelLookup) => void) => Promise<ChannelLookup>) {
  type Job = { latest: ChannelLookup; expires: number; done: Promise<void> };
  const jobs = new Map<string, Job>();
  const waiting: (() => void)[] = [];
  let active = 0;

  function current(handle: string) {
    const job = jobs.get(handle);
    if (!job || job.expires > Date.now()) return job;
    jobs.delete(handle);
  }

  function start(handle: string): Job | undefined {
    const queued = active >= 2;
    // Bound memory and preserve all accepted jobs until they finish.
    if (jobs.size >= 512) {
      for (const [key, job] of jobs) if (job.expires <= Date.now()) jobs.delete(key);
      if (jobs.size >= 512) return undefined;
    }
    let finish!: () => void;
    const job = { latest: status(handle, true, 'This creator is queued for import.'), expires: Infinity,
      done: new Promise<void>(resolve => { finish = resolve; }) };
    jobs.set(handle, job);
    async function run() {
      active++;
      job.latest = status(handle, true, 'Reading the latest public posts from @' + handle + '.');
      try {
        const final = await scan(handle, result => { job.latest = { ...result, counting: true }; });
        job.latest = { ...final, counting: false };
      } catch {
        job.latest = status(handle, false, 'The account import was interrupted. Try reading this creator again.');
      } finally {
        const result = job.latest;
        const full = result.profileRestricted || result.videos.length >= Math.min(30, result.totalPosts ?? 30);
        job.expires = Date.now() + (full ? 300_000 : 30_000);
        finish();
        active--;
        waiting.shift()?.();
      }
    }
    if (queued) waiting.push(run);
    else void run();
    return job;
  }

  return {
    latest: (handle: string) => current(handle.toLowerCase())?.latest ?? null,
    completion(handle: string) {
      const job = current(handle.toLowerCase());
      return job?.done.then(() => job.latest);
    },
    async read(handle: string) {
      handle = handle.toLowerCase();
      const job = current(handle) ?? start(handle);
      if (!job) return status(handle, false, 'The import queue is full. Try reading this creator again shortly.');
      if (job.latest.counting) {
        let timer: ReturnType<typeof setTimeout> | undefined;
        await Promise.race([job.done, new Promise<void>(resolve => { timer = setTimeout(resolve, 1500); })]);
        clearTimeout(timer);
      }
      return job.latest;
    },
  };
}
