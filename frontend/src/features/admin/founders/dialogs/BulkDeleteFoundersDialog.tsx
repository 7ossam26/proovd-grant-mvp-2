/**
 * Permanently deletes several Founders at once, from the directory.
 *
 * ── One recorded delete per Founder, not a bulk route ───────────────────────
 * `DELETE /api/admin/founders/:prospectId` is the only deletion path, and each
 * call is its own transaction with its own audited reason. A bulk route would
 * collapse N deletions into one record, so this walks the selection through
 * the existing route one Founder at a time — the same posture as the launch
 * recap's "Save all changes".
 *
 * ── The confirmation is a typed phrase, not N typed emails ──────────────────
 * The single dialog asks for the Founder's email. Typing every email of a
 * selection is not a confirmation anybody would complete, so the person types
 * `delete N founders` instead, sees every name being deleted, and gives one
 * reason. The route still receives each Founder's own email, so its check is
 * unchanged.
 *
 * ── A refusal does not stop the others; a lost session does ─────────────────
 * A 409 (a protected related record) or a 404 (already gone) concerns one
 * Founder only, so the walk records it and continues. Anything else — an
 * expired admin session, the server unreachable — would refuse every remaining
 * Founder for the same reason, so the walk stops and says how many were not
 * attempted.
 *
 * ── Affiliates use the same dialog ──────────────────────────────────────────
 * The Affiliates list deletes through `DELETE /api/admin/creators/:prospectId`
 * on the same terms, so it renders this dialog with its own `noun` and `lead`.
 * The `email` slot then carries whatever that route confirms against.
 */

import { useState, type FormEvent } from 'react';
import { AdminRequestError } from '../../api.js';
import type { FounderListRow } from '../api.js';
import { Overlay } from './Overlay.js';

export type BulkDeleteTarget = Pick<FounderListRow, 'prospectId' | 'legalName' | 'email'>;

export interface BulkDeleteOutcome {
  deleted: BulkDeleteTarget[];
  /** Already gone when its turn came — counted as removed, said separately. */
  missing: BulkDeleteTarget[];
  failed: Array<{ target: BulkDeleteTarget; message: string }>;
  /** Set when the walk stopped early; these were never attempted. */
  notAttempted: BulkDeleteTarget[];
  stopReason: string | null;
}

/** What the records being deleted are called, as a heading says them. */
export interface BulkDeleteNoun {
  one: string;
  many: string;
}

export const FOUNDER_NOUN: BulkDeleteNoun = { one: 'Founder', many: 'Founders' };

const counted = (count: number, noun: BulkDeleteNoun) =>
  `${count} ${count === 1 ? noun.one : noun.many}`;

/** The phrase a person types to confirm deleting `count` records. */
export function bulkDeletionPhrase(count: number, noun: BulkDeleteNoun = FOUNDER_NOUN): string {
  return `delete ${counted(count, noun).toLowerCase()}`;
}

export function bulkDeletionIsConfirmed(
  typed: string,
  count: number,
  reason: string,
  noun: BulkDeleteNoun = FOUNDER_NOUN,
): boolean {
  return (
    count > 0 &&
    typed.trim().toLowerCase().replace(/\s+/g, ' ') === bulkDeletionPhrase(count, noun) &&
    reason.trim().length > 0
  );
}

function messageOf(error: unknown): string {
  if (error instanceof AdminRequestError) {
    return [error.detail.title, error.detail.whatHappened].filter(Boolean).join(' — ');
  }
  return 'The request did not complete.';
}

/**
 * The line over what was not deleted, saying only what happened (2026-11-17):
 * "not attempted" only when something was waiting behind the refusal, and
 * "everyone else is gone" only when somebody else was deleted.
 */
export function bulkOutcomeLead(outcome: BulkDeleteOutcome, noun: BulkDeleteNoun = FOUNDER_NOUN): string {
  const removed = outcome.deleted.length + outcome.missing.length;
  const left = outcome.failed.length + outcome.notAttempted.length;
  const skipped = outcome.notAttempted.length;
  if (outcome.stopReason && skipped > 0) {
    return `Deletion stopped at a refusal that would apply to every ${noun.one} after it, so ${skipped} ${skipped === 1 ? 'was' : 'were'} not attempted. The ${noun.many} below are still selected.`;
  }
  const them = left === 1 ? `The ${noun.one} below was` : `The ${noun.many} below were`;
  return `${them} not deleted and ${left === 1 ? 'is' : 'are'} still selected.${removed > 0 ? ' Everyone else is gone.' : ''}`;
}

