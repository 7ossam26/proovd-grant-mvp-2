/**
 * The small pieces the Affiliates tab and the Founder's affiliates block both
 * draw (2026-11-16): an affiliate's face, and the posts they handed in.
 *
 * ── Checking a post, and the dashboard sim (2026-11-19) ─────────────────────
 * Admin opens a handed-in post where it went up, then accepts it or asks for a
 * change in their own words. The first post accepted for a Founder starts that
 * Founder's dashboard sim at Day 1, and the day moves only when Admin moves it
 * here, one day at a time or straight to a day. Both writes belong to the
 * screen that draws these pieces: it sends them, reads its record again and
 * says what happened in its own line, as it does for every other write.
 */

import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { relativeTime } from '../founders/format.js';
import { POST_CHANGE_MAX, SIM_DAYS, type MatchPost, type MatchState, type PostOutcome } from './api.js';

/**
 * Their profile picture, or their initial on a tile when there is none. Beside
 * a name it says nothing of its own; given a `label`, it is the picture itself.
 */
export function AffiliateFace({ photo, name, size = 'small', label }: {
  photo: string | null;
  name: string;
  size?: 'small' | 'large';
  label?: string;
}) {
  const initial = (name.replace(/^@/, '').trim()[0] ?? '?').toUpperCase();
  const said = label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true as const };
  return (
    <span className={`affiliate-face affiliate-face--${size}`} {...said}>
      {photo ? <img src={photo} alt="" /> : <b>{initial}</b>}
    </span>
  );
}

/** Where Proovd's check of a post stands (§17), in words. */
const POST_STATUS: Record<string, string> = {
  submitted: 'Not checked yet',
  passed: 'Accepted',
  correction_needed: 'Needs a correction',
  rejected: 'Rejected',
};

const CHANNEL: Record<string, string> = { tiktok: 'TikTok', instagram: 'Instagram', youtube: 'YouTube' };

/** `TikTok post`, or the site it is on when the affiliate did not say. */
export function postName(post: Pick<MatchPost, 'url' | 'channel'>): string {
  const said = post.channel ? CHANNEL[post.channel] : undefined;
  if (said) return `${said} post`;
  try {
    const host = new URL(post.url).hostname.replace(/^www\./, '');
    const known = host.includes('tiktok') ? 'TikTok' : host.includes('instagram') ? 'Instagram' : host.includes('youtu') ? 'YouTube' : host;
    return `${known} post`;
  } catch {
    return 'Post';
  }
}

/**
 * Sends what Admin said of one post. Resolves to true once it went through. The screen that passes this says what
 * happened, or the server's refusal, in its own line.
 */
export type DecidePost = (post: MatchPost, outcome: PostOutcome, detail?: string) => Promise<boolean>;

/** Puts a Founder's dashboard sim on a day. Resolves to true once it went through. */
export type MoveSimDay = (day: number) => Promise<boolean>;

/* ── One post ─────────────────────────────────────────────────────────────── */

/**
 * One handed-in post: its link first, then when it came in and where its check stands. One not checked yet can be
 * accepted or sent back with what to change, when the screen passes a way to decide; a decided one only reads.
 */
function PostRow({ post, who, busy, onDecide }: { post: MatchPost; who: string; busy: boolean; onDecide: DecidePost | undefined }) {
  const linkId = useId();
  const fieldId = useId();
  const countId = useId();
  const [asking, setAsking] = useState(false);
  const [detail, setDetail] = useState('');
  const field = useRef<HTMLTextAreaElement>(null);
  const askButton = useRef<HTMLButtonElement>(null);
  const wasAsking = useRef(false);
  const waiting = post.status === 'submitted' && onDecide !== undefined;
  const words = detail.trim();

  // The field takes the cursor when it opens; closing it hands the cursor back to the button that opened it.
  useEffect(() => {
    if (asking) field.current?.focus();
    else if (wasAsking.current) askButton.current?.focus();
    wasAsking.current = asking;
  }, [asking]);

  const close = () => {
    setAsking(false);
    setDetail('');
  };

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!onDecide || busy || !words) return;
    // Refused, the field stays open with the words in it.
    if (await onDecide(post, 'ask_for_change', words)) close();
  }

  return (
    <li data-waiting={waiting || undefined}>
      <a id={linkId} href={post.url} target="_blank" rel="noreferrer">
        {postName(post)}
        <span className="sr-only"> (opens in a new tab)</span>
      </a>
      <small>Handed in {relativeTime(post.submittedAt)}</small>
      <small data-status={post.status}>{POST_STATUS[post.status] ?? post.status}</small>
      {waiting && !asking ? (
        <span className="inline-actions">
          <button type="button" disabled={busy} aria-describedby={linkId} onClick={() => void onDecide(post, 'accept')}>
            Accept
          </button>
          <button type="button" ref={askButton} disabled={busy} aria-describedby={linkId} onClick={() => setAsking(true)}>
            Ask for a change
          </button>
        </span>
      ) : null}
      {waiting && asking ? (
        <form className="post-ask" onSubmit={(event) => void send(event)} noValidate>
          <label htmlFor={fieldId}>What should {who} change?</label>
          <textarea
            id={fieldId}
            ref={field}
            className="inline-input"
            rows={3}
            required
            maxLength={POST_CHANGE_MAX}
            aria-describedby={countId}
            value={detail}
            readOnly={busy}
            onChange={(event) => setDetail(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Escape' && !busy) close();
            }}
          />
          <small id={countId}>
            {detail.length} of {POST_CHANGE_MAX} characters
          </small>
          <span className="inline-actions">
            <button type="submit" disabled={busy || !words}>
              Send
            </button>
            <button type="button" disabled={busy} onClick={close}>
              Cancel
            </button>
          </span>
        </form>
      ) : null}
    </li>
  );
}

