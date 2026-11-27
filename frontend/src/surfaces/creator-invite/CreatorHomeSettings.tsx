import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { squarePhoto } from '../founder-flow/squarePhoto.js';
import { HomePanel } from '../founder/FounderHomePanel.js';
import { useSignOut } from '../../lib/useSignOut.js';
import type { HeadPanel } from '../founder/home-kit.js';
import { audienceWord, forgetAccount, type InviteDetails, type InviteProfile } from './invite.js';
// The fields are the invite flow's own, as the Founder's settings use them (FounderHomeSettings).
import '../founder-flow/details.css';

/*
 * The Creator's settings, behind their picture in the head (2026-11-20; the
 * owner: "make sure the affiliate can sign out and has settings as well"). The
 * Founder's panel, with what a Creator has: their picture, and the handle,
 * audience and bio a Founder reads about them (the "how we have you on file"
 * screen of their invitation, which says these are changed from the homepage);
 * and the way out. Each thing is kept as it is changed: there is no Save to
 * forget. Their name and their email are shown, never changed here.
 */

type Field = 'handle' | 'audience' | 'bio';
type Place = Field | 'photo';
type Saved = 'idle' | 'saving' | 'saved';

/** What each field is called when it is said to be wrong. */
const CALLED: Record<Field, string> = { handle: 'Your handle', audience: 'Your audience', bio: 'Your bio' };
/** The most each takes; the audience's is its figure alone (`250K`), which is kept with its word after it. */
export const SETTINGS_MOST: Record<Field, number> = { handle: 64, audience: 24, bio: 600 };

export function CreatorHomeSettings({ open, onClosed, anchor, picture, profile, sample, onChange }: HeadPanel & {
  profile: InviteProfile;
  /** The sample's and a practice run's: kept for the visit only, and said so. */
  sample: boolean;
  /** Keeps what changed. Rejects with words to show when it could not be kept. */
  onChange: (patch: InviteDetails) => Promise<void>;
}) {
  const signOut = useSignOut('/signin', forgetAccount);
  const [typed, setTyped] = useState<Record<Field, string>>({ handle: '', audience: '', bio: '' });
  const [saved, setSaved] = useState<Saved>('idle');
  const [problem, setProblem] = useState<{ at: Place; words: string } | null>(null);
  const file = useRef<HTMLInputElement>(null);
  const saves = useRef(0);

  // What is on record fills the fields as the panel opens, and again whenever it changes there.
  useEffect(() => {
    if (!open) return;
    setTyped({ handle: profile.handle, audience: profile.audience, bio: profile.bio });
    // Typing is never overwritten: only a fresh opening or a kept change fills them.
  }, [open, profile.handle, profile.audience, profile.bio]);
  useEffect(() => {
    if (open) return;
    setSaved('idle');
    setProblem(null);
  }, [open]);

  const keep = async (at: Place, work: () => Promise<void>) => {
    const mine = ++saves.current;
    setSaved('saving');
    setProblem(current => (current?.at === at ? null : current));
    try {
      await work();
      if (mine === saves.current) setSaved('saved');
    } catch (error) {
      if (mine === saves.current) setSaved('idle');
      setProblem({ at, words: error instanceof Error && error.message ? error.message : 'That could not be saved. Nothing has changed.' });
    }
  };

  const keepText = (at: Field, entered: string) => {
    const value = entered.trim();
    if (value === profile[at]) return;
    // What a Founder reads about them is never left blank: the field goes back to what is on record.
    if (!value) {
      setTyped(current => ({ ...current, [at]: profile[at] }));
      setProblem({ at, words: `${CALLED[at]} can’t be left empty.` });
      return;
    }
    void keep(at, () => onChange({ [at]: value }));
  };

  const pickPhoto = async (event: ChangeEvent<HTMLInputElement>) => {
    const chosen = event.target.files?.[0];
    event.target.value = '';
    if (!chosen) return;
    await keep('photo', async () => {
      let photo: string;
      try {
        photo = await squarePhoto(chosen);
      } catch {
        throw new Error('That picture could not be read. Try a JPG, PNG or WebP photo.');
      }
      await onChange({ photo });
    });
  };

  const said = (at: Place) => (problem?.at === at ? <span role="alert" className="ff-birthday__error">{problem.words}</span> : null);
  const type = (at: Field) => (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const value = event.target.value;
    setTyped(current => ({ ...current, [at]: value }));
  };

  return <HomePanel
    open={open}
    anchor={anchor}
    kind="me"
    title="Settings"
    mark={<img src={picture} alt="" />}
    closeLabel="Close settings"
    onClosed={onClosed}
  >
    <div className="home-panel__body home-set">
      <div className="home-set__who" data-panel-row>
        {profile.firstName && <p className="home-set__name">{profile.firstName}</p>}
        {profile.email && <p className="home-set__name">{profile.email}</p>}
        <button type="button" className="home-set__link" onClick={() => file.current?.click()}>Change picture</button>
        <input ref={file} type="file" accept="image/png,image/jpeg,image/webp,image/*" hidden aria-label="Your picture" onChange={event => void pickPhoto(event)} />
        {said('photo')}
      </div>

      <label className="home-set__field" data-panel-row>
        <span className="home-set__label">Handle</span>
        <input
          className="ff-birthday__field home-set__input"
          value={typed.handle}
          maxLength={SETTINGS_MOST.handle}
          autoCapitalize="none"
          autoComplete="off"
          spellCheck={false}
          enterKeyHint="done"
          placeholder="@yourhandle"
          onChange={type('handle')}
          onBlur={event => keepText('handle', event.currentTarget.value)}
          onKeyDown={event => { if (event.key === 'Enter') event.currentTarget.blur(); }}
        />
        {said('handle')}
      </label>

      <label className="home-set__field" data-panel-row>
        <span className="home-set__label">{audienceWord(profile.platform)}</span>
        <input
          className="ff-birthday__field home-set__input"
          value={typed.audience}
          maxLength={SETTINGS_MOST.audience}
          autoComplete="off"
          enterKeyHint="done"
          placeholder="250K"
          onChange={type('audience')}
          onBlur={event => keepText('audience', event.currentTarget.value)}
          onKeyDown={event => { if (event.key === 'Enter') event.currentTarget.blur(); }}
        />
        {said('audience')}
      </label>

      <label className="home-set__field" data-panel-row>
        <span className="home-set__label">Bio</span>
        <textarea
          className="ff-birthday__field home-set__input ci-set__bio"
          value={typed.bio}
          maxLength={SETTINGS_MOST.bio}
          rows={4}
          placeholder="What you make, and who for"
          onChange={type('bio')}
          onBlur={event => keepText('bio', event.currentTarget.value)}
        />
        {said('bio')}
      </label>
    </div>

    <div className="home-panel__foot" data-panel-row>
      <button type="button" className="home-set__link" disabled={signOut.pending} onClick={() => void signOut.submit()}>
        {signOut.pending ? 'Signing out…' : 'Sign out'}
      </button>
      {signOut.error && <p role="alert">{signOut.error}</p>}
      <span className={`home-shop-bar__saved${saved === 'saved' ? ' is-saved' : ''}`} role="status">
        {saved === 'saved' && <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5" /></svg>}
        {saved === 'saved' ? 'Saved' : saved === 'saving' ? 'Saving…' : sample ? 'Example details' : ''}
      </span>
    </div>
  </HomePanel>;
}
