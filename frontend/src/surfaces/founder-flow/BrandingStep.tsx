import { DiscountPill } from './DiscountPill.js';
import { bonusReturn } from './bonusReturn.js';
/**
 * More about your brand… — Founder Flow v2, the reference's `[data-brandlogo]`.
 * This is the first half of the one branding answer. Its Next is a bare hop to
 * `[data-brand]` (our `/color` route); only that second screen ends the answer.
 */

import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import { useParams, useSearchParams } from 'react-router';
import { EVIDENCE_REJECTIONS, founderFlowPath } from '@proovd/shared';
import { NO_ACTION, StatePanel } from '../../components/index.js';
import { fileRowIn, stageRelayIn } from '../../components/anim.js';
import { SurfaceLoading } from '../../features/public/states.js';
import {
  fileChecksum,
  FounderRequestError,
  putToStorage,
  removeAsset,
  requestUpload,
  verifyUpload,
  saveWorkspace,
  type AssetState,
  type WorkspaceState,
} from '../founder/api.js';
import { FlowPage, HelpDrawer, flowDirection, useFlowNav } from './FlowPage.js';
import { useSetupWorkspace } from './useSetup.js';
import './visuals.css';
import './branding.css';

const RELAY = ['pill', 'head', 'panel', 'cta'] as const;
const URL_SHAPE = /^(https?:\/\/)?(www\.)?[\w-]+(\.[\w-]+)+(\/[^\s]*)?$/i;

