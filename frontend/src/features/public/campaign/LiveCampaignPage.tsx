/**
 * The live campaign page — Spec §18, §33.6 (Phase 14b).
 *
 * `/campaign/:campaignId` for an approved, live (or ended) campaign. It fetches
 * the Backer-facing view from the public endpoint and decides what the address
 * shows.
 *
 * ── A live campaign is the designed page (2026-11-20) ───────────────────────
 * The owner: what a backer sees "must be the designed campaign page, the same
 * one the Founder sees in Manage Shop and Admin approves". So a live campaign
 * is `DesignedCampaignPage`, filling the window with no site shell round it,
 * under the same quiet cover from the first moment — while this read is still
 * out, and then until the page has drawn.
 *
 * DELIBERATELY CHANGED: until 2026-11-20 a live campaign rendered the older
 * `CampaignPage` below, inside the public site's header and footer, behind the
 * `PageLoading` panel.
 *
 * ── An ended campaign keeps the older page ──────────────────────────────────
 * It assembles the same `CampaignView` the samples render and hands it to the
 * one `CampaignPage` component, inside the public shell, so the
 * outcome-specific ended copy, the closed pre-order and the lost-link form
 * stay exactly as they were. An address with no public page keeps the
 * not-found surface, in that same shell.
 *
 * A visitor arriving through a Creator's link was redirected here by `/c/:code`
 * *after* the winner cookie was set, so the fetch below already carries it and
 * the endpoint resolves "You came through [handle]".
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router';
import { CampaignPage } from './CampaignPage.js';
import { DesignedCampaignPage } from './DesignedCampaignPage.js';
import { MagicLinkRequest } from './MagicLinkRequest.js';
import { Section, Measure } from '../../../components/index.js';
import { PublicLayout } from '../PublicLayout.js';
import { NotFoundSurface } from '../states.js';
import { fetchLiveCampaign, type LiveCampaignResponse } from './api.js';
import type { CampaignView } from './types.js';

/** Assembles the `CampaignView` from the public payload, or null if incomplete. */
function toCampaignView(res: LiveCampaignResponse): CampaignView | null {
  const p = res.campaign;
  // A live campaign always has dates and at least one reward (the launch stamps
  // the close, 14 days after it goes live, and review requires rewards). If any is missing, there is no
  // coherent page to render.
  if (!p.opensAt || !p.closesAt || p.rewards.length === 0) return null;
  const featuredRewardSku = p.featuredRewardSku ?? p.rewards[0]!.sku;

  const founderRefundPolicy =
    p.model === 'product' && p.founderRefundPolicy && p.founderRefundPolicy.title && p.founderRefundPolicy.effectiveDate
      ? {
          title: p.founderRefundPolicy.title,
          version: p.founderRefundPolicy.version,
          effectiveDate: p.founderRefundPolicy.effectiveDate,
          anchor: '#founder-refund-policy',
          summary: p.founderRefundPolicy.text ? [p.founderRefundPolicy.text] : [],
        }
      : null;

  return {
    slug: p.campaignId,
    model: p.model,
    title: p.title,
    tagline: p.tagline,
    founder: p.founder,
    opensAt: new Date(p.opensAt),
    closesAt: new Date(p.closesAt),
    rewards: p.rewards.map((r) => ({
      sku: r.sku,
      title: r.title,
      priceCents: BigInt(r.priceCents),
      contents: r.contents,
      delivery: r.delivery,
      fulfillment: r.fulfillment,
      badge: r.badge,
      limitedQuantity: r.limitedQuantity,
      remaining: r.remaining,
    })),
    featuredRewardSku,
    // Real tax is calculated at checkout for the Backer's address (Phase 15);
    // the real page renders no consent-with-amounts, so this is unused.
    sampleSalesTaxCents: 0n,
    orderThreshold: p.orderThreshold,
    // §21's own threshold measure — distinct Backers behind the active
    // pre-orders — composed from the append-only transition history (17a).
    //
    // This was hardcoded `null` from Phase 14b with the comment "needs
    // reservation counts (Phase 15)". Phase 15 shipped, and the null stayed:
    // no real Idea campaign has ever drawn a progress bar, and the threshold
    // panel is the largest single section of the rebuilt page.
    thresholdProgress: p.model === 'idea' ? p.preorderCounts.uniqueActiveBackers : null,
    // §18's Product hero: unique Backers and units reserved, never a public
    // dollar gate. `activeCount` is units; `uniqueActiveBackers` is people, and
    // they differ because a Product Backer may hold several transactions (§4.2).
    // Null on an Idea campaign, which has the threshold panel instead.
    momentum:
      p.model === 'product'
        ? {
            uniqueBackers: p.preorderCounts.uniqueActiveBackers,
            unitsReserved: p.preorderCounts.activeCount,
          }
        : null,
    statementDescriptor: p.statementDescriptor,
    story: p.story
      ? [{ heading: 'The story', paragraphs: p.story.split('\n\n').filter((s) => s.trim().length > 0) }]
      : [],
    faq: p.faq,
    refundSummary: p.refundSummary,
    founderRefundPolicy,
    commentsEnabled: p.commentsEnabled,
    isSample: false,
    ended: res.ended?.kind ?? null,
    endedExplanation: res.ended?.explanation ?? null,
    attribution: res.attribution,
    indexable: res.indexable,
    updates: res.updates,
    // The rebuilt page's own copy. Absent means the section does not render.
    heroHeadline: p.heroHeadline,
    heroHeadlineAccent: p.heroHeadlineAccent,
    founderPullQuote: p.founderPullQuote,
    platformLine: p.platformLine,
    demoContextLabel: p.demoContextLabel,
    benefitsHeading: p.benefitsHeading,
    rewardsHeading: p.rewardsHeading,
    updatesHeading: p.updatesHeading,
    faqHeading: p.faqHeading,
    demoMoments: p.demoMoments,
    benefitCards: p.benefitCards.map((c) => ({
      ...c,
      visualVariant: c.visualVariant as 'bars' | 'check' | 'dots',
    })),
    preorderCounts: p.preorderCounts,
  };
}

