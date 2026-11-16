import { useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router';
import { Dialog } from 'radix-ui';
import type { CampaignPageContent } from '@proovd/shared';
import { CampaignPreview } from '../founder/CampaignPreview.js';
import { useCampaignAcceptance, useCampaignPageBridge, useFounderPageContent } from '../campaign-page/pageContent.js';
import { FlowPage, useFlowNav } from './FlowPage.js';
import { PITCH_DEMO } from './referenceWalkthrough.js';
import './campaign-reveal.css';

export function CampaignRevealStep() {
  const { campaignId = '' } = useParams();
  // The supplied editor is a reference, never a substitute for a server review or live build.
  if (!PITCH_DEMO) return <CampaignPreview />;
  return <FlowPage pageId="campaign-reveal" param={campaignId}><CampaignRevealLoader key={campaignId} campaignId={campaignId} /></FlowPage>;
}

function CampaignRevealLoader({ campaignId }: { campaignId: string }) {
  const { leaveToPage } = useFlowNav();
  // The page Proovd wrote from the Founder's answers — copy, visuals, colours,
  // one card per product visual. Proovd writes it while it approves the Founder
  // for payment (2026-11-16), so a Founder who has paid finds it written: there
  // is no "being written" wait. One who is not approved yet belongs on
  // Application review, which is the only waiting screen.
  const page = useFounderPageContent(campaignId);
  const notYet = page.approved === false;
  useEffect(() => {
    if (notYet) leaveToPage('application-review', -1);
  }, [notYet, leaveToPage]);

  // The Founder waits here for Admin to accept the campaign ("Approve
  // campaign", 2026-11-16) — not for the launch. Accepted while they watch, it
  // says so and moves them on to the letter that follows; already accepted
  // when they arrive, it says so and offers Continue.
  const acceptance = useCampaignAcceptance(campaignId, page.approved === true);
  useEffect(() => {
    if (!acceptance.arrived) return;
    const timer = window.setTimeout(() => leaveToPage('campaign-ready'), 2500);
    return () => window.clearTimeout(timer);
  }, [acceptance.arrived, leaveToPage]);

  if (page.approved !== true) {
    return <CampaignPageLoading failed={page.failed} onRetry={page.retry} onBack={() => leaveToPage('community', -1)} />;
  }
  return <CampaignRevealScreen
    campaignId={campaignId}
    content={page.content}
    accepted={acceptance.accepted ? (acceptance.arrived ? 'arrived' : 'already') : null}
    onContinue={() => leaveToPage('campaign-ready')}
    onBack={() => leaveToPage('community', -1)}
  />;
}

/** The moment the page's content is on its way — or the retry if fetching it failed. */
export function CampaignPageLoading({ failed, onRetry, onBack }: {
  failed: boolean; onRetry: () => void; onBack: () => void;
}) {
  return <div className="campaign-reveal">
    <div className="campaign-reveal__loading" role="status">
      <img src="/assets/proovd-logo.svg" alt="Proovd" />
      <h1>{failed ? 'We couldn’t load your page.' : 'Opening your campaign page…'}</h1>
      <p>{failed ? 'Try again in a moment. Nothing you’ve told us has been lost.' : 'One moment.'}</p>
      {failed ? <button type="button" onClick={onRetry}>Try again</button> : null}
      <button type="button" className="campaign-reveal-link" onClick={onBack}>Back</button>
    </div>
  </div>;
}

export function CampaignRevealScreen({ campaignId, content, accepted = null, onContinue, onBack }: {
  campaignId: string; answers?: string[]; content?: CampaignPageContent;
  /**
   * Admin accepted the campaign (2026-11-16): `'arrived'` while the Founder
   * watched — they are about to be moved on — or `'already'` on arrival.
   */
  accepted?: 'arrived' | 'already' | null;
  onContinue: () => void; onBack: () => void;
}) {
  const frame = useRef<HTMLIFrameElement>(null);
  const sendContent = useCampaignPageBridge(frame, content);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [frameAttempt, setFrameAttempt] = useState(0);
  const [reviewOpen, setReviewOpen] = useState(false);
  const firstReady = useRef(true);
  const mode = (value: 'edit' | 'preview') => frame.current?.contentWindow?.postMessage({ type: 'proovd:campaign:mode', mode: value }, window.location.origin);

  // The editor's "Application status" says so too, and the welcome dialog steps aside.
  useEffect(() => {
    if (!accepted) return;
    setReviewOpen(false);
    frame.current?.contentWindow?.postMessage({ type: 'proovd:campaign:accepted' }, window.location.origin);
  }, [accepted, ready]);

  useEffect(() => {
    const receive = (event: MessageEvent) => {
      if (event.origin !== window.location.origin || event.source !== frame.current?.contentWindow) return;
      if (event.data?.type === 'proovd:campaign:ready') { setReady(true); setFailed(false); if (firstReady.current) { firstReady.current = false; setReviewOpen(true); } }
      if (event.data?.type === 'proovd:campaign:continue') onContinue();
      if (event.data?.type === 'proovd:campaign:back') onBack();

    };
    window.addEventListener('message', receive);
    return () => window.removeEventListener('message', receive);
  }, [onContinue, onBack]);

  useEffect(() => {
    if (ready) return;
    const timeout = window.setTimeout(() => setFailed(true), 18000);
    return () => window.clearTimeout(timeout);
  }, [ready, frameAttempt]);

  return <div className="campaign-reveal">
    <div className="campaign-reveal__page" inert={!ready}>
      <iframe key={frameAttempt} ref={frame} title="Campaign design preview and editor" allow="fullscreen" src={`/campaign-reference/editor.html?campaign=${encodeURIComponent(campaignId)}`} onLoad={() => { frame.current?.contentWindow?.postMessage({ type: 'proovd:campaign:ping' }, window.location.origin); sendContent(); }} />
    </div>
    {accepted && ready ? <div className="campaign-reveal__accepted" role="status">
      <p><b>Your campaign is approved.</b>{accepted === 'arrived' ? ' Taking you to the next step…' : ''}</p>
      {accepted === 'already' ? <button type="button" onClick={onContinue}>Continue</button> : null}
    </div> : null}
    {!ready && <div className="campaign-reveal__loading" role="status">
      <img src="/assets/proovd-logo.svg" alt="Proovd" />
      <h1>{failed ? 'The preview couldn’t open.' : 'A little bit of you. In every detail.'}</h1>
      <p>{failed ? 'Try loading it again. Your saved edits stay on this device.' : 'Your campaign is coming together.'}</p>
      {failed && <button onClick={() => { setFailed(false); setFrameAttempt(value => value + 1); }}>Reload preview</button>}
      <button className="campaign-reveal-link" onClick={onBack}>Back</button>
    </div>}
    <Dialog.Root open={reviewOpen} onOpenChange={setReviewOpen}>
      <Dialog.Portal><Dialog.Overlay className="campaign-review__overlay" />
        <Dialog.Content className="campaign-review" onCloseAutoFocus={event => { event.preventDefault(); frame.current?.focus(); }}>
          <Dialog.Close className="campaign-review__close" aria-label="Close review message"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"><path d="m6 6 12 12M18 6 6 18" /></svg></Dialog.Close>
          <img className="campaign-review__art" src="/assets/review-lens.webp" alt="" />
          <Dialog.Title>Your campaign page<br />is ready.</Dialog.Title>
          <Dialog.Description>We wrote it from everything you told us. Look it over, and make any detail feel more like you.</Dialog.Description>
          <button className="campaign-review__primary" onClick={() => { setReviewOpen(false); mode('edit'); }}>Edit my campaign <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"><path d="M4 12h16m-6-6 6 6-6 6" /></svg></button>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  </div>;
}
