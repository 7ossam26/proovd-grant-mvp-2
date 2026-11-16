import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { useNavigate, useParams } from 'react-router';
import { founderFlowPath } from '@proovd/shared';
import { Button, NO_ACTION, StatePanel } from '../../components/index.js';
import { SurfaceLoading } from '../../features/public/states.js';
import {
  fetchApplicationReview,
  FounderRequestError,
  submitApplicationReview,
  type FounderApplicationReviewState,
} from '../founder/api.js';
import { FlowPage, HelpDrawer, useFlowNav } from './FlowPage.js';
import { PITCH_DEMO } from './referenceWalkthrough.js';
import './application-review.css';

/**
 * Local builds only: stands in for the Admin's "Approve application" on a test
 * Founder from `/draft/reference`. The development-only backend route refuses
 * any other Founder, and does not exist outside development.
 */
/**
 * The approval shortcut is for local development only. A deployed pitch build
 * (demo mode on, payments simulated) is approved from the Admin Founders panel
 * like any other campaign, and its server has no shortcut route to call.
 */
const localTesting = () => PITCH_DEMO && import.meta.env.DEV;

const devApproveReviewPath = (campaignId: string) =>
  `/api/dev/founder-test-invite/campaigns/${encodeURIComponent(campaignId)}/approve-review`;

type Gsap = {
  set: (target: unknown, vars: Record<string, unknown>) => void;
  fromTo: (
    target: unknown,
    from: Record<string, unknown>,
    to: Record<string, unknown>,
  ) => void;
  killTweensOf: (target: unknown) => void;
};

const STAGE_WIDTH = 2048;
const STAGE_HEIGHT = 1265;
const PAGE_SCALE = 1;
const REVIEW_SCALE = 1;

function stageScale(): number {
  return (
    Math.min(window.innerWidth / STAGE_WIDTH, window.innerHeight / STAGE_HEIGHT) *
    PAGE_SCALE *
    REVIEW_SCALE
  );
}

