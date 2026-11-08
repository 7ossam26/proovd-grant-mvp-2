import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { founderFlowPath } from '@proovd/shared';
import { StatePanel, NO_ACTION } from '../../components/index.js';
import { SurfaceLoading } from '../../features/public/states.js';
import {
  fetchOpenness,
  fetchApplicationReview,
  recordOpenness,
  submitApplicationReview,
  FounderRequestError,
  type OpennessState,
} from '../founder/api.js';
import { FlowPage, HelpDrawer, useFlowNav } from './FlowPage.js';
import './creator-payment.css';

const STAGE_WIDTH = 2496;
const STAGE_HEIGHT = 1542;
const PAGE_SCALE = 0.78;

const PAYMENT_MODELS = [
  {
    stance: 'not_open' as const,
    title: 'No optional fixed Creator payment',
    art: '/assets/pie-cursor.webp',
    body: 'Creators are paid only through their agreed share of captured pre-orders.',
  },
  {
    stance: 'open' as const,
    title: 'Open to an optional fixed Creator payment',
    art: '/assets/cash-hand.webp',
    body: 'A Creator may propose a fixed payment alongside a lower agreed percentage. Nothing is agreed on this screen.',
  },
] as const;

function fittedScale(): number {
  return Math.min(window.innerWidth / STAGE_WIDTH, window.innerHeight / STAGE_HEIGHT) * PAGE_SCALE;
}

export function CreatorPaymentStep() {
  const { campaignId = '' } = useParams();
  const navigate = useNavigate();
  const [openness, setOpenness] = useState<OpennessState | null>(null);
  const [failure, setFailure] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    Promise.all([fetchOpenness(campaignId), fetchApplicationReview(campaignId)])
      .then(([{ openness: result }, { applicationReview }]) => {
        if (cancelled) return;
        if (applicationReview.required && applicationReview.review) {
          void navigate(
            founderFlowPath(applicationReview.mayContinue ? 'fee' : 'application-review', campaignId),
            { replace: true },
          );
          return;
        }
        setOpenness(result);
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        setFailure(
          error instanceof FounderRequestError
            ? (error.detail.whatHappened ?? error.detail.title)
            : 'We could not open this step.',
        );
      });
    return () => { cancelled = true; };
  }, [campaignId, navigate]);

  if (failure) {
    return (
      <FlowPage pageId="creator-payment" param={campaignId}>
        <StatePanel
          state="We could not open this step"
          whatHappened={failure}
          next="Reload the page. Nothing about your campaign has changed."
          owner="Proovd"
          nextUpdate="As soon as you reload"
          action={NO_ACTION}
          reference={campaignId}
          getHelp={{ href: '/support' }}
          ring
        />
      </FlowPage>
    );
  }

  if (!openness) return <SurfaceLoading subject="this step" reference="Your campaign" />;

  return (
    <FlowPage pageId="creator-payment" param={campaignId}>
      {openness.applicable ? (
        <PaymentPicker openness={openness} campaignId={campaignId} onRecorded={setOpenness} />
      ) : (
        <PaymentExplainer campaignId={campaignId} />
      )}
    </FlowPage>
  );
}

function ReferenceChrome({ backLabel }: { backLabel: string }) {
  const { param, swapToPage } = useFlowNav();
  return (
    <>
      <button type="button" className="ff-paypick__back" aria-label={backLabel} onClick={() => swapToPage('match', -1)}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5 8 12l7 7" /></svg>
        Back
      </button>
      <header className="ff-paypick__top">
        <img className="ff-paypick__logo" src="/assets/proovd-logo.svg" alt="proovd" />
        <HelpDrawer
          pageId="creator-payment"
          param={param}
          trigger={<button type="button" className="ff-paypick__help">Help</button>}
        />
      </header>
    </>
  );
}

