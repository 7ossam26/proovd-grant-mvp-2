import { uploadFileImage } from '../../../../lib/uploadCompression.js';
/**
 * Campaign setup's whole-row edits (2026-11-15): the calls and the dialogs
 * behind Add plan, Add FAQ, Remove, uploading a logo or product visuals, the
 * product and social links, the brand colours and the profile picture.
 *
 * A reason is optional (2026-11-16): Admin edits directly before launch, and
 * the server records each change in History — as a direct edit when no reason
 * is given — and refuses all of them once the campaign is live
 * (`backend/src/founders/panel/content-edits.ts`).
 */

import { useState } from 'react';
import { call } from '../../api.js';
import { photoDataUrl } from '../../photo.js';
import { fileChecksum, putToStorage, type PresignedUpload } from '../../../../surfaces/founder/api.js';
import { Overlay } from './recordGroup.js';

const enc = encodeURIComponent;
const setupPath = (campaignId: string) => `/api/admin/campaigns/${enc(campaignId)}/setup`;

/* ── Money, typed in dollars ───────────────────────────────────────────────── */

/**
 * `49` or `49.50` → `"4900"` / `"4950"`: the dollars Admin types, as the whole
 * cents the register stores. A shift of the decimal point in the string — no
 * arithmetic on the amount — so nothing here can round.
 */
export function centsFromDollars(input: string): string | null {
  const match = input.trim().replace(/^\$/, '').replace(/,/g, '').match(/^(\d+)(?:\.(\d{1,2}))?$/);
  if (!match) return null;
  const cents = `${match[1]}${(match[2] ?? '').padEnd(2, '0')}`.replace(/^0+(?=\d)/, '');
  return cents === '0' ? null : cents;
}

/* ── The calls ─────────────────────────────────────────────────────────────── */

export type RemoveTarget = 'faq' | 'reward' | 'upload';
export type LinkList = 'visual_link' | 'social';

const json = (method: string, body: unknown): RequestInit => ({ method, body: JSON.stringify(body) });

/**
 * `PUT …/setup/page-design`: the page's design — the editor's per-element
 * changes, its brand, the check marks, the idea box's lines, the reviews or
 * the interview transcript; any one alone (2026-11-16). An empty reason is a
 * direct edit before launch; the reviews alone may change once live, with a reason.
 * So may `checkout` (2026-11-20): what Admin sets for the checkout form's questions.
 */
export const savePageDesign = (
  campaignId: string,
  body: { items?: unknown; brand?: unknown; checks?: unknown; ideas?: unknown; reviews?: unknown; interview?: unknown; updates?: unknown; checkout?: unknown },
  internalReason = '',
): Promise<unknown> => call(`${setupPath(campaignId)}/page-design`, json('PUT', { ...body, internalReason }));

export const addFaq = (campaignId: string, faq: { question: string; answer: string }, internalReason: string) =>
  call(`${setupPath(campaignId)}/faqs`, json('POST', { ...faq, internalReason }));

export interface NewPlan {
  title: string;
  priceCents: string;
  afterLaunchPriceCents: string | null;
  contents: string;
  fulfillmentCommitment: string;
  delivery: string;
  /** `month`, `year` or `both`, as the Founder's own plans keep it (2026-12-01). */
  billingPeriod: string;
}

/**
 * How often a plan is billed, the three ways the Founder's rewards step offers (`founder-flow/billing.ts`), in the
 * words Admin picks them by (2026-12-01). Before, a plan Admin added had none, so the page showed no "/month".
 */
export const BILLING_CHOICES: ReadonlyArray<{ id: string; label: string }> = [
  { id: 'month', label: 'Every month' },
  { id: 'year', label: 'Every year' },
  { id: 'both', label: 'Monthly and yearly (yearly at 12 times the price)' },
];

/** A saved period in words: one of the three, or the Founder's own words ("every 3 months"). */
export function billingLabel(saved: string | null | undefined): string | null {
  if (!saved) return null;
  return BILLING_CHOICES.find((choice) => choice.id === saved)?.label ?? saved;
}

export const addPlan = (campaignId: string, plan: NewPlan, internalReason: string) =>
  call(`${setupPath(campaignId)}/rewards`, json('POST', { ...plan, internalReason }));

const REMOVE_PATH: Record<RemoveTarget, string> = { faq: 'faqs', reward: 'rewards', upload: 'uploads' };

export const removeRow = (campaignId: string, target: RemoveTarget, id: string, internalReason: string) =>
  call(`${setupPath(campaignId)}/${REMOVE_PATH[target]}/${enc(id)}`, json('DELETE', { internalReason }));

