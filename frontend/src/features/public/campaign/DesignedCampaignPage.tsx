/**
 * The campaign page a backer sees: the designed page (2026-11-20).
 *
 * The owner: the page a backer opens "must be the designed campaign page, the
 * same one the Founder sees in Manage Shop and Admin approves", with that
 * campaign's own content. So a live campaign's address shows
 * `/campaign-reference/Main.dc.html` filling the window, fed the saved page
 * from `GET /api/campaign/:id/page-content` (nothing from anybody's browser),
 * as `FounderCampaignPage` shows a Founder theirs.
 *
 * ── Opened under a name of its own ──────────────────────────────────────────
 * The page's files keep their browser storage under the `?campaign=` value
 * (`proovd-scope.js`), and a Founder's editor saves its changes under the
 * campaign's bare id. Here the page is opened as `public:<id>`, a name no
 * editor writes to, so a Founder who edited their page in this same browser
 * still sees what a backer sees.
 *
 * ── What the page tells this one ────────────────────────────────────────────
 * Framed with `host=public`, and only then, the page says (Main.dc.html,
 * `tellHost`):
 *   proovd:page:drawn     the campaign's own content is on the page. The cover
 *                         lifts on this and not on the page's first paint,
 *                         which can still be the sample campaign's;
 *   proovd:page:preorder  a Preorder button was pressed, with `planId`, the
 *                         reward package it belongs to;
 *   proovd:page:recover   "Already preordered?" in its footer was pressed.
 *
 * ── Nothing reaches a card except through the checkout ──────────────────────
 * The page holds no payment field. A press opens the one `CheckoutPage`, for
 * the reward whose id the plan carries, and that is where the seller, the
 * exact total and the consent are read before any card is entered (§19).
 *
 * ── The checkout is the page's next page (2026-11-20) ───────────────────────
 * It takes the whole window over and wears this page's own brand, read off
 * the frame once the page has drawn (`pageBrand.ts`), with the Founder's logo
 * at its top. It is open while the browser's history says so
 * (`useCheckoutEntry`), so the browser's Back button returns here; and what a
 * backer typed in it is kept while this page stays open, so coming back to it
 * loses nothing.
 *
 * ── What the older page said that this one does not draw ────────────────────
 * "You came through [handle]" (§18) is a small note at the window's foot, and
 * the lost-link form opens from the page's footer. The noindex switch for
 * Days 1–7 is the same tag as before. An ended campaign is not shown here at
 * all: `LiveCampaignPage` keeps the older page for it.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { attributionMayEarn, type CampaignPageContent } from '@proovd/shared';
import { Drawer } from '../../../components/index.js';
import { useCampaignPageBridge } from '../../../surfaces/campaign-page/pageContent.js';
import { usePageBrand } from '../../../surfaces/campaign-page/pageBrand.js';
import { CheckoutPage, useCheckoutEntry } from '../checkout/CheckoutPage.js';
import type { CheckoutDraft } from '../checkout/CheckoutSteps.js';
import { MAGIC_LINK_QUESTION, MagicLinkRequest } from './MagicLinkRequest.js';
import { fetchPublicPageContent, type LiveCampaignResponse } from './api.js';
import type { AttributionBanner } from './types.js';
import './designed-campaign.css';

/** How long the page has to say it has drawn before it is offered again, as a Founder's own view of it waits. */
const LOAD_TIMEOUT = 18000;
/** How long "… is sold out" stays up. */
const NOTICE_MS = 6000;

/** The name the page keeps its browser storage under here: never the bare id a Founder's editor saves under. */
export function publicPageScope(campaignId: string): string {
  return `public:${campaignId}`;
}

/** The designed page as a backer's tab frames it. */
export function publicPageSrc(campaignId: string): string {
  return `/campaign-reference/Main.dc.html?campaign=${encodeURIComponent(publicPageScope(campaignId))}&host=public`;
}

type PageRead =
  | { status: 'loading' }
  | { status: 'ready'; content: CampaignPageContent }
  | { status: 'failed' };

/**
 * §18: a creator-link arrival shows "You came through [handle]" and explains
 * that the creator may earn if the later charge succeeds. The line shows as a
 * small note; pressing it opens the explanation, which never promises an
 * earning a paused link cannot make.
 */
function CameThrough({ attribution }: { attribution: AttributionBanner }) {
  const [open, setOpen] = useState(false);
  const handle = attribution.handle ?? 'a Creator';
  return (
    <div className="campaign-host__pill" role="note">
      <button type="button" aria-expanded={open} onClick={() => setOpen((value) => !value)}>
        You came through <b>{handle}</b>
      </button>
      {open ? (
        <p>
          {attributionMayEarn(attribution.status)
            ? `If you preorder on this browser and your card is later charged, ${handle} may earn a commission, at no extra cost to you. This works on this browser only.`
            : `${handle}'s link is not currently earning on this campaign. Your preorder and price are unaffected.`}
        </p>
      ) : null}
    </div>
  );
}