/** Deletes each target in turn through `remove`. Never throws. */
export async function deleteFoundersInTurn(
  targets: BulkDeleteTarget[],
  reason: string,
  remove: (prospectId: string, confirmationEmail: string, reason: string) => Promise<unknown>,
  onProgress?: (done: number) => void,
): Promise<BulkDeleteOutcome> {
  const outcome: BulkDeleteOutcome = {
    deleted: [],
    missing: [],
    failed: [],
    notAttempted: [],
    stopReason: null,
  };
  for (const [index, target] of targets.entries()) {
    try {
      await remove(target.prospectId, target.email, reason);
      outcome.deleted.push(target);
    } catch (error: unknown) {
      const status = error instanceof AdminRequestError ? error.detail.status : 0;
      if (status === 404) {
        outcome.missing.push(target);
      } else if (status === 409) {
        outcome.failed.push({ target, message: messageOf(error) });
      } else {
        outcome.failed.push({ target, message: messageOf(error) });
        outcome.notAttempted = targets.slice(index + 1);
        outcome.stopReason = messageOf(error);
        onProgress?.(index + 1);
        return outcome;
      }
    }
    onProgress?.(index + 1);
  }
  return outcome;
}

const FOUNDER_LEAD =
  'This permanently deletes each Founder record below, every linked campaign and draft, and each Founder account and its sessions. This cannot be undone.';

interface Props {
  targets: BulkDeleteTarget[];
  onDelete: (reason: string, onProgress: (done: number) => void) => Promise<BulkDeleteOutcome>;
  /** Called once the person is done with the dialog, with whatever happened. */
  onClose: (outcome: BulkDeleteOutcome | null) => void;
  /** What the records are called. Founders unless said otherwise. */
  noun?: BulkDeleteNoun;
  /** What a deletion takes with it, said before anything is typed. */
  lead?: string;
}

export function BulkDeleteFoundersDialog({
  targets,
  onDelete,
  onClose,
  noun = FOUNDER_NOUN,
  lead = FOUNDER_LEAD,
}: Props) {
  const [typed, setTyped] = useState('');
  const [reason, setReason] = useState('');
  const [progress, setProgress] = useState<number | null>(null);
  const [outcome, setOutcome] = useState<BulkDeleteOutcome | null>(null);

  const count = targets.length;
  const phrase = bulkDeletionPhrase(count, noun);
  const running = progress !== null && outcome === null;
  const close = () => {
    if (!running) onClose(outcome);
  };

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (running || !bulkDeletionIsConfirmed(typed, count, reason, noun)) return;
    setProgress(0);
    const result = await onDelete(reason.trim(), setProgress);
    // Everything went: nothing left to read here, so the dialog gets out of the way.
    if (result.failed.length === 0 && result.notAttempted.length === 0) {
      onClose(result);
      return;
    }
    setOutcome(result);
  }

  if (outcome) {
    const removed = outcome.deleted.length + outcome.missing.length;
    const lead = bulkOutcomeLead(outcome, noun);
    return (
      <Overlay label={`${noun.many} not deleted`} onClose={close}>
        <div className="decision-form hard-delete-form bulk-delete-form">
          <p className="dialog-kicker">Permanent deletion</p>
          <h2>
            {removed} of {count} deleted
          </h2>
          <p className="dialog-lead">{lead}</p>
          <ul className="bulk-delete-list">
            {outcome.failed.map(({ target, message }) => (
              <li key={target.prospectId}>
                <strong>{target.legalName}</strong>
                <small>{message}</small>
              </li>
            ))}
            {outcome.notAttempted.map((target) => (
              <li key={target.prospectId}>
                <strong>{target.legalName}</strong>
                <small>Not attempted</small>
              </li>
            ))}
          </ul>
          <div className="dialog-actions">
            <button className="primary" type="button" onClick={close}>
              Done
            </button>
          </div>
        </div>
      </Overlay>
    );
  }

  return (
    <Overlay label={`Permanently delete ${noun.many}`} onClose={close}>
      <form className="decision-form hard-delete-form bulk-delete-form" onSubmit={(e) => void submit(e)}>
        <p className="dialog-kicker">Permanent deletion</p>
        <h2>Delete {counted(count, noun)}</h2>
        <p className="dialog-lead">{lead}</p>
        <ul className="bulk-delete-list" aria-label={`${noun.many} to delete`}>
          {targets.map((target) => (
            <li key={target.prospectId}>
              <strong>{target.legalName}</strong>
              <small>{target.email}</small>
            </li>
          ))}
        </ul>
        <label>
          <span>Type {phrase} to confirm</span>
          <input
            autoFocus
            autoComplete="off"
            // A phone must not "correct" the phrase being typed, or capitalise it.
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            value={typed}
            disabled={running}
            onChange={(event) => setTyped(event.target.value)}
          />
        </label>
        <label>
          <span>Required deletion reason</span>
          <textarea
            value={reason}
            disabled={running}
            onChange={(event) => setReason(event.target.value)}
            placeholder="Explain why these records must be permanently removed"
          />
        </label>
        <div className="dialog-actions">
          <button type="button" onClick={close} disabled={running}>
            Cancel
          </button>
          <button
            className="primary hard-delete-button"
            type="submit"
            disabled={running || !bulkDeletionIsConfirmed(typed, count, reason, noun)}
          >
            {running
              ? `Deleting ${Math.min(progress + 1, count)} of ${count}…`
              : `Delete ${counted(count, noun)} permanently`}
          </button>
        </div>
      </form>
    </Overlay>
  );
}
