/**
 * Create Founder — Spec §7's first act.
 *
 * Name, email, business, phone, location (the fifty states plus Washington,
 * DC) and owner. There is no campaign-type field: every new Founder starts on
 * an Idea campaign, which `Directory` sets as the draft's path after creation.
 *
 * ── The client check is a courtesy, never the gate ──────────────────────────
 * `POST /api/admin/founders` requires `legalName` and `email` and refuses
 * either blank by name. This form additionally requires a business, because the
 * reference does — and that requirement has no server behind it, so it is
 * enforced here in the open and named as such in the report, rather than
 * pretended to be a rule the record keeps. §1.1's rule holds either way: the
 * frontend decides what to render, the server decides what is allowed.
 *
 * ── Two fields the create route does not carry ──────────────────────────────
 * §7 splits into two acts and this route is the first: writing down a person
 * somebody met off-platform. Business and location belong to the profile, so
 * they are written straight after through the §25.6 field route, which records
 * actor, prior value, new value and time for each. The campaign path belongs to
 * the DRAFT, not the person, and §9 keeps it changeable until vetting is
 * submitted — a third subject, and a third route.
 *
 * ── The owner is picked from the team ──────────────────────────────────────
 * `founder_prospects.internal_owner` is still free text on the server and no
 * roster endpoint exists, so the team's names live in `FOUNDER_OWNERS` below.
 * Records created before this list keep whatever owner text they already have.
 */

import { useState, type FormEvent } from 'react';
import { FounderPhoneInput, PHONE_SHORT, founderPhone } from './FounderPhoneInput.js';
import { AdminRequestError } from './api.js';
import { US_LOCATIONS } from './us-locations.js';
import { Overlay } from './dialogs/Overlay.js';
import { FounderPictureField } from './stages/founderPicture.js';

/** The reference's own `wg` check, verbatim. */
const EMAIL = /^\S+@\S+\.\S+$/;

export interface CreateFounderValues {
  picture: string | null;
  name: string;
  email: string;
  company: string;
  phone: string;
  location: string;
  owner: string;
}

/** The people who can own a Founder record, in the order the team lists them. */
export const FOUNDER_OWNERS = ['Seif', 'Ziad', 'Hoss', 'Me5a'] as const;

interface Props {
  onSubmit: (values: CreateFounderValues) => Promise<void>;
  onClose: () => void;
  /** The reference's `$("Name, business and a valid email are required")`. */
  onRefuse: (message: string) => void;
}

export function CreateFounderDialog({ onSubmit, onClose, onRefuse }: Props) {
  const [busy, setBusy] = useState(false);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [phoneError, setPhoneError] = useState('');
  const [picture, setPicture] = useState<string | null>(null);
  const [pendingPicture, setPendingPicture] = useState(false);
  const [error, setError] = useState<AdminRequestError | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || pendingPicture) return;

    const form = new FormData(event.currentTarget);
    const read = (key: string) => String(form.get(key) ?? '').trim();

    const values: CreateFounderValues = {
      picture,
      name: read('name'),
      email: read('email'),
      company: read('company'),
      phone: founderPhone(phone),
      location: read('location'),
      owner: read('owner'),
    };

    // The box takes nothing a number can't be, so the one way left to be wrong is stopping part way.
    if (phone && phone.length !== 10) {
      setPhoneError(PHONE_SHORT);
      return;
    }
    if (!values.name || !values.company || !EMAIL.test(values.email)) {
      onRefuse('Name, business and a valid email are required');
      return;
    }

    setBusy(true);
    setError(null);
    try {
      await onSubmit(values);
    } catch (caught: unknown) {
      // The server already answers §27.1's six questions; rendering its own
      // words rather than a paraphrase is the rule this panel follows.
      if (caught instanceof AdminRequestError) setError(caught);
      else throw caught;
      setBusy(false);
    }
  }

  return (
    <Overlay label="Create Founder" onClose={onClose}>
      <form className="create-founder-form" onSubmit={handleSubmit}>
        <p className="dialog-kicker">New Founder</p>
        <h2>Create Founder</h2>

        <div className="form-grid">
          <label>
            <span>Founder name</span>
            {/* Somebody else's details: a phone must not offer the Admin's own, and each field asks for
                the keyboard that suits it. */}
            <input
              required
              placeholder="Maya Hassan"
              name="name"
              value={name}
              onChange={event => setName(event.target.value)}
              autoComplete="off"
              autoCapitalize="words"
            />
          </label>
          <label>
            <span>Email</span>
            <input
              required
              placeholder="maya@example.com"
              type="email"
              name="email"
              inputMode="email"
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
            />
          </label>
          <label>
            <span>Business</span>
            <input required placeholder="Maya Labs" name="company" autoComplete="off" />
          </label>
          <div>
            <label htmlFor="new-founder-phone">Phone</label>
            {/* Only a US or Canada number goes in, and it may stay empty (2026-11-30). */}
            <FounderPhoneInput id="new-founder-phone" hintId="founder-phone-hint" digits={phone} problem={phoneError}
              onDigits={digits => { setPhone(digits); setPhoneError(''); }} />
          </div>
          <label>
            <span>Location</span>
            <input
              list="us-state-options"
              autoComplete="off"
              placeholder="Start typing a city or state"
              name="location"
            />
            <datalist id="us-state-options">
              {US_LOCATIONS.map((location) => (
                <option key={location} value={location} />
              ))}
            </datalist>
          </label>
          <label>
            <span>Owner</span>
            <select name="owner" defaultValue={FOUNDER_OWNERS[0]}>
              {FOUNDER_OWNERS.map((owner) => (
                <option key={owner} value={owner}>
                  {owner}
                </option>
              ))}
            </select>
          </label>
        </div>

        <FounderPictureField
          creating
          founderName={name}
          picture={picture}
          onChange={setPicture}
          disabled={busy}
          onPendingChange={setPendingPicture}
        />

        <p className="form-note">
          A separate campaign record opens in Invite. Complete its invitation and onboarding fields,
          then use Send invite when you are ready.
        </p>

        {error ? (
          <p className="form-note" role="alert">
            <strong>{error.detail.title}</strong>
            {error.detail.whatHappened ? ` ${error.detail.whatHappened}` : ''}
            {error.detail.next ? ` ${error.detail.next}` : ''}
          </p>
        ) : null}

        <div className="dialog-actions">
          <button type="button" onClick={onClose}>
            Cancel
          </button>
          <button className="primary" type="submit" disabled={busy || pendingPicture}>
            {busy ? 'Creating…' : 'Create Founder'}
          </button>
        </div>
      </form>
    </Overlay>
  );
}