export function ApplicationReviewStep() {
  const { campaignId = '' } = useParams();
  const navigate = useNavigate();
  const [state, setState] = useState<FounderApplicationReviewState | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // Local testing only: why the approval shortcut was refused, shown on this screen.
  const [devNote, setDevNote] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetchApplicationReview(campaignId)
      .then(({ applicationReview }) => {
        if (cancelled) return;
        if (!applicationReview.required) {
          void navigate(founderFlowPath('fee', campaignId), { replace: true });
          return;
        }
        setState(applicationReview);
      })
      .catch((error: unknown) => {
        if (!cancelled)
          setFailure(
            error instanceof FounderRequestError
              ? (error.detail.whatHappened ?? error.detail.title)
              : 'We could not read your Application Review.',
          );
      });
    return () => {
      cancelled = true;
    };
  }, [campaignId, navigate]);

  // While the application waits on a decision, look again every few seconds —
  // and at once when this tab comes back into view, since a browser slows the
  // timers of a tab in the background — so an approval made in the Admin panel
  // shows here without a reload.
  const waiting = state !== null && !state.mayContinue && (state.review?.outcome ?? 'waiting') === 'waiting';
  useEffect(() => {
    if (!waiting) return;
    let cancelled = false;
    const check = () => {
      fetchApplicationReview(campaignId)
        .then(({ applicationReview }) => { if (!cancelled) setState(applicationReview); })
        .catch(() => undefined);
    };
    const timer = window.setInterval(check, 4000);
    const onVisible = () => { if (document.visibilityState === 'visible') check(); };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', check);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', check);
    };
  }, [waiting, campaignId]);

  // An approval that arrives while the Founder is watching moves them on by
  // itself (2026-11-16): "approved" for a moment, then the listing fee. Landing
  // here already approved keeps Jump In, so Back from the fee step is not
  // bounced straight forward again.
  const sawWaiting = useRef(false);
  useEffect(() => { if (waiting) sawWaiting.current = true; }, [waiting]);
  const movingOn = state?.mayContinue === true && sawWaiting.current;
  useEffect(() => {
    if (!movingOn) return;
    const timer = window.setTimeout(() => void navigate(founderFlowPath('fee', campaignId)), 2500);
    return () => window.clearTimeout(timer);
  }, [movingOn, campaignId, navigate]);

  if (failure) {
    return (
      <FlowPage pageId="application-review" param={campaignId}>
        <div className="ff-wait">
          <StatePanel
            state="We could not read your Application Review"
            whatHappened={failure}
            next="Reload this page. Nothing about your application has changed."
            owner="Proovd"
            nextUpdate="As soon as you reload"
            action={NO_ACTION}
            reference={campaignId}
            getHelp={{ href: '/support' }}
          />
        </div>
      </FlowPage>
    );
  }
  if (!state) return <SurfaceLoading subject="your Application Review" reference={campaignId} />;

  const outcome = state.review?.outcome ?? 'waiting';
  const changes = state.review?.changeRequests.filter((request) => !request.resolvedAt) ?? [];
  const approved = state.mayContinue;
  const resubmittable = outcome === 'changes_requested';
  const explanation =
    state.review?.customerExplanation ??
    (changes.map((request) => `${request.fieldKey}: ${request.reason}`).join('\n') || null);

  async function approveForLocalTesting() {
    setBusy(true);
    setDevNote(null);
    try {
      const response = await fetch(devApproveReviewPath(campaignId), {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'content-type': 'application/json' },
        body: '{}',
      });
      if (!response.ok) {
        const body = (await response.json().catch(() => null)) as { whatHappened?: string } | null;
        setDevNote(
          body?.whatHappened ??
            `The local approval shortcut answered ${response.status}. Approve it from the Admin Founders panel instead.`,
        );
        return;
      }
      const { applicationReview } = await fetchApplicationReview(campaignId);
      setState(applicationReview);
    } catch {
      setDevNote('The local approval shortcut could not be reached. Approve it from the Admin Founders panel instead.');
    } finally {
      setBusy(false);
    }
  }

  async function resubmit() {
    setBusy(true);
    setFailure(null);
    try {
      const result = await submitApplicationReview(campaignId);
      setState(result.applicationReview);
    } catch (error: unknown) {
      setFailure(
        error instanceof FounderRequestError
          ? (error.detail.whatHappened ?? error.detail.title)
          : 'We could not resubmit your application.',
      );
    } finally {
      setBusy(false);
    }
  }

  const heading = approved
    ? 'Your application is approved'
    : resubmittable
      ? 'Your application needs changes'
      : outcome === 'rejected'
        ? 'Your application was not approved'
        : 'Application in review';
  const detail =
    explanation ??
    (approved
      ? 'The required review is complete, so your listing-fee step is now unlocked.'
      : outcome === 'waiting' ? 'We’re reviewing your Idea this won’t take long' : 'A person here is reviewing the information you submitted.');
  const next = approved
    ? movingOn
      ? 'Taking you to the next step…'
      : ''
    : resubmittable
      ? 'Make the requested changes, then resubmit this application.'
      : outcome === 'waiting' ? 'Our Team will reach out to you as soon as we approve you for the next steps' : 'We will email you when the review changes.';

  return (
    <FlowPage pageId="application-review" param={campaignId}>
      <ApplicationReviewScreen
        heading={heading}
        detail={approved ? '' : detail}
        next={devNote ?? next}
        /* Each button is keyed so a change of state brings a new element.
           The site's hover script writes its sweep colours inline on the
           secondary Approve button; reused for Jump In, that left its label
           the same mint as the button. */
        action={
          approved ? (
            <Button
              key="jump-in"
              className="ff-application-review__action"
              data-review-anim="copy"
              tier="primary"
              onClick={() => void navigate(founderFlowPath('fee', campaignId))}
            >
              Jump In
            </Button>
          ) : resubmittable ? (
            <Button
              key="resubmit"
              className="ff-application-review__action"
              data-review-anim="copy"
              tier="primary"
              disabled={busy}
              onClick={() => void resubmit()}
            >
              {busy ? 'Resubmitting…' : 'Resubmit application'}
            </Button>
          ) : localTesting() && outcome !== 'rejected' ? (
            <Button
              key="approve-local"
              className="ff-application-review__action"
              data-review-anim="copy"
              tier="secondary"
              disabled={busy}
              onClick={() => void approveForLocalTesting()}
            >
              {busy ? 'Approving…' : 'Approve (local testing)'}
            </Button>
          ) : null
        }
      />
    </FlowPage>
  );
}

