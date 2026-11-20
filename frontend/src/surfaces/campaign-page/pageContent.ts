/**
 * Getting the Founder's own content onto the campaign page.
 *
 * The page lives in `/campaign-reference/` and is shown in an iframe — through
 * `editor.html` for the Founder (the "Your campaign page" step and the
 * homepage), or as `Main.dc.html` directly for Admin's review. The host fetches
 * the content through its own session and posts it to the frame as
 * `{ type: 'proovd:page:content', content }`; the frame says
 * `proovd:page:hello` when it is listening (on every load, including a reload),
 * and the host answers. Sending on hello, on load, and whenever the content
 * changes means no ordering between the fetch and the frame can lose it.
 */

import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import type { CampaignPageContent } from '@proovd/shared';
import { fetchPageContent, fetchPageStatus } from '../founder/api.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** How long after a read fails it is asked again, where a page asks for that. */
const ASK_AGAIN_MS = 900;

/**
 * The signed-in Founder's campaign page, once Admin has approved it.
 *
 * `approved` is `undefined` while the answer loads, `false` while Proovd is
 * still writing the page (the Founder is told it is on its way, never shown
 * the draft — 2026-11-15), and `true` with `content` once it is approved. The
 * sample campaign has no record behind it, so it is always shown. A failed
 * read sets `failed`, and `retry` asks again.
 */
export interface FounderPage {
  content: CampaignPageContent | undefined;
  approved: boolean | undefined;
  failed: boolean;
  retry: () => void;
}

export function useFounderPageContent(campaignId: string, { again = 0 }: {
  /**
   * How many times a read that failed is asked again by itself before `failed` says so (2026-11-20). A page that
   * shows the Founder's own campaign page waits on this rather than showing anything in its place: one missed
   * answer (the server restarting, a dropped connection) is not a reason to give up on it.
   */
  again?: number;
} = {}): FounderPage {
  const sample = !UUID.test(campaignId);
  const [content, setContent] = useState<CampaignPageContent | undefined>(undefined);
  const [approved, setApproved] = useState<boolean | undefined>(sample ? true : undefined);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  // How many times this campaign's read has been asked again by itself since it last answered, or was asked by hand.
  const asked = useRef({ campaignId, times: 0 });
  if (asked.current.campaignId !== campaignId) asked.current = { campaignId, times: 0 };
  useEffect(() => {
    setContent(undefined);
    setFailed(false);
    setApproved(sample ? true : undefined);
    if (sample) return;
    let cancelled = false;
    let timer = 0;
    fetchPageContent(campaignId)
      .then((result) => {
        if (cancelled) return;
        asked.current.times = 0;
        setApproved(result.approved);
        setContent(result.content ?? undefined);
      })
      .catch(() => {
        if (cancelled) return;
        if (asked.current.times < again) {
          asked.current.times += 1;
          timer = window.setTimeout(() => setAttempt((n) => n + 1), ASK_AGAIN_MS);
        } else setFailed(true);
      });
    return () => { cancelled = true; window.clearTimeout(timer); };
    // `again` is how the page was asked for, not a reason to ask again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [campaignId, sample, attempt]);
  const retry = useCallback(() => { asked.current.times = 0; setAttempt((n) => n + 1); }, []);
  return { content, approved, failed, retry };
}

/**
 * Keeps the frame's page in step with `content`. Returns `send`, for the
 * frame's `onLoad`. `undefined` content is not sent: the page keeps whatever
 * it already has (its cached copy, or the sample) until there is an answer.
 */
/**
 * Whether Admin has accepted the campaign ("Approve campaign"), watched while
 * the Founder is on their page step (2026-11-16). It looks every few seconds,
 * and at once when the tab comes back into view, since a browser slows the
 * timers of a background tab. It stops looking once accepted.
 *
 * `accepted` is `undefined` until the first answer. `arrived` is true only
 * when the acceptance came in while the Founder was watching — the moment to
 * move them on; one already accepted on arrival is left to a Continue button,
 * so Back from the next screen is not bounced forward again.
 */
export function useCampaignAcceptance(campaignId: string, enabled: boolean): { accepted: boolean | undefined; arrived: boolean } {
  const sample = !UUID.test(campaignId);
  const [accepted, setAccepted] = useState<boolean | undefined>(undefined);
  const [arrived, setArrived] = useState(false);
  const sawWaiting = useRef(false);

  useEffect(() => {
    if (!enabled || sample) return;
    let cancelled = false;
    let done = false;
    let timer = 0;
    const check = () => {
      if (done) return;
      fetchPageStatus(campaignId)
        .then((status) => {
          if (cancelled || done) return;
          if (!status.accepted) { sawWaiting.current = true; setAccepted(false); return; }
          done = true;
          window.clearInterval(timer);
          if (sawWaiting.current) setArrived(true);
          setAccepted(true);
        })
        .catch(() => undefined);
    };
    check();
    timer = window.setInterval(check, 4000);
    const onVisible = () => { if (document.visibilityState === 'visible') check(); };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', check);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', check);
    };
  }, [campaignId, enabled, sample]);

  return { accepted, arrived };
}

export function useCampaignPageBridge(
  frame: RefObject<HTMLIFrameElement | null>,
  content: CampaignPageContent | null | undefined,
): () => void {
  const latest = useRef(content);
  latest.current = content;

  const send = useCallback(() => {
    const target = frame.current?.contentWindow;
    if (!target || latest.current === undefined) return;
    target.postMessage({ type: 'proovd:page:content', content: latest.current }, window.location.origin);
  }, [frame]);

  useEffect(() => {
    const receive = (event: MessageEvent) => {
      if (event.origin !== window.location.origin || event.source !== frame.current?.contentWindow) return;
      if ((event.data as { type?: unknown } | null)?.type === 'proovd:page:hello') send();
    };
    window.addEventListener('message', receive);
    return () => window.removeEventListener('message', receive);
  }, [frame, send]);

  useEffect(() => { send(); }, [content, send]);

  return send;
}
