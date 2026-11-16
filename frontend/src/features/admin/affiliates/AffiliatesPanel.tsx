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
 *    invitation link.
 *
 * Everything here reads and writes the same records the Founder's Application
 * review does (`CampaignMatches`), so setting an affiliate from either side is
 * one act with one result.
 *
 * The address stays `/admin/creators`, which is what the backend's links and
 * the Tasks register already point at; the label is Affiliates.
 */

import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { PanelShell } from '../PanelShell.js';
import { relativeTime } from '../founders/format.js';
import { Toast, useToast } from '../founders/dialogs/Toast.js';
import { RecordGroup, type RecordRowProps } from '../founders/stages/recordGroup.js';
import { photoDataUrl } from '../photo.js';
import { AddAffiliateDialog } from './AddAffiliateDialog.js';
import { AffiliateFace, MatchPosts } from './AffiliateParts.js';
import { InvitationLinkLine, PercentCell, refusal, useInvitationLinks } from './CampaignMatches.js';
import {
  MATCH_STATE_LABELS,
  channelLabel,
  decisionLabel,
  fetchAffiliate,
  listAffiliates,
  percentFrom,
  percentLabel,
  removeCampaignMatch,
  setAffiliatePhoto,
  setCampaignMatch,
  type AffiliateListRow,
  type AffiliateRecord,
} from './api.js';

const firstWord = (value: string | null | undefined): string => (value ?? '').trim().split(/\s+/)[0] ?? '';
const count = (n: number, one: string, many: string) => (n === 1 ? `1 ${one}` : `${n} ${many}`);

/* ── The list ─────────────────────────────────────────────────────────────── */

function AffiliatesDirectory({ onOpen }: { onOpen: (prospectId: string) => void }) {
  const [rows, setRows] = useState<AffiliateListRow[] | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [adding, setAdding] = useState(false);
  const toast = useToast();

  const load = useCallback(() => {
    listAffiliates()
      .then((response) => {
        setRows(response.affiliates);
        setProblem(null);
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

        {/* A list of rows that each open a record, not a data table: a row is a
            button, which cannot also be a table row. The column labels are for
            the eye, so each cell that needs one says it for a screen reader. */}
        <div className="founder-table">
          <div className="founder-table-head" aria-hidden="true">
            <span>Affiliate</span>
            <span>Channel</span>
            <span>Audience</span>
            <span>Now</span>
            <span>Partnerships</span>
            <span>Account</span>
            <span>Added</span>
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
            visible.map((row) => (
              <button
                key={row.prospectId}
                className="founder-table-row"
                type="button"
                onClick={() => onOpen(row.prospectId)}
              >
                <span className="affiliate-cell">
                  <AffiliateFace photo={row.photo} name={row.name ?? row.handle ?? '?'} />
                  <span>
                    <strong>{row.name ?? row.handle ?? 'Unnamed affiliate'}</strong>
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
            ))
          )}
        </div>
      </section>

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

function AffiliateWorkspace({ prospectId, onBack }: { prospectId: string; onBack: () => void }) {
  const [record, setRecord] = useState<AffiliateRecord | null>(null);
  const [missing, setMissing] = useState<string | null>(null);
  const [chosen, setChosen] = useState('');
  const [percent, setPercent] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [said, setSaid] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [removing, setRemoving] = useState<string | null>(null);
  const { links, make } = useInvitationLinks();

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
  const link = links[record.prospectId];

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
    const value = percentFrom(percent);
    if (!chosen || value === null) {
      setProblem('Choose a Founder and enter a percentage between 0.1 and 50.');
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
    setPercent('');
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
        <nav className="record-tools" aria-label="Affiliate tools">
          {record.hasAccount ? null : (
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                void (async () => {
                  setProblem(null);
                  setSaid(null);
                  const failed = await make(record.prospectId);
                  if (failed) setProblem(failed);
                })()
              }
            >
              {link ? 'Make a new invitation link' : 'Copy invitation link'}
            </button>
          )}
        </nav>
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
              <section className="affiliate-photo" aria-labelledby="affiliate-photo-title">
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
                        onChange={(event) =>
                          void (async () => {
                            const file = event.target.files?.[0];
                            // The same file chosen again is a new choice.
                            event.target.value = '';
                            if (!file) return;
                            setProblem(null);
                            setSaid(null);
                            let photo: string;
                            try {
                              photo = await photoDataUrl(file);
                            } catch (caught: unknown) {
                              setProblem(caught instanceof Error ? caught.message : 'That picture could not be read. Try another.');
                              return;
                            }
                            const failed = await write(() => setAffiliatePhoto(record.prospectId, photo), `${first}’s picture is saved.`);
                            if (failed) setProblem(failed);
                          })()
                        }
                      />
                    </label>
                    {record.photo ? (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          void (async () => {
                            const failed = await write(() => setAffiliatePhoto(record.prospectId, null), `${first}’s picture is off.`);
                            if (failed) setProblem(failed);
                          })()
                        }
                      >
                        Take the picture off
                      </button>
                    ) : null}
                  </div>
                </div>
              </section>

              {link ? <InvitationLinkLine {...link} /> : null}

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
                          <dd>
                            <PercentCell
                              who={first}
                              percent={row.percent}
                              editing={editing === row.associationId}
                              onEditing={(next) => setEditing(next ? row.associationId : null)}
                              onSave={(value) =>
                                write(
                                  () => setCampaignMatch(row.campaignId, record.prospectId, value),
                                  `${first}’s share with ${founder} is now ${percentLabel(value)}.`,
                                )
                              }
                            />
                          </dd>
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
                      <MatchPosts posts={row.posts} who={first} state={row.state} />
                      <div className="inline-actions">
                        <button type="button" onClick={() => setEditing(row.associationId)}>
                          Edit percentage
                        </button>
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