const LINK_PATH: Record<LinkList, string> = { visual_link: 'visual-links', social: 'socials' };

export const addLink = (campaignId: string, list: LinkList, url: string, internalReason: string) =>
  call(`${setupPath(campaignId)}/${LINK_PATH[list]}`, json('POST', { url, internalReason }));

export const removeLink = (campaignId: string, list: LinkList, id: string, internalReason: string) =>
  call(`${setupPath(campaignId)}/${LINK_PATH[list]}/${enc(id)}`, json('DELETE', { internalReason }));

/**
 * One file, the way a Founder's upload goes: a one-object grant, the bytes to
 * storage, then the server checks what arrived and puts it on the campaign.
 * `workflow_shot` (2026-11-20) is the picture in the page's "Keep the moment"
 * section: a new one takes the place of the one Admin put there before.
 */
export async function uploadFile(
  campaignId: string,
  file: File,
  purpose: 'visual' | 'logo' | 'interview_audio' | 'workflow_shot',
  internalReason: string,
): Promise<void> {
  file = await uploadFileImage(file);
  const grant = await call<PresignedUpload>(
    `${setupPath(campaignId)}/uploads`,
    json('POST', {
      purpose,
      contentType: file.type,
      byteSize: file.size,
      checksumSha256: await fileChecksum(file),
      filename: file.name,
    }),
  );
  await putToStorage(grant, file);
  await call(`${setupPath(campaignId)}/uploads/${enc(grant.assetId)}/verify`, json('POST', { internalReason }));
}

/* ── Shared dialog parts ───────────────────────────────────────────────────── */

function ReasonField({ value, onChange }: { value: string; onChange: (next: string) => void }) {
  return (
    <label>
      <span>Required reason</span>
      <textarea
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="This reason is saved to History"
      />
    </label>
  );
}

function Actions({ busy, submit, onClose, disabled }: { busy?: boolean; submit: string; onClose: () => void; disabled?: boolean }) {
  return (
    <div className="dialog-actions">
      <button type="button" onClick={onClose}>
        Cancel
      </button>
      <button className="primary" type="submit" disabled={busy || disabled}>
        {submit}
      </button>
    </div>
  );
}

interface DialogBase {
  /**
   * Ask for a reason (2026-11-16): only once the campaign is live. Before
   * launch Admin edits directly, and History records it as a direct edit.
   */
  askReason?: boolean;
  busy?: boolean;
  refusal?: string | null;
  onClose: () => void;
}

/* ── Brand colours ─────────────────────────────────────────────────────────── */

const SWATCH = /linear-gradient\([^)]*\)|#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3})\b/gi;
const HEX6 = /^#[0-9a-f]{6}$/i;
/** The Color step's own limit: four swatches. */
const COLOUR_SLOTS = 4;

/** Every swatch in a stored palette, whether one per line or several on one. */
export function paletteSwatches(raw: string): string[] {
  return (raw.match(SWATCH) ?? []).slice(0, COLOUR_SLOTS);
}

export function ColorsEditDialog({
  askReason,
  initialValue,
  busy,
  refusal,
  onSave,
  onClose,
}: DialogBase & { initialValue: string; onSave: (value: string, reason: string) => void }) {
  const [swatches, setSwatches] = useState<string[]>(() => {
    const found = paletteSwatches(initialValue);
    return found.length ? found : [''];
  });
  const [reason, setReason] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const set = (index: number, next: string) => setSwatches((all) => all.map((s, i) => (i === index ? next : s)));

  return (
    <Overlay onClose={onClose}>
      <form
        className="decision-form"
        onSubmit={(e) => {
          e.preventDefault();
          const kept = swatches.map((s) => s.trim()).filter(Boolean);
          const bad = kept.find((s) => !(s.match(SWATCH)?.[0] === s));
          if (bad) {
            setProblem(`“${bad}” is not a colour this can store. Use #RRGGBB, like #0E7C66.`);
            return;
          }
          setProblem(null);
          onSave(kept.join('\n'), reason);
        }}
      >
        <p className="dialog-kicker">Manual Admin edit</p>
        <h2>Brand colours</h2>
        <p className="dialog-lead">
          Up to four, in the order the page uses them: the first is the main colour. The edit is recorded in History.
        </p>
        <ul className="swatch-editor">
          {swatches.map((swatch, index) => (
            <li key={index}>
              <input
                type="color"
                aria-label={`Colour ${index + 1} picker`}
                value={HEX6.test(swatch.trim()) ? swatch.trim() : '#000000'}
                onChange={(e) => set(index, e.target.value.toUpperCase())}
              />
              <input
                className="manual-edit-input"
                aria-label={`Colour ${index + 1}`}
                value={swatch}
                placeholder="#0E7C66"
                onChange={(e) => set(index, e.target.value)}
              />
              <button type="button" onClick={() => setSwatches((all) => all.filter((_, i) => i !== index))}>
                Remove
              </button>
            </li>
          ))}
        </ul>
        {swatches.length < COLOUR_SLOTS ? (
          <button type="button" className="swatch-editor__add" onClick={() => setSwatches((all) => [...all, ''])}>
            Add colour
          </button>
        ) : null}
        {askReason ? <ReasonField value={reason} onChange={setReason} /> : null}
        {problem ?? refusal ? <p className="form-note">{problem ?? refusal}</p> : null}
        <Actions busy={busy} submit="Save edit" onClose={onClose} />
      </form>
    </Overlay>
  );
}