function ApplicationReviewScreen({
  heading,
  detail,
  next,
  action,
}: {
  heading: string;
  detail: string;
  next: string;
  action: ReactNode;
}) {
  const { param } = useFlowNav();
  const stageRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;

    const fit = () => {
      stage.style.transform = `translate(-50%, -50%) scale(${stageScale().toFixed(4)})`;
    };
    const settle = () => window.setTimeout(fit, 320);
    fit();
    window.addEventListener('resize', fit);
    window.addEventListener('orientationchange', settle);

    const gsap = (window as unknown as { gsap?: Gsap }).gsap;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const grow = stage.querySelector<HTMLElement>('[data-review-anim="grow"]');
    const copy = Array.from(stage.querySelectorAll<HTMLElement>('[data-review-anim="copy"]'));

    if (gsap && !reduced && grow) {
      gsap.set(copy, { opacity: 0 });
      gsap.fromTo(
        grow,
        { scale: 0.12, opacity: 0, x: 0, y: 0 },
        {
          scale: 1,
          opacity: 1,
          x: 0,
          y: 0,
          duration: 1,
          ease: 'back.out(2.2)',
          transformOrigin: '50% 50%',
          force3D: true,
          clearProps: 'transform,opacity',
          onComplete: () =>
            gsap.fromTo(
              copy,
              { y: 34, opacity: 0 },
              {
                y: 0,
                opacity: 1,
                duration: 0.5,
                ease: 'power3.out',
                stagger: 0.12,
                force3D: true,
                clearProps: 'transform,opacity',
              },
            ),
        },
      );
    }

    const sweep = window.setTimeout(() => {
      gsap?.set([...(grow ? [grow] : []), ...copy], { clearProps: 'transform,opacity' });
    }, 3400);

    return () => {
      window.removeEventListener('resize', fit);
      window.removeEventListener('orientationchange', settle);
      window.clearTimeout(sweep);
      gsap?.killTweensOf([...(grow ? [grow] : []), ...copy]);
    };
  }, []);

  return (
    <section className="ff-application-review" data-reviewwait="1">
      <div className="ff-application-review__stage" data-page-stage="1" ref={stageRef}>
      <header className="ff-application-review__top">
        <img
          src="/assets/proovd-logo.svg"
          alt="Proovd"
          className="ff-application-review__logo"
        />
        <HelpDrawer
          pageId="application-review"
          param={param}
          trigger={
            <button type="button" className="ff-application-review__help">
              Help
            </button>
          }
        />
      </header>


        <div className="ff-application-review__lockup">
          <img
            data-review-anim="grow"
            src="/assets/review-loupe.webp"
            alt=""
            className="ff-application-review__art"
          />
          <h1 data-review-anim="copy" className="ff-application-review__head">
            {heading}
          </h1>
          {detail && <p data-review-anim="copy" className="ff-application-review__sub">
            {detail}
          </p>}
          {next && <p data-review-anim="copy" className="ff-application-review__note">
            {next}
          </p>}
          {action}
        </div>
      </div>
    </section>
  );
}
