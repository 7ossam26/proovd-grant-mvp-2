/**
 * Add affiliate — puts one person on Proovd's list (2026-11-16).
 *
 * Name, handle and email are needed; the rest is what the affiliate sees
 * prefilled on "How we have you on file" and can correct there. Adding someone
 * sets them for no Founder: that happens on a Founder's Application review, or
 * from the affiliate's own record.
 */

import { useState, type FormEvent } from 'react';
import { CREATOR_CHANNEL_TILES } from '@proovd/shared';
import { AdminRequestError } from '../api.js';
import { Overlay } from '../founders/dialogs/Overlay.js';
import { createAffiliate, type NewAffiliate } from './api.js';

const EMAIL = /^\S+@\S+\.\S+$/;

interface Props {
  /** Called with the new affiliate's id once the server has recorded them. */
  onCreated: (prospectId: string, name: string) => void;
  onClose: () => void;
}

export function AddAffiliateDialog({ onCreated, onClose }: Props) {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = new FormData(event.currentTarget);
    const read = (key: string) => String(form.get(key) ?? '').trim();

    const input: NewAffiliate = {
      legalName: read('name'),
      publicHandle: read('handle'),
      email: read('email'),
    };
    if (!input.legalName || !input.publicHandle || !EMAIL.test(input.email)) {
      setProblem('Name, handle and a valid email are needed.');
      return;
    }
    const platform = read('platform');
    const channelReference = read('channel');
    const audienceSize = read('audience');
    const audienceNiche = read('niche');
    const bio = read('bio');
    if (platform) input.platform = platform;
    if (channelReference) input.channelReference = channelReference;
    if (audienceSize) input.audienceSize = audienceSize;
    if (audienceNiche) input.audienceNiche = audienceNiche;
    if (bio) input.bio = bio;

    setBusy(true);
    setProblem(null);
    try {
      const created = await createAffiliate(input);
      onCreated(created.prospectId, input.legalName);
    } catch (caught: unknown) {
      if (!(caught instanceof AdminRequestError)) throw caught;
      const { title, whatHappened, next } = caught.detail;
      setProblem([title, whatHappened, next].filter(Boolean).join(' — '));
      setBusy(false);
    }
  }

  return (
    <Overlay label="Add affiliate" onClose={onClose}>
      <form className="create-founder-form add-affiliate-form" onSubmit={submit} noValidate>
        <p className="dialog-kicker">New affiliate</p>
        <h2>Add affiliate</h2>

        <div className="form-grid">
          <label>
            <span>Name</span>
            <input required placeholder="Maya Lin" name="name" autoComplete="off" />
          </label>
          <label>
            <span>Email</span>
            <input required placeholder="maya@example.com" type="email" name="email" autoComplete="off" />
          </label>
          <label>
            <span>Handle</span>
            <input required placeholder="@mayaspeaks" name="handle" autoComplete="off" />
          </label>
          <label>
            <span>Channel</span>
            <select name="platform" defaultValue="">
              <option value="">Not recorded</option>
              {CREATOR_CHANNEL_TILES.map((tile) => (
                <option key={tile.id} value={tile.id}>
                  {tile.label}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span>Audience size</span>
            <input placeholder="250K subscribers" name="audience" autoComplete="off" />
          </label>
          <label>
            <span>Audience niche</span>
            <input placeholder="Finance for students" name="niche" autoComplete="off" />
          </label>
          <label>
            <span>Channel link</span>
            <input placeholder="https://youtube.com/@mayaspeaks" name="channel" autoComplete="off" />
          </label>
          <label>
            <span>Bio</span>
            <textarea rows={3} placeholder="What they make, in a line or two" name="bio" />
          </label>
        </div>

        <p className="form-note">
          Adding an affiliate sets them for no Founder yet. Set them for one on that Founder’s
          Application review, or from the affiliate’s own record.
        </p>

        {problem ? (
          <p className="form-note" role="alert">
            <strong>{problem}</strong>
          </p>
        ) : null}

        <div className="dialog-actions">
          <button type="button" onClick={onClose}>
            Cancel
          </button>
          <button className="primary" type="submit" disabled={busy}>
            {busy ? 'Adding…' : 'Add affiliate'}
          </button>
        </div>
      </form>
    </Overlay>
  );
}
