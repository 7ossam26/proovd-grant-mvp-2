/**
 * Stage 7 — Ready to launch. Spec §16, §17, §25.6, §29.6.
 *
 * The complete pre-launch record: thirteen `.recap-group`s over 138 rows, each
 * row a `<label>` wrapping its own control, under one column rail of
 * `Field · Current value · Access`. The rows are in `setupFields.ts`, which
 * Campaign setup reads too — eleven of these values appear on both screens and
 * the two must not disagree about what a field is called or who may write it.
 *
 * ── The evidence band is built in DOM order, not visual order ───────────────
 * `.launch-recap-intro` has the copy block first and the four facts second; the
 * stylesheet flips them with `order: -1` so the proof reads before the
 * explanation. Building it in visual order would put four bare figures ahead of
 * the heading that names them for anyone reading the accessibility tree — which
 * is the exact sequence the CSS comment says it is preserving. DOM order is the
 * contract here.
 *
 * ── Every row is a `<label>` wrapping a real control ────────────────────────
 * All 138 rows are editable, exactly as the reference builds them, with the
 * reference's own input types and select vocabularies. Each row is a `<label>`
 * so clicking the field name or the access stamp focuses the control, and
 * `.recap-row:nth-of-type(even)` paints one alternating field across a single
 * sequence of elements. The controls carry their own `aria-label` because the
 * `<label>` also wraps the access stamp, and "Founder name Admin can edit" is
 * not the name of a text box.
 *
 * The Access column reads `Admin can edit` on every row, and the group header
 * counts the rows the group holds.
 *
 * ── Save all changes, without a bulk route ──────────────────────────────────
 * There is no bulk patch, and there should not be: §25.6 reads the prior value
 * under lock inside the transaction that changes it, and one transaction over
 * 138 fields would collapse 138 prior values into a single audit row. So the
 * button collects one reason and walks the changed fields through
 * `PATCH …/setup/:fieldKey`, one recorded write each. If one is refused the
 * walk stops, the fields already saved are cleared, and the action bar names
 * both halves — §30 forbids a generic error with no data status and no
 * recovery, and "four of seven saved" is exactly the status a person needs.
 *
 * ── It launches by itself; Launch earlier (2026-12-01) ─────────────────────
 * The owner: "i don't want the admins to launch i want it to launch
 * automatically after two days and I want the button to say launch earlier".
 * Two days after the campaign reached this stage the server's launch job gives
 * it a launch time of that moment and launches it (`launch/auto-launch.ts`),
 * under every check a launch has. The strip says when. `Launch earlier` is
 * `POST …/launch`: now, whether or not a time was set (one still to come is
 * brought forward). Schedule launch is gone: there is nothing to schedule.
 *
 * ── Everything so far, the affiliates, and the numbers (2026-12-01) ────────
 * The owner: "I want every single thing up to this stage to be there and be
 * editable, and I want to be able to see all affiliates and the numbers chart
 * copy from the founder dashboard". So under the recap: the Founder dashboard's
 * chart (`LaunchNumbers`), every affiliate set (`CampaignMatchesSection`, the
 * Matching stage's own list), and each earlier stage's own screen, opened one at
 * a time and drawn inside this page (`StageEmbedded`), with the same controls
 * and writes it has on its own stage.
 */

import { useEffect, useState, type ComponentType } from 'react';
import { AdminRequestError, call } from '../../api.js';
import { CampaignMatchesSection } from '../../affiliates/CampaignMatches.js';
import {
  DecisionDialog,
  StageEmbedded,
  StageFrame,
  StateStrip,
  asRequestError,
  refusalLine,
  usd,
  type StageProps,
} from './recordGroup.js';
import { buildLaunchGroups, readSupplement, type LaunchField } from './setupFields.js';
import { LaunchNumbers } from './LaunchNumbers.js';
import { PageCopySection } from './pageCopy.js';
import { InviteStage } from './InviteStage.js';
import { OnboardingStage } from './OnboardingStage.js';
import { ApplicationReviewStage } from './ApplicationReviewStage.js';
import { ListingFeeStage } from './ListingFeeStage.js';
import { CampaignSetupStage } from './CampaignSetupStage.js';

