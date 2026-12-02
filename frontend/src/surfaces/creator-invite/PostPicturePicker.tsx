/**
 * A post's picture, as its affiliate chooses it as they hand it in (2026-12-01, the owner: "when its a newsletter I
 * want it to not have a caption or description instead I want you to scrape for all pics on that wesbite and let the
 * affiliate choose a pic or if for some reaosn you can't read any pic off for them to upload if they don't then use the
 * placeholder also add the pic cropping editor to the affiliate and admin side of all pics uploaded").
 *
 * For a newsletter's link: the pictures on its page, read through Proovd, the page's own chosen one first and picked
 * to begin with; then one of their own to upload, and no picture at all, which is the dashboard's typewriter. A page
 * with none to read starts on no picture, with the upload beside it. Whatever is picked can be framed as Live Posts
 * draws it (`PictureCrop`). A file handed in as the post itself, when it is a picture, is framed the same way.
 */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { ThumbnailCrop } from '@proovd/shared';
import { LayoutCrop, NO_CROPS, type LayoutCrops, type PictureFrame, type PictureLayout } from '../../components/PictureCrop.js';
import { fetchPagePictures, pagePictureSrc, type PageVideo } from '../creator/api.js';
import { WRITTEN_NO_PICTURE } from '../founder/founder-home-data.js';
import './post-picture.css';

/**
 * What a post is shown with: one of its page's pictures, one they upload, or none (a newsletter's placeholder); or, for
 * a community's page, one of its videos (2026-12-02).
 */
export type PictureChoice = { kind: 'page'; url: string } | { kind: 'upload'; file: File } | { kind: 'none' } | { kind: 'video'; video: PageVideo };
/** Whether what is chosen is a picture, to frame and to caption. */
export const isPictureChoice = (choice: PictureChoice | null): boolean => choice?.kind === 'page' || choice?.kind === 'upload';

/** A file a dashboard can draw as a picture. */
export const isPictureFile = (file: File | null): file is File => !!file && /^image\/(png|jpeg|webp|gif)$/.test(file.type);

/** How long a link has to rest before its page is read: not on every letter typed. */
const READ_AFTER_MS = 500;

/**
 * A picture's address for the browser while it is chosen: a file's own, made and let go with the effect that uses it.
 * (Made in a memo, React's second run of the effect in development let go of the one address there was, and the
 * picture showed broken, 2026-12-02.)
 */
function useFileAddress(file: File | null): string | null {
  const [address, setAddress] = useState<{ file: File; url: string } | null>(null);
  useEffect(() => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    setAddress({ file, url });
    return () => URL.revokeObjectURL(url);
  }, [file]);
  return address && address.file === file ? address.url : null;
}

