/**
 * Stage 5 — Campaign setup, as the review before approval. Spec §15, §25.6, §26.2.
 *
 * Everything the Founder supplied for their campaign page, in the order they
 * supplied it, with the page itself beside it — so Admin reviews what Backers
 * would actually see, fills in what is missing, and then approves the Founder
 * on to their campaign page (`POST …/review/approve`).
 *
 * ── Four parts ───────────────────────────────────────────────────────────────
 *  1. The campaign page, rendered from the same content the Founder's own page
 *     uses (`setup.page.content`, `campaign/page-content.ts`), so the preview
 *     cannot disagree with the Founder's page or with the readiness list.
 *  2. Before approving: what the page still needs, read off that content.
 *     Advisory — Approve stays Admin's judgement.
 *  3. The Founder's uploads as they are: one tile per product visual (one card
 *     each on the page), the logo, the colours, the profile picture.
 *  4. The content groups (`buildContentGroups` in `setupFields.ts`): page copy,
 *     visuals and brand, story and voice, socials and community, the order
 *     threshold, plans, FAQs, publishing checks.
 *
 * ── Edits and requests ───────────────────────────────────────────────────────
 * Edit writes the saved value directly through `PATCH …/setup/:fieldKey`, with
 * the key `SETUP_FIELDS` registers, and is recorded in History with its
 * reason. Request change sends that same field back to the Founder; the request
 * is saved separately from email delivery, keeps a stable request key across
 * retries, and an unsent email cannot look successful.
 *
 * Prose rows edit in a bare `textarea` (`ProseEditDialog`: no
 * `manual-edit-input` class, which is what widens the sheet), single values in
 * the kit's `ManualEditDialog`, and instants in a date-and-time picker.
 */

import { useContext, useEffect, useRef, useState } from 'react';
import type { CampaignPageContent } from '@proovd/shared';
import { AdminRequestError, call } from '../../api.js';
import {
  ManualEditDialog,
  RecordGroup,
  RequestChangeDialog,
  StageEmbedded,
  StageFrame,
  StateStrip,
  action,
  asRequestError,
  firstName,
  inert,
  refusalLine,
  type RecordRowProps,
  type RowAction,
  type StageProps,
} from './recordGroup.js';
import type { RequestPicture } from './requestPictures.js';
import {
  buildContentGroups,
  campaignReadiness,
  readSupplement,
  type PanelPage,
  type SetupMore,
  type SetupRow,
} from './setupFields.js';
import {
  AddFaqDialog,
  AddPlanDialog,
  BILLING_CHOICES,
  AvatarEditDialog,
  ColorsEditDialog,
  LinksDialog,
  RemoveDialog,
  UploadDialog,
  addFaq,
  addLink,
  addPlan,
  removeLink,
  removeRow,
  uploadFile,
  type LinkList,
  type RemoveTarget,
} from './contentEdits.js';

import {
  CampaignPagePreview,
  inlineEditorFor,
  inlineSaver,
  inlineable,
  plainRowProps,
  saveSetupField,
  wireValue,
} from './pageCopy.js';
import { PageExtras } from './pageExtras.js';

export { centsFromDollars } from './contentEdits.js';

const enc = encodeURIComponent;

/* ── The prose half of the reference's two-shape manual edit ──────────────── */

/**
 * Identical to the kit's `ManualEditDialog` except that the writing surface is
 * a bare `textarea`. The missing `manual-edit-input` class is the point: it is
 * what stops `.dialog:has(.manual-edit-input)` firing, and the sheet widens
 * from the one-value step to the prose one.
 */
