import { useEffect, useRef, useState, type ChangeEvent, type RefObject } from 'react';
import { FOUNDER_NOTIFICATION_GROUPS, type FounderNotificationGroup } from '@proovd/shared';
import { DateWheelSheet, daysIn, type WheelDate } from '../founder-flow/DateWheelSheet.js';
import { squarePhoto } from '../founder-flow/squarePhoto.js';
import { HomePanel } from './FounderHomePanel.js';
import { useHomeAccount } from './home-account.js';
import type { FounderDetailsPatch } from './api.js';
// The fields are the invite flow's own: the birthdate field, and the wheels it opens.
import '../founder-flow/details.css';
// The checkbox and the "Saved" tick are Manage Shop's (founder-shop.css). That sheet comes with the homepage itself
// (FounderHomeShop); it is not imported again here, which would move it ahead of the others.

/*
 * The Founder's settings, behind their picture in the head: what they can
 * change about themselves (their picture, username, phone and birthdate, the
 * same record the invite flow fills in), which kinds of news reach their bell,
 * and the way out. Each thing is kept as it is changed, the way the invite
 * flow keeps it: there is no Save to forget.
 */

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const FIRST_YEAR = 1940;

/** `1998-03-12` → `March 12, 1998`, as the invite flow writes a birthdate. */
export function birthdateWords(value: string | null): string | null {
  const [year, month, day] = value?.split('-') ?? [];
  if (!year || !month || !day || !MONTHS[Number(month) - 1]) return null;
  return `${MONTHS[Number(month) - 1]} ${Number(day)}, ${year}`;
}

type Saved = 'idle' | 'saving' | 'saved';