/* ── The dashboard sim's day ──────────────────────────────────────────────── */

/**
 * The day one Founder's dashboard sim is on. Until a post is accepted there is no sim, and one line says when it
 * starts. After that the day is shown with the ways to move it: back a day, forward a day, or straight to a day.
 * Passed no way to move it, the day only reads.
 */
export function SimDay({ day, label = 'Dashboard sim', busy = false, onMove }: {
  day: number | null;
  /** What the group is called for a screen reader, where a screen shows more than one: `Dashboard sim for Datalink`. */
  label?: string;
  busy?: boolean;
  onMove?: MoveSimDay | undefined;
}) {
  const fieldId = useId();
  const noteId = useId();
  const [typed, setTyped] = useState('');

  if (day === null) {
    return <p className="sim-day sim-day--waiting">The dashboard sim starts at Day 1 when a post is accepted.</p>;
  }

  const raw = typed.trim();
  const target = /^\d{1,2}$/.test(raw) ? Number(raw) : null;
  const inRange = target !== null && target >= 1 && target <= SIM_DAYS;
  const note = raw === '' ? null : !inRange ? `Days run from 1 to ${SIM_DAYS}.` : target === day ? `The sim is already on Day ${day}.` : null;
  const canJump = inRange && target !== day;

  async function jump(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!onMove || busy || !canJump || target === null) return;
    if (await onMove(target)) setTyped('');
  }

  return (
    <div className="sim-day" role="group" aria-label={label}>
      <p>
        <strong>
          Dashboard sim: Day {day} of {SIM_DAYS}
        </strong>
      </p>
      {onMove ? (
        <>
          <div className="sim-day__moves">
            <span className="inline-actions">
              <button type="button" disabled={busy || day <= 1} onClick={() => void onMove(day - 1)}>
                Back a day
              </button>
              <button type="button" disabled={busy || day >= SIM_DAYS} onClick={() => void onMove(day + 1)}>
                Forward a day
              </button>
            </span>
            <form className="sim-day__jump inline-actions" onSubmit={(event) => void jump(event)} noValidate>
              <label htmlFor={fieldId}>Jump to day</label>
              <input
                id={fieldId}
                className="inline-input"
                type="number"
                inputMode="numeric"
                min={1}
                max={SIM_DAYS}
                step={1}
                placeholder={`1 to ${SIM_DAYS}`}
                aria-describedby={noteId}
                value={typed}
                onChange={(event) => setTyped(event.target.value)}
              />
              <button type="submit" disabled={busy || !canJump}>
                Go
              </button>
            </form>
          </div>
          <small id={noteId}>
            {note ? `${note} ` : ''}The Founder’s and the affiliate’s dashboards show this day.
          </small>
        </>
      ) : null}
    </div>
  );
}

/* ── The posts ────────────────────────────────────────────────────────────── */

/**
 * Every post an affiliate handed in for one Founder, newest first, each opening
 * where it went up, with where Proovd's check of it stands.
 *
 * With `onDecide`, a post not checked yet can be accepted or sent back from its row; without it the posts are only
 * listed. With `sim`, that Founder's dashboard sim day is drawn under the posts.
 */
export function MatchPosts({ posts, who, state, busy = false, onDecide, sim }: {
  posts: readonly MatchPost[];
  who: string;
  state: MatchState;
  /** True while the screen is sending a write: every button here waits for it. */
  busy?: boolean;
  onDecide?: DecidePost | undefined;
  sim?: { day: number | null; label?: string; onMove?: MoveSimDay | undefined } | undefined;
}) {
  const toCheck = onDecide !== undefined && posts.some((post) => post.status === 'submitted');
  return (
    <div className="match-posts">
      <h4>Posts</h4>
      {posts.length === 0 ? (
        <p>
          {state === 'matched'
            ? `${who} has not handed in a post yet.`
            : `${who} hands in posts here once both sides have accepted.`}
        </p>
      ) : (
        <>
          {toCheck ? <p>Open a post to check it, then accept it or ask for a change.</p> : null}
          <ul aria-label={`${who}’s posts`}>
            {posts.map((post) => (
              <PostRow key={post.id} post={post} who={who} busy={busy} onDecide={onDecide} />
            ))}
          </ul>
        </>
      )}
      {sim ? <SimDay day={sim.day} busy={busy} onMove={sim.onMove} {...(sim.label ? { label: sim.label } : {})} /> : null}
    </div>
  );
}
