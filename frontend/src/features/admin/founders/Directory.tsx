/**
 * The Founders directory — Spec §26.1.
 *
 * The reference's own markup: `.directory-heading`, `.directory-search`, and a
 * `.founder-table` of seven columns whose head and rows share one set of grid
 * tracks, so a header can never drift off the column it names.
 *
 * ── Where each column's value comes from ────────────────────────────────────
 * Four of the seven are server-composed today (Founder, Business name, Campaign
 * type, Owner). Three depend on columns migration 0059 created but
 * `GET /api/admin/founders` does not compose yet — the workflow stage and its
 * sub-status, the campaign count, and `last_active_at`. Each of those renders
 * the server's value the moment it arrives and, until then, either the nearest
 * true fact the payload does carry (the composed lifecycle label under `Now`)
 * or a stated absence. None of them renders a zero or a guessed stage: §16a's
 * rule is that "not yet populated" is not zero, and a guessed stage on this
 * table would send somebody to the wrong screen.
 *
 * ── The search box and the server cannot disagree ───────────────────────────
 * `searchText` is composed by the same query that composes the row, and it is a
 * superset of the reference's matcher (which is name, business, product and
 * stage label). The stage label is appended because it is derived in the
 * browser and so cannot be in the server's string.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  FOUNDER_WORKFLOW_LABELS,
  isFounderWorkflowStage,
  type FounderWorkflowStageId,
} from '@proovd/shared';
import {
  AdminRequestError,
  createFounder,
  deleteFounder,
  listFounders,
  saveAvatarSuggestion,
  setCampaignPath,
  updateFounderField,
  type CreateFounderInput,
  type FounderListRow,
} from './api.js';
import { AffiliateFace } from '../affiliates/AffiliateParts.js';
import { CountDot } from '../CountDot.js';
import { postsWaitingLabel } from '../postsAwaiting.js';
import { CreateFounderDialog, type CreateFounderValues } from './CreateFounderDialog.js';
import { buildSearchCorpus, SearchDialog, type SearchItem } from './dialogs/SearchDialog.js';
import { DetailDialog } from './dialogs/DetailDialog.js';
import {
  BulkDeleteFoundersDialog,
  deleteFoundersInTurn,
  type BulkDeleteOutcome,
} from './dialogs/BulkDeleteFoundersDialog.js';
import { Toast, useToast } from './dialogs/Toast.js';
import { useOverlayShortcuts } from './dialogs/Overlay.js';
import { relativeTime } from './format.js';

type DirectoryOverlay =
  | { kind: 'create' }
  | { kind: 'search' }
  | { kind: 'bulk-delete' }
  | { kind: 'detail'; title: string; body: string };

/** The workflow stage the server recorded, or null while it is not composed. */
function stageOf(row: FounderListRow): FounderWorkflowStageId | null {
  const value = row.workflowStage;
  return value && isFounderWorkflowStage(value) ? value : null;
}

interface Props {
  onOpenFounder: (prospectId: string) => void;
}