/** Shared with the second half of the answer (`ColorStep`). */
export function swatchesIn(text: string): string[] {
  const found = text.match(/#[0-9a-fA-F]{3}(?:[0-9a-fA-F]{3})?\b/g) ?? [];
  return [...new Set(found.map((hex) => hex.toLowerCase()))];
}

function uploadRejectionLabel(code: string | null): string {
  return code && code in EVIDENCE_REJECTIONS
    ? EVIDENCE_REJECTIONS[code as keyof typeof EVIDENCE_REJECTIONS]
    : EVIDENCE_REJECTIONS.file_unreadable;
}

export function BrandingStep() {
  const { campaignId = '' } = useParams();
  const setup = useSetupWorkspace(campaignId);

  if (setup.failure) {
    return (
      <FlowPage pageId="branding" param={campaignId}>
        <div className="ff-brandlogo__state">
          <StatePanel
            state="We could not open your campaign"
            whatHappened={setup.failure}
            next="Reload the page. Nothing you have saved is affected — this is only about reading it back."
            owner="Proovd"
            nextUpdate="As soon as you reload"
            action={NO_ACTION}
            reference={campaignId}
            getHelp={{ href: '/support' }}
            ring
          />
        </div>
      </FlowPage>
    );
  }

  if (!setup.state) {
    return <SurfaceLoading subject="your brand" reference="Your campaign" />;
  }

  return (
    <FlowPage pageId="branding" param={campaignId}>
      <BrandLogoScreen
        campaignId={campaignId}
        state={setup.state}
        refresh={setup.refresh}
      />
    </FlowPage>
  );
}

function BrandLogoScreen({
  campaignId,
  state,
  refresh,
}: {
  campaignId: string;
  state: WorkspaceState;
  refresh: (promise: Promise<{ workspace: WorkspaceState }>) => Promise<void>;
}) {
  const { leave } = useFlowNav();
  const [params] = useSearchParams();
  const { fromReview, backQuery } = bonusReturn(params);
  const root = useRef<HTMLDivElement>(null);
  const [linkDraft, setLinkDraft] = useState('');
  const [linkBusy, setLinkBusy] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const direction = useRef<1 | -1 | null>(null);
  if (direction.current === null) direction.current = flowDirection();

  const [busy, setBusy] = useState(false);
  const [celebration, setCelebration] = useState(0);
  const [failure, setFailure] = useState<string | null>(null);
  const [said, setSaid] = useState('');
  const locked = state.listingPaid;
  const canUpload = state.uploadsAvailable && !locked && !busy;

  useLayoutEffect(
    () => stageRelayIn(root.current, direction.current ?? 1, RELAY),
    [],
  );

  const upload = useCallback(
    async (file: File) => {
      setBusy(true);
      setFailure(null);
      try {
        file = await prepareLogo(file);
        const presigned = await requestUpload(campaignId, {
          purpose: 'logo',
          contentType: file.type,
          byteSize: file.size,
          checksumSha256: await fileChecksum(file),
          filename: file.name,
        });
        try {
          await putToStorage(presigned, file);
        } catch (error) {
          // Do not leave the presigned row stuck as "Still uploading" when the
          // browser never managed to put the bytes into object storage.
          try {
            await refresh(removeAsset(campaignId, presigned.assetId));
          } catch {
            // Preserve the upload error; the row still has its Remove control
            // if cleanup itself was unavailable.
          }
          throw error;
        }
        const result = await verifyUpload(campaignId, presigned.assetId);
        await refresh(Promise.resolve(result));
        if (result.workspace.brand.logos.some((asset) => asset.id === presigned.assetId && asset.state === 'stored')) setCelebration((count) => count + 1);
        setSaid(`${file.name} added.`);
        window.setTimeout(() => fileRowIn(root.current), 30);
      } catch (error) {
        setFailure(
          error instanceof FounderRequestError
            ? (error.detail.whatHappened ?? error.detail.title)
            : 'That logo did not upload. Nothing else has changed.',
        );
      } finally {
        setBusy(false);
        if (fileInput.current) fileInput.current.value = '';
      }
    },
    [campaignId, refresh],
  );

  function openPicker() {
    if (locked) {
      setSaid('Your logo is locked because the listing fee is paid.');
      return;
    }
    if (!state.uploadsAvailable) {
      setFailure(
        'Adding files is not switched on for this deployment. Nothing already saved has changed.',
      );
      return;
    }
    fileInput.current?.click();
  }

  function next() {
    leave(
      fromReview
        ? `${founderFlowPath('color', campaignId)}${backQuery}`
        : founderFlowPath('color', campaignId),
      1,
    );
  }

  function back() {
    leave(
      fromReview
        ? `${founderFlowPath('visuals', campaignId)}${backQuery}`
        : founderFlowPath('visuals', campaignId),
      -1,
    );
  }

  async function saveLogoLink(url: string | null) {
    if (locked || linkBusy) return;
    setLinkBusy(true);
    setFailure(null);
    try {
      await refresh(saveWorkspace(campaignId, { brandLogoUrl: url }));
      setLinkDraft('');
      setSaid(url ? 'Logo link saved.' : 'Logo link removed.');
    } catch (error) {
      setFailure(error instanceof FounderRequestError ? error.detail.title : 'Your logo link could not be saved. Please try again.');
    } finally { setLinkBusy(false); }
  }

  return (
    <div className="ff-product ff-logo" ref={root}>
      <button type="button" className="ff-product__back" aria-label="Back to Your visuals" onClick={back}>Back</button>
      <div className="ff-product__top">
        <img className="ff-product__logo" src="/assets/proovd-logo.svg" alt="Proovd" />
        <HelpDrawer pageId="branding" param={campaignId} trigger={<button type="button" className="ff-product__help">Help</button>} />
      </div>
      <div className="ff-product__stage" data-page-stage="1">
        <div className="ff-product__col" data-kb-group>
          <DiscountPill fee={state.fee} item="branding" className="ff-product__pill" celebration={celebration} />
          <h1 className="ff-product__head" data-stage-anim="head">Lets see {state.businessName ? `${state.businessName}’s` : 'your'} logo...</h1>
          <div data-stage-anim="panel">
            <div className="ff-product__left ff-logo__upload-panel">
              <input ref={fileInput} id="ff-brandlogo-file" className="ff-product__fileinput" type="file" aria-label="Upload logo file" accept="image/png,image/jpeg,image/svg+xml" multiple disabled={!canUpload} onChange={(event) => { const files = Array.from(event.target.files ?? []); void (async () => { for (const file of files) await upload(file); })(); }} />
              <button type="button" className="ff-product__drop" aria-label="Upload logo" disabled={busy} aria-describedby={failure ? 'ff-brandlogo-failure' : undefined} onClick={openPicker}>
                <svg viewBox="0 0 74 90" width="74" height="90" fill="currentColor" aria-hidden="true"><path d="M37 0 0 37h21v32h32V37h21z"/><path d="M0 79h74v11H0z"/></svg>
                <span className="ff-product__droplabel">{busy ? 'Adding your file.' : locked ? 'Your logo is locked' : 'Tap to add a file'}</span>
                <span className="ff-product__droptypes">PNG, JPG, SVG</span>
              </button>
              <div className="ff-product__linkrow">
                <input className="ff-product__link" type="url" inputMode="url" autoCapitalize="none" autoCorrect="off" spellCheck={false} enterKeyHint="done" placeholder="paste your link" aria-label="Paste a link to your logo" value={linkDraft} disabled={locked || linkBusy} onChange={(event) => setLinkDraft(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); if (URL_SHAPE.test(linkDraft.trim())) void saveLogoLink(linkDraft.trim()); } }} />
                <button className="ff-product__add" type="button" data-ready={!locked && !linkBusy && URL_SHAPE.test(linkDraft.trim())} disabled={locked || linkBusy || !URL_SHAPE.test(linkDraft.trim())} onClick={() => void saveLogoLink(linkDraft.trim())}>{linkBusy ? 'Adding.' : 'Add'}</button>
              </div>
            </div>
            {state.brand.logos.length ? <ul className="ff-brandlogo__list ff-logo__files">{state.brand.logos.map((asset, index) => <LogoRow key={asset.id} asset={asset} index={index} locked={locked} onRemove={() => { void refresh(removeAsset(campaignId, asset.id)); setSaid('Logo removed.'); }} />)}</ul> : null}
            {state.brand.logoUrl && <div className="ff-logo__link-card"><a href={state.brand.logoUrl} target="_blank" rel="noreferrer">{state.brand.logoUrl}</a><button type="button" disabled={locked || linkBusy} aria-label="Remove logo link" onClick={() => void saveLogoLink(null)}><svg className="ff-remove-x" viewBox="0 0 16 16" aria-hidden="true"><path d="M4.5 4.5l7 7M11.5 4.5l-7 7" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg></button></div>}
          </div>
          {/* Phones pin this above Back and the guide while the list scrolls (visuals.css). */}
          <div className="ff-product__footer">
            <button type="button" className="ff-product__cta" data-stage-anim="cta" aria-label="Next - choose your brand colours" onClick={next}>Next</button>
            {failure && <p className="ff-product__failline" id="ff-brandlogo-failure" role="alert">{failure}</p>}
          </div>
          <p className="sr-only" role="status" aria-live="polite">{said}</p>
        </div>
      </div>
    </div>
  );
}

