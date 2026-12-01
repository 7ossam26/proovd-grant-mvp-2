/**
 * Writing the campaign page in place (2026-11-16).
 *
 * Proovd writes the page's copy while it approves the Founder for payment —
 * on Application review — and keeps editing it on Campaign setup. Both stages
 * use what is here: the page itself, and rows Admin edits where they stand,
 * with no dialog and no reason box. Before launch the server records such an
 * edit in History as a direct one; once the campaign is live a change needs a
 * reason again, so Campaign setup keeps its dialogs for a live campaign.
 *
 * The Founder never waits on this: by the time they have paid and reach their
 * page, it is written (`backend/src/campaign/page-content.ts`, `pageApproved`).
 */

import { useEffect, useRef, useState } from 'react';
import type { CampaignPageContent } from '@proovd/shared';
import { call } from '../../api.js';
import { useCampaignPageBridge } from '../../../../surfaces/campaign-page/pageContent.js';
import {
  RecordGroup,
  asRequestError,
  refusalLine,
  type InlineEditor,
  type RecordRowProps,
  type StageProps,
} from './recordGroup.js';
import { buildContentGroups, readSupplement, type SetupRow } from './setupFields.js';
import { centsFromDollars, savePageDesign, uploadFile } from './contentEdits.js';
import { PageExtras, ProductShotsEditor, workflowShotProblem } from './pageExtras.js';

const enc = encodeURIComponent;

export const NO_CAMPAIGN = 'This record has no campaign yet, so there is nothing to write against.';

/** `PATCH …/setup/:fieldKey`. An empty reason is a direct edit before launch. */
export const saveSetupField = (
  campaignId: string,
  fieldKey: string,
  value: string,
  internalReason: string,
): Promise<unknown> =>
  call(`/api/admin/campaigns/${enc(campaignId)}/setup/${enc(fieldKey)}`, {
    method: 'PATCH',
    body: JSON.stringify({ value, internalReason }),
  });

/** What the register takes for a row: whole cents for a price, digits for a count. */
export function wireValue(row: SetupRow, value: string): { wire: string } | { problem: string } {
  if (row.editKind === 'dollars') {
    const cents = row.clearable && value.trim() === '' ? '' : centsFromDollars(value);
    return cents === null ? { problem: 'Enter the amount in dollars, like 49 or 49.50.' } : { wire: cents };
  }
  if (row.editKind === 'count') {
    const digits = value.replace(/[\s,]/g, '');
    return /^\d+$/.test(digits) ? { wire: digits } : { problem: 'Enter a whole number of pre-orders, like 1000.' };
  }
  return { wire: value };
}

/** A row whose value can be typed where it stands. Colours and the avatar are pickers. */
export function inlineable(row: SetupRow): boolean {
  // A choice (how a plan is billed) is picked from its three, in a dialog, never typed in place.
  return row.actions.includes('edit') && row.editKind !== 'colors' && row.editKind !== 'avatar' && row.editKind !== 'billing';
}

export type InlineSave = (row: SetupRow, value: string) => Promise<string | null>;

/**
 * Saves one row straight to the register, with no reason. Resolves to null
 * once saved, or to what went wrong — said in the row, with the typing kept.
 */
export function inlineSaver(
  campaignId: string | null,
  onSaved: () => void,
  onDone?: (message: string) => void,
): InlineSave {
  return async (row, value) => {
    if (!campaignId) return NO_CAMPAIGN;
    const wire = wireValue(row, value);
    if ('problem' in wire) return wire.problem;
    try {
      await saveSetupField(campaignId, row.key, wire.wire, '');
      onDone?.(`${row.label} saved.`);
      onSaved();
      return null;
    } catch (e: unknown) {
      return refusalLine(asRequestError(e)) ?? 'That could not be saved. Nothing has changed.';
    }
  };
}

export function inlineEditorFor(row: SetupRow, save: InlineSave): InlineEditor {
  return {
    initial: row.editValue ?? row.value ?? '',
    multiline: row.multiline,
    kind: row.editKind === 'instant' ? 'instant' : 'text',
    onSave: (value) => save(row, value),
  };
}

/** A setup row as the record kit draws it, with nothing to click but the value. */
export function plainRowProps(row: SetupRow): RecordRowProps {
  return {
    label: row.label,
    value: row.value,
    ...(row.absence ? { absence: row.absence } : {}),
    ...(row.note ? { note: row.note } : {}),
    source: row.source,
    status: row.status,
    tone: row.tone,
  };
}

