/**
 * Step 24 — Set your order goal, rebuilt from the reference's `scGoal`.
 * The fixed stage, copy, states, relay, $500 beat, and Help drawer below are
 * the reference implementation. The existing API still persists the value.
 */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useParams } from 'react-router';
import { ORDER_THRESHOLD_IS_A_COUNT } from '@proovd/shared';
import { NO_ACTION, StatePanel } from '../../components/index.js';
import {
  referenceDrawerClose,
  referenceDrawerOpen,
  stageRelayIn,
  thresholdLimitShake,
} from '../../components/anim.js';
import { SurfaceLoading } from '../../features/public/states.js';
import { FlowPage, flowDirection, useFlowNav } from './FlowPage.js';
import { useBuildFlow, type BuildFlowState } from './useBuild.js';

import './order-goal.css';

const FIT_W = 2048;
const FIT_H = 1265;
const PAGE_SCALE = 1;
const RELAY = ['note', 'sub', 'panel', 'cta'] as const;

function stageScale(): string {
  return (Math.min(window.innerWidth / FIT_W, window.innerHeight / FIT_H) * PAGE_SCALE).toFixed(4);
}

export function ThresholdStep() {
  const { campaignId = '' } = useParams();
  const build = useBuildFlow(campaignId);

  if (build.failure) {
    return (
      <FlowPage pageId="threshold" param={campaignId}>
        <div className="ff-goal__state">
          <StatePanel state="We could not open your campaign page" whatHappened={build.failure}
            next="Reload the page. Everything you have already saved is on your campaign."
            owner="Proovd" nextUpdate="As soon as you reload" action={NO_ACTION}
            reference={campaignId} getHelp={{ href: '/support' }} ring />
        </div>
      </FlowPage>
    );
  }
  if (!build.state) return <SurfaceLoading subject="your campaign page" reference="Your campaign" />;
  return (
    <FlowPage pageId="threshold" param={campaignId}>
      <GoalScreen campaignId={campaignId} build={build} model={build.state.model} />
    </FlowPage>
  );
}

