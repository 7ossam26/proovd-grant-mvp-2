/**
 * "Profile picture for the Founder" (2026-11-16).
 *
 * Admin uploads a picture of the Founder here; the Founder's "Pick your
 * profile picture" step offers it as the first choice after "Upload your own",
 * and choosing it makes it their profile picture (they can still pick any
 * other). The picture is cropped to its middle square and sized to 360 px in
 * the browser (`lib/squareImage.ts`) — the same picture the Founder's own
 * upload makes — and the server holds it to the Founder's own photo rule
 * (`backend/src/founders/panel/avatar-suggestion.ts`).
 *
 * Shown on the Invite stage, beside what is saved for onboarding, and on the
 * Onboarding stage, while the Founder works towards that step. It stands apart
 * from the invitation's fields, so it stays open after the invitation is
 * accepted. Writes need a recent sign-in; the server says so if one is due.
 */

import { useEffect, useId, useRef, useState } from 'react';
import { asRequestError, refusalLine } from './recordGroup.js';
import { fetchAvatarSuggestion, removeAvatarSuggestion, saveAvatarSuggestion } from '../api.js';
import { squareImage } from '../../../../lib/squareImage.js';
import { readChannelPicture } from '../../affiliates/api.js';
import { picturesIn } from '../../pastedPictures.js';
import { photoFromDataUrl } from '../../photo.js';

const PHOTO_TYPES = /^image\/(png|jpeg|webp)$/;

export function FounderPictureSuggestion({ draftId, founderName }: { draftId: string | null; founderName: string }) {
  return draftId ? <SavedFounderPicture key={draftId} draftId={draftId} founderName={founderName} /> : null;
}

function SavedFounderPicture({ draftId, founderName }: { draftId: string; founderName: string }) {
  /** `undefined` while the saved picture is read. */
  const [picture, setPicture] = useState<string | null | undefined>(undefined);
  const [readError, setReadError] = useState('');

  useEffect(() => {
    let cancelled = false;
    setPicture(undefined);
    fetchAvatarSuggestion(draftId).then(
      (view) => { if (!cancelled) setPicture(view.avatarSuggestion); },
      (e: unknown) => {
        if (cancelled) return;
        setPicture(null);
        setReadError(refusalLine(asRequestError(e)) ?? 'The saved picture could not be read. Reload to try again.');
      },
    );
    return () => { cancelled = true; };
  }, [draftId]);

  async function save(image: string | null) {
    const saved = image === null ? await removeAvatarSuggestion(draftId) : await saveAvatarSuggestion(draftId, image);
    setPicture(saved.avatarSuggestion);
    setReadError('');
  }

  return <FounderPictureField founderName={founderName} picture={picture} onChange={save} readError={readError} />;
}

interface FounderPictureProps {
  founderName: string;
  picture: string | null | undefined;
  onChange: (image: string | null) => void | Promise<void>;
  creating?: boolean;
  disabled?: boolean;
  readError?: string;
  onPendingChange?: (pending: boolean) => void;
}

export function FounderPictureField({ founderName, picture, onChange, creating, disabled, readError, onPendingChange }: FounderPictureProps) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [link, setLink] = useState('');
  const [busy, setBusy] = useState<'upload' | 'remove' | null>(null);
  const [note, setNote] = useState<{ text: string; bad: boolean } | null>(null);
  const locked = Boolean(disabled) || busy !== null || picture === undefined;
  // Creation must wait for a pasted link to be applied or cleared.
  const pending = busy !== null || link.trim() !== '';
  useEffect(() => { onPendingChange?.(pending); }, [onPendingChange, pending]);
  const first = founderName.trim().split(/\s+/)[0] || 'The Founder';
  const initials = founderName.trim().split(/\s+/).slice(0, 2).map((part) => part[0]?.toUpperCase() ?? '').join('') || '?';

  async function change(source: File | string | null) {
    if (locked) return;
    if (source instanceof File && !PHOTO_TYPES.test(source.type)) {
      setNote({ text: 'Choose a JPG, PNG or WebP photo.', bad: true });
      return;
    }
    setBusy(source === null ? 'remove' : 'upload');
    setNote(null);
    let prepared = false;
    try {
      let image: string | null = null;
      if (typeof source === 'string') {
        const result = await readChannelPicture(source);
        image = await photoFromDataUrl(result.picture, squareImage);
      } else if (source) {
        image = await squareImage(source);
      }
      prepared = true;
      await onChange(image);
      setLink('');
      if (!creating) {
        const text = image ? `Saved. ${first} sees it first after “Upload your own”.` : `Removed. ${first} sees only their own upload and Proovd’s avatars.`;
        setNote({ text, bad: false });
      }
    } catch (e: unknown) {
      const fallback = prepared ? 'The picture could not be updated. Try again.' : 'That file could not be opened as a photo. Try a JPG, PNG or WebP.';
      setNote({ text: refusalLine(asRequestError(e)) ?? fallback, bad: true });
    } finally {
      setBusy(null);
    }
  }

  return (
    <section className="record-group founder-picture" aria-labelledby={`${id}-title`} onPaste={event => {
      const [file] = picturesIn(event.clipboardData);
      if (file) {
        event.preventDefault();
        void change(file);
      }
    }}>
      <header>
        <h2 id={`${id}-title`}>Profile picture for the Founder</h2>
        <span>{creating ? 'Optional' : picture === undefined ? 'Reading…' : picture ? 'Ready for the Founder' : 'None yet'}</span>
      </header>
      <div className="founder-picture__body">
        <div className={`founder-picture__preview${picture ? ' is-set' : ''}`}>
          {picture ? <img src={picture} alt={`The picture prepared for ${first}`} /> : <span aria-hidden="true">{initials}</span>}
        </div>
        <div className="founder-picture__copy">
          {creating ? <p>{first} can choose this picture during onboarding.</p> : <p>
            {first} sees this on “Pick your profile picture” as the first choice after “Upload your own”. Choosing it
            makes it their profile picture; they can still pick any other.
          </p>}
          <p className="founder-picture__hint">Paste or upload a JPG, PNG or WebP. It will be cropped to a 360 px square.</p>
        </div>
      </div>
      <input
        ref={input}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        hidden
        disabled={locked}
        aria-label="Picture file for the Founder"
        onChange={event => {
          const file = event.target.files?.[0];
          event.target.value = '';
          if (file) void change(file);
        }}
      />
      <label className="founder-picture__paste">
        <span>Paste a picture or image link</span>
        <input type="text" value={link} disabled={locked} placeholder="Paste here" autoComplete="off"
          onChange={event => setLink(event.target.value)}
          onKeyDown={event => {
            if (event.key !== 'Enter') return;
            event.preventDefault();
            if (link.trim()) void change(link.trim());
          }}
        />
      </label>
      <div className="record-group__footer">
        {link.trim() && <button type="button" disabled={locked} onClick={() => void change(link.trim())}>Use this picture</button>}
        <button type="button" disabled={locked} onClick={() => input.current?.click()}>
          {busy === 'upload' ? 'Preparing…' : picture ? 'Replace picture' : 'Upload picture'}
        </button>
        {picture ? (
          <button type="button" disabled={locked} onClick={() => void change(null)}>
            {busy === 'remove' ? 'Removing…' : 'Remove picture'}
          </button>
        ) : null}
        {note ? <small role="status" className={note.bad ? 'founder-picture__bad' : undefined}>{note.text}</small> : null}
        {readError && !note && <small role="alert" className="founder-picture__bad">{readError}</small>}
      </div>
    </section>
  );
}
