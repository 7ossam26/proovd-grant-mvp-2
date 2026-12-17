import { FlowPageHeader, FlowBackButton } from './FlowMobileChrome.js';
import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { useParams } from 'react-router';
import { fetchFounderDetails, saveFounderDetails } from '../founder/api.js';
import { stageRelayIn } from '../../components/anim.js';
import { FlowPage, HelpDrawer, flowDirection, useFlowNav } from './FlowPage.js';
import { isReferenceWalkthrough } from './referenceWalkthrough.js';
import { squarePhoto } from './squarePhoto.js';
import './profile-picture.css';

/**
 * The profile picture, on the step before the page that claims the username.
 *
 * The first choice is the Founder's own photo; after it, the picture Admin
 * uploaded for them when there is one (2026-11-17), then Proovd's twelve
 * illustrated avatars. The big circle shows the one picked; the arrows either
 * side of it (or a swipe across it on a phone) step through them, and the row
 * underneath picks one directly. Confirm saves it to the Founder's account
 * record (`avatar` on Your details) and moves on.
 */

/**
 * The twelve avatars in the order the row shows them (owner, 2026-12-03): a guy, then a woman, in turn. The five
 * guys run out first, so the last two are women. Each keeps its number (`preset:NN`, its file, its "Avatar N"
 * name), so a pick already saved still opens on the same face.
 */
const AVATARS = ['02', '01', '03', '07', '04', '08', '05', '09', '06', '10', '11', '12'];
const avatarSrc = (n: string) => `/assets/avatars/avatar-${n}.webp`;
/** How Admin's picture for the Founder is named to assistive technology. */
const SUGGESTION_LABEL = 'The picture Proovd chose for you';

export function ProfilePictureStep() {
  const { campaignId = '' } = useParams();
  return <FlowPage pageId="profile-picture" param={campaignId}><ProfilePictureScreen campaignId={campaignId} /></FlowPage>;
}

