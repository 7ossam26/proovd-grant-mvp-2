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
 *
 * ── Removing an accepted post (2026-11-20) ──────────────────────────────────
 * An accepted post carries one quiet button, Remove post. It opens a few lines
 * in the post's own row that say what removing does, with the answer under
 * them: never a dialog, and nothing is sent until Admin says yes. Removed, the
 * post stays in the list as Removed, with nothing to press.
 *
 * ── Moving an accepted post's picture (2026-11-20) ──────────────────────────
 * A Founder's dashboard draws an accepted post with its picture in a tall
 * frame, cut around the picture's centre, and a wide picture often loses the
 * person in it. So an accepted post that has a picture shows it here in that
 * frame, with a slider that moves the frame left or right across it
 * (`PostPicture`). It is kept each time the slider is let go.
 */

import { PostPreviewButton } from '../../../components/PostContent.js';
import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { stillLook } from '../../../lib/postStill.js';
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
  // Accepted, then taken off by Admin.
  removed: 'Removed',
};

const CHANNEL: Record<string, string> = {
  tiktok: 'TikTok', instagram: 'Instagram', youtube: 'YouTube', x: 'X', podcast: 'Podcast',
  newsletter: 'Newsletter', course: 'Course', community: 'Community', student: 'Student group', niche_marketer: 'Niche marketing',
};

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

/**
 * Removes one accepted post. Resolves to true once it went through. The screen that passes this says what
 * happened, or the server's refusal, in its own line.
 */
export type RemovePost = (post: MatchPost) => Promise<boolean>;

/**
 * Keeps where a dashboard's frame looks across one accepted post's picture: 0 its left edge to 100 its right, null
 * the centre. Resolves to null once it is kept, or to the server's refusal in words. Either is said beside the
 * picture, quietly, and not in the screen's own line: it is sent each time the slider is let go.
 */
export type MovePostStill = (post: MatchPost, position: number | null) => Promise<string | null>;

/* ── An accepted post's picture, and where the dashboard's frame looks ────── */

/** The middle of a picture: where the frame looks while nothing is set. */
const CENTRE = 50;

/** Where the frame looks, in words: what a screen reader says for the slider, whose number alone says little. */
const lookingAt = (at: number): string =>
  at === 0 ? 'The picture’s left edge' : at === 100 ? 'The picture’s right edge' : at === CENTRE ? 'The middle of the picture' : `${at} of 100 across the picture`;

/**
 * An accepted post's picture in the tall frame a Founder's dashboard cuts it to, with one slider under it (the
 * owner, 2026-11-20: "sometimes it doesn't get the face so I wanna move it left or right"). The slider's place is
 * the frame's place across the picture, as a scroll bar's is: at its left end the frame shows the picture's left
 * edge. The frame follows the slider as it moves. Nothing is sent until it is let go, or stepped from the
 * keyboard, and then one quiet word says it is saved. "Centre it" takes the setting off again.
 */
