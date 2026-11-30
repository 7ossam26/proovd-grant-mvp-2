import { useLayoutEffect, useRef, useState, type FormEvent } from 'react';
import { useParams } from 'react-router';
import { stageRelayIn } from '../../components/anim.js';
import { CreatorPhoto, InviteGate, InviteHeader, PlatformIcon, inviteGsap, useLeave } from './InviteChrome.js';
import { keyboardLift } from '../founder-flow/keyboardLift.js';
import { PageRail } from '../founder/FounderHomePageRail.js';
import {
  INVITE_PLATFORMS,
  audienceWord,
  invitePath,
  platformLabel,
  useInvite,
  type Invite,
  type InviteProfile,
} from './invite.js';

/**
 * How we have the Creator on file: their photo, handle, platform, audience and
 * what their content is about, prefilled from the invitation. Confirm moves on;
 * edit opens the same card as fields, and Done saves what changed.
 */
export function ProfileStep() {
  const { token = '' } = useParams();
  const gate = useInvite(token);
  return <InviteGate {...gate} stage="before-account" subject="how we have you on file">
    {ready => <ProfileScreen invite={ready} />}
  </InviteGate>;
}

type Draft = Pick<InviteProfile, 'handle' | 'platform' | 'audience' | 'bio'>;
const draftOf = (profile: InviteProfile): Draft => ({ handle: profile.handle, platform: profile.platform, audience: profile.audience, bio: profile.bio });

