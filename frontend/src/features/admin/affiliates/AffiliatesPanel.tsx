/**
 * The Admin Affiliates panel (2026-11-16) — the second tab of the Admin panel.
 *
 * Two screens in the Founders panel's own language and frame (`PanelShell`):
 *
 *  · the list — everyone on Proovd's list, how many Founders each is set for,
 *    and whether they have made their account; "Add affiliate" puts a new
 *    person on it.
 *  · one affiliate — their profile picture, what is on file for them, every
 *    Founder they are set for with their share, what each side said and the
 *    posts they handed in, a way to set them for another Founder, and their
 *    invitation link. A post not checked yet is accepted, or sent back with
 *    what to change, from its row; under each Founder's posts is the day that
 *    Founder's dashboard sim is on, moved from there (2026-11-19). An accepted
 *    post can be removed from its row, and its picture slid left or right for
 *    the Founder's dashboard (2026-11-20).
 *
 * Everything here reads and writes the same records the Founder's Application
 * review does (`CampaignMatches`), so setting an affiliate from either side is
 * one act with one result.
 *
 * The address stays `/admin/creators`, which is what the backend's links and
 * the Tasks register already point at; the label is Affiliates.
 *
 * The list selects and permanently deletes affiliates in bulk the way the
 * Founders list does: the same checkbox column, toolbar and dialog, each
 * affiliate deleted through its own recorded `DELETE` one at a time.
 */

import { GalleryPicture } from '../../../components/ShowcaseThumbnail.js';
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { PanelShell } from '../PanelShell.js';
import { relativeTime } from '../founders/format.js';
import { Toast, useToast } from '../founders/dialogs/Toast.js';
import {
  BulkDeleteFoundersDialog,
  deleteFoundersInTurn,
  type BulkDeleteNoun,
  type BulkDeleteOutcome,
  type BulkDeleteTarget,
} from '../founders/dialogs/BulkDeleteFoundersDialog.js';
import { RecordGroup, type RecordRowProps } from '../founders/stages/recordGroup.js';
import { COMMUNITY_NAMES, EMPTY_SHOWCASE, hasShowcase, readingMinutes, type AffiliateShowcase } from '@proovd/shared';
import { photoDataUrl } from '../photo.js';
import { picturesIn } from '../pastedPictures.js';
import { ShowcaseEditor, VideoStill, halfFilledStat, starterStats, trimmedShowcase } from './ShowcaseEditor.js';
import { CHANNEL_PLATFORM_NAMES } from './ShowcaseExtras.js';
import { showcaseRepeat } from './showcaseRepeats.js';
import { FounderView, withStatOrder, withStatVisibility } from './FounderView.js';
import { AddAffiliateDialog } from './AddAffiliateDialog.js';
import { AffiliateFace, MatchPosts, postName } from './AffiliateParts.js';
import { FixedShare, keepPostStill, refusal } from './CampaignMatches.js';
import {
  AFFILIATE_SHARE_PERCENT,
  MATCH_STATE_LABELS,
  channelLabel,
  decidePost,
  decisionLabel,
  deleteAffiliate,
  fetchAffiliate,
  listAffiliates,
  issueInvitationLink,
  sendAffiliateEmail,
  percentLabel,
  removeCampaignMatch,
  removePost,
  editPostWords,
  replacePostPicture,
  setAffiliatePhoto,
  setAffiliateShowcase,
  setStatOrder,
  setStatVisibility,
  setCampaignMatch,
  setSimDay,
  type AffiliateListRow,
  type AffiliateRecord,
} from './api.js';

const firstWord = (value: string | null | undefined): string => (value ?? '').trim().split(/\s+/)[0] ?? '';
const count = (n: number, one: string, many: string) => (n === 1 ? `1 ${one}` : `${n} ${many}`);

/* ── The list ─────────────────────────────────────────────────────────────── */

const AFFILIATE_NOUN: BulkDeleteNoun = { one: 'Affiliate', many: 'Affiliates' };
const AFFILIATE_DELETE_LEAD =
  'This permanently deletes each affiliate below, every Founder they are set for (the match, not the Founder), the posts they handed in, their invitation links, and their account and its sessions. Founders and campaigns stay. This cannot be undone.';

const displayName = (row: AffiliateListRow): string => row.name ?? row.handle ?? 'Unnamed affiliate';

/**
 * A row as the delete dialog lists it. The `email` slot carries what the
 * route confirms against: the email, else the handle, else the record id.
 */
const deleteTarget = (row: AffiliateListRow): BulkDeleteTarget => ({
  prospectId: row.prospectId,
  legalName: displayName(row),
  email: row.email ?? row.handle ?? row.prospectId,
});