function GoalScreen({
  campaignId,
  build,
  model,
}: {
  campaignId: string;
  build: BuildFlowState;
  model: 'idea' | 'product';
}) {
  const { swapToPage } = useFlowNav();
  const root = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const direction = useRef<1 | -1 | null>(null);
  if (direction.current === null) direction.current = flowDirection();

  const stored = model === 'idea'
    ? build.state?.build?.orderThreshold
    : build.state?.build?.internalTargetCents;
  const initial = useMemo(() => {
    if (stored === null || stored === undefined) return '';
    return model === 'idea' ? String(stored) : String(Math.round(Number(stored) / 100));
  }, [model, stored]);
  const [digits, setDigits] = useState(initial);
  const [editing, setEditing] = useState(false);
  const [drawer, setDrawer] = useState(false);
  const [limitError, setLimitError] = useState<'minimum' | 'maximum' | null>(null);
  const amount = Number(digits || 0);
  const empty = digits === '';

  useLayoutEffect(() => {
    const el = stage.current;
    if (!el) return;
    const fit = () => { el.style.transform = `translate(-50%, -50%) scale(${stageScale()})`; };
    fit();
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, []);
  useLayoutEffect(() => stageRelayIn(root.current, direction.current ?? 1, RELAY), []);

  const write = useCallback((next: string) => {
    const onlyDigits = next.replace(/[^0-9]/g, '');
    setDigits(onlyDigits);
    setLimitError(null);
    const nextAmount = Number(onlyDigits || 0);
    if (onlyDigits === '' || (nextAmount >= 500 && nextAmount <= 50_000)) {
      build.autosave.queue(
        model === 'idea'
          ? { orderThreshold: onlyDigits === '' ? null : nextAmount }
          : { internalTargetCents: onlyDigits === '' ? null : String(nextAmount * 100) },
      );
    }
  }, [build.autosave, model]);

  const continueToFaqs = useCallback(() => {
    if (empty) return;
    if (amount < 500) {
      setLimitError('minimum');
      thresholdLimitShake(panel.current);
      return;
    }
    if (amount > 50_000) {
      setLimitError('maximum');
      thresholdLimitShake(panel.current);
      return;
    }
    void build.autosave.flush();
    swapToPage('voice');
  }, [amount, build.autosave, empty, swapToPage]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Enter' || event.isComposing || drawer || empty) return;
      event.preventDefault();
      continueToFaqs();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [continueToFaqs, drawer, empty]);

  return (
    <div className="ff-goal" ref={root}>
      <button type="button" className="ff-goal__back" aria-label="Back to campaign setup introduction"
        onClick={() => { void build.autosave.flush(); swapToPage('fee', -1); }}>
        <svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor"
          strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M20 12H4m7-7-7 7 7 7" />
        </svg>
        Back
      </button>

      <div className="ff-goal__top">
        <img className="ff-goal__logo" src="/assets/proovd-logo.svg" alt="Proovd" />
        <button type="button" className="ff-goal__help" onClick={() => setDrawer(true)}>Help</button>
      </div>

      <div className="ff-goal__stage" data-page-stage="1" ref={stage}>
        <div className="ff-goal__column" data-kb-group>
          <h1 className="ff-goal__note" data-stage-anim="note">Set your order goal</h1>
          <span className="ff-goal__sub" data-stage-anim="sub">(USD)</span>
          <div ref={panel} className="ff-goal__panel" data-stage-anim="panel" data-empty={empty ? 'true' : 'false'}>
            <input id="goalInput" className="ff-goal__input" inputMode="numeric"
              aria-label="Order goal in US dollars"
              aria-invalid={limitError !== null}
              aria-describedby={limitError ? 'goalLimitError' : undefined}
              value={editing ? digits : empty ? '' : `$${amount.toLocaleString('en-US')}`}
              onFocus={() => setEditing(true)} onBlur={() => setEditing(false)} onChange={(event) => write(event.currentTarget.value)} />
            {empty ? (
              <span className="ff-goal__placeholder" aria-hidden="true">
                <span className="ff-goal__example">Ex:</span>
                <span className="ff-goal__example-value">$1,000</span>
                <span className="ff-goal__minimum">Min.&nbsp;&nbsp;$500</span>
              </span>
            ) : null}
          </div>
          {empty ? <p className="ff-goal__body">It should be high enough to excite you and the affiliates, but low enough for you and the backers to believe it&rsquo;s achievable.</p> : null}
          {limitError ? (
            <span id="goalLimitError" className="ff-goal__hint" role="alert">
              {limitError === 'minimum' ? 'Minimum $500' : 'Maximum $50K'}
            </span>
          ) : null}
          {!empty ? <button type="button" className="ff-goal__continue" data-stage-anim="cta"
            onClick={continueToFaqs}>Continue</button> : null}
        </div>
      </div>

      <span className="ff-goal__save" role="status" aria-live="polite">{build.autosave.state.status}</span>
      {drawer ? <GoalHelpDrawer campaignId={campaignId} onClose={() => setDrawer(false)} /> : null}
    </div>
  );
}

function GoalHelpDrawer({ campaignId, onClose }: { campaignId: string; onClose: () => void }) {
  const aside = useRef<HTMLElement>(null);
  const scrim = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => referenceDrawerOpen(aside.current, scrim.current), []);
  const close = useCallback(() => referenceDrawerClose(aside.current, onClose), [onClose]);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') { event.preventDefault(); close(); } };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [close]);
  return (
    <>
      <div className="ff-goal-help__scrim" ref={scrim} onClick={close} />
      <aside className="ff-goal-help" ref={aside} role="dialog" aria-modal="true" aria-label="Help">
        <div className="ff-goal-help__head"><span>Help</span>
          <button type="button" onClick={close} aria-label="Close help">
            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor"
              strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
              <line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>
        <div className="ff-goal-help__intro">Help for this page</div>
        <div className="ff-goal-help__docs">
          <section className="is-current">
            <strong>Order threshold</strong>
            <span>{ORDER_THRESHOLD_IS_A_COUNT}</span>
            <a href={`/support?reference=${encodeURIComponent(campaignId)}`}>Contact Proovd support</a>
          </section>
        </div>
        <span className="ff-goal-help__reference">{campaignId}</span>
      </aside>
    </>
  );
}
