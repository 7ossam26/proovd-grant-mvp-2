/**
 * The affiliates set for one Founder (2026-11-16).
 *
 * Admin chooses who will promote a Founder's campaign and the share of each
 * sale they earn. It is done while approving the Founder for payment — the
 * block sits on Application review — and the same block is the Matching stage,
 * so the two can never show different lists.
 *
 * ── Admin sets; the two sides answer ────────────────────────────────────────
 * Setting an affiliate puts them in the Founder's "Choose your affiliates"
 * screens and puts the Founder's pitch in the affiliate's. Each accepts or
 * passes there. Nothing here answers for either of them: this block shows what
 * they said and lets Admin change who is set.
 *
 * ── Edited where it stands ─────────────────────────────────────────────────
 * No dialog and no reason box: pick, type a percentage, set. A percentage is
 * changed in its own cell, and can be until somebody has accepted it — after
 * that the server refuses, and says to remove and set again so both are asked
 * afresh. The record of each change is the offer history the server keeps.
 */

import { useCallback, useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { Link } from 'react-router';
import { AdminRequestError } from '../api.js';
import { AddAffiliateDialog } from './AddAffiliateDialog.js';
import { AffiliateFace, MatchPosts } from './AffiliateParts.js';
import {
  MATCH_STATE_LABELS,
  channelLabel,
  decisionLabel,
  fetchCampaignMatches,
  issueInvitationLink,
  percentFrom,
  percentLabel,
  removeCampaignMatch,
  setCampaignMatch,
  type CampaignMatches,
} from './api.js';

interface Props {
  campaignId: string | null;
  /** The Founder's first name, for the headings. */
  founderName: string;
  /** Called after a change the rest of the record should re-read. */
  onChanged?: () => void;
  /** Called with the list whenever it is read or changed, for a screen that summarises it. */
  onLoaded?: (view: CampaignMatches) => void;
}

export const refusal = (caught: unknown): string => {
  if (!(caught instanceof AdminRequestError)) return 'That did not go through. Nothing was changed.';
  const { title, whatHappened, next } = caught.detail;
  return [title, whatHappened, next].filter(Boolean).join(' — ');
};

/** How a link's expiry reads beside it. */
function expiryLine(expiresAt: string | null): string {
  if (!expiresAt) return 'It does not expire.';
  const at = new Date(expiresAt);
  if (Number.isNaN(at.getTime())) return '';
  return `It works until ${at.toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' })}.`;
}

/* ── One invitation link, shown so it can be passed on ────────────────────── */

export function InvitationLinkLine({ url, expiresAt, copied }: { url: string; expiresAt: string | null; copied: boolean }) {
  return (
    <p className="match-link" role="status">
      <strong>{copied ? 'Invitation link copied.' : 'Invitation link — copy it from here.'}</strong>
      <input
        readOnly
        aria-label="Invitation link"
        value={url}
        onFocus={(event) => event.currentTarget.select()}
      />
      <small>
        {expiryLine(expiresAt)} Send it to the affiliate yourself: no email was sent. Making a new
        link switches this one off.
      </small>
    </p>
  );
}

/** Makes a fresh link for one affiliate and puts it on the clipboard where the browser allows. */
export function useInvitationLinks() {
  const [links, setLinks] = useState<Record<string, { url: string; expiresAt: string | null; copied: boolean }>>({});
  const make = useCallback(async (prospectId: string): Promise<string | null> => {
    try {
      const link = await issueInvitationLink(prospectId);
      let copied = false;
      try {
        await navigator.clipboard.writeText(link.url);
        copied = true;
      } catch {
        // The link is shown beside the button, so it can still be copied by hand.
      }
      setLinks((prev) => ({ ...prev, [prospectId]: { url: link.url, expiresAt: link.expiresAt, copied } }));
      return null;
    } catch (caught: unknown) {
      return refusal(caught);
    }
  }, []);
  return { links, make };
}

/* ── The percentage, edited in its own cell ───────────────────────────────── */

export function PercentCell({
  who,
  percent,
  editing,
  onEditing,
  onSave,
}: {
  /** Whose share this is, for the control's name: `Maya Lin`. */
  who: string;
  percent: number;
  editing: boolean;
  onEditing: (editing: boolean) => void;
  /** Resolves to null once saved, or to what went wrong. */
  onSave: (percent: number) => Promise<string | null>;
}) {
  const [draft, setDraft] = useState(String(percent));
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const cancelled = useRef(false);
  const field = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!editing) return;
    cancelled.current = false;
    setDraft(String(percent));
    setProblem(null);
    field.current?.focus();
    field.current?.select();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editing]);

  async function commit() {
    if (saving || cancelled.current) return;
    const typed = percentFrom(draft);
    if (typed === null) {
      setProblem('Enter a percentage between 0.1 and 50.');
      return;
    }
    if (typed === percent) {
      onEditing(false);
      return;
    }
    setSaving(true);
    const result = await onSave(typed);
    setSaving(false);
    if (result) {
      setProblem(result);
      return;
    }
    onEditing(false);
  }

  if (!editing) {
    return (
      <button
        type="button"
        className="inline-value"
        aria-label={`Edit ${who}’s share: ${percentLabel(percent)}`}
        onClick={() => onEditing(true)}
      >
        {percentLabel(percent)}
      </button>
    );
  }

  return (
    <span className="inline-edit">
      <input
        ref={field}
        className="inline-input"
        inputMode="decimal"
        aria-label={`${who}’s share of each sale, in percent`}
        value={draft}
        readOnly={saving}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={() => void commit()}
        onKeyDown={(event: KeyboardEvent<HTMLInputElement>) => {
          if (event.key === 'Escape') {
            event.preventDefault();
            cancelled.current = true;
            onEditing(false);
          } else if (event.key === 'Enter') {
            event.preventDefault();
            void commit();
          }
        }}
      />
      <small className={problem ? 'inline-edit__problem' : 'inline-edit__hint'} role={problem ? 'alert' : undefined}>
        {saving ? 'Saving…' : (problem ?? 'Enter or click away to save · Esc to cancel')}
      </small>
    </span>
  );
}

