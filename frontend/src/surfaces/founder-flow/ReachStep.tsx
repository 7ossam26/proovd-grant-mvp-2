/**
 * The reach orbit — the screen between the solution and the campaign path.
 *
 * BUILT 2026-08-20 from the supplied reference (`Proovd Founder Flow v2.dc.html`,
 * `[data-reach]` / `scReach`), from scratch, on the same instruction and the
 * same precedent as `InviteClaim` (screen 1), `ConfirmAnswer` (2 and 3) and
 * `CampaignTypeStep` (4): the presentation, the copy, the geometry and the
 * motion are the reference's own.
 *
 * The reference's own screen order is
 * `['claim','problem','solution','reach','kind', …]`, so this sits exactly
 * where it does there — `onProbNext` on the solution goes here, `reachNext`
 * goes to the campaign path, and the campaign path's `Back` returns here.
 *
 * ── This is a recorded reversal, and saying so is the point ─────────────────
 * `FOUNDER_FLOW_ABSENCES` refused this screen from the day the flow was
 * rebuilt: §7 forbids Admin promising results, and the original reference
 * supplied a constant audience number rather than a campaign value.
 * That entry has now left the register, on explicit product direction, because
 * a register saying an element is absent while a surface renders it is worse
 * than no register (`EmailStep`'s own precedent, 2026-08-18). Two things
 * narrow it, and both are mechanisms rather than intentions:
 *
 *   1. **The figure is an Admin prefill, not a measurement.** It comes from
 *      the invitation draft's `prefill_views_count`; this screen does not
 *      calculate traffic or read `possible_creator_results`.
 *
 *      A caveat sentence beneath the headline was added on 2026-08-20 and
 *      REMOVED the same day, by product direction. It is recorded here rather
 *      than forgotten: the screen now renders the reference's copy and nothing
 *      else, so the whole of what keeps the figure from reading as a
 *      measurement is that the record is explicitly an Admin-prepared value.
 *   2. **§10's relevance signal is not this screen.** The Match beat now has
 *      its own campaign route after Details. This screen does not stand in for
 *      it: it names no Creator, no category, and no participation.
 *
 * ── The product name is the real one ───────────────────────────────────────
 * The reference hardcodes `Teeb`. The sentence structure is kept exactly and
 * the value comes from `fetchDraftLanding`, which is the same read the invite
 * page has used for `productName` since Session B. A draft that has no product
 * name recorded renders the sentence without one rather than a bracket.
 *
 * ── The layout model is NOT the fixed stage ────────────────────────────────
 * Unlike screens 1–4, this page carries no `[data-page-stage]` at all: it is
 * authored fluidly in `clamp()` and the orbit is laid out in JS against the
 * viewport. That is load-bearing rather than incidental, and it is what makes
 * the exit an instant cut — `pageGo` fades
 * `document.querySelector('[data-claim-stage],[data-page-stage]')`, finds
 * nothing on this screen, and steps immediately. See `next()` below.
 *
 * ── The chrome is the reference's, and it is drawn here ────────────────────
 * Screens 1–4 hide `FlowPage`'s wordmark and HELP because `[data-problem]`,
 * `[data-kind]` and the invite draw none. This screen draws BOTH — the logo
 * top-left and an outlined HELP top-right — so `.ff__top` stays, restyled to
 * the reference's own header in `PHASE 52` rather than replaced with a second
 * one. §27.1's sixth question is answered by the same drawer every other page
 * in the flow uses.
 */

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { founderFlowPath } from '@proovd/shared';
import { Measure, Section, StatePanel } from '../../components/index.js';
import { reachIntro } from '../../components/anim.js';
import { REACH_PHONES } from '../../components/reach-layout.js';
import {
  fetchDraftLanding,
  type DraftLanding,
} from '../../features/admin/api.js';
import { LinkUnavailable } from '../LinkUnavailable.js';
import { FlowPage } from './FlowPage.js';

/** One element per phone the orbit can draw (`REACH_PHONES`); each ring's capacity caps its share. */
const PHONE_SLOTS = Math.max(...Object.values(REACH_PHONES));

