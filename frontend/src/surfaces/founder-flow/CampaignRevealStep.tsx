import { useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router';
import { Dialog } from 'radix-ui';
import type { CampaignPageContent } from '@proovd/shared';
import { CampaignPreview } from '../founder/CampaignPreview.js';
import { useCampaignAcceptance, useCampaignPageBridge, useFounderPageContent } from '../campaign-page/pageContent.js';
import { FlowPage, useFlowNav } from './FlowPage.js';
import { PITCH_DEMO } from './referenceWalkthrough.js';
import { usePhoneLayout } from './usePhoneLayout.js';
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

/** How long reading the page may take before the screen says it is opening. */
const SLOW_MS = 1500;
/** Tells the editor to open for editing ('edit') or to show the page ('preview'). */
const postMode = (frame: HTMLIFrameElement | null, mode: 'edit' | 'preview') =>
  frame?.contentWindow?.postMessage({ type: 'proovd:campaign:mode', mode }, window.location.origin);

/**
 * While the page's content is on its way — or the retry if fetching it failed. The owner (2026-11-26): no loading
 * screen on the way to the page. The read takes a moment, so nothing shows; only one that takes long says so.
 */
export function CampaignPageLoading({ failed, onRetry, onBack }: {
  failed: boolean; onRetry: () => void; onBack: () => void;
}) {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => setSlow(true), SLOW_MS);
    return () => window.clearTimeout(timer);
  }, []);
  if (!failed && !slow) return <div className="campaign-reveal" aria-busy="true" />;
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
  // The owner (2026-11-26): straight to the page, never a loading screen. The review card opens at once, over the
  // page while it loads under the card's shade, and what the card asks for waits until the page is ready.
  const [reviewOpen, setReviewOpen] = useState(!accepted);
  const pendingMode = useRef<'edit' | 'preview' | null>(null);
  // Phones (the editor's own phone layout starts at 680px, proovd-editor.css).
  const phone = usePhoneLayout('(max-width: 680px)');
  const mode = (value: 'edit' | 'preview') => { if (ready) postMode(frame.current, value); else pendingMode.current = value; };

  // The editor's "Application status" says so too, and the welcome dialog steps aside.
  useEffect(() => {
    if (!accepted) return;
    setReviewOpen(false);
    frame.current?.contentWindow?.postMessage({ type: 'proovd:campaign:accepted' }, window.location.origin);
  }, [accepted, ready]);

  useEffect(() => {
    const receive = (event: MessageEvent) => {
      if (event.origin !== window.location.origin || event.source !== frame.current?.contentWindow) return;
      if (event.data?.type === 'proovd:campaign:ready') {
        setReady(true); setFailed(false);
        if (pendingMode.current) { postMode(frame.current, pendingMode.current); pendingMode.current = null; }
      }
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
    {failed && !ready && <div className="campaign-reveal__loading" role="status">
      <img src="/assets/proovd-logo.svg" alt="Proovd" />
      <h1>The preview couldn’t open.</h1>
      <p>Try loading it again. Your saved edits stay on this device.</p>
      <button onClick={() => { setFailed(false); setFrameAttempt(value => value + 1); }}>Reload preview</button>
      <button className="campaign-reveal-link" onClick={onBack}>Back</button>
    </div>}
    <Dialog.Root open={reviewOpen} onOpenChange={setReviewOpen}>
      <Dialog.Portal><Dialog.Overlay className="campaign-review__overlay" />
        <Dialog.Content className="campaign-review" onCloseAutoFocus={event => { event.preventDefault(); frame.current?.focus(); }}>
          {/* Phones (2026-11-26), the owner: no X. "Edit here", or a tap beside the card, puts it away. */}
          {!phone && <Dialog.Close className="campaign-review__close" aria-label="Close review message"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"><path d="m6 6 12 12M18 6 6 18" /></svg></Dialog.Close>}
          <img className="campaign-review__art" src="/assets/review-lens.webp" alt="" />
          {phone ? <>
            {/* Phones (2026-11-26), the owner: the page is ready and in review, said plainly in the headline, with
                Proovd's advice to edit it on a laptop in one line, and one short way on here. */}
            <Dialog.Title>Your page is ready.<br />It’s in review.</Dialog.Title>
            {/* The owner's words (2026-12-01), as the desktop card's own line says it. */}
            <Dialog.Description>On a laptop you can edit while you wait for acceptance. Our team will get in touch within one day.</Dialog.Description>
            <button className="campaign-review__primary" onClick={() => { setReviewOpen(false); mode('edit'); }}>Edit here</button>
          </> : <>
            {/* The phone's words (owner, 2026-11-30); its laptop advice stays on phones, where it makes sense. */}
            <Dialog.Title>Your page is ready.<br />It’s in review.</Dialog.Title>
            {/* What to do meanwhile, and when they hear back (2026-11-30, the owner). */}
            <Dialog.Description>You can edit while you wait for acceptance. Our team will get in touch by email within 1 day.</Dialog.Description>
            <button className="campaign-review__primary" onClick={() => { setReviewOpen(false); mode('edit'); }}>Edit here <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"><path d="M4 12h16m-6-6 6 6-6 6" /></svg></button>
          </>}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  </div>;
}