export function DesignedCampaignPage({
  campaignId,
  campaign,
  onMissing,
}: {
  campaignId: string;
  /** The live campaign, or null while it is still being read: until then only the cover shows. */
  campaign: LiveCampaignResponse | null;
  /** There is no page at this address after all. */
  onMissing: () => void;
}) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [page, setPage] = useState<PageRead>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const [drawn, setDrawn] = useState(false);
  const [stuck, setStuck] = useState(false);
  // The checkout is open for the plan the browser's history entry names, and for no other reason.
  const checkout = useCheckoutEntry();
  const openCheckout = checkout.open;
  // What a backer has typed in it, kept for as long as this page is open.
  const draft = useRef<CheckoutDraft>({});
  const [recovering, setRecovering] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const missing = useRef(onMissing);
  missing.current = onMissing;

  // The saved page, read beside the campaign itself so neither waits for the other.
  useEffect(() => {
    let cancelled = false;
    setPage({ status: 'loading' });
    fetchPublicPageContent(campaignId).then(
      (content) => {
        if (cancelled) return;
        if (content) setPage({ status: 'ready', content });
        else missing.current();
      },
      () => {
        if (!cancelled) setPage({ status: 'failed' });
      },
    );
    return () => {
      cancelled = true;
    };
  }, [campaignId, attempt]);

  const content = page.status === 'ready' ? page.content : undefined;
  // Nothing is framed until it is known to be a live campaign and its page is in hand.
  const opening = campaign !== null && content !== undefined;
  const sendContent = useCampaignPageBridge(frame, opening ? content : undefined);

  /**
   * A press on one of the page's Preorder buttons. The plan's id is the reward
   * package's, so the checkout opens for the package that was pressed; a press
   * that names none of this campaign's packages opens nothing. A sold-out
   * package says so instead of opening a checkout that would refuse it (§19).
   */
  const preorder = useCallback(
    (planId: unknown) => {
      if (!campaign) return;
      const reward = campaign.campaign.rewards.find((entry) => entry.id === planId);
      if (!reward) return;
      if (reward.remaining === 0) {
        setNotice(`${reward.title} is sold out`);
        return;
      }
      setNotice(null);
      openCheckout(reward.id);
    },
    [campaign, openCheckout],
  );

  useEffect(() => {
    const receive = (event: MessageEvent) => {
      if (event.origin !== window.location.origin || event.source !== frame.current?.contentWindow) return;
      const said = event.data as { type?: unknown; planId?: unknown } | null;
      if (said?.type === 'proovd:page:drawn') {
        setDrawn(true);
        setStuck(false);
      } else if (said?.type === 'proovd:page:preorder') preorder(said.planId);
      else if (said?.type === 'proovd:page:recover') setRecovering(true);
    };
    window.addEventListener('message', receive);
    return () => window.removeEventListener('message', receive);
  }, [preorder]);

  useEffect(() => {
    if (!opening || drawn) return;
    const timeout = window.setTimeout(() => setStuck(true), LOAD_TIMEOUT);
    return () => window.clearTimeout(timeout);
  }, [opening, drawn, attempt]);

  useEffect(() => {
    if (!notice) return;
    const timeout = window.setTimeout(() => setNotice(null), NOTICE_MS);
    return () => window.clearTimeout(timeout);
  }, [notice]);

  // The tab is named for the campaign, as the page names itself.
  const name = content?.name?.trim() || campaign?.campaign.title || '';
  useEffect(() => {
    if (!name) return;
    const before = document.title;
    document.title = name;
    return () => {
      document.title = before;
    };
  }, [name]);

  const again = () => {
    setStuck(false);
    setDrawn(false);
    setAttempt((value) => value + 1);
  };
  const failed = page.status === 'failed' || stuck;

  // The plan the checkout is open for, once the page under it has drawn; and the brand it wears, read off the
  // page each time it opens, so a colour that came with the page's content is the one worn.
  const reserving = drawn && campaign && checkout.at ? (campaign.campaign.rewards.find((entry) => entry.id === checkout.at) ?? null) : null;
  const brand = usePageBrand(frame, drawn, checkout.at);

  return (
    <div className="campaign-host">
      {/* §18 discovery: Days 1–7 are excluded from indexing. React 19 hoists this. */}
      {campaign?.indexable === false ? <meta name="robots" content="noindex, nofollow" /> : null}

      {opening ? (
        <iframe
          key={attempt}
          ref={frame}
          className="campaign-host__frame"
          title={name ? `${name} campaign page` : 'Campaign page'}
          allow="fullscreen"
          src={publicPageSrc(campaignId)}
          onLoad={sendContent}
        />
      ) : null}

      {drawn && campaign && (campaign.attribution || notice) ? (
        <div className="campaign-host__notes">
          {notice ? (
            <div className="campaign-host__pill" role="status">
              <p>{notice}</p>
            </div>
          ) : null}
          {campaign.attribution ? <CameThrough attribution={campaign.attribution} /> : null}
        </div>
      ) : null}

      {!drawn ? (
        <div className="campaign-host__loading" role="status">
          <img src="/assets/proovd-logo.svg" alt="Proovd" />
          <h1>{failed ? 'This campaign page couldn’t open.' : 'Opening this campaign page…'}</h1>
          <p>{failed ? 'Try loading it again.' : 'It’s on its way.'}</p>
          {failed ? (
            <button type="button" onClick={again}>
              Reload
            </button>
          ) : null}
        </div>
      ) : null}

      {/* §19: the real pre-order checkout, mounted when a plan's button is pressed. The only way to a card. */}
      {campaign && reserving ? (
        <CheckoutPage
          campaignId={campaignId}
          reward={{
            sku: reserving.sku,
            title: reserving.title,
            priceCents: BigInt(reserving.priceCents),
            delivery: reserving.delivery,
          }}
          model={campaign.campaign.model}
          product={name || campaign.campaign.title}
          logo={content?.logo ?? null}
          brand={brand}
          draft={draft.current}
          onClose={checkout.close}
        />
      ) : null}

      {/* §5.5: the way back for a backer whose magic link expired, opened from the page's footer. */}
      {recovering ? (
        <Drawer openNow onClosed={() => setRecovering(false)} title={MAGIC_LINK_QUESTION}>
          <MagicLinkRequest campaignId={campaignId} heading={false} />
        </Drawer>
      ) : null}
    </div>
  );
}
