import { usePhoneLayout } from './usePhoneLayout.js';
import { FlowHeading } from './FlowHeading.js';
import { FlowBackButton, FlowPageHeader } from './FlowMobileChrome.js';
/**
 * Step 24 — the order threshold (Idea) or the internal target (Product).
 * The fixed stage, relay, limit shake and Help drawer are the reference's
 * `scGoal`. What it collects is not the reference's: it asks for exactly what
 * `/campaigns/:campaignId/build` asks for, limited the way the server limits it
 * (`backend/src/campaign/service.ts`).
 */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useParams } from 'react-router';
import { ORDER_THRESHOLD_IS_A_COUNT } from '@proovd/shared';
import { NO_ACTION, LoadFailure } from '../../components/index.js';
import {
  referenceDrawerClose,
  referenceDrawerOpen,
  stageRelayIn,
  thresholdLimitShake,
} from '../../components/anim.js';
import { SurfaceLoading } from '../../features/public/states.js';
import { FlowPage, flowDirection, useFlowNav } from './FlowPage.js';
import { useBuildFlow, type BuildFlowState } from './useBuild.js';

import './order-threshold.css';

const FIT_W = 2048;
const FIT_H = 1265;
const PAGE_SCALE = 1;
const RELAY = ['note', 'sub', 'panel', 'cta'] as const;
/** Keeps a typed number inside the integer column; not a rule anybody set. */
const MAX_DIGITS = 9;

/**
 * The one number per campaign type, and the two are not interchangeable.
 *
 * Idea: §14.4's order threshold is a COUNT of pre-orders — §4.1: "a number of
 * Backers, not a dollar amount" — at least 40 (owner, 2026-11-17) and no cap.
 * The reference's `(USD)`, `$1,000` and `Min. $500` are absent on purpose;
 * `flow.ts` lists them.
 *
 * Product: the internal target is money, private, and capped at US$50,000.
 * The reference's $500 floor is a rule nobody set, so it is not here either.
 */
const SCREENS = {
  idea: {
    heading: 'Set your order threshold',
    unit: '(number of pre-orders)',
    label: 'Order threshold, in pre-orders',
    example: '100',
    limit: 'Min.  40',
    // What the number should be, in the owner's words (2026-12-01); how charging works stays in Help.
    body: 'This is the number of pre-orders. It should be high enough that you and your affiliates are excited, and reachable in 14 days.',
    show: (n: number) => n.toLocaleString('en-US'),
    min: 40,
    max: null,
    tooLow: 'Enter at least 40 pre-orders',
    tooHigh: '',
    helpTitle: 'Order threshold',
    helpBody: ORDER_THRESHOLD_IS_A_COUNT,
  },
  product: {
    heading: 'Set your internal target',
    unit: '(USD)',
    label: 'Internal target in US dollars',
    example: '$1,000',
    limit: 'Max.  $50K',
    body: 'Yours alone. It is never shown on your public page and it charges nobody.',
    show: (n: number) => `$${n.toLocaleString('en-US')}`,
    min: 1,
    max: 50_000,
    tooLow: 'Enter an amount above $0',
    tooHigh: 'Maximum $50K',
    helpTitle: 'Internal target',
    helpBody: 'Yours alone. It is never shown on your public page and it charges nobody. Capped at US$50,000.',
  },
} as const;

type Screen = (typeof SCREENS)[keyof typeof SCREENS];

/** Phones, the order threshold's line under the box (the owner's words, 2026-11-26). */
const IDEA_PHONE_BODY = 'This should be high enough that you and affiliates are excited and low enough that you can hit it in time';

const allowed = (screen: Screen, n: number) => n >= screen.min && (screen.max === null || n <= screen.max);

function stageScale(): string {
  return (Math.min(window.innerWidth / FIT_W, window.innerHeight / FIT_H) * PAGE_SCALE).toFixed(4);
}