function PostPicture({ post, src, busy, onMove }: { post: MatchPost; src: string; busy: boolean; onMove: MovePostStill }) {
  const sliderId = useId();
  const slider = useRef<HTMLInputElement>(null);
  const given = post.stillX ?? null;
  // Where the frame looks as it is drawn here, which follows the slider; and what is kept (null: the centre).
  const [at, setAt] = useState(given ?? CENTRE);
  const [kept, setKept] = useState<number | null>(given);
  const [said, setSaid] = useState<{ words: string; problem: boolean } | null>(null);
  const [broken, setBroken] = useState(false);
  const keptNow = useRef<number | null>(given);
  // One save at a time: a step taken while one is being sent waits, and only the latest is sent after it.
  const sending = useRef(false);
  const waiting = useRef<{ position: number | null } | null>(null);
  const move = useRef<(position: number | null) => Promise<string | null>>(async () => null);
  move.current = (position) => onMove(post, position);

  // The record read again, after another write, says what is kept.
  useEffect(() => {
    keptNow.current = given;
    setKept(given);
    setAt(given ?? CENTRE);
  }, [given]);

  const save = useRef(async (position: number | null): Promise<void> => {
    if (sending.current) {
      waiting.current = { position };
      return;
    }
    sending.current = true;
    let want = position;
    for (;;) {
      // Let go where it already is: there is nothing to keep, and nothing is said.
      if (want !== keptNow.current) {
        setSaid(null);
        let refused: string | null;
        try {
          refused = await move.current(want);
        } catch {
          refused = 'That did not go through. Nothing was changed.';
        }
        if (refused) {
          waiting.current = null;
          sending.current = false;
          setSaid({ words: refused, problem: true });
          // Not kept, so the frame goes back to where it is: what is drawn here is what the dashboard draws.
          setAt(keptNow.current ?? CENTRE);
          return;
        }
        keptNow.current = want;
        setKept(want);
        setSaid({ words: 'Saved', problem: false });
      }
      const next = waiting.current;
      waiting.current = null;
      if (!next) break;
      want = next.position;
    }
    sending.current = false;
  }).current;

  // The browser's own `change` comes when the slider is let go, and on each step from the keyboard. React's
  // `onChange` is every movement on the way there, which only moves the frame.
  useEffect(() => {
    const input = slider.current;
    if (!input) return;
    const letGo = () => void save(Number(input.value));
    input.addEventListener('change', letGo);
    return () => input.removeEventListener('change', letGo);
  }, [save, broken]);

  // A picture that does not load is not one to move: the row is as it is for a post with none.
  if (broken) return null;

  return (
    <div className="post-still" role="group" aria-label={`${postName(post)} as the Founder’s dashboard shows it`}>
      <small>On the Founder’s dashboard</small>
      <span className="post-still__frame">
        <img src={src} alt="" style={stillLook(at, src)} onError={() => setBroken(true)} />
      </span>
      <label htmlFor={sliderId}>Slide to show more of the left or the right</label>
      <input
        id={sliderId}
        ref={slider}
        type="range"
        min={0}
        max={100}
        step={1}
        value={at}
        disabled={busy}
        aria-valuetext={lookingAt(at)}
        onChange={(event) => {
          setAt(Number(event.target.value));
          setSaid(null);
        }}
      />
      <span className="inline-actions">
        <button
          type="button"
          disabled={busy || kept === null}
          onClick={() => {
            setAt(CENTRE);
            void save(null);
          }}
        >
          Centre it
        </button>
        {said ? (
          <small role={said.problem ? 'alert' : 'status'} data-problem={said.problem || undefined}>
            {said.words}
          </small>
        ) : null}
      </span>
    </div>
  );
}

/* ── One post ─────────────────────────────────────────────────────────────── */

/**
 * One handed-in post: its link first, then when it came in and where its check stands. One not checked yet can be
 * accepted or sent back with what to change, when the screen passes a way to decide. An accepted one can be
 * removed, when the screen passes a way to: the button opens what removing does, and only the answer under it
 * sends anything. An accepted one that has a picture shows it as the dashboard frames it, to slide left or right,
 * when the screen passes a way to keep that. Any other post only reads.
 */