function ProfileScreen({ invite }: { invite: Invite }) {
  const leave = useLeave();
  const root = useRef<HTMLElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const card = useRef<HTMLElement>(null);
  const handleField = useRef<HTMLInputElement>(null);
  const [profile, setProfile] = useState(invite.profile);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<Draft>(() => draftOf(invite.profile));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const first = useRef(true);

  useLayoutEffect(() => stageRelayIn(stage.current, 1, ['photo', 'card', 'cta']), []);
  // Phones: the field being typed in stays above the keyboard, as in the founder flow.
  useLayoutEffect(() => keyboardLift(root.current), []);
  // Fits the window (2026-11-29): a long bio made the page taller than the window and Confirm fell off its foot.
  // Every size on the stage is in its own width, so its height goes with its width: narrow it until it fits.
  useLayoutEffect(() => {
    const page = root.current;
    const node = stage.current;
    if (!page || !node) return;
    const fit = () => {
      node.style.width = '';
      if (window.matchMedia?.('(max-width:700px)').matches) return;
      const style = getComputedStyle(page);
      const room = page.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom);
      const tall = node.offsetHeight;
      if (room > 0 && tall > room) node.style.width = `${Math.floor((node.offsetWidth * room) / tall)}px`;
    };
    fit();
    const watch = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(fit);
    watch?.observe(page);
    void document.fonts?.ready.then(fit);
    return () => watch?.disconnect();
  }, [editing, profile.bio]);

  // Swapping between the card and its fields: the new one's lines settle in, top to bottom.
  useLayoutEffect(() => {
    if (first.current) { first.current = false; return; }
    // A phone opens the fields without the keyboard over half of them: whichever is wrong is the one to tap.
    if (editing && !window.matchMedia?.('(max-width: 700px)').matches) handleField.current?.focus();
    const gsap = inviteGsap();
    const lines = card.current ? Array.from(card.current.children) : [];
    if (!gsap || !lines.length) return;
    gsap.fromTo(lines, { y: 14, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 0.45, ease: 'power3.out', stagger: 0.05, clearProps: 'transform,opacity,visibility' });
    const cta = stage.current?.querySelector('[data-stage-anim="cta"]');
    if (cta && !editing) gsap.fromTo(cta, { y: 18, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 0.5, ease: 'power3.out', delay: 0.15, clearProps: 'transform,opacity,visibility' });
  }, [editing]);

  const word = audienceWord(editing ? draft.platform : profile.platform);

  const startEditing = () => { setDraft(draftOf(profile)); setError(null); setEditing(true); };

  async function done(event: FormEvent) {
    event.preventDefault();
    if (saving) return;
    if (!draft.handle.replace(/^@/, '').trim()) { setError('Add the handle people find you by.'); return; }
    const changed = (Object.keys(draft) as (keyof Draft)[]).filter(key => (draft[key] ?? '') !== (profile[key] ?? ''));
    if (!changed.length) { setEditing(false); return; }
    const handle = draft.handle.trim().startsWith('@') ? draft.handle.trim() : `@${draft.handle.trim()}`;
    const patch: Partial<InviteProfile> = Object.fromEntries(changed.map(key => [key, key === 'handle' ? handle : draft[key]]));
    // The audience's word follows the platform, so a new platform re-saves the figure under it.
    if (patch.platform !== undefined && patch.audience === undefined) patch.audience = draft.audience;
    setSaving(true);
    setError(null);
    try {
      const saved = await invite.save(patch);
      setProfile({ ...saved, photo: profile.photo });
      setEditing(false);
    } catch {
      setError('We couldn’t save that. Check your connection and try again.');
    } finally {
      setSaving(false);
    }
  }

  return <main className="ci-page ci-profile" ref={root} data-editing={editing || undefined}>
    <PageRail />
    <InviteHeader />
    <div className="ci-profile__stage" ref={stage} data-page-stage>
      <div className="ci-profile__grid">
        <div className="ci-profile__photo" data-stage-anim="photo"><CreatorPhoto invite={{ ...invite, profile }} /></div>
        {editing ? <form className="ci-profile__card ci-profile__card--edit" data-kb-group data-stage-anim="card" ref={el => { card.current = el; }} onSubmit={event => void done(event)} noValidate>
          <h1 className="ci-profile__kicker">Tell us what we got wrong</h1>
          <div className="ci-profile__who">
            <input ref={handleField} className="ci-profile__field ci-profile__field--handle" aria-label="Your handle" autoComplete="off" autoCapitalize="none" spellCheck={false} enterKeyHint="done" value={draft.handle} onChange={event => setDraft({ ...draft, handle: event.target.value })} />
            <label className="ci-profile__select">
              <svg className="ci-profile__chevron" viewBox="0 0 24 24" aria-hidden="true"><path d="m5 9 7 7 7-7" /></svg>
              <PlatformIcon platform={draft.platform} />
              <select aria-label="Where you post" value={draft.platform ?? ''} onChange={event => setDraft({ ...draft, platform: event.target.value || null })}>
                {!draft.platform && <option value="">Choose</option>}
                {INVITE_PLATFORMS.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}
              </select>
            </label>
          </div>
          <div className="ci-profile__count">
            <input className="ci-profile__field ci-profile__field--count" aria-label={`Your ${word.toLowerCase()}`} inputMode="text" autoComplete="off" spellCheck={false} enterKeyHint="done" placeholder="0" value={draft.audience} onChange={event => setDraft({ ...draft, audience: event.target.value.toUpperCase() })} />
            <span aria-hidden="true">{word}</span>
          </div>
          <textarea className="ci-profile__field ci-profile__field--bio" aria-label="What your content is about" placeholder="What your content is about" value={draft.bio} onChange={event => setDraft({ ...draft, bio: event.target.value })} />
          {error && <p className="ci-profile__error" role="alert">{error}</p>}
          <button type="submit" className="ci-profile__done" aria-busy={saving || undefined}>{saving ? 'Saving…' : <>Done<span className="sr-only"> editing</span></>}</button>
        </form> : <section className="ci-profile__card" data-stage-anim="card" ref={el => { card.current = el; }} aria-labelledby="ci-profile-heading">
          <h1 className="ci-profile__kicker" id="ci-profile-heading">This is how we have you on file</h1>
          <div className="ci-profile__who">
            <p className="ci-profile__handle">{profile.handle || 'Your handle'}</p>
            <span className="ci-profile__platform"><PlatformIcon platform={profile.platform} />{platformLabel(profile.platform)}</span>
          </div>
          <p className="ci-profile__audience">{profile.audience ? `${profile.audience} ${word}` : `${word} not on file`}</p>
          {profile.bio && <p className="ci-profile__bio">{profile.bio}</p>}
          <button type="button" className="ci-profile__edit" onClick={startEditing}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25Zm17.71-10.2a1 1 0 0 0 0-1.41l-2.34-2.34a1 1 0 0 0-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83Z" /></svg>
            edit
          </button>
        </section>}
      </div>
      {!editing && <button type="button" className="ci-profile__confirm" data-stage-anim="cta" onClick={() => leave(stage.current, invitePath('email', invite.token))}>Confirm<span className="sr-only"> my profile</span></button>}
    </div>
  </main>;
}
