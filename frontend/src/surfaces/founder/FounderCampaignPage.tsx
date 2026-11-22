import { useEffect, useMemo, useRef, useState } from 'react';
import { useParams, useSearchParams } from 'react-router';
import { buildCheckoutForm } from '@proovd/shared';
import { CheckoutPage, useCheckoutEntry } from '../../features/public/checkout/CheckoutPage.js';
import type { CheckoutDraft } from '../../features/public/checkout/CheckoutSteps.js';
import type { FormResult } from '../../features/public/checkout/api.js';
import { usePageBrand } from '../campaign-page/pageBrand.js';
import { useCampaignPageBridge, useFounderPageContent } from '../campaign-page/pageContent.js';
import { fetchFounderCheckoutForm } from './api.js';
import './founder-home.css';
import './founder-shop.css';

/*
 * A Founder's campaign page as a backer sees it (2026-11-20, the owner, of the link under the shop's name: "this
 * should link to the campaign page the backer sees"): the page Manage Shop shows, filling the window, with none of
 * the editor round it. It opens in a tab of its own from the homepage's head (`campaignPagePath`, home-kit).
 *
 * It is the page as Proovd approved it, which is what a backer gets: read through the Founder's own session, and
 * opened under a name of its own in this browser, so nothing changed in the editor here and not yet approved is
 * in it (the page's files keep an editor's changes under the name they are opened with, `proovd-scope.js`).
 *
 * Their own page, or nothing: while it is being read, and if it could not be, the sample's page never stands in
 * for it. Only a demo (`?demo`) for a Founder with no page yet (not approved) shows the sample's, as that demo's
 * Manage Shop does.
 *
 * ── Preorder opens the checkout form, as a preview (2026-11-20) ─────────────
 * The owner pressed Preorder here and nothing happened: the checkout opened only at a live campaign's public
 * address, and their campaign was not live yet. So the page is framed with `host=preview`, which has it say which
 * plan's Preorder was pressed (`Main.dc.html`, `previewHost`), and that opens the checkout page for that plan
 * exactly as a backer will get it: the same steps, the same questions (the Founder's own, read through their own
 * session; the sample's, made here with nothing asked of the server), in the page's own brand. It is a preview:
 * nothing is saved, no total is asked for and no card field exists, and it says so (`CheckoutSteps`, `preview`).
 */

/** The sample campaign, whose page stands in during a demo for a Founder with no page yet. */
const SAMPLE_CAMPAIGN = 'reference';
/** The name a campaign's page is opened under here: one no editor saves anything to. */
export const backerScope = (campaignId: string) => `backer:${campaignId}`;
/** How long the page has to say it's drawn before it's offered again. */
const LOAD_TIMEOUT = 18000;

/** The sample page's own three plans, by what its Preorder buttons say was pressed (`Main.dc.html`). */
const SAMPLE_PLANS: Readonly<Record<string, string>> = {
  'sample-founding': 'Founding backer',
  'sample-creator': 'Creator plan',
  'sample-plus': 'Backer plus',
};
/** The sample campaign as its page names it, and its text logo as the page sets it. */
const SAMPLE_PRODUCT = 'Clipzy';
const SAMPLE_WORDMARK = 'clipzy.';
/**
 * The sample campaign's checkout form: the sample page's own names, and nothing set for its questions. Made here,
 * so a demo asks the server for nothing.
 */
const SAMPLE_FORM = buildCheckoutForm({ model: 'idea', product: SAMPLE_PRODUCT, company: SAMPLE_PRODUCT, founder: 'FrOzair', settings: null });
const sampleForm = async (): Promise<FormResult> => ({ ok: true, form: SAMPLE_FORM });
/** The Founder's own form, read through their session: the campaign is not live, so the public read has none. */
const ownForm = (campaignId: string): Promise<FormResult> =>
  fetchFounderCheckoutForm(campaignId).then(
    ({ form }) => ({ ok: true as const, form }),
    () => ({ ok: false as const }),
  );

