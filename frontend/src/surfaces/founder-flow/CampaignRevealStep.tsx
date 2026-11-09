import { useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router';
import { Dialog } from 'radix-ui';
import { CampaignPreview } from '../founder/CampaignPreview.js';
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
  return <CampaignRevealScreen campaignId={campaignId} onContinue={() => leaveToPage('campaign-ready')} onBack={() => leaveToPage('community', -1)} />;
}

export function CampaignRevealScreen({ campaignId, onContinue, onBack }: {
  campaignId: string; answers?: string[]; onContinue: () => void; onBack: () => void;
}) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [frameAttempt, setFrameAttempt] = useState(0);
  const [reviewOpen, setReviewOpen] = useState(false);
  const firstReady = useRef(true);
  const mode = (value: 'edit' | 'preview') => frame.current?.contentWindow?.postMessage({ type: 'proovd:campaign:mode', mode: value }, window.location.origin);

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
      <iframe key={frameAttempt} ref={frame} title="Campaign design preview and editor" allow="fullscreen" src={`/campaign-reference/editor.html?campaign=${encodeURIComponent(campaignId)}`} onLoad={() => frame.current?.contentWindow?.postMessage({ type: 'proovd:campaign:ping' }, window.location.origin)} />
    </div>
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
          <Dialog.Title>Your campaign<br />is in review.</Dialog.Title>
          <Dialog.Description>Our team is taking a look. Tweak the words, swap an image, and make every detail feel like you.</Dialog.Description>
          <button className="campaign-review__primary" onClick={() => { setReviewOpen(false); mode('edit'); }}>Edit my campaign <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"><path d="M4 12h16m-6-6 6 6-6 6" /></svg></button>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  </div>;
}