export function ProfilePictureScreen({ campaignId, pilot }: { campaignId: string; pilot?: {
  value: string; upload: (file: File) => void; confirm: (avatar: string) => void; back: () => void;
} }) {
  const { leaveToPage } = useFlowNav();
  // It opens on the first choice, the Founder's own photo; one already on the account wins.
  const [index, setIndex] = useState(() => pilot ? AVATARS.indexOf(pilot.value) + 1 : 0);
  const [direction, setDirection] = useState<1 | -1>(1);
  const [photo, setPhoto] = useState<string | null>(pilot?.value.startsWith('data:image/jpeg;') ? pilot.value : null);
  /** The picture Admin uploaded for this Founder, if any (`avatarSuggestion`). */
  const [suggestion, setSuggestion] = useState<string | null>(null);
  // Slot 0 is the Founder's own upload, slot 1 Admin's picture when there is
  // one, then the twelve avatars.
  const extra = suggestion ? 1 : 0;
  const count = AVATARS.length + 1 + extra;
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const file = useRef<HTMLInputElement>(null);
  const strip = useRef<HTMLDivElement>(null);
  const swipe = useRef<{ x: number; y: number; id: number } | null>(null);
  // The entrance: title, the card, the row of choices cascading in, Confirm.
  const stageRoot = useRef<HTMLElement>(null);
  const arrival = useRef(flowDirection());
  useLayoutEffect(() => stageRelayIn(stageRoot.current, arrival.current ?? 1, ['head', 'panel', 'cta']), []);

  // Start from the picture already on the account, if there is one.
  useEffect(() => {
    if (pilot) return;
    let cancelled = false;
    fetchFounderDetails(campaignId)
      .then(({ details }) => {
        if (cancelled) return;
        const offered = details.avatarSuggestion?.startsWith('data:image/') ? details.avatarSuggestion : null;
        setSuggestion(offered);
        if (!details.avatar) return;
        const shift = offered ? 1 : 0;
        const preset = /^preset:(\d{2})$/.exec(details.avatar);
        if (preset) {
          const at = AVATARS.indexOf(preset[1]!);
          if (at >= 0) setIndex(shift + 1 + at);
        }
        else if (offered && details.avatar === offered) setIndex(1);
        else if (details.avatar.startsWith('data:image/')) { setPhoto(details.avatar); setIndex(0); }
      })
      .catch(() => undefined);
    return () => { cancelled = true; };
  }, [campaignId]);

  // Keep the picked thumbnail in view in the row.
  useLayoutEffect(() => {
    const row = strip.current;
    const thumb = row?.children[index] as HTMLElement | undefined;
    if (!row || !thumb) return;
    const target = Math.max(0, thumb.offsetLeft + thumb.offsetWidth / 2 - row.clientWidth / 2);
    if (typeof row.scrollTo !== 'function') { row.scrollLeft = target; return; }
    row.scrollTo({ left: target, behavior: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }, [index]);

  const go = (next: number) => {
    const clamped = Math.max(0, Math.min(count - 1, next));
    if (clamped === index) return;
    setDirection(clamped > index ? 1 : -1);
    setIndex(clamped);
    setError(null);
  };

  async function choosePhoto(chosen: File | undefined) {
    if (!chosen) return;
    if (pilot) {
      if (!['image/jpeg','image/png','image/webp'].includes(chosen.type) || chosen.size > 10 * 1024 * 1024) {
        setError('Choose a JPG, PNG or WebP up to 10 MB.'); return;
      }
      pilot.upload(chosen); return;
    }
    try {
      const resized = await squarePhoto(chosen);
      setPhoto(resized);
      setDirection(index > 0 ? -1 : 1);
      setIndex(0);
      setError(null);
    } catch {
      setError('That file could not be opened as a photo. Try a JPG, PNG or WebP.');
    }
  }

  async function confirm() {
    const avatar = index === 0 ? photo : suggestion && index === 1 ? suggestion : `preset:${AVATARS[index - 1 - extra]}`;
    if (!avatar || saving) return;
    if (pilot) { pilot.confirm(avatar.replace(/^preset:/, '')); return; }
    setSaving(true);
    setError(null);
    try {
      await saveFounderDetails(campaignId, { avatar });
      leaveToPage('last-look', 1);
    } catch {
      // The walkthrough campaign has no account record to write to; it moves on regardless.
      if (isReferenceWalkthrough(campaignId)) leaveToPage('last-look', 1);
      else setError('We couldn’t save your picture. Try again.');
    } finally {
      setSaving(false);
    }
  }

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const moves: Record<string, number> = { ArrowLeft: index - 1, ArrowRight: index + 1, Home: 0, End: count - 1 };
    if (!(event.key in moves)) return;
    event.preventDefault();
    const next = Math.max(0, Math.min(count - 1, moves[event.key]!));
    go(next);
    (strip.current?.children[next] as HTMLElement | undefined)?.focus();
  };

  // A finger swiped across the big picture steps to the next or previous one.
  const onDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.pointerType === 'mouse') return;
    swipe.current = { x: event.clientX, y: event.clientY, id: event.pointerId };
  };
  const onUp = (event: PointerEvent<HTMLDivElement>) => {
    const start = swipe.current;
    swipe.current = null;
    if (!start || start.id !== event.pointerId) return;
    const dx = event.clientX - start.x, dy = event.clientY - start.y;
    if (Math.abs(dx) > 44 && Math.abs(dx) > Math.abs(dy) * 1.4) go(index + (dx < 0 ? 1 : -1));
  };

  const ready = index > 0 || photo !== null;
  const picked = index === 0 ? 'Your own photo' : suggestion && index === 1 ? SUGGESTION_LABEL : `Avatar ${Number(AVATARS[index - 1 - extra])}`;

  return <section className="ff-pp" ref={stageRoot} aria-labelledby="ff-pp-heading">
    <FlowPageHeader as="header" className="ff-pp__top">
      <img src="/assets/proovd-logo.svg" alt="Proovd" />
      <HelpDrawer pageId="profile-picture" param={campaignId} trigger={<button type="button" className="ff-pp__help">HELP</button>} />
    </FlowPageHeader>

    <div className="ff-pp__col">
      <div className="ff-pp__card" data-stage-anim="panel">
        <h1 id="ff-pp-heading">Pick your profile picture</h1>
        <div className="ff-pp__stage" data-direction={direction > 0 ? 'next' : 'prev'} onPointerDown={onDown} onPointerUp={onUp} onPointerCancel={() => { swipe.current = null; }}>
          <button type="button" className="ff-pp__arrow ff-pp__arrow--prev" aria-label="Previous picture" disabled={index === 0} onClick={() => go(index - 1)}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m15 5-7 7 7 7" /></svg>
          </button>
          <div className="ff-pp__preview" key={`${index}-${index === 0 ? photo?.length ?? 0 : ''}`} aria-live="polite">
            {index === 0 && !photo
              ? <button type="button" className="ff-pp__upload-big" onClick={() => file.current?.click()}>
                  <span className="ff-pp__upload-badge" aria-hidden="true">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><path d="M12 6v12M6 12h12" /></svg>
                  </span>
                  <span>Upload your photo</span>
                </button>
              : <img src={index === 0 ? photo! : suggestion && index === 1 ? suggestion : avatarSrc(AVATARS[index - 1 - extra]!)} alt={picked} draggable={false} />}
            {index === 0 && photo && <button type="button" className="ff-pp__replace" onClick={() => file.current?.click()}>Change photo</button>}
          </div>
          <button type="button" className="ff-pp__arrow ff-pp__arrow--next" aria-label="Next picture" disabled={index === count - 1} onClick={() => go(index + 1)}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m9 5 7 7-7 7" /></svg>
          </button>
        </div>

        <div className="ff-pp__strip" ref={strip} role="radiogroup" aria-label="Profile pictures" onKeyDown={onKeyDown}>
          <button type="button" role="radio" aria-checked={index === 0} tabIndex={index === 0 ? 0 : -1} aria-label="Upload your own photo"
            className="ff-pp__thumb ff-pp__thumb--upload" data-stage-each onClick={() => { if (index === 0 || !photo) file.current?.click(); go(0); }}>
            {photo
              ? <img src={photo} alt="" draggable={false} />
              : <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M12 6v12M6 12h12" /></svg>}
          </button>
          {suggestion && <button type="button" role="radio" aria-checked={index === 1} tabIndex={index === 1 ? 0 : -1}
            aria-label={SUGGESTION_LABEL} className="ff-pp__thumb" data-stage-each onClick={() => go(1)}>
            <img src={suggestion} alt="" draggable={false} />
          </button>}
          {AVATARS.map((n, i) => <button key={n} type="button" role="radio" aria-checked={index === i + 1 + extra} tabIndex={index === i + 1 + extra ? 0 : -1}
            aria-label={`Avatar ${Number(n)}`} className="ff-pp__thumb" data-stage-each onClick={() => go(i + 1 + extra)}>
            <img src={avatarSrc(n)} alt="" loading={i < 6 ? 'eager' : 'lazy'} draggable={false} />
          </button>)}
        </div>
        <input ref={file} type="file" aria-label="Choose a profile picture" accept="image/png,image/jpeg,image/webp,image/*" hidden
          onChange={event => { void choosePhoto(event.target.files?.[0]); event.target.value = ''; }} />
      </div>

      <button type="button" className="ff-pp__confirm" aria-label="Confirm profile picture" data-stage-anim="cta" disabled={!ready || saving} onClick={() => void confirm()}>{saving ? 'Saving…' : 'Confirm'}</button>
      <p className="ff-pp__error" role="alert">{error ?? ''}</p>
    </div>

    <FlowBackButton type="button" className="ff-pp__back" aria-label={pilot ? 'Back' : 'Back to Your socials'} onClick={() => pilot ? pilot.back() : leaveToPage('socials', -1)}>
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M20 12H4m7-7-7 7 7 7" /></svg>Back
    </FlowBackButton>
  </section>;
}