export function PagePicturePicker({ associationId, link, founder, choice, crops, disabled, onChoice, onCrops, onReading, footer, community = false, frames = { live: 'strip', tile: 'side' }, caption }: {
  associationId: string;
  /**
   * A community's page (2026-12-02, the owner: "make you choose a pic or video on the page and put captions on them or
   * videos no caption"): its videos are offered beside its pictures, and one of them must be chosen: there is no "no
   * picture". A picture chosen is captioned (`caption`, under its framing); a video is not.
   */
  community?: boolean;
  /** The frames its picture is framed in, as the dashboard draws this kind of post. */
  frames?: Record<PictureLayout, PictureFrame>;
  caption?: ReactNode;
  /** The newsletter's link, as typed: read once it is a whole web address and has rested. */
  link: string;
  founder: string | null;
  choice: PictureChoice | null;
  /** How it is framed in each of the dashboard's two places (2026-12-02). */
  crops: LayoutCrops;
  disabled: boolean;
  onChoice: (choice: PictureChoice) => void;
  onCrops: (crops: LayoutCrops) => void;
  /** Told while the page's pictures are being read, and when they are in (2026-12-02): Submit waits for them. */
  onReading?: (reading: boolean) => void;
  /** What closes the card: the way to hand the post in (2026-12-02). */
  footer?: ReactNode;
}) {
  const latestCrops = useRef(crops);
  latestCrops.current = crops;
  const reframe = (layout: PictureLayout, crop: ThumbnailCrop | null) => onCrops({ ...latestCrops.current, [layout]: crop });
  const [pictures, setPictures] = useState<string[] | null>(null);
  const [videos, setVideos] = useState<PageVideo[]>([]);
  const [broken, setBroken] = useState<ReadonlySet<string>>(() => new Set());
  const upload = useRef<HTMLInputElement>(null);
  const uploaded = choice?.kind === 'upload' ? choice.file : null;
  const uploadAddress = useFileAddress(uploaded);
  const latestChoice = useRef(choice);
  latestChoice.current = choice;

  // The page's pictures, once its link has rested. A new link starts again from nothing chosen.
  useEffect(() => {
    let live = true;
    setPictures(null);
    setVideos([]);
    setBroken(new Set());
    const timer = window.setTimeout(() => {
      fetchPagePictures(associationId, link).then(
        found => { if (!live) return; setVideos(community ? found.videos ?? [] : []); setPictures(found.pictures); },
        () => { if (live) setPictures([]); },
      );
    }, READ_AFTER_MS);
    return () => { live = false; window.clearTimeout(timer); };
  }, [associationId, link, community]);

  const reading = pictures === null;
  const said = useRef(onReading);
  said.current = onReading;
  useEffect(() => { said.current?.(reading); }, [reading]);
  useEffect(() => () => said.current?.(false), []);

  const shown = (pictures ?? []).filter(url => !broken.has(url));
  // Picked to begin with: the page's own chosen picture, or no picture where it has none to read. A choice already
  // made, and one of theirs, is left alone; a page picture that turns out not to load is passed over.
  useEffect(() => {
    if (pictures === null) return;
    const now = latestChoice.current;
    if (now?.kind === 'upload' || now?.kind === 'none') return;
    if (now?.kind === 'page' && shown.includes(now.url)) return;
    if (now?.kind === 'video' && videos.some(video => video.url === now.video.url)) return;
    // A community's page with no picture starts on its first video; one with neither waits for an upload.
    const first: PictureChoice | null = shown[0] ? { kind: 'page', url: shown[0] } : community ? (videos[0] ? { kind: 'video', video: videos[0] } : null) : { kind: 'none' };
    if (first) onChoice(first);
    onCrops(NO_CROPS);
    // Only what can be picked changes this.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pictures, broken]);

  const pick = (next: PictureChoice) => {
    onChoice(next);
    onCrops(NO_CROPS);
  };
  const chosenSrc = choice?.kind === 'page' ? pagePictureSrc(associationId, choice.url) : choice?.kind === 'upload' ? uploadAddress : null;

  // As the dashboard's own sections are (2026-12-02, the owner: "make this entire section feel like proovd"): a white
  // card, its name and what to do, the way to the post itself at its right, then the choices and the framing.
  return <section className="ci-picture ci-picture--card" aria-label="Its picture">
    <div className="ci-picture__head">
      <div className="ci-picture__words">
        <p className="ci-picture__label">{community ? 'Its picture or video' : 'Its picture'}</p>
        <p className="ci-picture__note" role="status">
          {pictures === null
            ? (community ? 'Looking for pictures and videos on that page…' : 'Looking for pictures on that page…')
            : community
              ? (shown.length + videos.length > 0
                  ? `Choose the picture or video ${founder ?? 'the founder'} sees with your post. A picture gets a caption.`
                  : 'We couldn’t find a picture or video on that page. Upload a picture.')
              : shown.length > 0
                ? `Choose the picture ${founder ?? 'the founder'} sees with your post.`
                : 'We couldn’t find a picture on that page. Upload one, or it shows with our placeholder.'}
        </p>
      </div>
      <a className="ci-picture__original" href={link} target="_blank" rel="noopener noreferrer">Open original post<OutMark /><span className="sr-only"> (opens in a new tab)</span></a>
    </div>
    <div className="ci-picture__grid" role="radiogroup" aria-label={community ? 'Its picture or video' : 'Its picture'}>
      {shown.slice(0, MOST_SHOWN).map((url, index) => <button
        key={url}
        type="button"
        role="radio"
        aria-checked={choice?.kind === 'page' && choice.url === url}
        aria-label={`Picture ${index + 1} from the page`}
        className="ci-picture__choice"
        disabled={disabled}
        onClick={() => pick({ kind: 'page', url })}
      >
        <img src={pagePictureSrc(associationId, url)} alt="" loading="lazy" onError={() => setBroken(current => new Set(current).add(url))} />
        <Tick />
      </button>)}
      {videos.map((video, index) => <button
        key={video.url}
        type="button"
        role="radio"
        aria-checked={choice?.kind === 'video' && choice.video.url === video.url}
        aria-label={`Video ${index + 1} from the page`}
        className="ci-picture__choice ci-picture__choice--video"
        disabled={disabled}
        onClick={() => pick({ kind: 'video', video })}
      >
        {video.poster ? <img src={pagePictureSrc(associationId, video.poster)} alt="" loading="lazy" /> : <span className="ci-picture__video-blank" />}
        <span className="ci-picture__play" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M8 5.6v12.8c0 .8.9 1.3 1.6.9l10-6.4c.6-.4.6-1.3 0-1.7l-10-6.4c-.7-.5-1.6 0-1.6.8Z" /></svg></span>
        <Tick />
      </button>)}
      <button
        type="button"
        role="radio"
        aria-checked={choice?.kind === 'upload'}
        aria-label={uploaded ? `Your picture, ${uploaded.name}` : 'Upload a picture'}
        className="ci-picture__choice ci-picture__choice--upload"
        disabled={disabled}
        onClick={() => upload.current?.click()}
      >
        {uploadAddress
          ? <img src={uploadAddress} alt="" />
          : <span className="ci-picture__upload"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.6 3.6 11h4.6v6.2h7.6V11h4.6z" /><rect x="6.4" y="19.1" width="11.2" height="2.5" /></svg>Upload one</span>}
        <Tick />
      </button>
      {/* A community's post is shown by a picture or a video from its page, always (2026-12-02). */}
      {community ? null : <button
        type="button"
        role="radio"
        aria-checked={choice?.kind === 'none'}
        className="ci-picture__choice ci-picture__choice--none"
        disabled={disabled}
        onClick={() => pick({ kind: 'none' })}
      >
        <img src={WRITTEN_NO_PICTURE} alt="" />
        <span className="ci-picture__none-word">No picture</span>
        <Tick />
      </button>}
    </div>
    <input
      ref={upload}
      className="ci-picture__input"
      type="file"
      accept="image/png,image/jpeg,image/webp,image/gif"
      tabIndex={-1}
      aria-hidden="true"
      disabled={disabled}
      onChange={event => {
        const file = event.target.files?.[0] ?? null;
        event.target.value = '';
        if (isPictureFile(file)) pick({ kind: 'upload', file });
      }}
    />
    {chosenSrc ? <div className="ci-picture__framing">
      <p className="ci-picture__sublabel">How it shows on {founder ? `${founder}’s` : 'the founder’s'} dashboard</p>
      <LayoutCrop key={chosenSrc} src={chosenSrc} frames={frames} crops={crops} places={AFFILIATE_PLACES} label="Frame its picture" disabled={disabled} onChange={reframe} />
    </div> : null}
    {/* A picture is captioned; a video is not (2026-12-02). */}
    {caption && isPictureChoice(choice) ? <div className="ci-picture__caption">{caption}</div> : null}
    {footer ? <div className="ci-picture__foot">{footer}</div> : null}
  </section>;
}

/**
 * What an affiliate frames their picture for: Active posts alone (2026-12-02, the owner: "make the affiliate see only
 * active posts"). Admin frames Live Posts' too.
 */
export const AFFILIATE_PLACES = ['tile'] as const;

/** As many of a page's pictures as are offered: its own chosen one first, then the rest as they come on the page. */
const MOST_SHOWN = 12;

/** The mint tick on the chosen picture's corner. */
function Tick() {
  return <span className="ci-picture__tick" aria-hidden="true"><svg viewBox="0 0 16 16"><path d="M3.6 8.4 6.6 11.2 12.4 4.8" /></svg></span>;
}

function OutMark() {
  return <svg className="ci-picture__out" viewBox="0 0 16 16" aria-hidden="true"><path d="M6.8 2.8H4.2a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h7a2 2 0 0 0 2-2V9.2M9.6 2.2h4.2v4.2M13.6 2.4 7.6 8.4" /></svg>;
}

/** A picture handed in as the post itself, framed as Live Posts draws it. */
export function FilePictureCrop({ file, frames, crops, disabled, onCrops, footer }: {
  file: File;
  frames: Record<PictureLayout, PictureFrame>;
  crops: LayoutCrops;
  disabled: boolean;
  onCrops: (crops: LayoutCrops) => void;
  footer?: ReactNode;
}) {
  const address = useFileAddress(file);
  const latestCrops = useRef(crops);
  latestCrops.current = crops;
  if (!address) return null;
  return <section className="ci-picture ci-picture--card" aria-label="How it shows">
    <div className="ci-picture__words">
      <p className="ci-picture__label">How it shows</p>
      <p className="ci-picture__note">Frame your picture as the founder’s dashboard will show it.</p>
    </div>
    <LayoutCrop key={address} src={address} frames={frames} crops={crops} places={AFFILIATE_PLACES} label="Frame your picture" disabled={disabled} onChange={(layout, crop) => onCrops({ ...latestCrops.current, [layout]: crop })} />
    {footer ? <div className="ci-picture__foot">{footer}</div> : null}
  </section>;
}