/** The stages before this one, in order, each drawn here by its own screen. */
const EARLIER: ReadonlyArray<{ id: string; label: string; Screen: ComponentType<StageProps> }> = [
  { id: 'invite', label: 'Invite', Screen: InviteStage },
  { id: 'onboarding', label: 'Onboarding', Screen: OnboardingStage },
  { id: 'review', label: 'Application review', Screen: ApplicationReviewStage },
  { id: 'fee', label: 'Listing fee', Screen: ListingFeeStage },
];

/** An earlier stage, closed until opened: its screen (and the reads it makes) mounts only then. */
function EarlierStage({ label, children }: { label: string; children: () => React.ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <details className="launch-earlier" onToggle={(event) => setOpen((event.currentTarget as HTMLDetailsElement).open)}>
      <summary>{label}</summary>
      {open ? children() : null}
    </details>
  );
}

/** "Wed 3 Dec, 14:00", in the Admin's own timezone. */
const when = (iso: string) =>
  new Date(iso).toLocaleString(undefined, { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

const enc = encodeURIComponent;

/** Rendered in place of a value the record does not hold. Never a blank cell. */
const NOT_RECORDED = 'Not recorded';

const saveSetupField = (
  campaignId: string,
  fieldKey: string,
  value: string,
  internalReason: string,
): Promise<unknown> =>
  call(`/api/admin/campaigns/${enc(campaignId)}/setup/${enc(fieldKey)}`, {
    method: 'PATCH',
    body: JSON.stringify({ value, internalReason }),
  });

const launchCampaign = (
  campaignId: string,
): Promise<{ launch?: { status?: string; campaignCloseAt?: string } }> =>
  call(`/api/admin/campaigns/${enc(campaignId)}/launch`, {
    method: 'POST',
    body: JSON.stringify({}),
  });

export function ReadyToLaunchStage({ detail, panel, onSaved, onOpenStage }: StageProps) {
  const supplement = readSupplement(panel);
  const campaignId = detail.campaigns.current?.campaignId ?? null;
  const groups = buildLaunchGroups({ detail, panel: supplement });
  const launch = supplement.launch ?? null;
  const creators = launch?.creators ?? [];

  /**
   * Only what the Admin has actually changed, keyed by field key. Clearing this
   * after a save is what makes the screen show the server's answer rather than
   * the browser's.
   */
  const [edits, setEdits] = useState<Record<string, string>>({});
  const [sheet, setSheet] = useState<'save' | null>(null);
  /** The dashboard-sim day, read with the affiliates; the numbers chart draws that day. */
  const [simDay, setSimDay] = useState<number | null>(null);
  const founderName = detail.header.preferredName ?? detail.header.legalName ?? '';
  // When it launches by itself (2026-12-01): a time already set, else two days after it reached this stage.
  const launchAt = launch?.liveAt ?? launch?.autoLaunchAt ?? null;
  const launchSoon = launchAt ? `Launches by itself ${when(launchAt)}` : 'Launches by itself two days after approval';
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<AdminRequestError | null>(null);
  const [note, setNote] = useState<string | null>(null);

  /* A different record is a different set of pending edits. */
  useEffect(() => {
    setEdits({});
    setNote(null);
    setError(null);
  }, [detail.header.prospectId]);

  const dirty = Object.keys(edits);
  const version = launch?.campaignVersion ?? detail.campaigns.current?.buildVersion;

  const valueOf = (field: LaunchField) => edits[field.key] ?? field.value;
  const change = (field: LaunchField, next: string) =>
    setEdits((prev) => ({ ...prev, [field.key]: next }));

  async function saveAll(internalReason: string) {
    if (!campaignId) return;
    setBusy(true);
    setError(null);
    const saved: string[] = [];
    for (const key of dirty) {
      try {
        await saveSetupField(campaignId, key, edits[key] ?? '', internalReason);
        saved.push(key);
      } catch (e: unknown) {
        /* Drop only what actually saved, so the rows still marked changed are
           exactly the ones that did not (§30 — status, then recovery). */
        setEdits((prev) => {
          const rest = { ...prev };
          for (const done of saved) delete rest[done];
          return rest;
        });
        setBusy(false);
        setSheet(null);
        setError(asRequestError(e));
        setNote(
          `${saved.length} of ${dirty.length} field${dirty.length === 1 ? '' : 's'} saved. “${key}” was refused, and the walk stopped there. The rows still shown as changed are the ones that did not save.`,
        );
        onSaved();
        return;
      }
    }
    setEdits({});
    setBusy(false);
    setSheet(null);
    setNote(
      `${saved.length} field${saved.length === 1 ? '' : 's'} saved, each recorded against its own prior value.`,
    );
    onSaved();
  }

  async function run(work: () => Promise<unknown>, closed: string) {
    if (!campaignId) return;
    setBusy(true);
    setError(null);
    try {
      await work();
      setSheet(null);
      setNote(closed);
      onSaved();
    } catch (e: unknown) {
      setError(asRequestError(e));
      setNote(null);
    } finally {
      setBusy(false);
    }
  }

  const barText =
    refusalLine(error) ??
    note ??
    (campaignId
      ? dirty.length === 0
        ? 'Changes are applied to this final recap immediately and recorded when saved.'
        : `${dirty.length} field${dirty.length === 1 ? '' : 's'} changed and not yet saved. Each is recorded separately, against its own prior value.`
      : 'This record has no campaign yet, so there is nothing to save, schedule or launch.');

  return (
    <>
      <StageFrame
        stage="Ready to launch"
        heading="Complete editable launch recap"
        lead="Review and directly edit every saved Founder, campaign, payment, Creator, page, reward, FAQ, timing and launch value."
      >
        <StateStrip
          status={launchSoon}
          lastChange={
            version === null || version === undefined
              ? 'No campaign version recorded'
              : `Campaign version ${version}`
          }
          next="Nothing to do: it goes live by itself. Launch earlier to go now."
        />

        <div className="record-groups">
          {/* DOM order is the copy block then the facts. `order: -1` on the
              `dl` flips them visually; swapping them here would break the
              reading sequence the stylesheet deliberately preserves. */}
          <section className="launch-recap-intro">
            <div>
              <span>Final launch recap</span>
              <h2>Review and change anything</h2>
              <p>
                This is the complete pre-launch record. Every value below is editable by Admin
                before scheduling or launching.
              </p>
            </div>
            <dl>
              <div>
                <dt>Campaign</dt>
                <dd>{detail.campaigns.current?.name ?? 'No campaign'}</dd>
              </div>
              <div>
                <dt>Founder</dt>
                <dd>{detail.header.legalName}</dd>
              </div>
              <div>
                <dt>Checkout total</dt>
                <dd>{usd(supplement.listingFee?.totalCents) ?? NOT_RECORDED}</dd>
              </div>
              <div>
                <dt>Creators</dt>
                <dd>{creators.length}</dd>
              </div>
            </dl>
          </section>

          {groups.map((group) => (
            <section className="recap-group" key={group.id}>
              <header>
                <h2>{group.title}</h2>
                <span>{group.fields.length} editable fields</span>
              </header>
              <div className="recap-table-head" aria-hidden="true">
                <span>Field</span>
                <span>Current value</span>
                <span>Access</span>
              </div>
              {group.fields.map((field) => (
                <label className="recap-row" key={field.key}>
                  <strong>{field.label}</strong>
                  <span className="recap-editor">
                    {field.control === 'textarea' ? (
                      <textarea
                        aria-label={field.label}
                        value={valueOf(field)}
                        onChange={(e) => change(field, e.target.value)}
                      />
                    ) : field.control === 'select' ? (
                      <select
                        aria-label={field.label}
                        value={valueOf(field)}
                        onChange={(e) => change(field, e.target.value)}
                      >
                        {/* The record can hold a value the reference's own
                            vocabulary does not name, and a `select` with no
                            matching option would silently show the first one.
                            The empty option keeps the control honest about
                            what is actually stored. */}
                        <option value="">Not chosen</option>
                        {(field.options ?? []).map((option) => (
                          <option key={option} value={option}>
                            {option}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <input
                        aria-label={field.label}
                        type={field.control === 'number' ? 'number' : 'text'}
                        value={valueOf(field)}
                        onChange={(e) => change(field, e.target.value)}
                      />
                    )}
                    {field.note ? <small>{field.note}</small> : null}
                  </span>
                  <span className="recap-access">Admin can edit</span>
                </label>
              ))}
            </section>
          ))}

          {campaignId ? (
            <>
              {/* The campaign page itself, editable on the page, then everything that makes it, open (2026-12-01, the
                  owner: "I want the editable campaign page and founder visuals and interview and everything in it"). */}
              {/* The editor brings its own "Campaign page" heading and its line on how to use it. */}
              <section className="launch-section" aria-label="Campaign page">
                <PageCopySection detail={detail} panel={panel} onSaved={onSaved} />
              </section>

              <section className="launch-section" aria-labelledby="launch-content-title">
                <header>
                  <h2 id="launch-content-title">Visuals, interview and everything on the page</h2>
                  <p>Campaign setup as it stands, every part editable here.</p>
                </header>
                <StageEmbedded.Provider value={true}>
                  <CampaignSetupStage detail={detail} panel={panel} stageId="setup" onSaved={onSaved} />
                </StageEmbedded.Provider>
              </section>

              <section className="launch-section" aria-labelledby="launch-numbers-title">
                <header>
                  <h2 id="launch-numbers-title">Numbers</h2>
                  <p>The Founder dashboard’s chart, as the Founder sees it.</p>
                </header>
                <LaunchNumbers simDay={simDay} />
              </section>

              <section className="launch-section" aria-labelledby="launch-affiliates-title">
                <header>
                  <h2 id="launch-affiliates-title">All affiliates</h2>
                  <p>Everyone set for this Founder, what each side said, and their posts.</p>
                </header>
                <CampaignMatchesSection
                  campaignId={campaignId}
                  founderName={founderName}
                  onChanged={onSaved}
                  onLoaded={(view) => setSimDay(view.matches[0]?.simDay ?? null)}
                />
              </section>

              <section className="launch-section" aria-labelledby="launch-earlier-title">
                <header>
                  <h2 id="launch-earlier-title">Everything so far</h2>
                  <p>Each earlier stage as it stands, editable here as on its own stage. Open one to work in it.</p>
                </header>
                <StageEmbedded.Provider value={true}>
                  {EARLIER.map(({ id, label, Screen }) => (
                    <EarlierStage key={id} label={label}>
                      {() => (
                        <Screen
                          detail={detail}
                          panel={panel}
                          stageId={id}
                          onSaved={onSaved}
                          {...(onOpenStage ? { onOpenStage } : {})}
                        />
                      )}
                    </EarlierStage>
                  ))}
                </StageEmbedded.Provider>
              </section>
            </>
          ) : null}

          <div className="actionbar">
            <div>
              <small>{barText}</small>
            </div>
            <div className="action-buttons">
              <button
                type="button"
                disabled={busy || dirty.length === 0 || !campaignId}
                aria-disabled={busy || dirty.length === 0 || !campaignId}
                onClick={campaignId ? () => setSheet('save') : undefined}
              >
                Save all changes
              </button>
              <button
                className="primary"
                type="button"
                disabled={busy || !campaignId}
                aria-disabled={busy || !campaignId}
                onClick={
                  campaignId
                    ? () =>
                        void run(async () => {
                          const result = await launchCampaign(campaignId);
                          setNote(
                            result.launch?.status === 'already_live'
                              ? 'This campaign was already live; nothing changed.'
                              : 'The campaign is live.',
                          );
                        }, 'The campaign is live.')
                    : undefined
                }
              >
                Launch earlier
              </button>
            </div>
          </div>
        </div>
      </StageFrame>

      {sheet === 'save' && campaignId ? (
        <DecisionDialog
          kicker="Admin decision"
          heading="Save all changes"
          lead={`Record why ${dirty.length} field${dirty.length === 1 ? '' : 's'} on this launch recap ${dirty.length === 1 ? 'is' : 'are'} changing. There is no bulk write: each field is saved as its own recorded edit against its own prior value, and this reason is stored with every one of them.`}
          submitLabel="Save all changes"
          busy={busy}
          refusal={refusalLine(error)}
          onClose={() => setSheet(null)}
          onDecide={(reason) => void saveAll(reason)}
        />
      ) : null}

    </>
  );
}