export function FounderCampaignPage() {
  const { campaignId = '' } = useParams();
  const [params] = useSearchParams();
  const demo = params.has('demo');
  const frame = useRef<HTMLIFrameElement>(null);
  // A read that fails is asked again by itself before anything is said of it.
  const page = useFounderPageContent(campaignId, { again: 2 });
  const own = page.approved === true && page.content !== undefined;
  // The sample campaign's page is the page's own example: nothing is read for it.
  const example = page.approved === true && page.content === undefined;
  const borrowed = demo && page.approved === false;
  const opened = own || example || borrowed;
  const scope = own ? backerScope(campaignId) : example ? campaignId : SAMPLE_CAMPAIGN;
  // The sample's page is drawn from its own content: nothing is sent to it.
  const sendContent = useCampaignPageBridge(frame, own ? page.content : undefined);
  const notYet = !demo && page.approved === false;
  const [ready, setReady] = useState(false);
  const [slow, setSlow] = useState(false);
  const [attempt, setAttempt] = useState(0);

  // The plans whose Preorder buttons open the preview, by the id the page says was pressed: the Founder's own, or
  // the sample's while it is the sample's page that shows.
  const ownPlans = own ? page.content?.plans : undefined;
  const plans = useMemo<Readonly<Record<string, string>>>(
    () => (own ? Object.fromEntries((ownPlans ?? []).map((plan) => [plan.id, plan.title])) : SAMPLE_PLANS),
    [own, ownPlans],
  );
  const checkout = useCheckoutEntry();
  const openCheckout = checkout.open;
  // What is typed in the preview is kept while this page is open, as a backer's is on the public page.
  const draft = useRef<CheckoutDraft>({});

  // The page says when it has drawn (content-overrides.js, `clipzy:edit:pageReady`), and which plan's Preorder
  // was pressed (`proovd:page:preorder`, said to this view because it frames the page with host=preview).
  useEffect(() => {
    const receive = (event: MessageEvent) => {
      if (event.origin !== window.location.origin || event.source !== frame.current?.contentWindow) return;
      const said = event.data as { type?: unknown; planId?: unknown } | null;
      if (said?.type === 'clipzy:edit:pageReady') {
        setReady(true);
        setSlow(false);
      } else if (said?.type === 'proovd:page:preorder' && typeof said.planId === 'string' && plans[said.planId] !== undefined) {
        openCheckout(said.planId);
      }
    };
    window.addEventListener('message', receive);
    return () => window.removeEventListener('message', receive);
  }, [plans, openCheckout]);

  useEffect(() => {
    if (!opened || ready) return;
    const timeout = window.setTimeout(() => setSlow(true), LOAD_TIMEOUT);
    return () => window.clearTimeout(timeout);
  }, [opened, ready, attempt]);

  // The tab is named for the campaign, as the page names itself.
  const name = own ? page.content?.name?.trim() : '';
  useEffect(() => {
    const before = document.title;
    document.title = name || 'Your campaign page';
    return () => { document.title = before; };
  }, [name]);

  // The plan the preview is open for, once the page under it has drawn, and the brand it wears, read off the page.
  const previewing = ready && checkout.at !== null && plans[checkout.at] !== undefined ? { id: checkout.at, title: plans[checkout.at]! } : null;
  const brand = usePageBrand(frame, ready, checkout.at);

  // Could not be read, or could not be drawn: either way it says so, and Reload asks again for whichever it was.
  const stuck = slow || page.failed;
  const again = () => {
    setSlow(false);
    setReady(false);
    if (page.failed) page.retry(); else setAttempt(value => value + 1);
  };

  return <div className="home home--shop">
    {notYet && <div className="home-shop__loading" role="status">
      <img src="/assets/proovd-logo.svg" alt="Proovd" />
      <h1>Your campaign page opens once you’re approved.</h1>
      <p>It opens here as soon as Proovd approves your application for payment.</p>
    </div>}
    {opened && <iframe
      key={`${scope}:${attempt}`}
      ref={frame}
      className="home-shop__frame"
      title="Your campaign page, as a backer sees it"
      allow="fullscreen"
      src={`/campaign-reference/Main.dc.html?campaign=${encodeURIComponent(scope)}&host=preview`}
      onLoad={sendContent}
    />}
    {!notYet && !ready && <div className="home-shop__loading" role="status">
      <img src="/assets/proovd-logo.svg" alt="Proovd" />
      <h1>{stuck ? 'Your campaign page couldn’t open.' : 'Opening your campaign page…'}</h1>
      <p>{stuck ? 'Try loading it again.' : 'It’s on its way.'}</p>
      {stuck && <button type="button" onClick={again}>Reload</button>}
    </div>}
    {/* The checkout form for the plan pressed, as a backer will get it. A preview: it has no way to a total or a card. */}
    {previewing && <CheckoutPage
      preview
      campaignId={own ? campaignId : SAMPLE_CAMPAIGN}
      reward={{ sku: previewing.id, title: previewing.title, priceCents: 0n, delivery: '' }}
      product={own ? (name || 'your page') : SAMPLE_PRODUCT}
      logo={own ? (page.content?.logo ?? null) : null}
      {...(own ? {} : { wordmark: SAMPLE_WORDMARK })}
      brand={brand}
      draft={draft.current}
      fetchFormFn={own ? ownForm : sampleForm}
      onClose={checkout.close}
    />}
  </div>;
}