/* ── The block ────────────────────────────────────────────────────────────── */

export function CampaignMatchesSection({ campaignId, founderName: givenName, onChanged, onLoaded }: Props) {
  const founderName = givenName.trim() || 'this Founder';
  const [view, setViewState] = useState<CampaignMatches | null>(null);
  const report = useRef(onLoaded);
  report.current = onLoaded;
  const setView = useCallback((next: CampaignMatches) => {
    setViewState(next);
    report.current?.(next);
  }, []);
  const [loadProblem, setLoadProblem] = useState<string | null>(null);
  const [chosen, setChosen] = useState('');
  const [percent, setPercent] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [said, setSaid] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [removing, setRemoving] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const { links, make } = useInvitationLinks();

  const load = useCallback(() => {
    if (!campaignId) {
      setView({ matches: [], pool: [] });
      return;
    }
    fetchCampaignMatches(campaignId)
      .then((next) => {
        setView(next);
        setLoadProblem(null);
      })
      .catch((caught: unknown) => {
        setView({ matches: [], pool: [] });
        setLoadProblem(refusal(caught));
      });
  }, [campaignId, setView]);

  useEffect(load, [load]);

  async function write(work: () => Promise<CampaignMatches>, done: string): Promise<string | null> {
    setBusy(true);
    setProblem(null);
    setSaid(null);
    try {
      setView(await work());
      setSaid(done);
      onChanged?.();
      return null;
    } catch (caught: unknown) {
      return refusal(caught);
    } finally {
      setBusy(false);
    }
  }

  async function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!campaignId || busy) return;
    const value = percentFrom(percent);
    if (!chosen || value === null) {
      setProblem('Choose an affiliate and enter a percentage between 0.1 and 50.');
      return;
    }
    const who = view?.pool.find((row) => row.prospectId === chosen);
    const failed = await write(
      () => setCampaignMatch(campaignId, chosen, value),
      `${who?.name ?? who?.handle ?? 'The affiliate'} is set for ${founderName} at ${percentLabel(value)}.`,
    );
    if (failed) {
      setProblem(failed);
      return;
    }
    setChosen('');
    setPercent('');
  }

  const matches = view?.matches ?? [];
  const pool = view?.pool ?? [];
  const on = matches.filter((match) => match.state === 'matched').length;
  const placeholder =
    view === null
      ? 'Reading the list…'
      : loadProblem
        ? 'The list could not be read'
        : pool.length === 0
          ? 'Everyone on the list is already set'
          : 'Choose an affiliate';

  return (
    <>
      <form className="matching-add-form" onSubmit={(event) => void add(event)} noValidate>
        <div>
          <h2>Affiliates for {founderName}</h2>
          <p>
            Choose who promotes this campaign and the share of each sale they earn.{' '}
            {founderName} sees each one in “Choose your affiliates”, and each affiliate sees{' '}
            {founderName}’s pitch. Both accept or pass in their own flow.
          </p>
          <span className="inline-actions">
            <button type="button" onClick={() => setAdding(true)}>
              Add someone new to the list
            </button>
          </span>
        </div>
        <label>
          <span>Affiliate</span>
          <select
            value={chosen}
            onChange={(event) => setChosen(event.target.value)}
            disabled={!campaignId || pool.length === 0}
          >
            <option value="">{placeholder}</option>
            {pool.map((row) => (
              <option key={row.prospectId} value={row.prospectId}>
                {[row.name, row.handle, row.audience].filter(Boolean).join(' · ') || 'Unnamed affiliate'}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span>Their share of each sale</span>
          <div className="percentage-input">
            <input
              type="number"
              min="0.1"
              max="50"
              step="0.1"
              placeholder="30"
              value={percent}
              onChange={(event) => setPercent(event.target.value)}
            />
            {/* Said by the label; the sign is for the eye. */}
            <b aria-hidden="true">%</b>
          </div>
        </label>
        <button className="primary" type="submit" disabled={busy || !campaignId}>
          Set for {founderName}
        </button>
      </form>

      {problem ?? loadProblem ? (
        <p className="match-line match-line--problem" role="alert">
          {problem ?? loadProblem}
        </p>
      ) : said ? (
        <p className="match-line" role="status">
          {said}
        </p>
      ) : null}

      <section className="creator-records" aria-label={`Affiliates set for ${founderName}`}>
        <header>
          <h2>Set for {founderName}</h2>
          <span>
            {matches.length === 1 ? '1 affiliate' : `${matches.length} affiliates`} ·{' '}
            {on === 1 ? '1 partnership on' : `${on} partnerships on`}
          </span>
        </header>

        {view !== null && matches.length === 0 ? (
          <p className="match-empty">
            No affiliate is set for {founderName} yet. Set at least one before the invitation goes
            out: {founderName}’s “It’s a match” screen shows who was set.
          </p>
        ) : null}

        {matches.map((match) => {
          const name = match.name ?? match.handle ?? 'Unnamed affiliate';
          const link = links[match.prospectId];
          const context = [channelLabel(match.platform), match.niche].filter(Boolean).join(' · ');
          return (
            <article className="creator-record" key={match.associationId}>
              <div className="creator-main">
                <AffiliateFace photo={match.photo} name={name} />
                <span>{match.handle ?? 'No handle recorded'}</span>
                <h3>{name}</h3>
                <p>{context || 'No channel or niche recorded'}</p>
              </div>
              {/* DOM order is audience, share, affiliate, Founder, account. The
                  stylesheet places the cells by `nth-child`, so the order is
                  what puts the share and the Founder's answer in the lead column. */}
              <dl>
                <div>
                  <dt>Audience</dt>
                  <dd>{match.audience ?? 'Not recorded'}</dd>
                </div>
                <div>
                  <dt>Share of each sale</dt>
                  <dd>
                    <PercentCell
                      who={name}
                      percent={match.percent}
                      editing={editing === match.associationId}
                      onEditing={(next) => setEditing(next ? match.associationId : null)}
                      onSave={(value) =>
                        write(
                          () => setCampaignMatch(campaignId as string, match.prospectId, value),
                          `${name}’s share is now ${percentLabel(value)}.`,
                        )
                      }
                    />
                  </dd>
                </div>
                <div>
                  <dt>{name.split(/\s+/)[0]}’s answer</dt>
                  <dd>
                    {match.state === 'ended' ? MATCH_STATE_LABELS.ended : decisionLabel(match.affiliateDecision)}
                    {match.hasAccount ? '' : ' · no account yet'}
                  </dd>
                </div>
                <div>
                  <dt>{founderName}’s answer</dt>
                  <dd>{decisionLabel(match.founderDecision)}</dd>
                </div>
                <div>
                  <dt>Where it stands</dt>
                  <dd>{MATCH_STATE_LABELS[match.state]}</dd>
                </div>
              </dl>
              <MatchPosts posts={match.posts} who={name.split(/\s+/)[0] ?? name} state={match.state} />
              <div className="inline-actions">
                <button type="button" onClick={() => setEditing(match.associationId)}>
                  Edit percentage
                </button>
                {match.hasAccount ? null : (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      void (async () => {
                        setProblem(null);
                        setSaid(null);
                        const failed = await make(match.prospectId);
                        if (failed) setProblem(failed);
                      })()
                    }
                  >
                    {link ? 'Make a new invitation link' : 'Copy invitation link'}
                  </button>
                )}
                <Link className="match-open" to={`/admin/creators/${encodeURIComponent(match.prospectId)}`}>
                  Open affiliate
                </Link>
                {removing === match.associationId ? (
                  <>
                    <button
                      type="button"
                      data-danger
                      disabled={busy}
                      onClick={() =>
                        void (async () => {
                          const failed = await write(
                            () => removeCampaignMatch(campaignId as string, match.associationId),
                            `${name} is no longer set for ${founderName}.`,
                          );
                          setRemoving(null);
                          if (failed) setProblem(failed);
                        })()
                      }
                    >
                      Yes, remove {name.split(/\s+/)[0]}
                    </button>
                    <button type="button" onClick={() => setRemoving(null)}>
                      Keep
                    </button>
                  </>
                ) : (
                  <button type="button" data-danger onClick={() => setRemoving(match.associationId)}>
                    Remove
                  </button>
                )}
              </div>
              {link ? <InvitationLinkLine {...link} /> : null}
            </article>
          );
        })}
      </section>

      {adding ? (
        <AddAffiliateDialog
          onClose={() => setAdding(false)}
          onCreated={(prospectId, name) => {
            setAdding(false);
            setSaid(`${name} is on the list. Set their share to add them for ${founderName}.`);
            setProblem(null);
            if (campaignId) {
              fetchCampaignMatches(campaignId)
                .then((next) => {
                  setView(next);
                  setChosen(prospectId);
                })
                .catch(() => undefined);
            }
          }}
        />
      ) : null}
    </>
  );
}
