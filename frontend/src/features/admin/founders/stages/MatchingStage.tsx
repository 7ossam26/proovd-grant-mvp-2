/**
 * Stage 6 — Matching. Spec §14.2, §14.3, §26.2.
 *
 * Four summary tiles, the Founder's affiliates, the policy note, and the
 * action bar.
 *
 * ── The affiliates are the same block Application review shows (2026-11-16) ─
 * Admin sets a Founder's affiliates while approving them for payment, so the
 * list is first made on Application review. This stage shows that same list
 * through the same component (`affiliates/CampaignMatches`): who is set, each
 * one's share, and what the Founder and the affiliate each said. It used to
 * draw its own form and offer list from a part of the panel payload the server
 * never composed, so it showed nothing whatever had been set.
 *
 * ── What Admin does here, and what Admin never does ─────────────────────────
 * Admin chooses the affiliates and the percentage. The Founder accepts or
 * passes on each in "Choose your affiliates"; the affiliate accepts or passes
 * on the Founder's pitch. Admin answers for neither — the policy note says so,
 * and there is no control here that would. The percentage is recorded as an
 * Admin offer (`association_admin_offers`), which is not an agreement.
 */

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { prefillAffiliateTypeLabel, summarizePrefillAffiliateTypes } from '@proovd/shared';
import { CampaignMatchesSection } from '../../affiliates/CampaignMatches.js';
import type { CampaignMatches } from '../../affiliates/api.js';
import { StageFrame, StateStrip, firstName, type StageProps } from './recordGroup.js';
import { readSupplement } from './setupFields.js';

/* ── The reference's record sheet ─────────────────────────────────────────── */

function RecordSheet({
  title,
  body,
  onClose,
}: {
  title: string;
  body: ReactNode;
  onClose: () => void;
}) {
  const ref = useRef<HTMLElement>(null);

  useEffect(() => {
    ref.current?.querySelector<HTMLElement>('button')?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="overlay">
      <section className="dialog" role="dialog" aria-modal="true" ref={ref}>
        <button className="close-button" type="button" onClick={onClose}>
          Close
        </button>
        <p className="dialog-kicker">Record</p>
        <h2>{title}</h2>
        <pre className="detail-copy">{body}</pre>
        <div className="dialog-actions">
          <button className="primary" type="button" onClick={onClose}>
            Done
          </button>
        </div>
      </section>
    </div>
  );
}

/* ── The stage ────────────────────────────────────────────────────────────── */

export function MatchingStage({ detail, panel, onSaved, onOpenStage }: StageProps) {
  const supplement = readSupplement(panel);
  const model = supplement.matching?.paymentModel ?? null;
  const campaignId = detail.campaigns.current?.campaignId ?? null;
  const founder = firstName(detail.header.preferredName) || 'The Founder';
  const creatorTypeSummary =
    summarizePrefillAffiliateTypes(supplement.prefills?.affiliateTypes) ??
    prefillAffiliateTypeLabel(supplement.prefills?.affiliateType);

  const [view, setView] = useState<CampaignMatches | null>(null);
  const [sheet, setSheet] = useState<{ title: string; body: string } | null>(null);
  const [said, setSaid] = useState<string | null>(null);

  const matches = view?.matches ?? [];
  const on = matches.filter((match) => match.state === 'matched').length;
  const founderAnswered = matches.filter((match) => match.founderDecision !== null).length;
  const affiliateAnswered = matches.filter((match) => match.affiliateDecision !== null).length;
  const status =
    view === null
      ? 'Reading the list'
      : matches.length === 0
        ? 'No affiliate set'
        : on === matches.length
          ? 'Every partnership is on'
          : 'Waiting for answers';

  return (
    <>
      <StageFrame
        stage="Matching"
        heading="Affiliates and their share"
        lead={`Choose each affiliate and set the percentage. ${founder} and the affiliate each accept or pass in their own flow.`}
      >
        <StateStrip
          status={status}
          lastChange={
            matches.length === 0
              ? 'No affiliate recorded yet'
              : `${matches.length === 1 ? '1 affiliate' : `${matches.length} affiliates`} set`
          }
          next={
            matches.length === 0
              ? 'Set the first affiliate'
              : on === matches.length
                ? 'Nothing is waiting on an answer'
                : `${founder} and the affiliates answer`
          }
        />

        <div className="record-groups">
          <section className="split-summary">
            <div>
              <span>Possible matches</span>
              <strong>{supplement.prefills?.affiliateMatches ?? 'Not prefilled'}</strong>
              <small>
                {creatorTypeSummary
                  ? `${creatorTypeSummary} · Admin prefill, not calculated`
                  : 'Admin prefill, not calculated'}
              </small>
            </div>
            <div>
              <span>Payment model</span>
              <strong>{model?.model ?? 'Not selected yet'}</strong>
              <small>
                {model?.baseCutPercent === null || model?.baseCutPercent === undefined
                  ? 'Waiting on the Founder’s own selection'
                  : `${model.baseCutPercent}% campaign base · ${model.status ?? 'Not acknowledged'}`}
              </small>
            </div>
            <div>
              <span>Affiliates set</span>
              <strong>{view === null ? '…' : matches.length}</strong>
              <small>
                {founderAnswered} answered by {founder} · {affiliateAnswered} answered by the
                affiliate
              </small>
            </div>
            <div>
              <span>Partnerships on</span>
              <strong>{view === null ? '…' : on}</strong>
              <small>Both sides accepted · read-only here</small>
            </div>
          </section>

          <CampaignMatchesSection
            campaignId={campaignId}
            founderName={firstName(detail.header.preferredName)}
            onChanged={onSaved}
            onLoaded={setView}
          />

          <section className="policy-note">
            <strong>What happens next</strong>
            <p>
              {founder} sees each affiliate and their share in “Choose your affiliates” and
              accepts or passes. Each affiliate sees {founder}’s pitch and does the same. The Admin
              sets who is offered and at what percentage, and does not accept or pass for either
              side on this page.
            </p>
          </section>

          <div className="actionbar">
            <div>
              <small>{said ?? 'Affiliate matching does not block campaign review or Ready to launch'}</small>
            </div>
            <div className="action-buttons">
              <button
                type="button"
                onClick={() =>
                  setSheet({
                    title: 'Creator payment model',
                    body: [
                      model?.model ?? 'No model selected yet',
                      `Base cut: ${
                        model?.baseCutPercent === null || model?.baseCutPercent === undefined
                          ? 'Not recorded'
                          : `${model.baseCutPercent}%`
                      }`,
                      `Representative: ${model?.representative ?? 'Not recorded'}`,
                      `Status: ${model?.status ?? 'Not acknowledged'}`,
                    ].join('\n'),
                  })
                }
              >
                Payment model
              </button>
              <button
                className="primary"
                type="button"
                onClick={() =>
                  onOpenStage
                    ? onOpenStage('launch')
                    : setSaid('The record shell did not hand this stage a way to move between stages.')
                }
              >
                Open Ready to launch
              </button>
            </div>
          </div>
        </div>
      </StageFrame>

      {sheet ? <RecordSheet title={sheet.title} body={sheet.body} onClose={() => setSheet(null)} /> : null}
    </>
  );
}