export function LiveCampaignPage() {
  const { campaignId = '' } = useParams();
  const [state, setState] = useState<
    | { status: 'loading' }
    | { status: 'not_found' }
    | { status: 'live'; campaign: LiveCampaignResponse }
    | { status: 'ended'; view: CampaignView }
  >({ status: 'loading' });
  // The designed page's own read found no page here: that answer stands, whichever read comes back first.
  const noPage = useRef(false);

  useEffect(() => {
    let cancelled = false;
    noPage.current = false;
    setState({ status: 'loading' });
    void (async () => {
      try {
        const res = await fetchLiveCampaign(campaignId);
        if (cancelled || noPage.current) return;
        // A campaign with no dates or no reward has no coherent page, designed or not.
        const view = res ? toCampaignView(res) : null;
        if (!res || !view) setState({ status: 'not_found' });
        else if (res.ended) setState({ status: 'ended', view });
        else setState({ status: 'live', campaign: res });
      } catch {
        if (cancelled || noPage.current) return;
        setState({ status: 'not_found' });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [campaignId]);

  const pageMissing = useCallback(() => {
    noPage.current = true;
    setState({ status: 'not_found' });
  }, []);

  // The designed page, from the first moment: its cover stands in while the read above is out, so a live
  // campaign never flashes the public shell before it. §19's checkout opens from the page's own buttons.
  if (state.status === 'loading' || state.status === 'live') {
    return (
      <DesignedCampaignPage
        key={campaignId}
        campaignId={campaignId}
        campaign={state.status === 'live' ? state.campaign : null}
        onMissing={pageMissing}
      />
    );
  }

  return (
    <PublicLayout>
      {state.status === 'not_found' ? (
        <NotFoundSurface />
      ) : (
        <>
          {/* Ended: the checkout never opens (`CampaignPage` closes it), and the page says why. */}
          <CampaignPage campaign={state.view} checkout={{ campaignId }} />
          {/*
            §5.5 (Phase 22b). The recovery path for a Backer whose magic link
            expired — on the campaign page because the campaign is the one thing
            they can always find again, and because `/link-unavailable` is shared
            by every token kind and deliberately varies on nothing. A Backer
            whose charge failed needs it most on an ended campaign.
          */}
          <Section breathe>
            <Measure>
              <MagicLinkRequest campaignId={campaignId} />
            </Measure>
          </Section>
        </>
      )}
    </PublicLayout>
  );
}
