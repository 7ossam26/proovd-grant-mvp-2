import { useId, useMemo, useState, type ReactNode } from 'react';
import { Dialog } from 'radix-ui';
import { PlatformIcon } from './InviteChrome.js';
import {
  POST_TIMES,
  addDays,
  byTime,
  campaignWindow,
  dateOf,
  dayOf,
  daysBetween,
  homePlatform,
  plannedPosts,
  platformWords,
  savePlannedPosts,
  suggestedPlan,
  timeLabel,
  weeksCovering,
  withPlan,
  type Day,
  type PlannedPost,
} from './content-calendar.js';
import type { Invite } from './invite.js';
import type { Pitch } from './pitches.js';
import './content-calendar.css';

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const;
type Run = { start: Day; close: Day } | null;

const longDay = (day: Day) => dateOf(day).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
const shortDay = (day: Day) => dateOf(day).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
const monthShort = (day: Day) => dateOf(day).toLocaleDateString('en-GB', { month: 'short' });
const fromToday = (day: Day, today: Day) => {
  const gap = daysBetween(today, day);
  if (gap === 0) return 'Today';
  if (gap === 1) return 'Tomorrow';
  if (gap === -1) return 'Yesterday';
  return gap > 0 ? `In ${gap} days` : `${-gap} days ago`;
};
/** A post in words: its own title if it has one, then when and where. */
const postWords = (post: PlannedPost) => `${post.title ? `“${post.title}”, ` : ''}post at ${timeLabel(post.time)} on ${platformWords(post.platform)}`;
/** A post as its buttons name it: by its own title, or as the post it is. */
const postName = (post: PlannedPost) => `${post.title ? `“${post.title}”` : 'the post'} at ${timeLabel(post.time)} on ${platformWords(post.platform)}`;
const capitalised = (words: string) => words.charAt(0).toUpperCase() + words.slice(1);

/**
 * A campaign's content calendar, small, under the Creator's posts: the weeks
 * from this one to its close, its run a mint ribbon along them and its close
 * flagged, the Creator's posts for it on their days, all on their own
 * platform. A day opens to what's planned on it, a post to plan and any
 * planned one to change, each with their own title and description if they
 * like; Plan my posts fills in a post every few days to the close. A campaign
 * that hasn't started shows the next two weeks.
 */
export function CampaignCalendar({ invite, pitch }: { invite: Invite; pitch: Pitch }) {
  const today = useMemo(() => dayOf(new Date()), []);
  const run = useMemo(() => campaignWindow(pitch, today), [pitch, today]);
  const platform = homePlatform(invite);
  const [opened, setOpened] = useState<Day | null>(null);
  const [posts, setPosts] = useState<readonly PlannedPost[]>(() => plannedPosts(invite));
  const [planned, setPlanned] = useState<{ added: number; before: readonly PlannedPost[] } | null>(null);
  const mine = useMemo(() => byTime(posts.filter(post => post.campaign === pitch.id)), [posts, pitch.id]);
  const days = useMemo(() => (run ? weeksCovering(run.close < today ? run.close : today, run.close) : weeksCovering(today, addDays(today, 13))), [run, today]);
  const live = Boolean(run && run.close >= today);
  const save = (next: readonly PlannedPost[]) => {
    setPosts(next);
    savePlannedPosts(invite, next);
  };
  const planAll = () => {
    // From today, or tomorrow once today's 6pm slot is close.
    const from = new Date().getHours() < 17 ? today : addDays(today, 1);
    const next = withPlan(posts, suggestedPlan(pitch, from, today, platform));
    setPlanned({ added: next.length - posts.length, before: posts });
    save(next);
  };
  const left = run ? daysBetween(today, run.close) : null;

  return <div className="ci-mcal">
    <div className="ci-mcal__bar">
      <p className="ci-mcal__sum">
        {run ? (left! > 0 ? `${left} days to go` : left === 0 ? 'Closes today' : 'Closed') : 'Starting soon'}
        <span>{run ? ` · closes ${shortDay(run.close)}` : ''} · {mine.length} post{mine.length === 1 ? '' : 's'} planned</span>
      </p>
      <div className="ci-mcal__actions">
        <button type="button" className="ci-mcal__plan" onClick={planAll} disabled={!live}>Plan my posts</button>
      </div>
    </div>
    <div className="ci-mcal__week" aria-hidden="true">{WEEKDAYS.map(name => <span key={name}>{name}</span>)}</div>
    <div className="ci-mcal__grid" role="group" aria-label={`${pitch.product}’s days`}>
      {days.map((day, index) => <Tile key={day} day={day} first={index === 0} today={today} run={run} posts={mine.filter(post => post.day === day)} onOpen={() => setOpened(day)} />)}
    </div>
    <p className="ci-mcal__note" role="status">{planned && <>
      {planned.added
        ? `Planned ${planned.added} post${planned.added === 1 ? '' : 's'} for ${pitch.product} on ${platformWords(platform)}, at 6pm every few days until it closes.`
        : 'Your plan’s already in.'}
      {planned.added > 0 && <button type="button" onClick={() => { save(planned.before); setPlanned(null); }}>Undo</button>}
    </>}</p>

    <Dialog.Root open={opened !== null} onOpenChange={open => { if (!open) setOpened(null); }}>
      <Dialog.Portal>
        <Dialog.Overlay className="ci-sheet__scrim" />
        <Dialog.Content className="ci-sheet" aria-describedby={undefined}>
          {opened && <DayPlan
            day={opened}
            today={today}
            pitch={pitch}
            run={run}
            posts={mine.filter(post => post.day === opened)}
            platform={platform}
            onSave={post => save(posts.some(item => item.id === post.id) ? posts.map(item => (item.id === post.id ? post : item)) : [...posts, post])}
            onRemove={post => save(posts.filter(item => item.id !== post.id))}
          />}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  </div>;
}

