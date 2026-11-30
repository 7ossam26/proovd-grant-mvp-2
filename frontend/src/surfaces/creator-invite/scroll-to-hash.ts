import { useEffect } from 'react';
import { useLocation } from 'react-router';

/**
 * Opened at `#part` (a task on Money made, 2026-11-29), the page brings that part into view once it is drawn:
 * a campaign's assets, its link or its hooks, or Resources' answers for the comments. The router does not do it
 * by itself for an address inside the app.
 */
export function useScrollToHash(): void {
  const { hash } = useLocation();
  useEffect(() => {
    const id = decodeURIComponent(hash.slice(1));
    if (!id) return;
    const still = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    // Two frames: the page's own entrance has put everything in its place by then.
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => document.getElementById(id)?.scrollIntoView({ block: 'start', behavior: still ? 'auto' : 'smooth' }));
    });
    return () => cancelAnimationFrame(frame);
  }, [hash]);
}
