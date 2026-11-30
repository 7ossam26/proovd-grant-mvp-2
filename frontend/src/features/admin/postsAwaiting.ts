/**
 * Posts an affiliate handed in that wait on Admin (2026-11-29).
 *
 * The owner: "from the outside I need it to give like a notif … a new dot with
 * n (number of posts pending approval) in it." The panel's Founders tab carries
 * the total, each Founder's row in the directory carries theirs, and the
 * Founder's own page lists the posts to accept or send back.
 *
 * A decision made anywhere in the panel (`decidePost`) says so here, so the
 * tab's dot and every list of posts on screen read again rather than showing a
 * post that is no longer waiting.
 */

import { useEffect, useState } from 'react';
import { call } from './api.js';

const CHANGED = 'proovd:admin-posts-awaiting';

/** Tells the panel a post was decided, so every count and list of waiting posts on screen reads again. */
export function announcePostsChanged(): void {
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(CHANGED));
}

/** Calls `listener` whenever a post is decided in the panel. Answers the way to stop. */
export function onPostsChanged(listener: () => void): () => void {
  window.addEventListener(CHANGED, listener);
  return () => window.removeEventListener(CHANGED, listener);
}

export interface PostsAwaiting {
  /** Every post waiting on Admin, across the Founders' current campaigns. */
  total: number;
  /** Each campaign's share, by campaign id. A campaign with none is not listed. */
  campaigns: Record<string, number>;
}

export const fetchPostsAwaiting = (): Promise<PostsAwaiting> => call('/api/admin/post-submissions/awaiting');

/** How often the tab's count is read again while the panel is open, so a post handed in meanwhile shows. */
const EVERY_MS = 60_000;

/**
 * The total for the tab's dot: null until it is first read, and when it cannot be. It is read again when a post is
 * decided, when the window comes back into view, and once a minute.
 */
export function usePostsAwaitingTotal(): number | null {
  const [total, setTotal] = useState<number | null>(null);
  useEffect(() => {
    let live = true;
    const read = () => {
      fetchPostsAwaiting()
        .then((answer) => {
          if (live) setTotal(typeof answer?.total === 'number' ? answer.total : null);
        })
        .catch(() => {
          // A count that cannot be read draws no dot; it never stops the panel.
          if (live) setTotal(null);
        });
    };
    read();
    const stop = onPostsChanged(read);
    window.addEventListener('focus', read);
    const timer = window.setInterval(read, EVERY_MS);
    return () => {
      live = false;
      stop();
      window.removeEventListener('focus', read);
      window.clearInterval(timer);
    };
  }, []);
  return total;
}

/** `1 post waiting for you to check`, `3 posts …`: what the dot says to a screen reader. */
export const postsWaitingLabel = (count: number): string =>
  `${count} ${count === 1 ? 'post' : 'posts'} waiting for you to check`;
