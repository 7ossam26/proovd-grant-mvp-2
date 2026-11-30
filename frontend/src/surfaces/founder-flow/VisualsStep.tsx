import { usePhoneLayout } from './usePhoneLayout.js';
import { FlowHeading } from './FlowHeading.js';
import { FlowBackButton, FlowPageHeader } from './FlowMobileChrome.js';
import { prepareUploadFile } from '../../lib/uploadCompression.js';
import { DiscountPill } from './DiscountPill.js';
import { UploadSkeleton, type UploadProgress } from './UploadSkeleton.js';
import { withUploadFeedback } from './uploadFeedback.js';
import { bonusReturn } from './bonusReturn.js';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router';
import { EVIDENCE_REJECTIONS, founderFlowPath } from '@proovd/shared';
import { SurfaceLoading } from '../../features/public/states.js';
import { NO_ACTION, LoadFailure } from '../../components/index.js';
import { socialAddPop, socialNudge, stageRelayIn } from '../../components/anim.js';
import {
  fileChecksum,
  addVisualLink,
  putToStorage,
  removeAsset,
  removeVisualLink,
  requestUpload,
  setAssetApproval,
  verifyUpload,
  FounderRequestError,
  type AssetState,
  type WorkspaceState,
} from '../founder/api.js';
import { FlowPage, HelpDrawer, flowDirection, useFlowNav } from './FlowPage.js';
import { useSetupWorkspace } from './useSetup.js';
import './visuals.css';

const RELAY = ['pill', 'head', 'panel', 'cta'] as const;

/** The reference's own `isUrl`, character for character. */
const URL_SHAPE = /^(https?:\/\/)?(www\.)?[\w-]+(\.[\w-]+)+(\/[^\s]*)?$/i;

/** The server sends codes; the register owns the sentences (§27.1). */
function rejectionText(code: string): string {
  return (EVIDENCE_REJECTIONS as Record<string, string>)[code] ?? 'This one does not count yet.';
}

