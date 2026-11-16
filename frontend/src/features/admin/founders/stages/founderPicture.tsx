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

const PHOTO_TYPES = /^image\/(png|jpeg|webp)$/;

export function FounderPictureSuggestion({ draftId, founderName }: { draftId: string | null; founderName: string }) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  /** `undefined` while the saved picture is read. */
  const [picture, setPicture] = useState<string | null | undefined>(undefined);
  const [busy, setBusy] = useState<'upload' | 'remove' | null>(null);
  const [note, setNote] = useState<{ text: string; bad: boolean } | null>(null);

  useEffect(() => {
    if (!draftId) return;
    let cancelled = false;
    setPicture(undefined);
    fetchAvatarSuggestion(draftId).then(
      (view) => { if (!cancelled) setPicture(view.avatarSuggestion); },
      (e: unknown) => {
        if (cancelled) return;
        setPicture(null);
        setNote({ text: refusalLine(asRequestError(e)) ?? 'The saved picture could not be read. Reload to try again.', bad: true });
      },
    );
    return () => { cancelled = true; };
  }, [draftId]);

  if (!draftId) return null;
  const first = founderName.trim().split(/\s+/)[0] || 'The Founder';
  const initials = founderName.trim().split(/\s+/).slice(0, 2).map((part) => part[0]?.toUpperCase() ?? '').join('') || '?';

  async function upload(file: File | undefined) {
    if (!file || !draftId) return;
    if (!PHOTO_TYPES.test(file.type)) {
      setNote({ text: 'Choose a JPG, PNG or WebP photo.', bad: true });
      return;
    }
    setBusy('upload');
    setNote(null);
    let image: string;
    try {
      image = await squareImage(file);
    } catch {
      setNote({ text: 'That file could not be opened as a photo. Try a JPG, PNG or WebP.', bad: true });
      setBusy(null);
      return;
    }
    try {
      const saved = await saveAvatarSuggestion(draftId, image);
      setPicture(saved.avatarSuggestion);
      setNote({ text: `Saved. ${first} sees it first after “Upload your own”.`, bad: false });
    } catch (e: unknown) {
      setNote({ text: refusalLine(asRequestError(e)) ?? 'The picture could not be saved. Nothing has changed.', bad: true });
    } finally {
      setBusy(null);
    }
  }

  async function remove() {
    if (!draftId) return;
    setBusy('remove');
    setNote(null);
    try {
      const saved = await removeAvatarSuggestion(draftId);
      setPicture(saved.avatarSuggestion);
      setNote({ text: `Removed. ${first} sees only their own upload and Proovd’s avatars.`, bad: false });
    } catch (e: unknown) {
      setNote({ text: refusalLine(asRequestError(e)) ?? 'The picture could not be removed. Nothing has changed.', bad: true });
    } finally {
      setBusy(null);
    }
  }

  return (
    <section className="record-group founder-picture" aria-labelledby={`${id}-title`}>
      <header>
        <h2 id={`${id}-title`}>Profile picture for the Founder</h2>
        <span>{picture === undefined ? 'Reading…' : picture ? 'Ready for the Founder' : 'None yet'}</span>
      </header>
      <div className="founder-picture__body">
        <div className={`founder-picture__preview${picture ? ' is-set' : ''}`}>
          {picture ? <img src={picture} alt={`The picture prepared for ${first}`} /> : <span aria-hidden="true">{initials}</span>}
        </div>
        <div className="founder-picture__copy">
          <p>
            {first} sees this on “Pick your profile picture” as the first choice after “Upload your own”. Choosing it
            makes it their profile picture; they can still pick any other.
          </p>
          <p className="founder-picture__hint">JPG, PNG or WebP. It is cropped to the middle square and sized to 360 px before it is saved.</p>
        </div>
      </div>
      <input
        ref={input}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        hidden
        aria-label="Picture file for the Founder"
        onChange={(e) => { void upload(e.target.files?.[0]); e.target.value = ''; }}
      />
      <div className="record-group__footer">
        <button type="button" disabled={busy !== null || picture === undefined} onClick={() => input.current?.click()}>
          {busy === 'upload' ? 'Saving…' : picture ? 'Replace picture' : 'Upload picture'}
        </button>
        {picture ? (
          <button type="button" disabled={busy !== null} onClick={() => void remove()}>
            {busy === 'remove' ? 'Removing…' : 'Remove picture'}
          </button>
        ) : null}
        {note ? <small role="status" className={note.bad ? 'founder-picture__bad' : undefined}>{note.text}</small> : null}
      </div>
    </section>
  );
}