function AffiliatesDirectory({ onOpen }: { onOpen: (prospectId: string) => void }) {
  const [rows, setRows] = useState<AffiliateListRow[] | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [adding, setAdding] = useState(false);
  // Selected affiliates, by prospect id. Kept across searches, so the delete
  // dialog lists every selected name, including any the search is hiding.
  const [selected, setSelected] = useState<ReadonlySet<string>>(() => new Set());
  // The dialog itself refuses to close while its deletes are walking.
  const [deleting, setDeleting] = useState(false);
  const toast = useToast();

  const load = useCallback(() => {
    listAffiliates()
      .then((response) => {
        setRows(response.affiliates);
        setProblem(null);
        // Forget selections for affiliates that no longer exist.
        const present = new Set(response.affiliates.map((row) => row.prospectId));
        setSelected((prev) => new Set([...prev].filter((id) => present.has(id))));
      })
      .catch((caught: unknown) => {
        setRows([]);
        setProblem(refusal(caught));
      });
  }, []);
  useEffect(load, [load]);

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!rows || !needle) return rows ?? [];
    return rows.filter((row) =>
      [row.name, row.handle, row.email, channelLabel(row.platform), row.niche]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(needle),
    );
  }, [rows, query]);

  const setForSomeone = (rows ?? []).filter((row) => row.founders > 0).length;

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

  const bulkDelete = (reason: string, onProgress: (done: number) => void) =>
    deleteFoundersInTurn(selectedRows.map(deleteTarget), reason, deleteAffiliate, onProgress);

  function finishBulkDelete(outcome: BulkDeleteOutcome | null) {
    setDeleting(false);
    if (!outcome) return;
    const removed = new Set([...outcome.deleted, ...outcome.missing].map((target) => target.prospectId));
    setSelected((prev) => new Set([...prev].filter((id) => !removed.has(id))));
    load();
    if (removed.size > 0) {
      const kept = outcome.failed.length + outcome.notAttempted.length;
      toast.show(
        `${count(removed.size, 'affiliate', 'affiliates')} deleted permanently` + (kept > 0 ? `; ${kept} not deleted` : ''),
      );
    }
  }

  return (
    <>
      <section className="directory" id="main">
        <div className="directory-heading">
          <div>
            <p>Affiliates</p>
            <h1>All Affiliates</h1>
            <span>
              {rows === null ? 'Loading' : `${rows.length} total · ${setForSomeone} set for a Founder`}
            </span>
          </div>
          <button className="primary create-founder-button" type="button" onClick={() => setAdding(true)}>
            Add affiliate
          </button>
        </div>

        <div className="directory-search">
          <label htmlFor="affiliate-search">Find an affiliate</label>
          <input
            id="affiliate-search"
            placeholder="Name, handle, email, channel or niche"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </div>

        {rows && rows.length > 0 ? (
          <div className="founder-bulk-bar" role="toolbar" aria-label="Selected affiliates">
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
                <button className="primary hard-delete-button" type="button" onClick={() => setDeleting(true)}>
                  Delete {selectedRows.length} selected
                </button>
              </div>
            ) : null}
          </div>
        ) : null}

        {/* A list of rows that each open a record, not a data table: a row is a
            button, which cannot also be a table row. The column labels are for
            the eye, so each cell that needs one says it for a screen reader.
            The checkbox sits beside each row button, never inside it. */}
        <div className="founder-table">
          <div className="founder-select-head">
            <span className="founder-select" aria-hidden="true" />
            <div className="founder-table-head" aria-hidden="true">
              <span>Affiliate</span>
              <span>Channel</span>
              <span>Audience</span>
              <span>Now</span>
              <span>Partnerships</span>
              <span>Account</span>
              <span>Added</span>
            </div>
          </div>

          {problem ? (
            <div className="founder-table-row" role="alert">
              <span>
                <strong>The list could not be read</strong>
                <small>{problem}</small>
              </span>
            </div>
          ) : rows === null ? (
            <div className="founder-table-row">
              <span>Loading affiliates…</span>
            </div>
          ) : visible.length === 0 ? (
            <div className="founder-table-row">
              <span>
                {rows.length === 0
                  ? 'No affiliates yet. Add one, then set them for a Founder.'
                  : 'No affiliate matches that search.'}
              </span>
            </div>
          ) : (
            visible.map((row, index) => {
              const isSelected = selected.has(row.prospectId);
              return (
                <div
                  key={row.prospectId}
                  className={
                    'founder-select-row' + (index % 2 === 1 ? ' is-even' : '') + (isSelected ? ' is-selected' : '')
                  }
                >
                  <label className="founder-select">
                    <input
                      type="checkbox"
                      aria-label={`Select ${displayName(row)}`}
                      checked={isSelected}
                      onChange={() => toggle(row.prospectId)}
                    />
                  </label>
                  <button className="founder-table-row" type="button" onClick={() => onOpen(row.prospectId)}>
                    <span className="affiliate-cell">
                      <AffiliateFace photo={row.photo} name={row.name ?? row.handle ?? '?'} />
                      <span>
                        <strong>{displayName(row)}</strong>
                        <small>{[row.handle, row.email].filter(Boolean).join(' · ') || 'No handle recorded'}</small>
                      </span>
                    </span>
                    <span>
                      <strong>{channelLabel(row.platform) ?? 'No channel recorded'}</strong>
                      <small>{row.niche ?? 'No niche recorded'}</small>
                    </span>
                    <span><span className="sr-only">Audience: </span>{row.audience ?? 'Not recorded'}</span>
                    <span>
                      <strong>
                        {row.founders === 0 ? 'Not set for anyone' : `Set for ${count(row.founders, 'Founder', 'Founders')}`}
                      </strong>
                    </span>
                    <span>
                      <strong><span className="sr-only">Partnerships: </span>{row.partnerships === 0 ? 'None on yet' : `${row.partnerships} on`}</strong>
                      <small>{row.posts === 0 ? 'No posts yet' : count(row.posts, 'post handed in', 'posts handed in')}</small>
                    </span>
                    <span>{row.hasAccount ? 'Has an account' : 'No account yet'}</span>
                    <span><span className="sr-only">Added </span>{relativeTime(row.addedAt)}</span>
                  </button>
                </div>
              );
            })
          )}
        </div>
      </section>

      {deleting && selectedRows.length > 0 ? (
        <BulkDeleteFoundersDialog
          targets={selectedRows.map(deleteTarget)}
          noun={AFFILIATE_NOUN}
          lead={AFFILIATE_DELETE_LEAD}
          onDelete={bulkDelete}
          onClose={finishBulkDelete}
        />
      ) : null}

      {adding ? (
        <AddAffiliateDialog
          onClose={() => setAdding(false)}
          onCreated={(prospectId, name) => {
            setAdding(false);
            toast.show(`${name} is on the list`);
            onOpen(prospectId);
          }}
        />
      ) : null}
      <Toast message={toast.message} />
    </>
  );
}