export function Directory({ onOpenFounder }: Props) {
  const [rows, setRows] = useState<FounderListRow[] | null>(null);
  const [error, setError] = useState<AdminRequestError | null>(null);
  const [query, setQuery] = useState('');
  const [overlay, setOverlay] = useState<DirectoryOverlay | null>(null);
  // Held here rather than inside the sheet, so it survives closing and
  // reopening — the reference's behaviour, and the useful one when a search is
  // interrupted by the thing it found.
  const [searchQuery, setSearchQuery] = useState('');
  // Selected Founders, by prospect id. Kept across searches, so the delete
  // dialog lists every selected name, including any the search is hiding.
  const [selected, setSelected] = useState<ReadonlySet<string>>(() => new Set());
  // While a bulk delete is walking, Escape must not drop the dialog that is
  // reporting it.
  const bulkRunning = useRef(false);
  const toast = useToast();

  const load = useCallback(() => {
    setError(null);
    listFounders()
      .then((response) => {
        setRows(response.founders);
        // Forget selections for Founders that no longer exist.
        const present = new Set(response.founders.map((row) => row.prospectId));
        setSelected((prev) => new Set([...prev].filter((id) => present.has(id))));
      })
      .catch((caught: unknown) => {
        if (caught instanceof AdminRequestError) setError(caught);
        setRows([]);
      });
  }, []);

  useEffect(load, [load]);

  const openSearch = useCallback(() => setOverlay({ kind: 'search' }), []);
  const closeOverlay = useCallback(() => {
    if (!bulkRunning.current) setOverlay(null);
  }, []);
  useOverlayShortcuts({ onSearch: openSearch, onEscape: closeOverlay });

  const visible = useMemo(() => {
    if (!rows) return [];
    const needle = query.trim().toLowerCase();
    if (!needle) return rows;
    return rows.filter((row) => {
      const stage = stageOf(row);
      const haystack = `${row.searchText} ${stage ? FOUNDER_WORKFLOW_LABELS[stage] : ''}`;
      return haystack.toLowerCase().includes(needle);
    });
  }, [rows, query]);

  /**
   * "campaign records", never pluralised past that.
   *
   * `campaignCount` is the real answer and is used wherever the server sends
   * it. Until then each row can only report whether it has a CURRENT campaign,
   * so a person whose campaign was archived and restarted (§9's wrong-type
   * path) counts once here rather than twice. That is an undercount of a rare
   * path, not a fabricated number, and it corrects itself the moment the route
   * composes the column.
   */
  const campaignRecords = (rows ?? []).reduce(
    (total, row) => total + (row.campaignCount ?? (row.currentCampaign ? 1 : 0)),
    0,
  );

  const corpus = useMemo(() => buildSearchCorpus(rows ?? [], null), [rows]);

  /* ── Selection ─────────────────────────────────────────────────────────── */

  const selectedRows = useMemo(
    () => (rows ?? []).filter((row) => selected.has(row.prospectId)),
    [rows, selected],
  );
  const visibleSelected = visible.filter((row) => selected.has(row.prospectId)).length;
  const allVisibleSelected = visible.length > 0 && visibleSelected === visible.length;
  const hiddenSelected = selectedRows.length - visibleSelected;

  const toggle = (prospectId: string) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(prospectId)) next.delete(prospectId);
      else next.add(prospectId);
      return next;
    });

  /** Selects every row the search shows, or clears them if all are selected. */
  const toggleVisible = () =>
    setSelected((prev) => {
      const next = new Set(prev);
      for (const row of visible) {
        if (allVisibleSelected) next.delete(row.prospectId);
        else next.add(row.prospectId);
      }
      return next;
    });

  async function bulkDelete(reason: string, onProgress: (done: number) => void) {
    bulkRunning.current = true;
    try {
      return await deleteFoundersInTurn(selectedRows, reason, deleteFounder, onProgress);
    } finally {
      bulkRunning.current = false;
    }
  }

  function finishBulkDelete(outcome: BulkDeleteOutcome | null) {
    setOverlay(null);
    if (!outcome) return;
    const removed = new Set(
      [...outcome.deleted, ...outcome.missing].map((target) => target.prospectId),
    );
    setSelected((prev) => new Set([...prev].filter((id) => !removed.has(id))));
    load();
    if (removed.size > 0) {
      toast.show(
        `${removed.size} Founder${removed.size === 1 ? '' : 's'} deleted permanently` +
          (outcome.failed.length + outcome.notAttempted.length > 0
            ? `; ${outcome.failed.length + outcome.notAttempted.length} not deleted`
            : ''),
      );
    }
  }

  async function create(values: CreateFounderValues) {
    const input: CreateFounderInput = {
      legalName: values.name,
      email: values.email,
      productName: values.company,
      ...(values.phone ? { phone: values.phone } : {}),
      ...(values.owner ? { internalOwner: values.owner } : {}),
    };

    // Creation stops at the draft record. It does not compose, mint, or send
    // an invitation; the Invite stage owns that separate Admin decision.
    const created = await createFounder(input);

    const unsaved: string[] = [];
    try {
      await updateFounderField(created.prospectId, 'bizLegal', values.company);
    } catch {
      unsaved.push('the business');
    }
    if (values.location) {
      try {
        await updateFounderField(created.prospectId, 'state', values.location);
      } catch {
        unsaved.push('the location');
      }
    }
    try {
      await setCampaignPath(created.draftId, 'pre_build');
    } catch {
      unsaved.push('the expected campaign path');
    }

    if (values.picture) {
      try {
        await saveAvatarSuggestion(created.draftId, values.picture);
      } catch (error) {
        unsaved.push('the profile picture');
        load();
        const reason = error instanceof AdminRequestError ? error.detail.next : '';
        setOverlay({
          kind: 'detail',
          title: 'Founder created',
          body: `${values.name} was added. Open their Invite stage to finish saving ${unsaved.join(' and ')}. ${reason ?? ''}`.trim(),
        });
        return;
      }
    }
    setOverlay(null);
    load();
    toast.show(
      unsaved.length
        ? `Founder created. ${unsaved.join(' and ')} could not be saved — open the record and set it there.`
        : 'Founder and first campaign created',
    );
    onOpenFounder(created.prospectId);
  }

  return (
    <>
      <section className="directory" id="main">
        <div className="directory-heading">
          <div>
            <p>Founders</p>
            <h1>All Founders</h1>
            <span>
              {rows === null
                ? 'Loading'
                : `${rows.length} total · ${campaignRecords} campaign records`}
            </span>
          </div>
          <button
            className="primary create-founder-button"
            type="button"
            onClick={() => setOverlay({ kind: 'create' })}
          >
            Create Founder
          </button>
        </div>

        <div className="directory-search">
          <label htmlFor="founder-search">Find a Founder</label>
          <input
            id="founder-search"
            placeholder="Name, business, product or status"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </div>

        {rows && rows.length > 0 ? (
          <div className="founder-bulk-bar" role="toolbar" aria-label="Selected Founders">
            <label className="founder-select-all">
              <input
                type="checkbox"
                checked={allVisibleSelected}
                disabled={visible.length === 0}
                ref={(input) => {
                  if (input) input.indeterminate = visibleSelected > 0 && !allVisibleSelected;
                }}
                onChange={toggleVisible}
              />
              <span>
                {selectedRows.length === 0
                  ? 'Select all shown'
                  : `${selectedRows.length} selected` +
                    (hiddenSelected > 0 ? ` · ${hiddenSelected} hidden by search` : '')}
              </span>
            </label>
            {selectedRows.length > 0 ? (
              <div className="founder-bulk-actions">
                <button type="button" onClick={() => setSelected(new Set())}>
                  Clear
                </button>
                <button
                  className="primary hard-delete-button"
                  type="button"
                  onClick={() => setOverlay({ kind: 'bulk-delete' })}
                >
                  Delete {selectedRows.length} selected
                </button>
              </div>
            ) : null}
          </div>
        ) : null}

        <div className="founder-table" role="table">
          <div className="founder-select-head">
            <span className="founder-select" aria-hidden="true" />
            <div className="founder-table-head" role="row">
              <span role="columnheader">Founder</span>
              <span role="columnheader">Business</span>
              <span role="columnheader">Campaign</span>
              <span role="columnheader">Now</span>
              <span role="columnheader">Status</span>
              <span role="columnheader">Owner</span>
              <span role="columnheader">Last active</span>
            </div>
          </div>

          {error ? (
            /* The server already answers §27.1's six questions in its own
               words; paraphrasing them here is how the two start disagreeing. */
            <div className="founder-table-row" role="row">
              <span role="cell">
                <strong>{error.detail.title}</strong>
                <small>{error.detail.whatHappened ?? ''}</small>
              </span>
              <span role="cell">{error.detail.next ?? ''}</span>
            </div>
          ) : rows === null ? (
            <div className="founder-table-row" role="row">
              <span role="cell">Loading Founders…</span>
            </div>
          ) : visible.length === 0 ? (
            <div className="founder-table-row" role="row">
              <span role="cell">
                {rows.length === 0
                  ? 'No Founders yet. Create one to send the first invitation.'
                  : 'No Founder matches that search.'}
              </span>
            </div>
          ) : (
            visible.map((row, index) => {
              const stage = stageOf(row);
              const isSelected = selected.has(row.prospectId);
              return (
                <div
                  key={row.prospectId}
                  role="row"
                  className={
                    'founder-select-row' +
                    (index % 2 === 1 ? ' is-even' : '') +
                    (isSelected ? ' is-selected' : '')
                  }
                >
                  <label className="founder-select">
                    <input
                      type="checkbox"
                      aria-label={`Select ${row.legalName}`}
                      checked={isSelected}
                      onChange={() => toggle(row.prospectId)}
                    />
                  </label>
                  <button
                    className="founder-table-row"
                    type="button"
                    onClick={() => onOpenFounder(row.prospectId)}
                  >
                    <span className="directory-founder-identity">
                      <AffiliateFace photo={row.avatar?.replace(/^preset:(\d{2})$/, '/assets/avatars/cutout-$1.webp') ?? null} name={row.legalName} />
                      <span>
                        <strong>
                          <span>{row.legalName}</span>
                          {/* Posts waiting on Admin for this Founder (2026-11-29): their page lists them. */}
                          <CountDot count={row.postsAwaitingReview} label={postsWaitingLabel(row.postsAwaitingReview ?? 0)} />
                        </strong>
                        <small>{row.email}</small>
                      </span>
                    </span>
                    <span>
                      <strong>{row.businessName ?? 'No business recorded'}</strong>
                      <small>
                        {row.campaignCount === undefined
                          ? 'Campaigns not counted'
                          : `${row.campaignCount} campaigns`}
                      </small>
                    </span>
                    <span>{row.typeLabel.replace(' Campaign', '')}</span>
                    <span>
                      <strong>{stage ? FOUNDER_WORKFLOW_LABELS[stage] : row.lifecycle}</strong>
                    </span>
                    <span>
                      {row.workflowStatus ?? row.currentCampaign?.status ?? row.setup.stage}
                    </span>
                    <span>{row.owner ?? 'Unassigned'}</span>
                    <span>
                      {row.lastActiveAt ? relativeTime(row.lastActiveAt) : 'Not recorded'}
                    </span>
                  </button>
                </div>
              );
            })
          )}
        </div>
      </section>

      {overlay?.kind === 'create' ? (
        <CreateFounderDialog
          onSubmit={create}
          onClose={closeOverlay}
          onRefuse={(message) => toast.show(message)}
        />
      ) : null}

      {overlay?.kind === 'search' ? (
        <SearchDialog
          corpus={corpus}
          query={searchQuery}
          onQuery={setSearchQuery}
          onOpen={(item: SearchItem) =>
            setOverlay({ kind: 'detail', title: item.title, body: `${item.type}\n${item.body}` })
          }
          onClose={closeOverlay}
        />
      ) : null}

      {overlay?.kind === 'detail' ? (
        <DetailDialog title={overlay.title} body={overlay.body} onClose={closeOverlay} />
      ) : null}

      {overlay?.kind === 'bulk-delete' && selectedRows.length > 0 ? (
        <BulkDeleteFoundersDialog
          targets={selectedRows}
          onDelete={bulkDelete}
          onClose={finishBulkDelete}
        />
      ) : null}

      <Toast message={toast.message} />
    </>
  );
}