/* ── Profile picture ───────────────────────────────────────────────────────── */

/** `preset:01` to `preset:12`, the avatars Proovd ships. */
const PRESETS = Array.from({ length: 12 }, (_, i) => `preset:${String(i + 1).padStart(2, '0')}`);
const presetSrc = (preset: string) => `/assets/avatars/avatar-${preset.slice(7)}.webp`;

export function AvatarEditDialog({
  askReason,
  initialValue,
  busy,
  refusal,
  onSave,
  onClose,
}: DialogBase & { initialValue: string; onSave: (value: string, reason: string) => void }) {
  const [choice, setChoice] = useState(initialValue);
  const [reason, setReason] = useState('');
  const [problem, setProblem] = useState<string | null>(null);

  return (
    <Overlay onClose={onClose}>
      <form
        className="decision-form"
        onSubmit={(e) => {
          e.preventDefault();
          onSave(choice, reason);
        }}
      >
        <p className="dialog-kicker">Manual Admin edit</p>
        <h2>Profile picture</h2>
        <p className="dialog-lead">One of Proovd’s avatars, or a photo. The edit is recorded in History.</p>
        <div className="avatar-picker" role="group" aria-label="Proovd avatars">
          {PRESETS.map((preset) => (
            <button
              key={preset}
              type="button"
              aria-pressed={choice === preset}
              aria-label={`Avatar ${Number(preset.slice(7))}`}
              onClick={() => setChoice(preset)}
            >
              <img src={presetSrc(preset)} alt="" />
            </button>
          ))}
        </div>
        <div className="avatar-picker__own">
          {choice.startsWith('data:') ? <img src={choice} alt="The chosen photo" /> : null}
          <label>
            <span>Or upload a photo</span>
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                try {
                  setChoice(await photoDataUrl(file));
                  setProblem(null);
                } catch (error) {
                  setProblem(error instanceof Error ? error.message : 'That photo could not be read.');
                }
              }}
            />
          </label>
          <button type="button" aria-pressed={choice === ''} onClick={() => setChoice('')}>
            No picture
          </button>
        </div>
        {askReason ? <ReasonField value={reason} onChange={setReason} /> : null}
        {problem ?? refusal ? <p className="form-note">{problem ?? refusal}</p> : null}
        <Actions busy={busy} submit="Save edit" onClose={onClose} />
      </form>
    </Overlay>
  );
}

/* ── Product links and social links ────────────────────────────────────────── */