/** Rasterize SVG logos in the browser; storage continues to accept verified image bytes only. */
async function prepareLogo(file: File): Promise<File> {
  if (file.type !== 'image/svg+xml') return file;
  if (file.size > 25 * 1024 * 1024) throw new Error('Logo too large');
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const width = image.naturalWidth || 1024;
    const height = image.naturalHeight || 1024;
    const scale = Math.min(1, 4096 / Math.max(width, height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Image conversion unavailable');
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob((value) => value ? resolve(value) : reject(new Error('Image conversion failed')), 'image/png'));
    return new File([blob], file.name.replace(/\.svg$/i, '') + '.png', { type: 'image/png' });
  } finally { URL.revokeObjectURL(url); }
}

function LogoRow({
  asset,
  index,
  locked,
  onRemove,
}: {
  asset: AssetState;
  index: number;
  locked: boolean;
  onRemove: () => void;
}) {
  // The reference names the slot, not the local file. Removing a row therefore
  // closes the gap and the remaining labels are numbered again on render.
  const label = `Logo ${index + 1} added`;
  return (
    <li className="ff-brandlogo__file" data-brandlogo-file-row="1">
      <span title={label}>{label}</span>
      <span className="ff-brandlogo__fileactions">
        {asset.state === 'stored' ? null : (
          <span className="ff-brandlogo__filestate">
            {asset.state === 'pending'
              ? 'Still uploading'
              : `Automatic file check: ${uploadRejectionLabel(asset.rejection)}`}
          </span>
        )}
        {locked ? null : <button type="button" aria-label={`Remove ${label}`} onClick={onRemove}><svg className="ff-remove-x" viewBox="0 0 16 16" aria-hidden="true"><path d="M4.5 4.5l7 7M11.5 4.5l-7 7" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg></button>}
      </span>
    </li>
  );
}