/* ── The campaign page itself ─────────────────────────────────────────────── */

/**
 * The page as Backers would see it, fed the content through the same bridge
 * the Founder's own page uses. `Main.dc.html` directly — not the editor — so
 * Admin sees the page and none of the Founder's editing tools. It follows
 * every save, so the copy can be written against the page it makes.
 */
export function CampaignPagePreview({
  campaignId,
  content,
  caption = 'What the Founder supplied, as the page shows it',
}: {
  campaignId: string;
  content: CampaignPageContent;
  caption?: string;
}) {
  const frame = useRef<HTMLIFrameElement>(null);
  const send = useCampaignPageBridge(frame, content);
  return (
    <section className="record-group content-preview" aria-label="Campaign page preview">
      <header>
        <h2>Campaign page</h2>
        <span>{caption}</span>
      </header>
      <div className="content-preview__frame">
        <iframe
          ref={frame}
          title="Campaign page preview"
          src={`/campaign-reference/Main.dc.html?campaign=${enc(campaignId)}`}
          onLoad={send}
        />
      </div>
    </section>
  );
}

/* ── The page editor (2026-11-16) ─────────────────────────────────────────── */

// `PUT …/setup/page-design` lives with the other setup calls (`contentEdits.tsx`).
export { savePageDesign };

/** The editor's design messages, and the part of the design each one saves. */
const DESIGN_MESSAGES = new Map<unknown, 'design' | 'brand' | 'checks' | 'ideas'>([
  ['proovd:campaign:design', 'design'],
  ['proovd:campaign:brand', 'brand'],
  ['proovd:campaign:checks', 'checks'],
  ['proovd:campaign:ideas', 'ideas'],
]);

/**
 * The Founder's own page editor (`editor.html`), editing the campaign itself
 * (`host=admin`). Admin clicks the page and types, recolours, and sets the
 * brand and Vibe, exactly as a Founder does; here every change saves to the
 * campaign rather than to the browser:
 *
 *  · copy that is a field of the campaign — headline, description, story, the
 *    copy on each product shot, plans, FAQs, the Founder's name — saves to that
 *    field (`PATCH …/setup/:fieldKey`, no reason before launch), and the panel
 *    reloads so every surface agrees;
 *  · everything else the editor changes — text in the page's own sections, text
 *    and background colours, the brand, the feature list's check marks, and the
 *    lines the idea box types out (which only Admin sets) — saves as the page's
 *    design;
 *  · the picture in "Keep the moment" (2026-11-20) — a click on it picks a
 *    file, which goes up as the campaign's own (`workflow_shot`) and takes the
 *    place of the Founder's first product shot there. Going back to the
 *    default is under the page, in "How it works picture" (`pageExtras.tsx`).
 *
 * The editor says "Saving…" and "Saved to the campaign" from the replies this
 * sends back. A refused change is said in the editor, and the reload puts the
 * page back to what is saved.
 */