function PaymentPicker({ openness, campaignId, onRecorded }: {
  openness: OpennessState;
  campaignId: string;
  onRecorded: (next: OpennessState) => void;
}) {
  const { swapToPage } = useFlowNav();
  const stage = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(openness.stance === 'open' ? 1 : 0);
  const [modal, setModal] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const model = PAYMENT_MODELS[index];

  const continueToReviewOrFee = useCallback(async () => {
    const result = await submitApplicationReview(campaignId);
    swapToPage(result.applicationReview.required ? 'application-review' : 'fee', 1);
  }, [campaignId, swapToPage]);

  const finishModal = useCallback(async () => {
    setBusy(true);
    setError(null);
    try {
      await continueToReviewOrFee();
    } catch (cause: unknown) {
      setBusy(false);
      setError(
        cause instanceof FounderRequestError
          ? (cause.detail.whatHappened ?? cause.detail.title)
          : 'We could not continue. Nothing has changed.',
      );
    }
  }, [continueToReviewOrFee]);

  useLayoutEffect(() => {
    const el = stage.current;
    if (!el) return;
    const fit = () => { el.style.transform = `translate(-50%, -50%) scale(${fittedScale()})`; };
    fit();
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, []);

  const choose = useCallback(async () => {
    setBusy(true);
    setError(null);
    try {
      const result = await recordOpenness(campaignId, model.stance);
      onRecorded(result.openness);
      if (model.stance === 'open') {
        setModal(true);
        setBusy(false);
      } else {
        await continueToReviewOrFee();
      }
    } catch (cause: unknown) {
      setBusy(false);
      setError(
        cause instanceof FounderRequestError
          ? (cause.detail.whatHappened ?? cause.detail.title)
          : 'We could not record that. Nothing has changed.',
      );
    }
  }, [campaignId, continueToReviewOrFee, model.stance, onRecorded]);

  const move = (delta: number) => setIndex((current) => (current + delta + PAYMENT_MODELS.length) % PAYMENT_MODELS.length);

  return (
    <section className="ff-paypick" data-paypick="1">
      <ReferenceChrome backLabel="Back to Creator match" />
      {modal ? (
        <div className="ff-paypick__modal-layer" role="presentation">
          <div className="ff-paypick__modal" role="dialog" aria-modal="true" aria-labelledby="fixed-payment-title" data-pay-modal="1">
            <span id="fixed-payment-title" className="ff-paypick__modal-tag">Optional fixed Creator payment</span>
            <p>A Proovd representative will help both sides record a proposal. Nothing is agreed until the Creator and Founder accept the same version.</p>
            {error ? <p className="ff-paypick__error" role="alert">{error}</p> : null}
            <button type="button" disabled={busy} onClick={() => void finishModal()}>{busy ? 'Continuing…' : 'Got it'}</button>
          </div>
        </div>
      ) : null}
      <div className="ff-paypick__stage" data-page-stage="1" ref={stage}>
        <div className="ff-paypick__column">
          <span className="ff-paypick__note" data-anim="note">Choose your creator payment structure</span>
          <h1 className="ff-paypick__title" data-anim="head">{model.title}</h1>
          <div className="ff-paypick__art-row" data-anim="art">
            <ArrowButton direction="left" onClick={() => move(-1)} />
            <span key={model.art} className="ff-paypick__art" data-pay-art="1" style={{ backgroundImage: `url(${model.art})` }} role="img" aria-label={model.title} />
            <ArrowButton direction="right" onClick={() => move(1)} />
          </div>
          <p className="ff-paypick__body" data-anim="body">{model.body}</p>
          {error ? <p className="ff-paypick__error" role="alert">{error}</p> : null}
          <button type="button" className="ff-paypick__cta" data-anim="cta" disabled={busy} onClick={() => void choose()}>
            {busy ? 'Selecting…' : 'Select'}
          </button>
        </div>
      </div>
    </section>
  );
}

function ArrowButton({ direction, onClick }: { direction: 'left' | 'right'; onClick: () => void }) {
  return (
    <button type="button" className="ff-paypick__arrow" aria-label={`${direction === 'left' ? 'Previous' : 'Next'} payment structure`} onClick={onClick}>
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d={direction === 'left' ? 'M15 5 8 12l7 7' : 'm9 5 7 7-7 7'} /></svg>
    </button>
  );
}

function PaymentExplainer({ campaignId }: { campaignId: string }) {
  const { swapToPage, param } = useFlowNav();
  const stage = useRef<HTMLDivElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const continueToReviewOrFee = useCallback(async () => {
    setBusy(true);
    setError(null);
    try {
      const result = await submitApplicationReview(campaignId);
      swapToPage(result.applicationReview.required ? 'application-review' : 'fee', 1);
    } catch (cause: unknown) {
      setBusy(false);
      setError(
        cause instanceof FounderRequestError
          ? (cause.detail.whatHappened ?? cause.detail.title)
          : 'We could not continue. Nothing has changed.',
      );
    }
  }, [campaignId, swapToPage]);

  useLayoutEffect(() => {
    const el = stage.current;
    if (!el) return;
    const fit = () => { el.style.transform = `translate(-50%, -50%) scale(${Math.min(window.innerWidth / 2048, window.innerHeight / 1265)})`; };
    fit();
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, []);

  return (
    <section className="ff-payment-split" data-pay="1" aria-label="How each sale is shared">
      <div className="ff-payment-split__stage" data-page-stage="1" ref={stage}>
        <header className="ff-payment-split__top">
          <img src="/assets/proovd-logo.svg" alt="Proovd" />
          <HelpDrawer pageId="creator-payment" param={param} trigger={<button type="button" className="ff-payment-split__help">HELP</button>} />
        </header>
        <div className="ff-payment-split__content">
          <div className="ff-payment-split__bar" aria-label="You keep 57%, Creators 35%, Proovd 8%">
            <span>You keep 57%</span><span>Creators 35%</span><span>Proovd 8%</span>
          </div>
          <h1>Creators and proovd make a cut on each sale driven to your campaign</h1>
          <div className="ff-payment-split__shares">
            <figure><div><img src="/assets/payment-founder-cake.png" alt="" /></div><figcaption><strong>57%</strong><span>You keep</span></figcaption></figure>
            <figure><div><img src="/assets/payment-creator-cake.png" alt="" /></div><figcaption><strong>35%</strong><span>Creators</span></figcaption></figure>
            <figure><div><img src="/assets/payment-proovd-cake.png" alt="" /></div><figcaption><strong>8%</strong><span>Proovd</span></figcaption></figure>
          </div>
          {error ? <p className="ff-payment-split__error" role="alert">{error}</p> : null}
          <button type="button" className="ff-payment-split__cta" disabled={busy} onClick={() => void continueToReviewOrFee()}>{busy ? 'Continuing.' : 'I understand'}</button>
        </div>
      </div>
    </section>
  );
}