/** A day: its date, today's in a mint circle; the campaign's run along its foot; its close flagged; its posts. */
function Tile({ day, first, today, run, posts, onOpen }: { day: Day; first: boolean; today: Day; run: Run; posts: readonly PlannedPost[]; onOpen: () => void }) {
  const inRun = run ? run.start <= day && day <= run.close : day >= today;
  const label = [longDay(day), day === today ? 'today' : null, ...posts.map(postWords), run?.close === day ? 'it closes' : null].filter(Boolean).join(', ');
  return <button
    type="button"
    className="ci-mcal__day"
    data-past={day < today || undefined}
    data-today={day === today || undefined}
    data-off={!inRun || undefined}
    disabled={!inRun && !posts.length}
    aria-label={label}
    onClick={onOpen}
  >
    <span className="ci-mcal__date">{Number(day.slice(8))}{(first || day.endsWith('-01')) && <small>{monthShort(day)}</small>}</span>
    {run?.close === day && <span className="ci-mcal__closes">Closes</span>}
    {posts.length > 0 && <span className="ci-mcal__posts">
      {posts.map(post => <span key={post.id} className="ci-mcal__post" title={[post.title ?? 'Post', `${timeLabel(post.time)} on ${platformWords(post.platform)}`, post.description].filter(Boolean).join(' · ')}>
        <PlatformIcon platform={post.platform} /><span>{post.title ?? 'Post'}</span>
      </span>)}
      {posts.length > 2 && <span className="ci-mcal__more">+{posts.length - 2} more</span>}
    </span>}
    {run && inRun && <i className="ci-mcal__run" data-start={run.start === day || undefined} data-close={run.close === day || undefined} aria-hidden="true" />}
  </button>;
}

/** A day, opened: how far off it is, how far into the campaign, what's planned, and a post to plan or one to change. */
function DayPlan({ day, today, pitch, run, posts, platform, onSave, onRemove }: {
  day: Day;
  today: Day;
  pitch: Pitch;
  run: Run;
  posts: readonly PlannedPost[];
  platform: string;
  onSave: (post: PlannedPost) => void;
  onRemove: (post: PlannedPost) => void;
}) {
  const [editing, setEditing] = useState<PlannedPost | null>(null);
  const where = !run ? 'starting soon' : day === run.close ? 'closes today' : `day ${daysBetween(run.start, day) + 1} of ${daysBetween(run.start, run.close) + 1}`;
  const open = day >= today && (!run || day <= run.close);
  // How far into its run the campaign is on the day, as the calendar's ribbon draws it.
  const through = run ? Math.min(100, Math.max(0, (daysBetween(run.start, day) / Math.max(1, daysBetween(run.start, run.close))) * 100)) : 0;
  return <>
    <div className="ci-sheet__head">
      <Dialog.Title className="ci-sheet__title">{longDay(day)}</Dialog.Title>
      <span className="ci-sheet__when">{fromToday(day, today)}</span>
    </div>
    <Dialog.Close className="ci-sheet__close" aria-label="Close"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18" /></svg></Dialog.Close>
    <div className="ci-sheet__run">
      {run && <span className="ci-sheet__track" aria-hidden="true"><i style={{ width: `${through}%` }} /></span>}
      <p><b>{pitch.product}</b> · {where}</p>
    </div>

    {posts.length > 0
      ? <ul className="ci-sheet__posts" aria-label="Planned">{posts.map(post => <li key={post.id} data-editing={editing?.id === post.id || undefined}>
        <span className="ci-sheet__time">{timeLabel(post.time)}</span>
        <PlatformIcon platform={post.platform} />
        <span className="ci-sheet__what">
          <b>{post.title ?? 'Post'}</b>
          <span>{capitalised(`${post.title ? 'post on ' : 'on '}${platformWords(post.platform)}`)}</span>
          {post.description && <span className="ci-sheet__description">{post.description}</span>}
        </span>
        <span className="ci-sheet__acts">
          {open && <button type="button" className="ci-sheet__edit" onClick={() => setEditing(post)} aria-label={`Edit ${postName(post)}`}>Edit</button>}
          <button type="button" className="ci-sheet__remove" onClick={() => { onRemove(post); if (editing?.id === post.id) setEditing(null); }} aria-label={`Remove ${postName(post)}`}>Remove</button>
        </span>
      </li>)}</ul>
      : <p className="ci-sheet__none">Nothing planned yet.</p>}

    {open
      ? <Compose
        key={editing?.id ?? 'new'}
        day={day}
        pitch={pitch}
        platform={platform}
        editing={editing}
        onSave={post => { onSave(post); setEditing(null); }}
        onCancel={() => setEditing(null)}
      />
      : <p className="ci-sheet__none ci-sheet__gone">{day < today ? 'That day’s gone. Pick today or a day ahead to plan a post.' : `${pitch.product} has closed by then.`}</p>}
  </>;
}