export function VisualsStep() {
  const { campaignId = '' } = useParams();
  const setup = useSetupWorkspace(campaignId);

  if (setup.failure) {
    return (
      <FlowPage pageId="visuals" param={campaignId}>
        <div className="ff-product__failure">
          <LoadFailure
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
    return <SurfaceLoading subject="your visuals" reference="Your campaign" />;
  }

  return (
    <FlowPage pageId="visuals" param={campaignId}>
      <VisualsScreen campaignId={campaignId} state={setup.state} refresh={setup.refresh} />
    </FlowPage>
  );
}

/** Split from the loader so `useFlowNav` — which only exists under `FlowPage` — is available. */
function VisualsScreen({
  campaignId,
  state,
  refresh,
}: {
  campaignId: string;
  state: WorkspaceState;
  refresh: (promise: Promise<{ workspace: WorkspaceState }>) => Promise<void>;
}) {
  const { leave, leaveToPage } = useFlowNav();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const { fromReview, backPage } = bonusReturn(params);

  const root = useRef<HTMLDivElement>(null);
  const [uploadCelebration, setUploadCelebration] = useState(0);
  const linkInput = useRef<HTMLInputElement>(null);
  const addButton = useRef<HTMLButtonElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  // Read once, during the first render: `FlowPage` resets the module value in
  // its own layout effect, and a later re-render would read the reset.
  const direction = useRef<1 | -1 | null>(null);
  if (direction.current === null) direction.current = flowDirection();

  // The reference's `st.linkDraft`; the saved record arrives on refresh.
  const [linkDraft, setLinkDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<UploadProgress | null>(null);
  const [linkBusy, setLinkBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const [said, setSaid] = useState('');
  const list = useRef<HTMLUListElement>(null);
  /** The list holds more below what it shows: the fade at its foot is on. */
  const [more, setMore] = useState(false);

  const phone = usePhoneLayout();
  useLayoutEffect(() => { if (!phone) return stageRelayIn(root.current, direction.current ?? 1, RELAY); }, [phone]);

  const locked = state.listingPaid;
  const uploads = state.uploadsAvailable && !locked;
  const items = state.visuals;
  const links = state.visualLinks ?? [];

  const measureList = useCallback(() => {
    const el = list.current;
    setMore(Boolean(el && el.scrollTop + el.clientHeight < el.scrollHeight - 2));
  }, []);
  useEffect(() => {
    measureList();
    const el = list.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measureList);
    observer.observe(el);
    return () => observer.disconnect();
  }, [measureList, items.length, links.length]);

  /**
   * The reference's `addFile` — presign, PUT, then the server reads the object
   * BACK and decides what it is (§12). No file body reaches Proovd's own
   * process and there is no route that would accept one (tech-stack §9).
   */
  const upload = useCallback(
    async (file: File) => {
      setUploadProgress({ filename: file.name, phase: 'preparing' });
      setFailure(null);
      try {
        file = await prepareUploadFile(file);
        const presigned = await requestUpload(campaignId, {
          purpose: 'visual',
          contentType: file.type,
          byteSize: file.size,
          checksumSha256: await fileChecksum(file),
          filename: file.name,
        });
        setUploadProgress({ filename: file.name, phase: 'uploading' });
        try {
          await putToStorage(presigned, file);
        } catch (error) {
          // Presigning creates the pending row first. If the browser cannot PUT
          // the bytes, remove that row immediately so the page does not leave a
          // permanent "Still uploading" item or block a retry as a duplicate.
          try {
            await refresh(removeAsset(campaignId, presigned.assetId));
          } catch {
            // Keep the upload failure as the useful error. A cleanup failure is
            // safe to resolve with the row's existing Remove control.
          }
          throw error;
        }
        setUploadProgress({ filename: file.name, phase: 'checking' });
        const verified = await verifyUpload(campaignId, presigned.assetId);
        await refresh(Promise.resolve(verified));
        if (verified.workspace.visuals.some((asset) => asset.id === presigned.assetId && asset.state === 'stored')) {
          setSaid(`${file.name} received and saved.`);
          setUploadCelebration((count) => count + 1);
        } else {
          setSaid(`${file.name} checked. See the file status for details.`);
        }
      } catch (error) {
        setFailure(
          error instanceof FounderRequestError
            ? (error.detail.whatHappened ?? error.detail.title)
            : error instanceof Error ? error.message : 'That file did not upload. Nothing else has changed.',
        );
      }
    },
    [campaignId, refresh],
  );

  async function addLink() {
    const value = linkDraft.trim();
    if (!URL_SHAPE.test(value)) {
      socialNudge(linkInput.current);
      setSaid(value ? 'That does not look like a web address.' : 'Paste a link first.');
      return;
    }
    if (locked || linkBusy) return;
    setLinkBusy(true);
    setFailure(null);
    try {
      await refresh(addVisualLink(campaignId, value));
      setLinkDraft('');
      setUploadCelebration(value => value + 1);
      if (phone) linkInput.current?.blur();
      socialAddPop(addButton.current);
      setSaid('Link added.');
    } catch (error) {
      socialNudge(linkInput.current);
      setFailure(
        error instanceof FounderRequestError
          ? (error.detail.whatHappened ?? error.detail.title)
          : 'That link could not be added. Nothing else has changed.',
      );
    } finally {
      setLinkBusy(false);
    }
  }

  function openFilePicker() {
    setFailure(null);
    if (locked) {
      setFailure('Your files are locked because the listing fee has been paid.');
      return;
    }
    if (!state.uploadsAvailable) {
      setFailure('File uploads are not configured on this deployment yet.');
      return;
    }
    if (!busy) {
      if (phone) linkInput.current?.blur();
      fileInput.current?.click();
    }
  }

  /** `visualsNext:()=>this.afterSection({vStep:4,brandStage:'logo'})` — Your brand. */
  function next() {
    if (fromReview) leaveToPage(backPage, 1);
    else leave(founderFlowPath('branding', campaignId), 1);
  }


  return (
    <div className="ff-product" ref={root}>
      <FlowBackButton type="button" className="ff-product__back" aria-label={fromReview ? 'Back to Last look' : 'Back to the previous step'} onClick={() => { if (fromReview) leaveToPage(backPage, -1); else void navigate(-1); }}>Back</FlowBackButton>

      <FlowPageHeader className="ff-product__top">
        <img className="ff-product__logo" src="/assets/proovd-logo.svg" alt="Proovd" />
        <HelpDrawer
          pageId="visuals"
          param={campaignId}
          trigger={
            <button type="button" className="ff-product__help">
              Help
            </button>
          }
        />
      </FlowPageHeader>

      <div className="ff-product__stage" data-page-stage="1">
        <div className="ff-product__col" data-kb-group data-kb-viewport>


          <div className="ff-product__heading" data-kb-collapse>
            <FlowHeading guides={2} discount={<span className="ff-product__discount-slot"><DiscountPill fee={state.fee} item="visuals" className="ff-product__pill" celebration={uploadCelebration} ready={links.length > 0 || state.visuals.some((asset) => asset.state === 'stored')} /></span>}><h1 className="ff-product__head" data-stage-anim="head">
              We want to see your product...
            </h1></FlowHeading>
          </div>

          <div className="ff-product__panel" data-guide-reveal data-stage-anim="panel">
            <div className="ff-product__left">
              <input
                ref={fileInput}
                type="file"
                id="ff-vis-file"
                aria-label="Choose product files"
                className="ff-product__fileinput"
                accept="image/*,video/mp4,video/quicktime"
                multiple
                disabled={!uploads || busy}
                onChange={(event) => {
                  // Several can be picked at once; each goes up in turn, the
                  // same way one does.
                  const files = Array.from(event.target.files ?? []);
                  if (!files.length) return;
                  setBusy(true);
                  setUploadProgress({ filename: files[0]!.name, phase: 'preparing' });
                  void (async () => {
                    try { await withUploadFeedback(async () => { for (const file of files) await upload(file); }); }
                    finally {
                      setBusy(false);
                      setUploadProgress(null);
                      if (fileInput.current) fileInput.current.value = '';
                    }
                  })();
                }}
              />
              <button
                type="button"
                className={uploads ? 'ff-product__drop' : 'ff-product__drop is-off'}
                onClick={openFilePicker}
                disabled={busy}
                data-uploading={busy || undefined}
                aria-busy={busy}
              >
                {uploadProgress && <UploadSkeleton progress={uploadProgress} />}
                <svg viewBox="0 0 24 24" width="126" height="126" fill="currentColor" aria-hidden="true">
                  <path d="M12 2.6 3.6 11h4.6v6.2h7.6V11h4.6z" />
                  <rect x="6.4" y="19.1" width="11.2" height="2.5" />
                </svg>
                {locked ? (
                  <>
                    <span className="ff-product__droplabel">Your files are locked</span>
                    <span className="ff-product__droptypes">
                      Your listing fee is paid, so these stay as they were checked.
                    </span>
                  </>
                ) : (
                  <>
                    <span className="ff-product__droplabel">
                      {busy ? 'Adding your file…' : 'Tap to add a file'}
                    </span>
                    <span className="ff-product__droptypes">PNG, JPG, MP4</span>
                  </>
                )}
              </button>

              <div className="ff-product__linkrow">
                <input
                  ref={linkInput}
                  className="ff-product__link"
                  type="url"
                  inputMode="url"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  enterKeyHint="done"
                  placeholder="paste your link"
                  aria-label="Paste a link to your product"
                  value={linkDraft}
                  disabled={locked || linkBusy || busy}
                  onChange={(event) => setLinkDraft(event.target.value)}
                  onKeyDown={(event) => {
                    /* Enter presses Add, which is this row's own action.
                       The reference binds Enter GLOBALLY (`enterAdvance`) and
                       excludes only a TEXTAREA — so pressing it here leaves the
                       page entirely, and somebody who typed an address and
                       expected to add it is on the next screen instead. Every
                       other rebuilt screen in this flow binds Enter to the
                       field's own control (`EmailStep` sends, `BrandingStep`
                       adds a swatch) and nothing binds it to navigation. */
                    if (event.key === 'Enter') {
                      event.preventDefault();
                      addLink();
                    }
                  }}
                />
                <button
                  ref={addButton}
                  type="button"
                  className="ff-product__add"
                  data-ready={!locked && !linkBusy && !busy && URL_SHAPE.test(linkDraft.trim())}
                  onClick={addLink}
                  onPointerDown={event => { if (phone) event.preventDefault(); }}
                  disabled={locked || linkBusy || busy}
                >
                  {linkBusy ? 'Adding…' : 'Add'}
                </button>
              </div>
            </div>

            {items.length || links.length ? (
              <div className="ff-product__listwrap" data-more={more || undefined}>
              <ul className="ff-product__list" ref={list} onScroll={measureList}>
                {items.map((asset, index) => (
                  <FileRow
                    key={asset.id}
                    asset={asset}
                    campaignId={campaignId}
                    index={index}
                    locked={locked}
                    onApproval={async (approved) => {
                      setFailure(null);
                      try {
                        await refresh(setAssetApproval(campaignId, asset.id, approved));
                        setSaid(approved ? `${asset.filename ?? 'File'} approved for campaign use.` : `${asset.filename ?? 'File'} approval removed.`);
                        return true;
                      } catch {
                        setFailure('We could not save your file approval. Please try again.');
                        return false;
                      }
                    }}
                    onRemove={() => {
                      void refresh(removeAsset(campaignId, asset.id));
                      setSaid('File removed.');
                    }}
                  />
                ))}
                {links.map((link) => (
                  <LinkRow
                    key={link.id}
                    url={link.url}
                    locked={locked}
                    onRemove={() => {
                      void refresh(removeVisualLink(campaignId, link.id));
                      setSaid('Link removed.');
                    }}
                  />
                ))}
              </ul>
              </div>
            ) : (
              /* The reference's own empty panel: a dashed rule and nothing
                 inside it. It says nothing, so it is not in the reading order —
                 what the list is for is on the zone beside it. */
              <div className="ff-product__empty" aria-hidden="true" />
            )}
          </div>
          {/* Phones pin this above Back and the guide while the list scrolls (visuals.css). */}
          <div className="ff-product__footer" data-guide-reveal>
            <button
              type="button"
              className="ff-product__cta"
              data-stage-anim="cta"
              aria-label={fromReview ? 'Next — back to Last look' : 'Next — your brand'}
              onClick={next}
              disabled={busy}
            >
              Next
            </button>
            {failure ? (
              <p className="ff-product__failline" role="alert">
                {failure}
              </p>
            ) : null}
          </div>
          <p className="ff-product__live sr-only" role="status" aria-live="polite">
            {said}
          </p>
        </div>
      </div>
    </div>
  );
}

function FileRow({
  campaignId,
  asset,
  index,
  locked,
  onApproval,
  onRemove,
}: {
  campaignId: string;
  asset: AssetState;
  index: number;
  locked: boolean;
  onApproval: (approved: boolean) => Promise<boolean>;
  onRemove: () => void;
}) {
  const preview = useRef<HTMLDialogElement>(null);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [approvalBusy, setApprovalBusy] = useState(false);
  const name = asset.filename ?? `File ${index + 1} added`;

  return (
    <li className="ff-product__file">
      <div className="ff-product__filetop">
        <span className="ff-product__filename" title={name}>
          {name}
        </span>
        {locked ? null : (
          <button
            type="button"
            className="ff-product__filex"
            aria-label={`Remove ${name}`}
            onClick={onRemove}
          >
            <svg className="ff-remove-x" viewBox="0 0 16 16" aria-hidden="true"><path d="M4.5 4.5l7 7M11.5 4.5l-7 7" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
          </button>
        )}
      </div>

      {asset.state === 'stored' ? (
        <>
        <div className="ff-product__receipt">
          <span className="ff-product__filenote">Received and saved</span>
          <button type="button" className="ff-product__view" onClick={() => { setPreviewOpen(true); preview.current?.showModal(); }}>View</button>
        </div>
        <dialog ref={preview} onClose={() => setPreviewOpen(false)} className="ff-product__preview" aria-label={`Preview ${name}`}>
          <button type="button" className="ff-product__close" onClick={() => preview.current?.close()} aria-label="Close preview">×</button>
          <h2>{name}</h2>
          {previewOpen && (asset.contentType.startsWith('video/') ? <video controls src={`/api/founder/campaigns/${campaignId}/uploads/${asset.id}/view`} /> : <img src={`/api/founder/campaigns/${campaignId}/uploads/${asset.id}/view`} alt={name} />)}
        <label className="ff-product__filemeta ff-product__approval">
          <input
            type="checkbox"
            checked={asset.approved}
            disabled={locked || approvalBusy}
            onChange={async (event) => {
              const approved = event.target.checked;
              setApprovalBusy(true);
              const saved = await onApproval(approved);
              setApprovalBusy(false);
              if (saved && approved) preview.current?.close();
            }}
          />
          <span>Approved for use on my campaign</span>
        </label>
        </dialog>
        </>
      ) : asset.state === 'pending' ? (
        <div className="ff-product__filemeta">
          <span className="ff-product__filenote">Still uploading.</span>
        </div>
      ) : asset.state === 'rejected' ? (
        <div className="ff-product__filemeta">
          <span className="ff-product__filenote">{rejectionText(asset.rejection ?? '')}</span>
        </div>
      ) : null}
    </li>
  );
}

function LinkRow({
  url,
  locked,
  onRemove,
}: {
  url: string;
  locked: boolean;
  onRemove: () => void;
}) {
  return (
    <li className="ff-product__file">
      <div className="ff-product__filetop">
        <a
          className="ff-product__filename ff-product__savedlink"
          href={url}
          target="_blank"
          rel="noreferrer"
          title={url}
        >
          {url}
        </a>
        {locked ? null : (
          <button
            type="button"
            className="ff-product__filex"
            aria-label={`Remove ${url}`}
            onClick={onRemove}
          >
            <svg className="ff-remove-x" viewBox="0 0 16 16" aria-hidden="true"><path d="M4.5 4.5l7 7M11.5 4.5l-7 7" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
          </button>
        )}
      </div>
      <div className="ff-product__filemeta">
        <span className="ff-product__filenote">Product link</span>
      </div>
    </li>
  );
}