export function HomeSettings({ open, onClosed, anchor, picture }: {
  open: boolean;
  onClosed: () => void;
  anchor: RefObject<HTMLButtonElement | null>;
  /** The picture the head shows, drawn again over it. */
  picture: string;
}) {
  const account = useHomeAccount();
  const details = account?.details ?? null;
  const [username, setUsername] = useState('');
  const [phone, setPhone] = useState('');
  const [sheet, setSheet] = useState(false);
  const [saved, setSaved] = useState<Saved>('idle');
  const [problem, setProblem] = useState<{ at: 'username' | 'phone' | 'dateOfBirth' | 'avatar' | 'news'; words: string } | null>(null);
  const file = useRef<HTMLInputElement>(null);
  const birthdate = useRef<HTMLButtonElement>(null);
  const saves = useRef(0);

  // What is on record fills the fields as the panel opens, and again whenever it is read afresh.
  useEffect(() => {
    if (!open) return;
    setUsername(details?.username ?? '');
    setPhone(details?.phone ?? '');
    // Typing is never overwritten: only a fresh read or a fresh opening fills them.
  }, [open, details?.username, details?.phone]);
  useEffect(() => {
    if (open) return;
    setSaved('idle');
    setProblem(null);
    setSheet(false);
  }, [open]);

  if (!account) return null;

  const keep = async (at: NonNullable<typeof problem>['at'], work: () => Promise<void>) => {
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
  const keepDetail = (at: 'username' | 'phone' | 'dateOfBirth' | 'avatar', patch: FounderDetailsPatch) => keep(at, () => account.saveDetails(patch));

  const keepText = (at: 'username' | 'phone', typed: string) => {
    const value = typed.trim() || null;
    if (value === (details?.[at] ?? null)) return;
    void keepDetail(at, { [at]: value });
  };

  const pickPhoto = async (event: ChangeEvent<HTMLInputElement>) => {
    const chosen = event.target.files?.[0];
    event.target.value = '';
    if (!chosen) return;
    await keep('avatar', async () => {
      let photo: string;
      try {
        photo = await squarePhoto(chosen);
      } catch {
        throw new Error('That picture could not be read. Try a JPG, PNG or WebP photo.');
      }
      await account.saveDetails({ avatar: photo });
    });
  };

  const today = new Date();
  const latestYear = today.getFullYear() - 18;
  const adult = (date: WheelDate) => new Date(Number(date.year) + 18, Number(date.month) - 1, Number(date.day)) <= today;
  const [year, month, day] = details?.dateOfBirth?.split('-') ?? [];
  const start: WheelDate = year && month && day ? { year, month, day } : { year: String(latestYear - 10), month: '01', day: '01' };
  if (Number(start.day) > daysIn(start.year, start.month)) start.day = String(daysIn(start.year, start.month)).padStart(2, '0');
  const born = birthdateWords(details?.dateOfBirth ?? null);

  const said = (at: NonNullable<typeof problem>['at']) => (problem?.at === at ? <span role="alert" className="ff-birthday__error">{problem.words}</span> : null);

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
        {details?.name && <p className="home-set__name">{details.name}</p>}
        <button type="button" className="home-set__link" onClick={() => file.current?.click()}>Change picture</button>
        <input ref={file} type="file" accept="image/png,image/jpeg,image/webp,image/*" hidden aria-label="Your picture" onChange={event => void pickPhoto(event)} />
        {said('avatar')}
      </div>

      <label className="home-set__field" data-panel-row>
        <span className="home-set__label">Username</span>
        <input
          className="ff-birthday__field home-set__input"
          value={username}
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          placeholder="Choose a username"
          onChange={event => setUsername(event.target.value)}
          onBlur={event => keepText('username', event.currentTarget.value)}
          onKeyDown={event => { if (event.key === 'Enter') event.currentTarget.blur(); }}
        />
        {said('username')}
      </label>

      <label className="home-set__field" data-panel-row>
        <span className="home-set__label">Phone</span>
        <input
          className="ff-birthday__field home-set__input"
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          value={phone}
          placeholder="Your phone number"
          onChange={event => setPhone(event.target.value)}
          onBlur={event => keepText('phone', event.currentTarget.value)}
          onKeyDown={event => { if (event.key === 'Enter') event.currentTarget.blur(); }}
        />
        {said('phone')}
      </label>

      <div className="home-set__field" data-panel-row>
        <span className="home-set__label" id="home-set-birthdate">Birthdate</span>
        <button
          ref={birthdate}
          type="button"
          className="ff-birthday__field"
          aria-labelledby="home-set-birthdate home-set-birthdate-value"
          aria-haspopup="dialog"
          aria-expanded={sheet}
          data-placeholder={!born || undefined}
          onClick={() => setSheet(true)}
        >
          <span id="home-set-birthdate-value">{born ?? 'Select your birthdate'}</span>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><rect x="3.5" y="5" width="17" height="15.5" rx="3" /><path d="M3.5 10h17M8 3v4M16 3v4" /></svg>
        </button>
        {said('dateOfBirth')}
        <DateWheelSheet
          origin={birthdate}
          open={sheet}
          onOpenChange={setSheet}
          title="Your birthdate"
          initial={start}
          firstYear={FIRST_YEAR}
          lastYear={latestYear}
          problem={date => (adult(date) ? null : 'You must be at least 18.')}
          onSet={date => {
            setSheet(false);
            const value = `${date.year}-${date.month}-${date.day}`;
            if (value !== details?.dateOfBirth) void keepDetail('dateOfBirth', { dateOfBirth: value });
          }}
        />
      </div>

      <fieldset className="home-set__news" data-panel-row>
        <legend className="home-set__label">Notify me about</legend>
        {FOUNDER_NOTIFICATION_GROUPS.map(group => <label key={group.id} className="home-shop-update__email home-set__check">
          <input
            type="checkbox"
            checked={account.preferences[group.id]}
            onChange={event => void keep('news', () => account.setPreference(group.id as FounderNotificationGroup, event.target.checked))}
          />
          <span><b>{group.label}</b> {group.line}</span>
        </label>)}
        {said('news')}
      </fieldset>
    </div>

    <div className="home-panel__foot" data-panel-row>
      <button type="button" className="home-set__link" onClick={account.signOut}>Sign out</button>
      <span className={`home-shop-bar__saved${saved === 'saved' ? ' is-saved' : ''}`} role="status">
        {saved === 'saved' && <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5" /></svg>}
        {saved === 'saved' ? 'Saved' : saved === 'saving' ? 'Saving…' : account.sample ? 'Example details' : ''}
      </span>
    </div>
  </HomePanel>;
}