/** A post to plan on a day, on the Creator's platform, or one being changed: when, and their own title and description for it. */
function Compose({ day, pitch, platform, editing, onSave, onCancel }: {
  day: Day;
  pitch: Pitch;
  platform: string;
  editing: PlannedPost | null;
  onSave: (post: PlannedPost) => void;
  onCancel: () => void;
}) {
  const [time, setTime] = useState<string>(editing?.time ?? '18:00');
  const [title, setTitle] = useState(editing?.title ?? '');
  const [description, setDescription] = useState(editing?.description ?? '');
  const titleId = useId();
  const descriptionId = useId();
  return <form className="ci-sheet__compose" onSubmit={event => {
    event.preventDefault();
    onSave({
      id: editing?.id ?? `${pitch.id}:${day}:${time}:${Date.now().toString(36)}`,
      campaign: pitch.id,
      day,
      time,
      platform: editing?.platform ?? platform,
      ...(title.trim() ? { title: title.trim() } : {}),
      ...(description.trim() ? { description: description.trim() } : {}),
    });
    setTitle('');
    setDescription('');
  }}>
    <h3 className="ci-sheet__label">{editing ? 'Change the post' : `Plan a post on ${platformWords(platform)}`}</h3>
    <Choice legend="When" value={time} onChange={setTime} options={POST_TIMES.map(item => ({ value: item, label: timeLabel(item) }))} />
    <div className="ci-field">
      <label htmlFor={titleId}>Title <span>optional</span></label>
      <input id={titleId} type="text" value={title} maxLength={80} autoFocus={Boolean(editing)} placeholder={`e.g. Why I switched to ${pitch.product}`} onChange={event => setTitle(event.target.value)} />
    </div>
    <div className="ci-field">
      <label htmlFor={descriptionId}>Description <span>optional</span></label>
      <textarea id={descriptionId} rows={3} value={description} maxLength={600} placeholder="What you’ll say, the caption, a note to yourself…" onChange={event => setDescription(event.target.value)} />
    </div>
    <div className="ci-sheet__buttons">
      {editing && <button type="button" className="ci-sheet__cancel" onClick={onCancel}>Cancel</button>}
      <button type="submit" className="ci-sheet__add">{editing ? 'Save changes' : 'Add to the calendar'}</button>
    </div>
  </form>;
}

/** A row of pills to pick one from: radio buttons, drawn as the homepage's pills. */
function Choice<T extends string>({ legend, value, options, onChange }: {
  legend: string;
  value: T;
  options: readonly { value: T; label: string; mark?: ReactNode }[];
  onChange: (value: T) => void;
}) {
  return <fieldset className="ci-choice">
    <legend>{legend}</legend>
    <div className="ci-choice__options">{options.map(option => <label key={option.value} className="ci-choice__option">
      <input type="radio" name={`ci-plan-${legend}`} value={option.value} checked={value === option.value} onChange={() => onChange(option.value)} />
      <span>{option.mark}{option.label}</span>
    </label>)}</div>
  </fieldset>;
}