function ProseEditDialog({
  label,
  initialValue,
  busy,
  refusal,
  onSave,
  onClose,
}: {
  label: string;
  initialValue: string;
  busy?: boolean;
  refusal?: string | null;
  onSave: (value: string, reason: string) => void;
  onClose: () => void;
}) {
  const [value, setValue] = useState(initialValue);
  const [reason, setReason] = useState('');
  const ref = useRef<HTMLElement>(null);

  useEffect(() => {
    ref.current?.querySelector<HTMLElement>('textarea')?.focus();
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
        <form
          className="decision-form"
          onSubmit={(e) => {
            e.preventDefault();
            onSave(value, reason);
          }}
        >
          <p className="dialog-kicker">Manual Admin edit</p>
          <h2>{label}</h2>
          <p className="dialog-lead">
            Change the saved value directly. The edit is recorded in History and does not create a
            Founder change request.
          </p>
          <label>
            <span>Saved value</span>
            <textarea value={value} onChange={(e) => setValue(e.target.value)} />
          </label>
          <label>
            <span>Required reason</span>
            <textarea
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="This reason is shown to the Founder when applicable and saved to History"
            />
          </label>
          {refusal ? <p className="form-note">{refusal}</p> : null}
          <div className="dialog-actions">
            <button type="button" onClick={onClose}>
              Cancel
            </button>
            <button className="primary" type="submit" disabled={busy}>
              Save edit
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}

/* ── An instant, picked as a local date and time ─────────────────────────── */

/** `2026-12-01T09:30` in this browser's time zone, for a `datetime-local` input. */
function localInputValue(iso: string): string {
  const at = new Date(iso);
  if (Number.isNaN(at.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${at.getFullYear()}-${pad(at.getMonth() + 1)}-${pad(at.getDate())}T${pad(at.getHours())}:${pad(at.getMinutes())}`;
}

function InstantEditDialog({
  label,
  initialValue,
  busy,
  refusal,
  onSave,
  onClose,
}: {
  label: string;
  initialValue: string;
  busy?: boolean;
  refusal?: string | null;
  onSave: (iso: string, reason: string) => void;
  onClose: () => void;
}) {
  const [value, setValue] = useState(localInputValue(initialValue));
  const [reason, setReason] = useState('');

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="overlay">
      <section className="dialog" role="dialog" aria-modal="true">
        <button className="close-button" type="button" onClick={onClose}>
          Close
        </button>
        <form
          className="decision-form"
          onSubmit={(e) => {
            e.preventDefault();
            if (value) onSave(new Date(value).toISOString(), reason);
          }}
        >
          <p className="dialog-kicker">Manual Admin edit</p>
          <h2>{label}</h2>
          <p className="dialog-lead">
            Pick it in your own time zone; it is stored in UTC. The edit is recorded in History.
          </p>
          <label>
            <span>Date and time</span>
            <input
              className="manual-edit-input"
              type="datetime-local"
              value={value}
              onChange={(e) => setValue(e.target.value)}
            />
          </label>
          <label>
            <span>Required reason</span>
            <textarea
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="This reason is saved to History"
            />
          </label>
          {refusal ? <p className="form-note">{refusal}</p> : null}
          <div className="dialog-actions">
            <button type="button" onClick={onClose}>
              Cancel
            </button>
            <button className="primary" type="submit" disabled={busy || !value}>
              Save edit
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}

/**
 * The uploads as they are: one tile per product visual (= one card), logo,
 * colours, photo. Each visual can be taken off the page until launch.
 */
function ContentMedia({
  page,
  content,
  onRemove,
}: {
  page: PanelPage | null;
  content: CampaignPageContent;
  /** Absent once the campaign is live. */
  onRemove?: (assetId: string, what: string) => void;
}) {
  return (
    <section className="record-group content-media" aria-label="Uploads">
      <header>
        <h2>Uploads</h2>
        <span>{content.visuals.length} product visual{content.visuals.length === 1 ? '' : 's'}</span>
      </header>
      <div className="content-media__grid">
        <figure className="content-media__item content-media__item--wide">
          <figcaption>Product visuals · one card each on the page</figcaption>
          {content.visuals.length ? (
            <ul className="content-media__visuals">
              {content.visuals.map((visual, index) => (
                <li key={visual.id}>
                  {visual.kind === 'video' ? (
                    <video src={visual.src} controls preload="metadata" aria-label={visual.alt} />
                  ) : (
                    <img src={visual.src} alt={visual.alt} loading="lazy" />
                  )}
                  <span className="content-media__tile-actions">
                    <a href={visual.src} download>
                      Card {index + 1} · Download
                    </a>
                    {onRemove ? (
                      <button type="button" onClick={() => onRemove(visual.id, `card ${index + 1}`)}>
                        Remove
                      </button>
                    ) : null}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="content-media__absent">No product visual uploaded. The page leaves its product section out.</p>
          )}
          {page?.visualLinks?.length ? (
            <p className="content-media__links">Links: {page.visualLinks.map((link) => link.url).join(' · ')}</p>
          ) : null}
        </figure>
        <figure className="content-media__item">
          <figcaption>Logo</figcaption>
          {content.logo ? (
            <img className="content-media__logo" src={content.logo.src} alt={content.logo.alt} />
          ) : (
            <p className="content-media__absent">
              {page?.logoLink ? `Link only: ${page.logoLink}` : 'No logo uploaded. The page shows the name instead.'}
            </p>
          )}
        </figure>
        <figure className="content-media__item">
          <figcaption>Brand colours</figcaption>
          {content.colors.length ? (
            <ul className="content-media__swatches">
              {content.colors.map((hex) => (
                <li key={hex}>
                  <span style={{ background: hex }} aria-hidden="true" />
                  {hex}
                </li>
              ))}
            </ul>
          ) : (
            <p className="content-media__absent">None chosen. The page uses black, at the middle of the Vibe slider.</p>
          )}
        </figure>
        <figure className="content-media__item">
          <figcaption>Profile picture</figcaption>
          {content.founder.avatar ? (
            <img className="content-media__avatar" src={content.founder.avatar} alt={content.founder.name ?? 'The Founder'} />
          ) : (
            <p className="content-media__absent">None chosen.</p>
          )}
        </figure>
      </div>
    </section>
  );
}

/* ── The stage ────────────────────────────────────────────────────────────── */

type OpenDialog =
  | { kind: 'edit'; row: SetupRow }
  | { kind: 'request'; row: SetupRow; requestKey: string }
  | { kind: 'remove'; target: RemoveTarget; id: string; what: string }
  | { kind: 'upload'; purpose: 'visual' | 'logo'; replacing: boolean }
  | { kind: 'links'; list: LinkList }
  | { kind: 'addFaq' }
  | { kind: 'addPlan' }
  | null;

interface SetupChangeResponse {
  requestId: string;
  created: boolean;
  notification: { status: 'sent' | 'duplicate' | 'failed' | 'pending' | 'unavailable' };
}

/**
 * The panel's client lives in `founders/api.ts`, which is shared and does not
 * carry these three calls yet. They borrow the same `call` helper so a refusal
 * classifies identically, and move there when the module next changes.
 */
const requestSetupChange = (
  campaignId: string,
  fieldKey: string,
  reason: string,
  requestKey: string,
  /** Attached to the email to the Founder (2026-12-01). */
  pictures: readonly RequestPicture[],
): Promise<SetupChangeResponse> =>
  call(`/api/admin/campaigns/${enc(campaignId)}/setup-change-requests`, {
    method: 'POST',
    body: JSON.stringify({ fieldKey, reason, requestKey, ...(pictures.length ? { pictures } : {}) }),
  });

const approveSetup = (campaignId: string): Promise<unknown> =>
  call(`/api/admin/campaigns/${enc(campaignId)}/review/approve`, {
    method: 'POST',
    body: JSON.stringify({}),
  });

const resendApprovalEmail = (campaignId: string): Promise<unknown> =>
  call(`/api/admin/campaigns/${enc(campaignId)}/review/approval-email/resend`, {
    method: 'POST',
    body: JSON.stringify({}),
  });

export function CampaignSetupStage({ detail, panel, onSaved }: StageProps) {
  const embedded = useContext(StageEmbedded);
  const supplement = readSupplement(panel);
  const campaignId = detail.campaigns.current?.campaignId ?? null;
  const context = { detail, panel: supplement };
  const groups = buildContentGroups(context);
  const readiness = campaignReadiness(context);
  const missing = readiness.filter((item) => !item.ready);
  const page = supplement.setup?.page ?? null;
  const content = page?.content ?? null;
  const founderName = detail.header.preferredName || detail.header.legalName;

  const [open, setOpen] = useState<OpenDialog>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<AdminRequestError | null>(null);
  const [localRefusal, setLocalRefusal] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [deliveryNote, setDeliveryNote] = useState<string | null>(null);
  const [requestSaved, setRequestSaved] = useState(false);
  /** Which file an upload is on, while it runs. */
  const [progress, setProgress] = useState<string | null>(null);

  function openDialog(dialog: OpenDialog) {
    if (busy) return;
    setError(null);
    setLocalRefusal(null);
    setDeliveryNote(null);
    setRequestSaved(false);
    setProgress(null);
    setOpen(dialog);
  }

  async function sendChangeRequest(reason: string, pictures: RequestPicture[]) {
    if (busy || open?.kind !== 'request' || !campaignId) return;
    setBusy(true);
    setError(null);
    setDeliveryNote(null);
    try {
      const result = await requestSetupChange(
        campaignId, open.row.requestFieldKey ?? open.row.key, reason, open.requestKey, pictures,
      );
      setRequestSaved(true);
      onSaved();
      if (result.notification.status === 'sent' || result.notification.status === 'duplicate') {
        const sent = pictures.length === 0 ? '' : pictures.length === 1 ? ', with one picture' : `, with ${pictures.length} pictures`;
        setDone(`Change requested against ${open.row.label}. The Founder email was sent${sent}.`);
        setOpen(null);
      } else {
        setDeliveryNote(result.notification.status === 'pending'
          ? 'The request is saved. Email delivery is still being processed. Try again to check its status; this will not create another request.'
          : 'The request is saved and visible to the Founder, but the email was not sent. Try again to retry email delivery.');
      }
    } catch (e: unknown) {
      setError(asRequestError(e));
    } finally {
      setBusy(false);
    }
  }

  async function run(work: () => Promise<unknown>, closed: string) {
    setBusy(true);
    setError(null);
    setLocalRefusal(null);
    try {
      await work();
      setDone(closed);
      setOpen(null);
      onSaved();
    } catch (e: unknown) {
      setError(asRequestError(e));
    } finally {
      setBusy(false);
    }
  }

  /** Through a dialog: the pickers, and every field once the campaign is live. */
  function saveRow(row: SetupRow, value: string, reason: string) {
    if (!campaignId) return;
    const wire = wireValue(row, value);
    if ('problem' in wire) {
      setLocalRefusal(wire.problem);
      return;
    }
    void run(() => saveSetupField(campaignId, row.key, wire.wire, reason), `${row.label} saved.`);
  }

  /*
   * Before launch Admin edits the page where it stands (2026-11-16): click a
   * value, type, Enter or click away. No dialog and no reason — History records
   * it as a direct edit. Once live a change needs a reason, so the dialogs stay.
   */
  const live = page?.live === true;
  /*
   * The Founder can change their setup only while they are building it, or after a review sent it back
   * (`setup-change-requests.ts`, EDITABLE). Anywhere else (in review, approved, Ready to launch, live) the server
   * refuses a request, so none is offered (2026-12-01, checking every control in the Founder journey).
   */
  const founderCanChange = ['affiliate_response_and_build', 'changes_required'].includes(detail.campaigns.current?.rawStatus ?? '');
  const saveInline = inlineSaver(campaignId, onSaved, setDone);

  /* ── Whole-row changes ─────────────────────────────────────────────────── */

  function confirmRemove(reason: string) {
    if (!campaignId || open?.kind !== 'remove') return;
    const { target, id, what } = open;
    void run(() => removeRow(campaignId, target, id, reason), `Removed ${what}.`);
  }

  async function uploadAll(purpose: 'visual' | 'logo', files: File[], reason: string) {
    if (!campaignId || busy) return;
    setBusy(true);
    setError(null);
    setLocalRefusal(null);
    let done = 0;
    try {
      for (const file of files) {
        setProgress(files.length > 1 ? `Uploading ${done + 1} of ${files.length}: ${file.name}…` : `Uploading ${file.name}…`);
        await uploadFile(campaignId, file, purpose, reason);
        done += 1;
      }
      setProgress(null);
      setDone(purpose === 'logo' ? 'Logo uploaded. The page shows it now.' : `${done} product visual${done === 1 ? '' : 's'} added.`);
      setOpen(null);
    } catch (e: unknown) {
      setProgress(done ? `${done} of ${files.length} uploaded before this one failed.` : null);
      setError(asRequestError(e));
    } finally {
      setBusy(false);
      if (done) onSaved();
    }
  }

  /** Links change one at a time, and the dialog stays open for the next. */
  async function changeLinks(work: () => Promise<unknown>, note: string): Promise<boolean> {
    if (busy) return false;
    setBusy(true);
    setError(null);
    try {
      await work();
      setDone(note);
      onSaved();
      return true;
    } catch (e: unknown) {
      setError(asRequestError(e));
      return false;
    } finally {
      setBusy(false);
    }
  }

  /**
   * The reference downloads the FAQ it is already showing: the same two
   * strings already on the screen, in a file. Nothing is fetched.
   */
  function download(row: SetupRow) {
    const id = row.key.split('.')[1];
    const faqs = supplement.setup?.faqs ?? [];
    const index = Math.max(0, faqs.findIndex((faq) => faq.id === id));
    const entry = faqs[index];
    const body = `${entry?.question ?? ''}\n\n${entry?.answer ?? ''}`;
    const url = URL.createObjectURL(new Blob([body], { type: 'text/plain' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `faq-${index + 1}.txt`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 800);
  }

  const NO_CAMPAIGN =
    'This record has no campaign yet, so there is nothing to write against.';

  function actionsFor(row: SetupRow, inline: boolean): RowAction[] {
    const out: RowAction[] = [];
    // An inline row brings its own Edit, which opens the value in place.
    if (row.actions.includes('edit') && !inline) {
      out.push(
        campaignId
          ? action('Edit', () => openDialog({ kind: 'edit', row }))
          : inert('Edit', NO_CAMPAIGN),
      );
    }
    if (row.actions.includes('requestChange') && founderCanChange) {
      out.push(
        campaignId
          ? action('Request change', () => openDialog({ kind: 'request', row, requestKey: crypto.randomUUID() }))
          : inert('Request change', NO_CAMPAIGN),
      );
    }
    if (row.actions.includes('download')) {
      out.push(action('Download', () => download(row)));
    }
    for (const item of row.more ?? []) out.push(moreAction(item));
    return out;
  }

  function moreAction(item: SetupMore): RowAction {
    if (!campaignId) {
      return inert(item.kind === 'remove' ? 'Remove' : item.kind === 'upload' ? item.label : 'Edit', NO_CAMPAIGN);
    }
    switch (item.kind) {
      case 'remove':
        return action('Remove', () => openDialog({ kind: 'remove', target: item.target, id: item.id, what: item.what }));
      case 'upload':
        return action(item.label, () => openDialog({ kind: 'upload', purpose: item.purpose, replacing: item.label === 'Replace' }));
      case 'links':
        return action('Edit', () => openDialog({ kind: 'links', list: item.list }));
    }
  }

  const rowProps = (row: SetupRow): RecordRowProps => {
    const inline = !live && campaignId !== null && inlineable(row);
    return {
      ...plainRowProps(row),
      actions: actionsFor(row, inline),
      ...(inline ? { editor: inlineEditorFor(row, saveInline) } : {}),
    };
  };

  const readinessRows: RecordRowProps[] = readiness.map((item) => ({
    label: item.label,
    value: item.detail,
    source: item.from,
    status: item.ready ? 'Ready' : 'Missing',
    tone: item.ready ? 'done' : 'action',
  }));

  const draftVersion = supplement.setup?.draftVersion ?? detail.campaigns.current?.buildVersion;

  const barText =
    localRefusal ??
    refusalLine(error) ??
    done ??
    (campaignId
      ? missing.length
        ? `${missing.length} item${missing.length === 1 ? '' : 's'} still missing from the page: ${missing.map((m) => m.label).join(', ')}. Fill them in or request them, then approve.`
        : 'Everything the page needs is here. Approving moves the campaign on to Ready to launch.'
      : `${NO_CAMPAIGN} Every control on this screen is inactive until one exists.`);

  return (
    <>
      <StageFrame
        stage="Campaign setup"
        heading="Campaign content review"
        lead="Everything the Founder supplied for their campaign page, in the order they gave it, with the page it makes. Fill in or change anything before approving."
      >
        <StateStrip
          status={supplement.setup?.status ?? 'In progress'}
          lastChange={
            draftVersion === null || draftVersion === undefined
              ? 'No draft version recorded'
              : `Draft version ${draftVersion}`
          }
          next={
            missing.length
              ? `${missing.length} to fill in, then approve`
              : 'Review the page, then approve'
          }
        />

        <div className="record-groups">
          {/* In Ready to launch the page above this is the editable one (2026-12-01), so it is not shown twice. */}
          {!embedded && campaignId && content ? <CampaignPagePreview campaignId={campaignId} content={content} /> : null}
          {campaignId ? <PageExtras campaignId={campaignId} content={content ?? null} live={live} onSaved={onSaved} /> : null}

          <RecordGroup title="Before approving" rows={readinessRows} />

          {content ? (
            <ContentMedia
              page={page}
              content={content}
              {...(campaignId && page?.live !== true
                ? { onRemove: (id: string, what: string) => openDialog({ kind: 'remove', target: 'upload', id, what }) }
                : {})}
            />
          ) : null}

          {groups.map((group) => (
            <RecordGroup
              key={group.title}
              title={group.title}
              rows={group.rows.map(rowProps)}
              footer={
                group.add && campaignId ? (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => openDialog({ kind: group.add === 'reward' ? 'addPlan' : 'addFaq' })}
                  >
                    {group.add === 'reward' ? 'Add plan' : 'Add FAQ'}
                  </button>
                ) : undefined
              }
            />
          ))}

          <div className="actionbar">
            <div>
              <small>{barText}</small>
            </div>
            <div className="action-buttons">
              <button
                type="button"
                disabled={busy || !campaignId}
                aria-disabled={busy || !campaignId}
                onClick={
                  campaignId
                    ? () =>
                        void run(
                          () => resendApprovalEmail(campaignId),
                          'Approval email resent.',
                        )
                    : undefined
                }
              >
                Resend approval email
              </button>
              <button
                className="primary"
                type="button"
                disabled={busy || !campaignId}
                aria-disabled={busy || !campaignId}
                onClick={
                  campaignId
                    ? () => void run(() => approveSetup(campaignId), 'Campaign approved. Opening Ready to launch.')
                    : undefined
                }
              >
                Approve campaign
              </button>
            </div>
          </div>
        </div>
      </StageFrame>

      {open?.kind === 'edit' && campaignId && open.row.editKind === 'colors' ? (
        <ColorsEditDialog
          askReason={live}
          initialValue={open.row.editValue ?? ''}
          busy={busy}
          refusal={localRefusal ?? refusalLine(error)}
          onClose={() => setOpen(null)}
          onSave={(value, reason) => saveRow(open.row, value, reason)}
        />
      ) : open?.kind === 'edit' && campaignId && open.row.editKind === 'avatar' ? (
        <AvatarEditDialog
          askReason={live}
          initialValue={open.row.editValue ?? ''}
          busy={busy}
          refusal={localRefusal ?? refusalLine(error)}
          onClose={() => setOpen(null)}
          onSave={(value, reason) => saveRow(open.row, value, reason)}
        />
      ) : open?.kind === 'edit' && campaignId ? (
        open.row.editKind === 'instant' ? (
          <InstantEditDialog
            label={open.row.label}
            initialValue={open.row.editValue ?? ''}
            busy={busy}
            refusal={localRefusal ?? refusalLine(error)}
            onClose={() => setOpen(null)}
            onSave={(iso, reason) => saveRow(open.row, iso, reason)}
          />
        ) : open.row.multiline ? (
          <ProseEditDialog
            label={open.row.label}
            initialValue={open.row.editValue ?? open.row.value ?? ''}
            busy={busy}
            refusal={localRefusal ?? refusalLine(error)}
            onClose={() => setOpen(null)}
            onSave={(value, reason) => saveRow(open.row, value, reason)}
          />
        ) : (
          <ManualEditDialog
            label={open.row.label}
            initialValue={open.row.editValue ?? open.row.value ?? ''}
            // How a plan is billed is one of the Founder's three, or words the Founder wrote, kept as a choice.
            {...(open.row.editKind === 'billing'
              ? {
                  options: BILLING_CHOICES.some((choice) => choice.id === open.row.editValue)
                    ? BILLING_CHOICES
                    : [...BILLING_CHOICES, { id: open.row.editValue ?? '', label: open.row.editValue ?? '' }],
                }
              : {})}
            reasonRequired
            busy={busy}
            refusal={localRefusal ?? refusalLine(error)}
            onClose={() => setOpen(null)}
            onSave={(value, reason) => saveRow(open.row, value, reason)}
          />
        )
      ) : null}

      {open?.kind === 'remove' && campaignId ? (
        <RemoveDialog
          askReason={live}
          what={open.what}
          upload={open.target === 'upload'}
          busy={busy}
          refusal={refusalLine(error)}
          onClose={() => setOpen(null)}
          onRemove={(reason) => confirmRemove(reason)}
        />
      ) : null}

      {open?.kind === 'upload' && campaignId ? (
        <UploadDialog
          askReason={live}
          purpose={open.purpose}
          replacing={open.replacing}
          busy={busy}
          progress={progress}
          refusal={refusalLine(error)}
          onClose={() => setOpen(null)}
          onUpload={(files, reason) => void uploadAll(open.purpose, files, reason)}
        />
      ) : null}

      {open?.kind === 'links' && campaignId ? (
        <LinksDialog
          askReason={live}
          list={open.list}
          items={(open.list === 'social' ? page?.socials : page?.visualLinks) ?? []}
          busy={busy}
          refusal={refusalLine(error)}
          onClose={() => setOpen(null)}
          onAdd={(url, reason) =>
            changeLinks(() => addLink(campaignId, open.list, url, reason), `Added ${url}.`)
          }
          onRemove={(id, reason) =>
            void changeLinks(() => removeLink(campaignId, open.list, id, reason), 'Link removed.')
          }
        />
      ) : null}

      {open?.kind === 'addFaq' && campaignId ? (
        <AddFaqDialog
          askReason={live}
          busy={busy}
          refusal={refusalLine(error)}
          onClose={() => setOpen(null)}
          onSave={(faq, reason) => void run(() => addFaq(campaignId, faq, reason), 'FAQ added.')}
        />
      ) : null}

      {open?.kind === 'addPlan' && campaignId ? (
        <AddPlanDialog
          askReason={live}
          busy={busy}
          refusal={refusalLine(error)}
          onClose={() => setOpen(null)}
          onSave={(plan, reason) => void run(() => addPlan(campaignId, plan, reason), `Plan “${plan.title}” added.`)}
        />
      ) : null}

      {open?.kind === 'request' && campaignId ? (
        <RequestChangeDialog
          label={open.row.label}
          founderName={firstName(founderName)}
          linkedTo="this Campaign Setup field"
          locked={busy || requestSaved}
          busy={busy}
          refusal={deliveryNote ?? refusalLine(error)}
          onClose={() => setOpen(null)}
          onRequest={(reason, pictures) => void sendChangeRequest(reason, pictures)}
        />
      ) : null}
    </>
  );
}