export function ReachStep() {
  const { token = '' } = useParams();
  const [draft, setDraft] = useState<DraftLanding | null>(null);
  const [unavailable, setUnavailable] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetchDraftLanding(token)
      .then((data) => {
        if (!cancelled) setDraft(data);
      })
      .catch(() => {
        if (!cancelled) setUnavailable(true);
      });
    return () => {
      cancelled = true;
    };
  }, [token]);

  if (unavailable) return <LinkUnavailable />;

  if (draft === null) {
    return (
      <Section>
        <Measure>
          <StatePanel
            state="Opening your invitation"
            whatHappened="We're reading your invitation. Nothing has been submitted and nothing is being charged."
            next="This page appears in a moment."
            owner="Proovd"
            nextUpdate="Within a few seconds"
            action="No action needed"
            reference="Your invitation link"
          />
        </Measure>
      </Section>
    );
  }

  return (
    <FlowPage pageId="reach" param={token}>
      <ReachScreen
        token={token}
        productName={draft.productName}
        viewsCount={draft.viewsCount}
      />
    </FlowPage>
  );
}

export function ReachScreen({
  pilot,
  token,
  productName,
  viewsCount,
}: {
  token: string;
  productName: string;
  pilot?: { next: () => void; hint?: string };
  viewsCount: number | null;
}) {
  const navigate = useNavigate();
  const root = useRef<HTMLDivElement>(null);
  const current = useRef(pilot);
  current.current = pilot;
  const figure = viewsCount === null ? '—' : viewsCount.toLocaleString('en-US');
  // Five digits or fewer is narrower than the reserved `5.4ch`, and the
  // right-aligned figure left that space between "of" and the number.
  const short = viewsCount === null || viewsCount < 100_000;
  // null until the screen has played; then how long to hold before moving on.
  const [holdMs, setHoldMs] = useState<number | null>(null);

  // The whole screen: layout, ticker, count, pop, collapse, then the headline
  // animating out. Mount only — re-running it would restart the count under
  // somebody.
  useLayoutEffect(() => {
    return reachIntro(
      root.current,
      // When the headline has animated away there is nothing left to read, so
      // the step hands over at once. Without motion nothing left the screen,
      // so a brief reading beat stays.
      (animatedOut) => setHoldMs(animatedOut ? 0 : current.current ? 6000 : 1500),
      viewsCount ?? 0,
      current.current ? 4 : 0,
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Unmounting cancels the handoff, including when navigating away via HELP.
  useEffect(() => {
    if (holdMs === null) return;
    const timer = window.setTimeout(() => {
      if (current.current) current.current.next();
      else void navigate(founderFlowPath('email', token));
    }, holdMs);
    return () => window.clearTimeout(timer);
  }, [holdMs, navigate, token]);

  return (
    <div className="ff-reach" ref={root}>
      {/* `[data-reach-stage]`. `perspective` is authored at 1400px and
          overwritten per layout with `1.75 * unit`; the authored value is what
          renders for the frame before the effect runs. */}
      <div className="ff-reach__stage" data-reach-stage="1">
        {/* `[data-reach-group]`. Its transform is written once per layout —
            the camera never moves, so it is not a per-frame write. */}
        <div className="ff-reach__group" data-reach-group="1">
          {Array.from({ length: PHONE_SLOTS }, (_, i) => (
            <div className="ff-reach__phone" data-rphone="1" key={i}>
              {/* Decorative: the headline is the content. The images carry
                  no alt text in the reference either. The second is the
                  phone's back, which the frame loop fades in as it turns
                  away. */}
              <img src="/assets/reach-phone-front.webp" alt="" decoding="async" />
              <img src="/assets/reach-phone-back.webp" alt="" decoding="async" />
            </div>
          ))}
        </div>
      </div>

      {/* §33.11.2: the page's own title, and the number is inside it so a
          screen reader reads one sentence rather than a fragment and a digit.
          `min-width: 5.4ch` + tabular figures on the span is what stops the
          words either side of it shifting as the count runs.

          A figure of five digits or fewer is centred instead, in a box sized
          by the final figure itself: a hidden copy holds the width, so the
          words still stay put while the count runs, and nothing is left over
          beside the number once it lands. */}
      <h1 className="ff-reach__head" data-reach-head="1">
        {pilot ? viewsCount ? 'We think we can get affiliates with ' : 'See how affiliates could share ' :
          <>We can get {productName} in front<br />of{' '}</>}
        {pilot && !viewsCount ? null : short ? (
          <span className="ff-reach__num ff-reach__num--short">
            <span className="ff-reach__num-size" aria-hidden="true">
              {figure}
            </span>
            <span className="ff-reach__num-run" data-reach-num="1">
              {figure}
            </span>
          </span>
        ) : (
          <span className="ff-reach__num" data-reach-num="1">
            {figure}
          </span>
        )}
        {pilot ? <>{viewsCount ? ' combined followers to share ' : ''}{productName}.
          <small className="pilot-reach-note">{pilot.hint}</small></> : <>&nbsp;new people</>}
      </h1>

    </div>
  );
}
