import { useEffect, useRef, useState, type ClipboardEvent, type Dispatch, type SetStateAction } from 'react';
import { picturesIn } from '../pastedPictures.js';
import { originalShowcasePicture, showcasePictureDataUrl } from '../photo.js';
import { sitePicture } from './api.js';

interface CoverInputOptions {
  active?: boolean;
  original?: boolean;
  disabled: boolean;
  onCover: (cover: string, source: File | string) => void;
  setPendingCovers: Dispatch<SetStateAction<number>>;
}

export function useCoverInput({ active = true, original = false, disabled, onCover, setPendingCovers }: CoverInputOptions) {
  const [link, setLink] = useState('');
  const [working, setWorking] = useState(false);
  const [error, setError] = useState('');
  const mounted = useRef(false);
  const pending = active && (working || Boolean(link.trim()));
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);
  useEffect(() => {
    if (!pending) return;
    setPendingCovers(count => count + 1);
    return () => setPendingCovers(count => count - 1);
  }, [pending, setPendingCovers]);

  async function useCover(source: File | string) {
    if (disabled || working) return;
    setError('');
    if (typeof source === 'string' && !/^https?:\/\//i.test(source)) {
      setError('Paste a copied image or its full image link.');
      return;
    }
    if (!original && source instanceof File && !/^image\/(png|jpeg|webp)$/i.test(source.type)) {
      setError('Choose a JPG, PNG or WebP image.');
      return;
    }
    setWorking(true);
    try {
      const file = typeof source === 'string' ? await sitePicture(source) : source;
      const cover = await (original ? originalShowcasePicture : showcasePictureDataUrl)(file);
      if (mounted.current) {
        onCover(cover, source);
        setLink('');
      }
    } catch (error) {
      if (mounted.current) setError(original ? (error instanceof Error && error.message.startsWith('Choose a') ? error.message : 'This cover could not be opened. Paste or upload a JPG, PNG, WebP or GIF.') : 'Couldn’t open that cover. Try another image or upload a JPG, PNG or WebP.');
    } finally {
      if (mounted.current) setWorking(false);
    }
  }

  function paste(event: ClipboardEvent) {
    const [file] = picturesIn(event.clipboardData);
    if (file) {
      event.preventDefault();
      void useCover(file);
      return;
    }
    const uri = event.clipboardData.getData('text/uri-list').split(/\r?\n/).find(line => line && !line.startsWith('#'));
    const address = (uri || event.clipboardData.getData('text/plain')).trim();
    if (!/^https?:\/\/\S+$/i.test(address)) return;
    event.preventDefault();
    setLink(address);
    void useCover(address);
  }

  return { link, setLink, working, error, setError, useCover, paste, disabled, original };
}

export function CoverImageInput({ input, target, hasCover, pasteId }: { input: ReturnType<typeof useCoverInput>; target: string; hasCover: boolean; pasteId?: string }) {
  const { link, setLink, working, error, setError, useCover, paste, disabled } = input;
  return <>
    <label className="file-button" aria-disabled={disabled || working || undefined} onPaste={paste}>
      <span>{hasCover ? 'Change its cover' : 'Add a cover picture'}</span>
      <input type="file" accept={input.original ? 'image/png,image/jpeg,image/webp,image/gif' : 'image/png,image/jpeg,image/webp'} aria-label={`Cover picture for ${target}`}
        disabled={disabled || working} onChange={event => {
          const file = event.target.files?.[0];
          event.target.value = '';
          if (file) void useCover(file);
        }} />
    </label>
    <input id={pasteId} className="video-cover-paste" type="text" placeholder="Paste a cover image or image link"
      aria-label={`Paste a cover image or image link for ${target}`} autoComplete="off" spellCheck={false}
      value={link} disabled={disabled || working} onPaste={paste}
      onChange={event => { setLink(event.target.value); setError(''); }}
      onKeyDown={event => {
        if (event.key === 'Enter') {
          event.preventDefault();
          if (link.trim()) void useCover(link.trim());
        }
      }} />
    {link.trim() && !working && <button type="button" disabled={disabled} onClick={() => void useCover(link.trim())}>Use image link</button>}
    {working && <small role="status">Preparing cover…</small>}
    {error && <small className="showcase-note" role="alert">{error}</small>}
  </>;
}

export function VideoCoverInput({ number, hasCover, ...options }: CoverInputOptions & { number: number; hasCover: boolean }) {
  const input = useCoverInput(options);
  return <CoverImageInput input={input} target={`video ${number}`} hasCover={hasCover} />;
}