export function ThresholdStep() {
  const { campaignId = '' } = useParams();
  const build = useBuildFlow(campaignId);

  if (build.failure) {
    return (
      <FlowPage pageId="threshold" param={campaignId}>
        <div className="ff-threshold__state">
          <LoadFailure state="We could not open your campaign page" whatHappened={build.failure}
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
      <ThresholdScreen campaignId={campaignId} build={build} model={build.state.model} />
    </FlowPage>
  );
}

function ThresholdScreen({
  campaignId,
  build,
  model,
}: {
  campaignId: string;
  build: BuildFlowState;
  model: 'idea' | 'product';
}) {
  const { swapToPage } = useFlowNav();
  const screen = SCREENS[model];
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
  const [limitError, setLimitError] = useState<'low' | 'high' | null>(null);
  const amount = Number(digits || 0);
  const empty = digits === '';

  const phone = usePhoneLayout();
  useLayoutEffect(() => {
    const el = stage.current;
    if (!el) return;
    const fit = () => { el.style.transform = `translate(-50%, -50%) scale(${stageScale()})`; };
    fit();
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, []);
  useLayoutEffect(() => { if (!phone) return stageRelayIn(root.current, direction.current ?? 1, RELAY); }, [phone]);

  const write = useCallback((next: string) => {
    const onlyDigits = next.replace(/[^0-9]/g, '').slice(0, MAX_DIGITS);
    setDigits(onlyDigits);
    setLimitError(null);
    const nextAmount = Number(onlyDigits || 0);
    if (onlyDigits === '' || allowed(screen, nextAmount)) {
      build.autosave.queue(
        model === 'idea'
          ? { orderThreshold: onlyDigits === '' ? null : nextAmount }
          : { internalTargetCents: onlyDigits === '' ? null : String(nextAmount * 100) },
      );
    }
  }, [build.autosave, model, screen]);

  const continueToVoice = useCallback(() => {
    if (empty) return;
    if (amount < screen.min) {
      setLimitError('low');
      thresholdLimitShake(panel.current);
      return;
    }
    if (screen.max !== null && amount > screen.max) {
      setLimitError('high');
      thresholdLimitShake(panel.current);
      return;
    }
    void build.autosave.flush();
    swapToPage('voice');
  }, [amount, build.autosave, empty, screen, swapToPage]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Enter' || event.isComposing || drawer || empty) return;
      event.preventDefault();
      continueToVoice();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [continueToVoice, drawer, empty]);

  return (
    <div className="ff-threshold" ref={root}>
      <FlowBackButton type="button" className="ff-threshold__back" aria-label="Back to campaign setup introduction"
        onClick={() => { void build.autosave.flush(); swapToPage('fee', -1); }}>
        <svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor"
          strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M20 12H4m7-7-7 7 7 7" />
        </svg>
        Back
      </FlowBackButton>

      <FlowPageHeader className="ff-threshold__top">
        <img className="ff-threshold__logo" src="/assets/proovd-logo.svg" alt="Proovd" />
        <button type="button" className="ff-threshold__help" onClick={() => setDrawer(true)}>Help</button>
      </FlowPageHeader>

      <div className="ff-threshold__stage" data-page-stage="1" ref={stage}>
        <div className="ff-threshold__column" data-kb-group>
          <FlowHeading guides={1}><h1 className="ff-threshold__note" data-stage-anim="note">{screen.heading}</h1></FlowHeading>
          <span className="ff-threshold__sub" data-guide-reveal data-stage-anim="sub">{screen.unit}</span>
          {/* data-kb-anchor: on phones the whole box, not just the number's line,
              stays above the keyboard (keyboardLift.ts). */}
          <div ref={panel} className="ff-threshold__panel" data-guide-reveal data-stage-anim="panel" data-empty={empty ? 'true' : 'false'} data-kb-anchor>
            <input id="thresholdInput" className="ff-threshold__input" inputMode="numeric" enterKeyHint="done"
              aria-label={screen.label}
              aria-invalid={limitError !== null}
              aria-describedby={limitError ? 'thresholdLimitError' : undefined}
              value={editing ? digits : empty ? '' : screen.show(amount)}
              onFocus={() => setEditing(true)} onBlur={() => setEditing(false)} onChange={(event) => write(event.currentTarget.value)} />
            {empty ? (
              <span className="ff-threshold__placeholder" aria-hidden="true">
                <span className="ff-threshold__example">Ex:</span>
                <span className="ff-threshold__example-value">{screen.example}</span>
                {screen.limit ? <span className="ff-threshold__limit">{screen.limit}</span> : null}
              </span>
            ) : null}
          </div>
          {/* Phones (2026-11-26): the owner's own line for the order threshold.
              That it is a count, not money, stays in this page's Help. */}
          {empty ? <p className="ff-threshold__body" data-guide-reveal>{phone && model === 'idea' ? IDEA_PHONE_BODY : screen.body}</p> : null}
          {limitError ? (
            <span id="thresholdLimitError" className="ff-threshold__hint" role="alert">
              {limitError === 'low' ? screen.tooLow : screen.tooHigh}
            </span>
          ) : null}
          {!empty ? <button type="button" className="ff-threshold__continue" aria-label="Continue to plans" data-guide-reveal data-stage-anim="cta"
            onClick={continueToVoice}>Continue</button> : null}
        </div>
      </div>

      <span className="ff-threshold__save" role="status" aria-live="polite">{build.autosave.state.status}</span>
      {drawer ? <ThresholdHelpDrawer campaignId={campaignId} screen={screen} onClose={() => setDrawer(false)} /> : null}
    </div>
  );
}

function ThresholdHelpDrawer({ campaignId, screen, onClose }: { campaignId: string; screen: Screen; onClose: () => void }) {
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
      <div className="ff-threshold-help__scrim" ref={scrim} onClick={close} />
      <aside className="ff-threshold-help" ref={aside} role="dialog" aria-modal="true" aria-label="Help">
        <div className="ff-threshold-help__head"><span>Help</span>
          <button type="button" onClick={close} aria-label="Close help">
            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor"
              strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
              <line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>
        <div className="ff-threshold-help__intro">Help for this page</div>
        <div className="ff-threshold-help__docs">
          <section className="is-current">
            <strong>{screen.helpTitle}</strong>
            <span>{screen.helpBody}</span>
            <a href={`/support?reference=${encodeURIComponent(campaignId)}`}>Contact Proovd support</a>
          </section>
        </div>
        <span className="ff-threshold-help__reference">{campaignId}</span>
      </aside>
    </>
  );
}