/* ── One affiliate ────────────────────────────────────────────────────────── */

function AffiliateInvitationActions({ record }: { record: AffiliateRecord }) {
  const [pending, setPending] = useState<'email' | 'copy' | null>(null);
  const [url, setUrl] = useState('');
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const assigned = record.campaigns.length > 0;

  async function invite(action: 'email' | 'copy') {
    setPending(action);
    setNotice('');
    setError('');
    setUrl('');
    try {
      if (action === 'email') {
        const result = await sendAffiliateEmail(record.prospectId);
        setNotice(result.simulated ? 'Test invitation simulated. No email was sent.' : 'Invitation sent to ' + record.email + '.');
      } else {
        const link = await issueInvitationLink(record.prospectId, true);
        setUrl(link.url);
        try {
          await navigator.clipboard.writeText(link.url);
          setNotice('Invitation link copied.');
        } catch {
          setNotice('Select the invitation link to copy it.');
        }
      }
    } catch (caught) {
      setError(refusal(caught));
    } finally {
      setPending(null);
    }
  }

  return (
    <>
      <section className="invite-link-panel" aria-labelledby="affiliate-invitation-link-heading">
        <div>
          <p className="dialog-kicker">Affiliate invitation link</p>
          <h2 id="affiliate-invitation-link-heading">Copy and send it directly</h2>
          <p>Use this when the invitation email does not arrive.</p>
        </div>
        <label htmlFor="affiliate-invitation-link">Active invite link</label>
        <div className="invite-link-row">
          <input
            id="affiliate-invitation-link"
            readOnly
            value={url}
            placeholder="Choose Copy link to get the invitation link"
            onFocus={event => event.currentTarget.select()}
          />
          <button type="button" disabled={!assigned || !!pending} onClick={() => void invite('copy')}>
            {pending === 'copy' ? 'Copying…' : 'Copy link'}
          </button>
        </div>
        {error && <small role="alert">{error}</small>}
        {notice && <small role="status">{notice}</small>}
      </section>
      <div className="actionbar">
        <div>
          <small>
            {!assigned ? 'Set this affiliate for a Founder to invite them.'
              : record.email ? `Invitation email to ${record.email}`
              : 'Add an email address to send the invitation by email.'}
          </small>
        </div>
        <div className="action-buttons">
          <button className="primary" type="button" disabled={!assigned || !record.email || !!pending}
            onClick={() => void invite('email')}>
            {pending === 'email' ? 'Sending…' : 'Send invite email'}
          </button>
        </div>
      </div>
    </>
  );
}