function PostRow({ post, who, busy, onDecide, onRemove, onMoveStill }: {
  post: MatchPost;
  who: string;
  busy: boolean;
  onDecide: DecidePost | undefined;
  onRemove: RemovePost | undefined;
  onMoveStill: MovePostStill | undefined;
}) {
  const linkId = useId();
  const fieldId = useId();
  const countId = useId();
  const questionId = useId();
  const [asking, setAsking] = useState(false);
  const [detail, setDetail] = useState('');
  const [confirming, setConfirming] = useState(false);
  const field = useRef<HTMLTextAreaElement>(null);
  const askButton = useRef<HTMLButtonElement>(null);
  const wasAsking = useRef(false);
  const removeButton = useRef<HTMLButtonElement>(null);
  const keepButton = useRef<HTMLButtonElement>(null);
  const wasConfirming = useRef(false);
  const waiting = post.status === 'submitted' && onDecide !== undefined;
  const removable = post.status === 'passed' && onRemove !== undefined;
  const words = detail.trim();

  // The field takes the cursor when it opens; closing it hands the cursor back to the button that opened it.
  useEffect(() => {
    if (asking) field.current?.focus();
    else if (wasAsking.current) askButton.current?.focus();
    wasAsking.current = asking;
  }, [asking]);

  // What removing does opens with the cursor on the answer that changes nothing; keeping the post hands the cursor
  // back to the button that opened it.
  useEffect(() => {
    if (confirming) keepButton.current?.focus();
    else if (wasConfirming.current) removeButton.current?.focus();
    wasConfirming.current = confirming;
  }, [confirming]);

  async function remove() {
    if (!onRemove || busy) return;
    // Refused, the question stays open under the server's words.
    if (await onRemove(post)) setConfirming(false);
  }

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
      <PostPreviewButton url={post.url} label={`Preview ${postName(post)}`} />
      <small>Handed in {relativeTime(post.submittedAt)}</small>
      <small data-status={post.status}>{POST_STATUS[post.status] ?? post.status}</small>
      {/* The affiliate's own words about it (2026-12-01, the owner: "it doesn't show the caption or description for
          the non link posts"): a post handed in as a file has nothing else to read it by. */}
      {post.caption?.trim() || post.description?.trim() ? (
        <div className="match-post__words">
          {post.caption?.trim() ? <p><span>Caption</span>{post.caption}</p> : null}
          {post.description?.trim() ? <p><span>Description</span>{post.description}</p> : null}
        </div>
      ) : null}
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
      {removable && !confirming ? (
        <span className="inline-actions">
          <button type="button" data-danger ref={removeButton} disabled={busy} aria-describedby={linkId} onClick={() => setConfirming(true)}>
            Remove post
          </button>
        </span>
      ) : null}
      {removable && confirming ? (
        <div
          className="post-remove"
          role="group"
          aria-labelledby={questionId}
          onKeyDown={(event) => {
            if (event.key === 'Escape' && !busy) setConfirming(false);
          }}
        >
          <strong id={questionId}>Remove this post?</strong>
          <p>
            It comes off the Founder’s dashboard and stops counting as an accepted post. The affiliate sees that Proovd
            removed it. The dashboard sim stays on the day it is on. A removed post cannot be put back.
          </p>
          <span className="inline-actions">
            <button type="button" data-danger disabled={busy} onClick={() => void remove()}>
              Yes, remove this post
            </button>
            <button type="button" ref={keepButton} disabled={busy} onClick={() => setConfirming(false)}>
              Keep it
            </button>
          </span>
        </div>
      ) : null}
      {post.status === 'passed' && post.still && onMoveStill ? <PostPicture post={post} src={post.still} busy={busy} onMove={onMoveStill} /> : null}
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
 * With `onDecide`, a post not checked yet can be accepted or sent back from its row; with `onRemove`, an accepted
 * one can be removed from its row; with `onMoveStill`, an accepted one's picture is shown as the dashboard frames
 * it, to slide left or right. Without them the posts are only listed. With `sim`, that Founder's dashboard sim day
 * is drawn under the posts.
 */
export function MatchPosts({ posts, who, state, busy = false, onDecide, onRemove, onMoveStill, sim }: {
  posts: readonly MatchPost[];
  who: string;
  state: MatchState;
  /** True while the screen is sending a write: every button here waits for it. */
  busy?: boolean;
  onDecide?: DecidePost | undefined;
  onRemove?: RemovePost | undefined;
  onMoveStill?: MovePostStill | undefined;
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
              <PostRow key={post.id} post={post} who={who} busy={busy} onDecide={onDecide} onRemove={onRemove} onMoveStill={onMoveStill} />
            ))}
          </ul>
        </>
      )}
      {sim ? <SimDay day={sim.day} busy={busy} onMove={sim.onMove} {...(sim.label ? { label: sim.label } : {})} /> : null}
    </div>
  );
}