export function AdminPageEditor({
  campaignId,
  content,
  onSaved,
}: {
  campaignId: string;
  content: CampaignPageContent | null;
  onSaved: () => void;
}) {
  const frame = useRef<HTMLIFrameElement>(null);
  const send = useCampaignPageBridge(frame, content);
  const latest = useRef({ campaignId, onSaved });
  latest.current = { campaignId, onSaved };

  useEffect(() => {
    const reply = (message: Record<string, unknown>) =>
      frame.current?.contentWindow?.postMessage({ type: 'proovd:campaign:saved', ...message }, window.location.origin);
    const failed = (e: unknown) =>
      refusalLine(asRequestError(e)) ?? 'That could not be saved. Nothing has changed.';
    const receive = (event: MessageEvent) => {
      if (event.origin !== window.location.origin || event.source !== frame.current?.contentWindow) return;
      const data = event.data as
        | { type?: unknown; key?: unknown; value?: unknown; items?: unknown; brand?: unknown; checks?: unknown; ideas?: unknown; file?: unknown }
        | null;
      const { campaignId: id, onSaved: saved } = latest.current;
      if (data?.type === 'proovd:campaign:ready') {
        // Straight into editing: Admin is here to write the page.
        frame.current?.contentWindow?.postMessage({ type: 'proovd:campaign:mode', mode: 'edit' }, window.location.origin);
      }
      if (data?.type === 'proovd:campaign:field' && typeof data.key === 'string') {
        const key = data.key;
        void saveSetupField(id, key, typeof data.value === 'string' ? data.value : '', '').then(
          () => {
            reply({ ok: true, what: 'field', key });
            saved();
          },
          (e: unknown) => {
            reply({ ok: false, what: 'field', key, message: failed(e) });
            saved();
          },
        );
      }
      if (data?.type === 'proovd:campaign:shot') {
        // The file picked on the page for the picture in "Keep the moment": checked here as the section under
        // the page checks it, then uploaded. The reload that follows gives the page its new picture.
        const file = data.file instanceof File ? data.file : null;
        const problem = file ? workflowShotProblem(file) : 'That file couldn’t be read as a picture.';
        if (!file || problem) reply({ ok: false, what: 'shot', message: problem });
        else {
          void uploadFile(id, file, 'workflow_shot', '').then(
            () => {
              reply({ ok: true, what: 'shot' });
              saved();
            },
            (e: unknown) => reply({ ok: false, what: 'shot', message: failed(e) }),
          );
        }
      }
      const what = DESIGN_MESSAGES.get(data?.type);
      if (data && what) {
        const body =
          what === 'design' ? { items: data.items }
          : what === 'brand' ? { brand: data.brand }
          : what === 'checks' ? { checks: data.checks ?? null }
          : { ideas: data.ideas ?? [] };
        void savePageDesign(id, body).then(
          () => reply({ ok: true, what }),
          (e: unknown) => reply({ ok: false, what, message: failed(e) }),
        );
      }
    };
    window.addEventListener('message', receive);
    return () => window.removeEventListener('message', receive);
  }, []);

  return (
    <section className="record-group content-preview content-editor" aria-label="Campaign page editor">
      <header>
        <h2>Campaign page</h2>
        <span>Click anything on the page to write or change it — it saves to the campaign as you go</span>
      </header>
      <div className="content-preview__frame content-editor__frame">
        <iframe
          ref={frame}
          title="Campaign page editor"
          src={`/campaign-reference/editor.html?campaign=${enc(campaignId)}&host=admin`}
          onLoad={send}
        />
      </div>
    </section>
  );
}

/* ── Application review: writing the page while approving for payment ──────── */

/** The rows that are not on the page itself, so the editor cannot reach them. */
const OFF_PAGE = new Set(['build.title', 'build.opens_at', 'campaignCloses']);

/**
 * The page, written while the application is reviewed: the Founder's editor,
 * editing the campaign (2026-11-16 — it replaced a table of form boxes). Under
 * it, what is still to write, and the few details that are not on the page.
 */
export function PageCopySection({ detail, panel, onSaved }: StageProps) {
  const supplement = readSupplement(panel);
  const campaignId = detail.campaigns.current?.campaignId ?? null;
  const copy = buildContentGroups({ detail, panel: supplement }).find((group) => group.title === 'Page copy');
  const content = supplement.setup?.page?.content ?? null;
  const [done, setDone] = useState<string | null>(null);
  if (!campaignId || !copy) return null;

  const save = inlineSaver(campaignId, onSaved, setDone);
  // A live campaign's copy changes with a reason, on Campaign setup.
  const live = supplement.setup?.page?.live === true;
  const missing = copy.rows.filter((row) => row.status === 'Missing').map((row) => row.label);
  const details: RecordRowProps[] = copy.rows
    .filter((row) => OFF_PAGE.has(row.key))
    .map((row) => ({
      ...plainRowProps(row),
      ...(!live && inlineable(row) ? { editor: inlineEditorFor(row, save) } : {}),
    }));

  return (
    <>
      {live ? (
        content ? (
          <CampaignPagePreview
            campaignId={campaignId}
            content={content}
            caption="The campaign is live. Change its copy from Campaign setup, where a live change carries its reason."
          />
        ) : null
      ) : (
        <AdminPageEditor campaignId={campaignId} content={content} onSaved={onSaved} />
      )}
      {!live ? (
        <p className="content-editor__status" role="status">
          {missing.length
            ? `Still to write on the page: ${missing.join(', ')}. `
            : 'Everything on the page is written. '}
          The Founder sees this page once you approve them for payment.
        </p>
      ) : null}
      {/* Shots the Founder has not uploaded can be added here (2026-11-17); Campaign setup has its own "Add visuals". */}
      <ProductShotsEditor campaignId={campaignId} content={content} live={live} onSaved={onSaved} />
      <PageExtras campaignId={campaignId} content={content} live={live} onSaved={onSaved} />
      <RecordGroup
        title="Page details"
        rows={details}
        {...(done ? { footer: <small role="status">{done}</small> } : {})}
      />
    </>
  );
}