export function LinksDialog({
  askReason,
  list,
  items,
  busy,
  refusal,
  onAdd,
  onRemove,
  onClose,
}: DialogBase & {
  list: LinkList;
  items: ReadonlyArray<{ id: string; url: string }>;
  onAdd: (url: string, reason: string) => Promise<boolean>;
  onRemove: (id: string, reason: string) => void;
}) {
  const [url, setUrl] = useState('');
  const [reason, setReason] = useState('');
  const social = list === 'social';

  return (
    <Overlay onClose={onClose}>
      <form
        className="decision-form"
        onSubmit={async (e) => {
          e.preventDefault();
          if (url.trim() && (await onAdd(url.trim(), reason))) setUrl('');
        }}
      >
        <p className="dialog-kicker">Manual Admin edit</p>
        <h2>{social ? 'Social links' : 'Product links'}</h2>
        <p className="dialog-lead">
          {social
            ? 'Each link is checked when it is added. A link Admin adds carries no “I control this account” statement — that is the Founder’s to make. Every change is recorded in History.'
            : 'Links to the product, kept with its visuals. Every change is recorded in History.'}
        </p>
        {askReason ? <ReasonField value={reason} onChange={setReason} /> : null}
        {items.length ? (
          <ul className="links-editor">
            {items.map((item) => (
              <li key={item.id}>
                <span>{item.url}</span>
                <button type="button" disabled={busy} onClick={() => onRemove(item.id, reason)}>
                  Remove
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="form-note">None yet.</p>
        )}
        <label>
          <span>{social ? 'Add a social link' : 'Add a product link'}</span>
          <input
            className="manual-edit-input"
            type="url"
            value={url}
            placeholder="https://"
            onChange={(e) => setUrl(e.target.value)}
          />
        </label>
        {refusal ? <p className="form-note">{refusal}</p> : null}
        <div className="dialog-actions">
          <button type="button" onClick={onClose}>
            Done
          </button>
          <button className="primary" type="submit" disabled={busy || !url.trim()}>
            Add link
          </button>
        </div>
      </form>
    </Overlay>
  );
}

/* ── Uploads ───────────────────────────────────────────────────────────────── */

const IMAGE_TYPES = 'image/png,image/jpeg,image/webp,image/gif';
const VISUAL_TYPES = `${IMAGE_TYPES},video/mp4,video/quicktime`;

export function UploadDialog({
  askReason,
  purpose,
  replacing,
  busy,
  progress,
  refusal,
  onUpload,
  onClose,
}: DialogBase & {
  purpose: 'visual' | 'logo';
  replacing?: boolean;
  progress?: string | null;
  onUpload: (files: File[], reason: string) => void;
}) {
  const [files, setFiles] = useState<File[]>([]);
  const [reason, setReason] = useState('');
  const logo = purpose === 'logo';

  return (
    <Overlay onClose={onClose}>
      <form
        className="decision-form"
        onSubmit={(e) => {
          e.preventDefault();
          if (files.length) onUpload(files, reason);
        }}
      >
        <p className="dialog-kicker">Manual Admin edit</p>
        <h2>{logo ? (replacing ? 'Replace the logo' : 'Upload a logo') : 'Add product visuals'}</h2>
        <p className="dialog-lead">
          {logo
            ? 'The page shows the newest logo. PNG, JPEG, WebP or GIF, up to 25 MB.'
            : 'Each visual becomes one card on the page, after the ones already there. Images or MP4/MOV video, up to 25 MB each.'}
        </p>
        <label>
          <span>{logo ? 'Logo file' : 'Files'}</span>
          <input
            type="file"
            accept={logo ? IMAGE_TYPES : VISUAL_TYPES}
            multiple={!logo}
            onChange={(e) => setFiles(Array.from(e.target.files ?? []))}
          />
        </label>
        {askReason ? <ReasonField value={reason} onChange={setReason} /> : null}
        {progress ?? refusal ? <p className="form-note">{progress ?? refusal}</p> : null}
        <Actions busy={busy} submit={logo ? 'Upload logo' : `Upload ${files.length || ''} file${files.length === 1 ? '' : 's'}`.replace('  ', ' ')} onClose={onClose} disabled={!files.length} />
      </form>
    </Overlay>
  );
}

/* ── New rows ──────────────────────────────────────────────────────────────── */

export function AddFaqDialog({
  askReason,
  busy,
  refusal,
  onSave,
  onClose,
}: DialogBase & { onSave: (faq: { question: string; answer: string }, reason: string) => void }) {
  const [question, setQuestion] = useState('');
  const [answer, setAnswer] = useState('');
  const [reason, setReason] = useState('');
  return (
    <Overlay onClose={onClose}>
      <form
        className="decision-form"
        onSubmit={(e) => {
          e.preventDefault();
          onSave({ question, answer }, reason);
        }}
      >
        <p className="dialog-kicker">Manual Admin edit</p>
        <h2>Add an FAQ</h2>
        <p className="dialog-lead">It goes after the Founder’s FAQs. The change is recorded in History.</p>
        <label>
          <span>Question</span>
          <input className="manual-edit-input" value={question} onChange={(e) => setQuestion(e.target.value)} />
        </label>
        <label>
          <span>Answer</span>
          <textarea value={answer} onChange={(e) => setAnswer(e.target.value)} />
        </label>
        {askReason ? <ReasonField value={reason} onChange={setReason} /> : null}
        {refusal ? <p className="form-note">{refusal}</p> : null}
        <Actions busy={busy} submit="Add FAQ" onClose={onClose} />
      </form>
    </Overlay>
  );
}

export function AddPlanDialog({
  askReason,
  busy,
  refusal,
  onSave,
  onClose,
}: DialogBase & { onSave: (plan: NewPlan, reason: string) => void }) {
  const [title, setTitle] = useState('');
  const [price, setPrice] = useState('');
  const [after, setAfter] = useState('');
  const [contents, setContents] = useState('');
  const [who, setWho] = useState('');
  const [delivery, setDelivery] = useState('');
  const [billing, setBilling] = useState('month');
  const [reason, setReason] = useState('');
  const [problem, setProblem] = useState<string | null>(null);

  return (
    <Overlay onClose={onClose}>
      <form
        className="decision-form"
        onSubmit={(e) => {
          e.preventDefault();
          const priceCents = centsFromDollars(price);
          if (!priceCents) {
            setProblem('Enter the pre-order price in dollars, like 49 or 49.50.');
            return;
          }
          const afterCents = after.trim() ? centsFromDollars(after) : null;
          if (after.trim() && !afterCents) {
            setProblem('Enter the after-launch price in dollars, or leave it empty.');
            return;
          }
          setProblem(null);
          onSave(
            {
              title: title.trim(),
              priceCents,
              afterLaunchPriceCents: afterCents,
              contents: contents.trim(),
              fulfillmentCommitment: who.trim(),
              delivery: delivery.trim(),
              billingPeriod: billing,
            },
            reason,
          );
        }}
      >
        <p className="dialog-kicker">Manual Admin edit</p>
        <h2>Add a plan</h2>
        <p className="dialog-lead">It goes after the Founder’s plans. The change is recorded in History.</p>
        <label>
          <span>Name</span>
          <input className="manual-edit-input" value={title} onChange={(e) => setTitle(e.target.value)} />
        </label>
        <div className="plan-editor__prices">
          <label>
            <span>Pre-order price ($)</span>
            <input className="manual-edit-input" inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} placeholder="49" />
          </label>
          <label>
            <span>After-launch price ($, optional)</span>
            <input className="manual-edit-input" inputMode="decimal" value={after} onChange={(e) => setAfter(e.target.value)} placeholder="69" />
          </label>
        </div>
        <label>
          <span>Billed</span>
          <select className="manual-edit-input" value={billing} onChange={(e) => setBilling(e.target.value)}>
            {BILLING_CHOICES.map((choice) => (
              <option key={choice.id} value={choice.id}>{choice.label}</option>
            ))}
          </select>
        </label>
        <label>
          <span>What’s included (one perk per line)</span>
          <textarea value={contents} onChange={(e) => setContents(e.target.value)} />
        </label>
        <label>
          <span>Who it’s for (optional)</span>
          <input className="manual-edit-input" value={who} onChange={(e) => setWho(e.target.value)} />
        </label>
        <label>
          <span>Delivered by (optional)</span>
          <input className="manual-edit-input" value={delivery} onChange={(e) => setDelivery(e.target.value)} placeholder="March 2027" />
        </label>
        {askReason ? <ReasonField value={reason} onChange={setReason} /> : null}
        {problem ?? refusal ? <p className="form-note">{problem ?? refusal}</p> : null}
        <Actions busy={busy} submit="Add plan" onClose={onClose} />
      </form>
    </Overlay>
  );
}

/* ── Taking a row off ──────────────────────────────────────────────────────── */

/**
 * Removing a plan, an FAQ or an upload (2026-11-16): one confirmation, no
 * reason box before launch — the change goes to History as a direct edit.
 */
export function RemoveDialog({
  askReason,
  what,
  upload,
  busy,
  refusal,
  onRemove,
  onClose,
}: DialogBase & { what: string; upload: boolean; onRemove: (reason: string) => void }) {
  const [reason, setReason] = useState('');
  return (
    <Overlay onClose={onClose}>
      <form
        className="decision-form"
        onSubmit={(e) => {
          e.preventDefault();
          onRemove(reason);
        }}
      >
        <p className="dialog-kicker">Remove</p>
        <h2>Remove {what}?</h2>
        <p className="dialog-lead">
          {upload
            ? `This takes ${what} off the page. The file itself is kept in the record.`
            : `This deletes ${what} from the campaign.`}{' '}
          The change is recorded in History.
        </p>
        {askReason ? <ReasonField value={reason} onChange={setReason} /> : null}
        {refusal ? <p className="form-note">{refusal}</p> : null}
        <Actions busy={busy} submit="Remove" onClose={onClose} />
      </form>
    </Overlay>
  );
}