function AffiliateWorkspace({ prospectId, onBack }: { prospectId: string; onBack: () => void }) {
  const [record, setRecord] = useState<AffiliateRecord | null>(null);
  const [missing, setMissing] = useState<string | null>(null);
  const [chosen, setChosen] = useState('');
  const [busy, setBusy] = useState(false);
  const [pendingCovers, setPendingCovers] = useState(0);
  const [problem, setProblem] = useState<string | null>(null);
  const [said, setSaid] = useState<string | null>(null);
  const [removing, setRemoving] = useState<string | null>(null);
  // What they show a Founder, while it is being changed: null is "showing what is saved".
  const [showing, setShowing] = useState<{ showcase: AffiliateShowcase; channel: string } | null>(null);
  // Their channel's own picture, once their channel has been read here: offered as their profile picture.
  const [channelPhoto, setChannelPhoto] = useState<string | null>(null);
  const [photoProblem, setPhotoProblem] = useState<string | null>(null);

  const load = useCallback(
    () =>
      fetchAffiliate(prospectId)
        .then((next) => {
          setRecord(next);
          setMissing(null);
        })
        .catch((caught: unknown) => setMissing(refusal(caught))),
    [prospectId],
  );
  useEffect(() => {
    setRecord(null);
    void load();
  }, [load]);

  /** Runs one write, re-reads the record, and reports in place. Resolves to what went wrong, or null. */
  async function write(work: () => Promise<unknown>, done: string): Promise<string | null> {
    setBusy(true);
    setProblem(null);
    setSaid(null);
    try {
      await work();
      await load();
      setSaid(done);
      return null;
    } catch (caught: unknown) {
      return refusal(caught);
    } finally {
      setBusy(false);
    }
  }

  /**
   * A decision on a post, the removal of an accepted one, or a move of a dashboard sim's day (2026-11-19): one
   * write, said in place like the rest. Resolves to true once it went through. A refusal can mean this screen is
   * behind (somebody else decided or removed the post, or the sim has not started), so the record is read again
   * under the server's words.
   */
  async function settle(work: () => Promise<unknown>, done: string): Promise<boolean> {
    const failed = await write(work, done);
    if (!failed) return true;
    setProblem(failed);
    void load();
    return false;
  }

  if (missing && !record) {
    return (
      <section className="directory" id="main">
        <div className="directory-heading">
          <div>
            <p>Affiliates</p>
            <h1>Affiliate not found</h1>
            <span>{missing}</span>
          </div>
          <button className="primary create-founder-button" type="button" onClick={onBack}>
            Back to Affiliates
          </button>
        </div>
      </section>
    );
  }
  if (!record) {
    return (
      <section className="directory" id="main" aria-busy="true">
        <div className="directory-heading">
          <div>
            <p>Affiliates</p>
            <h1>Loading</h1>
          </div>
        </div>
      </section>
    );
  }

  const name = record.name ?? record.handle ?? 'Unnamed affiliate';
  const first = firstWord(record.name) || record.handle || 'This affiliate';
  const on = record.campaigns.filter((row) => row.state === 'matched').length;
  const saved = record.showcase ?? EMPTY_SHOWCASE;
  // Something a Founder is shown twice, already on file from before repeats were refused (2026-11-20).
  const savedRepeat = showcaseRepeat(saved, record.channelLink);

  async function saveProfilePicture(file: File) {
    if (busy) return;
    setBusy(true);
    setPhotoProblem(null);
    setSaid(null);
    setProblem(null);
    let photo: string;
    try {
      photo = await photoDataUrl(file);
    } catch (caught) {
      setPhotoProblem(caught instanceof Error ? caught.message : 'That picture could not be read. Try another.');
      setBusy(false);
      return;
    }
    const failed = await write(() => setAffiliatePhoto(prospectId, photo), `${first}’s picture is saved.`);
    if (failed) setPhotoProblem(failed);
  }

  const fact = (label: string, value: string | null, absence: string): RecordRowProps => ({
    label,
    value,
    absence,
    source: 'On file',
    status: value === null ? 'Not recorded' : 'Saved',
    tone: 'plain',
  });
  const onFile: RecordRowProps[] = [
    fact('Name', record.name, 'No name recorded'),
    fact('Handle', record.handle, 'No handle recorded'),
    fact('Email', record.email, 'No email recorded'),
    fact('Channel', channelLabel(record.platform), 'No channel recorded'),
    fact('Audience', record.audience, 'No audience size recorded'),
    fact('Niche', record.niche, 'No niche recorded'),
    fact('Bio', record.bio, 'No bio recorded'),
  ];

  async function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !record) return;
    // Always 35% (2026-11-17): there is no percentage to type.
    const value = AFFILIATE_SHARE_PERCENT;
    if (!chosen) {
      setProblem('Choose a Founder to set them for.');
      return;
    }
    const campaign = record.open.find((row) => row.campaignId === chosen);
    const failed = await write(
      () => setCampaignMatch(chosen, record.prospectId, value),
      `${first} is set for ${firstWord(campaign?.founderName) || 'that Founder'} at ${percentLabel(value)}.`,
    );
    if (failed) {
      setProblem(failed);
      return;
    }
    setChosen('');
  }

  return (
    <>
      <section className="recordbar">
        <div className="founder-identity">
          <button className="back-button" type="button" onClick={onBack}>
            Back to Affiliates
          </button>
          <span className="affiliate-identity">
            <AffiliateFace photo={record.photo} name={name} />
            <strong>{name}</strong>
          </span>
          <p>
            {[record.handle, channelLabel(record.platform), record.audience].filter(Boolean).join(' · ') ||
              'Nothing else is on file yet'}
          </p>
        </div>
        <div className="record-status">
          <span>{record.hasAccount ? 'Has an account' : 'No account yet'}</span>
          <small>
            Set for {count(record.campaigns.length, 'Founder', 'Founders')} · {count(on, 'partnership', 'partnerships')} on
          </small>
        </div>
      </section>

      <section className="workspace" id="main">
        <div className="workspace-grid">
          <div className="workspace-inner">
            <div className="stage-heading">
              <p className="stage-name">Affiliate</p>
              <h1>{first}’s Founders</h1>
              <p>
                Every Founder {first} is set for, the share of each sale they earn, and what each
                side said. {first} accepts or passes on each pitch in their own account.
              </p>
            </div>

            <div className="record-groups">
              <section className="affiliate-photo" aria-labelledby="affiliate-photo-title" tabIndex={-1}
                onPaste={event => {
                  const [file] = picturesIn(event.clipboardData);
                  if (!file) return;
                  event.preventDefault();
                  void saveProfilePicture(file);
                }}>
                <AffiliateFace
                  photo={record.photo}
                  name={name}
                  size="large"
                  {...(record.photo ? { label: `${first}’s profile picture` } : {})}
                />
                <div>
                  <h2 id="affiliate-photo-title">Profile picture</h2>
                  <p>
                    {record.photo
                      ? `Founders see it beside ${first}’s handle, and ${first} sees it on their own screens.`
                      : `None yet. Founders see ${first}’s initial until there is one.`}
                  </p>
                  <div className="inline-actions">
                    <label className="file-button" aria-disabled={busy || undefined}>
                      <span>{record.photo ? 'Change picture' : 'Upload a picture'}</span>
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        disabled={busy}
                        onChange={event => {
                          const file = event.currentTarget.files?.[0];
                          event.currentTarget.value = '';
                          if (file) void saveProfilePicture(file);
                        }}
                      />
                    </label>
                    <input className="affiliate-photo__paste" type="text" aria-label="Paste a profile picture here"
                      placeholder="Paste a profile picture here" autoComplete="off" spellCheck={false}
                      disabled={busy} value="" onChange={() => setPhotoProblem('Copy an image, then paste it here.')} />
                    {record.photo ? (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          void (async () => {
                            setPhotoProblem(null);
                            const failed = await write(() => setAffiliatePhoto(record.prospectId, null), `${first}’s picture is off.`);
                            if (failed) setProblem(failed);
                          })()
                        }
                      >
                        Take the picture off
                      </button>
                    ) : null}
                  </div>
                  {photoProblem && <p className="showcase-note" role="alert">{photoProblem}</p>}
                </div>
              </section>

              <section className="affiliate-showcase" aria-labelledby="affiliate-showcase-title">
                <header>
                  <div>
                    <h2 id="affiliate-showcase-title">What a Founder sees of {first}</h2>
                    <p>Their work and their numbers, shown while a Founder accepts or passes.</p>
                  </div>
                  {showing ? null : (
                    <div className="inline-actions">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => {
                          setProblem(null);
                          setSaid(null);
                          setShowing({
                            showcase: { ...saved, stats: saved.stats.length > 0 ? saved.stats : starterStats(record.platform ?? '') },
                            channel: record.channelLink ?? '',
                          });
                        }}
                      >
                        {hasShowcase(saved) ? 'Change these' : 'Add their videos and numbers'}
                      </button>
                    </div>
                  )}
                </header>

                {/* What is set, and beside it the Founder's own view of it: of what is saved, or of the edit under way. */}
                <div className="affiliate-showcase__body">
                <div className="affiliate-showcase__set">
                {showing ? (
                  <>
                    <ShowcaseEditor
                      courseLink={['course', 'course_instructor'].includes(record.platform ?? '') ? record.channelLink ?? '' : undefined}
                      setPendingCovers={setPendingCovers}
                      value={showing.showcase}
                      onChange={(showcase) => setShowing((current) => (current ? { ...current, showcase } : current))}
                      channel={showing.channel}
                      onChannel={(channel) => setShowing((current) => (current ? { ...current, channel } : current))}
                      channelLabel={`${first}’s channel link`}
                      mainLink={record.channelLink ?? null}
                      mainAudience={record.audience ?? null}
                      disabled={busy}
                      onFound={(found) => setChannelPhoto(found.profile.photo)}
                      onPhoto={(photo) =>
                        void (async () => {
                          const failed = await write(() => setAffiliatePhoto(record.prospectId, photo), `${first}’s picture is saved.`);
                          if (failed) setProblem(failed);
                        })()
                      }
                    />
                    {channelPhoto && channelPhoto !== record.photo ? (
                      <div className="showcase-photo">
                        <img src={channelPhoto} alt={`${first}’s channel picture`} />
                        <div>
                          <strong>Their channel’s picture</strong>
                          <p>{record.photo ? `Use it in place of ${first}’s profile picture.` : `${first} has no profile picture yet.`}</p>
                          <div className="inline-actions">
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() =>
                                void (async () => {
                                  const failed = await write(() => setAffiliatePhoto(record.prospectId, channelPhoto), `${first}’s picture is saved.`);
                                  if (failed) setProblem(failed);
                                })()
                              }
                            >
                              Use as their profile picture
                            </button>
                          </div>
                        </div>
                      </div>
                    ) : null}
                    <div className="inline-actions showcase-save-actions">
                      <button
                        className="primary"
                        type="button"
                        disabled={busy || pendingCovers > 0}
                        onClick={() =>
                          void (async () => {
                            if (halfFilledStat(showing.showcase)) {
                              setProblem('One of their numbers has no word for what it counts. Name it, or clear the row.');
                              return;
                            }
                            const repeat = showcaseRepeat(showing.showcase, record.channelLink);
                            if (repeat) {
                              setProblem(repeat);
                              return;
                            }
                            const failed = await write(
                              () => setAffiliateShowcase(record.prospectId, trimmedShowcase(showing.showcase)),
                              `What a Founder sees of ${first} is saved.`,
                            );
                            if (failed) setProblem(failed);
                            else setShowing(null);
                          })()
                        }
                      >
                        {busy ? 'Saving…' : 'Save'}
                      </button>
                      <button type="button" disabled={busy} onClick={() => setShowing(null)}>
                        Cancel
                      </button>
                    </div>
                  </>
                ) : hasShowcase(saved) ? (
                  <div className="affiliate-showcase__saved">
                    {savedRepeat ? <p className="showcase-note showcase-repeat">{savedRepeat} You can do that under “Change these”.</p> : null}
                    {saved.videos.length > 0 ? (
                      <ul className="showcase-saved-videos" aria-label={`${first}’s videos`}>
                        {saved.videos.map((video) => (
                          <li key={video.url}>
                            <a href={video.url} target="_blank" rel="noopener noreferrer">
                              <VideoStill video={video} />
                              <span>{video.title ?? video.url}</span>
                            </a>
                          </li>
                        ))}
                      </ul>
                    ) : null}
                    {(saved.posts ?? []).length > 0 ? (
                      <ul className="showcase-saved-posts" aria-label={`${first}’s posts`}>
                        {saved.posts.map((post) => (
                          <li key={post.url}>
                            <a href={post.url} target="_blank" rel="noopener noreferrer">
                              <strong>{post.title}</strong>
                              <span>{[post.site, post.body.length ? `${readingMinutes(post.body)} min read` : "Read on publisher’s site"].filter(Boolean).join(' · ')}</span>
                            </a>
                          </li>
                        ))}
                      </ul>
                    ) : null}
                    {(saved.messages ?? []).length > 0 ? (
                      <ul className="showcase-saved-posts" aria-label={`${first}’s community messages`}>
                        {saved.messages.map((message) => (
                          <li key={`${message.community}:${message.url || message.text}`}>
                            <strong>{message.text || 'X post'}</strong>
                            <span>{[COMMUNITY_NAMES[message.community], message.username].filter(Boolean).join(' · ')}</span>
                          </li>
                        ))}
                      </ul>
                    ) : null}
                    {(saved.channels ?? []).length > 0 ? (
                      <ul className="showcase-saved-posts" aria-label={`${first}’s other platforms`}>
                        {saved.channels.map((channel) => (
                          <li key={channel.url}>
                            <a href={channel.url} target="_blank" rel="noopener noreferrer">
                              <strong>{CHANNEL_PLATFORM_NAMES[channel.platform]}</strong>
                              <span>{[channel.audience, channel.url].filter(Boolean).join(' · ')}</span>
                            </a>
                          </li>
                        ))}
                      </ul>
                    ) : null}
                    {saved.course && <div className="showcase-course">
                      <img src={saved.course.cover} alt="Course cover" />
                      <strong>{saved.course.title ?? 'Course'}</strong>
                    </div>}
                    {saved.pictures.length > 0 ? (
                      <ul className="showcase-pictures" aria-label={`${first}’s pictures`}>
                        {saved.pictures.map((picture, at) => (
                          <li key={picture.slice(-48)}>
                            <GalleryPicture src={picture} crop={saved.pictureCrops?.[at]} alt={`Picture ${at + 1}`} />
                            {saved.captions?.[at] ? <span className="showcase-caption">{saved.captions[at]}</span> : null}
                          </li>
                        ))}
                      </ul>
                    ) : null}
                    {saved.stats.length > 0 ? (
                      <dl className="showcase-saved-stats">
                        {saved.stats.map((stat) => (
                          <div key={stat.label}>
                            <dt>{stat.label}</dt>
                            <dd>{stat.value}</dd>
                          </div>
                        ))}
                      </dl>
                    ) : null}
                  </div>
                ) : (
                  <p className="match-empty">
                    Nothing yet. A Founder sees {first}’s handle, audience and bio, with no videos, posts, pictures or numbers.
                  </p>
                )}
                </div>
                <FounderView disabled={busy} onReorder={order => {
                  if (showing) setShowing(current => current && { ...current, showcase: withStatOrder(current.showcase, order) });
                  else void settle(() => setStatOrder(record.prospectId, order), 'Stat order saved.');
                }} onToggle={(metric, visible) => {
                  if (showing) setShowing(current => current && { ...current, showcase: withStatVisibility(current.showcase, metric, visible) });
                  else void settle(() => setStatVisibility(record.prospectId, metric, visible), 'Founder preview updated.');
                }}
                  title="On a Founder’s screen"
                  lead={showing ? 'As it will look once you save. It changes as you edit.' : `As a Founder is shown ${first} while accepting or passing.`}
                  of={{
                    handle: record.handle,
                    photo: record.photo,
                    platform: record.platform,
                    link: record.channelLink ?? null,
                    audience: record.audience,
                    niche: record.niche,
                    bio: record.bio,
                    showcase: showing ? trimmedShowcase(showing.showcase) : saved,
                  }}
                />
                </div>
              </section>


              <form className="matching-add-form" onSubmit={(event) => void add(event)} noValidate>
                <div>
                  <h2>Set {first} for a Founder</h2>
                  <p>
                    Choose the Founder’s campaign and {first}’s share of each sale. The Founder
                    sees {first} in “Choose your affiliates”, and {first} sees the Founder’s pitch.
                  </p>
                </div>
                <label>
                  <span>Founder and campaign</span>
                  <select
                    value={chosen}
                    onChange={(event) => setChosen(event.target.value)}
                    disabled={record.open.length === 0}
                  >
                    <option value="">
                      {record.open.length === 0 ? 'There is no other campaign to set' : 'Choose a Founder'}
                    </option>
                    {record.open.map((row) => (
                      <option key={row.campaignId} value={row.campaignId}>
                        {[row.founderName, row.campaignName].filter(Boolean).join(' · ')}
                      </option>
                    ))}
                  </select>
                </label>
                <FixedShare />
                <button className="primary" type="submit" disabled={busy}>
                  Set for this Founder
                </button>
              </form>

              {problem ? (
                <p className="match-line match-line--problem" role="alert">
                  {problem}
                </p>
              ) : said ? (
                <p className="match-line" role="status">
                  {said}
                </p>
              ) : null}

              <section className="creator-records" aria-label={`Founders ${first} is set for`}>
                <header>
                  <h2>Set for</h2>
                  <span>
                    {count(record.campaigns.length, 'Founder', 'Founders')} · {count(on, 'partnership', 'partnerships')} on
                  </span>
                </header>

                {record.campaigns.length === 0 ? (
                  <p className="match-empty">
                    {first} is not set for any Founder yet, so there is no pitch for them to see
                    and no invitation link to make.
                  </p>
                ) : null}

                {record.campaigns.map((row) => {
                  const founder = firstWord(row.founderName) || 'The Founder';
                  return (
                    <article className="creator-record" key={row.associationId}>
                      <div className="creator-main">
                        <span>{row.founderName ?? 'No Founder name recorded'}</span>
                        <h3>{row.campaignName}</h3>
                        <p>Set {relativeTime(row.addedAt)}</p>
                      </div>
                      {/* DOM order: affiliate's answer, share, where it stands,
                          Founder's answer, set on. The stylesheet places the
                          cells by `nth-child`. */}
                      <dl>
                        <div>
                          <dt>{first}’s answer</dt>
                          <dd>
                            {row.state === 'ended' ? MATCH_STATE_LABELS.ended : decisionLabel(row.affiliateDecision)}
                          </dd>
                        </div>
                        <div>
                          <dt>Share of each sale</dt>
                          <dd>{percentLabel(row.percent)}</dd>
                        </div>
                        <div>
                          <dt>Where it stands</dt>
                          <dd>{MATCH_STATE_LABELS[row.state]}</dd>
                        </div>
                        <div>
                          <dt>{founder}’s answer</dt>
                          <dd>{decisionLabel(row.founderDecision)}</dd>
                        </div>
                        <div>
                          <dt>Campaign</dt>
                          <dd>{row.campaignName}</dd>
                        </div>
                      </dl>
                      <MatchPosts
                        posts={row.posts}
                        who={first}
                        maker={{ name, handle: record.handle, platform: record.platform, photo: record.photo }}
                        state={row.state}
                        busy={busy}
                        onDecide={(post, outcome, detail) =>
                          settle(
                            () => decidePost(post.id, outcome, detail),
                            outcome === 'accept'
                              ? `${first}’s ${postName(post)} for ${founder} is accepted.`
                              : `${first} was asked to change their ${postName(post)} for ${founder}.`,
                          )
                        }
                        onRemove={(post) =>
                          settle(
                            () => removePost(post.id),
                            `${first}’s ${postName(post)} for ${founder} is removed. It no longer shows on ${founder}’s dashboard.`,
                          )
                        }
                        onMoveStill={keepPostStill}
                        onEditWords={(post, words) => settle(() => editPostWords(post.id, words), `What ${first}’s ${postName(post)} for ${founder} says is saved.`)}
                        onReplacePicture={(post, file) => settle(() => replacePostPicture(post.id, file), `${first}’s ${postName(post)} for ${founder} has its new picture.`)}
                        sim={{
                          // One day for the whole campaign: it starts at Day 1 with the first post accepted.
                          day: row.simDay ?? null,
                          label: `Dashboard sim for ${row.campaignName}`,
                          onMove: (day) =>
                            settle(() => setSimDay(row.campaignId, day), `The dashboard sim for ${founder} is on Day ${day}.`),
                        }}
                      />
                      <div className="inline-actions">
                        {row.percent === AFFILIATE_SHARE_PERCENT ? null : (
                          <button
                            type="button"
                            disabled={busy}
                            aria-label={`Make ${first}’s share with ${founder} ${percentLabel(AFFILIATE_SHARE_PERCENT)}`}
                            onClick={() =>
                              void (async () => {
                                const failed = await write(
                                  () => setCampaignMatch(row.campaignId, record.prospectId, AFFILIATE_SHARE_PERCENT),
                                  `${first}’s share with ${founder} is now ${percentLabel(AFFILIATE_SHARE_PERCENT)}.`,
                                );
                                if (failed) setProblem(failed);
                              })()
                            }
                          >
                            Make it {percentLabel(AFFILIATE_SHARE_PERCENT)}
                          </button>
                        )}
                        {row.founderProspectId ? (
                          <Link
                            className="match-open"
                            to={`/admin/founders/${encodeURIComponent(row.founderProspectId)}`}
                          >
                            Open Founder
                          </Link>
                        ) : null}
                        {removing === row.associationId ? (
                          <>
                            <button
                              type="button"
                              data-danger
                              disabled={busy}
                              onClick={() =>
                                void (async () => {
                                  const failed = await write(
                                    () => removeCampaignMatch(row.campaignId, row.associationId),
                                    `${first} is no longer set for ${founder}.`,
                                  );
                                  setRemoving(null);
                                  if (failed) setProblem(failed);
                                })()
                              }
                            >
                              Yes, remove from {founder}
                            </button>
                            <button type="button" onClick={() => setRemoving(null)}>
                              Keep
                            </button>
                          </>
                        ) : (
                          <button type="button" data-danger onClick={() => setRemoving(row.associationId)}>
                            Remove
                          </button>
                        )}
                      </div>
                    </article>
                  );
                })}
              </section>

              <RecordGroup title="On file" rows={onFile} />
            </div>
            {!record.hasAccount && <AffiliateInvitationActions record={record} />}
          </div>
        </div>
      </section>
    </>
  );
}

/* ── The panel ────────────────────────────────────────────────────────────── */

export function AffiliatesPanel() {
  const { prospectId } = useParams();
  const navigate = useNavigate();
  const open = useCallback(
    (id: string) => navigate(`/admin/creators/${encodeURIComponent(id)}`),
    [navigate],
  );
  const back = useCallback(() => navigate('/admin/creators'), [navigate]);

  return (
    <PanelShell>
      {prospectId ? (
        <AffiliateWorkspace key={prospectId} prospectId={prospectId} onBack={back} />
      ) : (
        <AffiliatesDirectory onOpen={open} />
      )}
    </PanelShell>
  );
}
