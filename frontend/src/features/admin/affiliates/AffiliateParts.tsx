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
 * ── Framing a post's picture (2026-11-20, then 2026-12-01) ─────────────────
 * A Founder's dashboard draws a post's picture in a frame that cuts it, and a
 * wide picture often loses the person in it. It began as a slider that moved
 * the frame left or right; since 2026-12-01 (the owner: "add the pic cropping
 * editor to the affiliate and admin side of all pics uploaded") a post with a
 * picture, accepted or not yet, shows it here in the frame Live Posts draws it
 * in, to drag, zoom, show whole or reset (`PostPicture`, `PictureCrop`). It
 * is kept each time a change is let go.
 */

import { Suspense, lazy, useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { DEFAULT_THUMBNAIL_CROP, directPostType, type ThumbnailCrop } from '@proovd/shared';
import { LayoutCrop, pictureFramesOf, type LayoutCrops, type PictureLayout } from '../../../components/PictureCrop.js';
import { relativeTime } from '../founders/format.js';
import { POST_CAPTION_MAX, POST_CHANGE_MAX, POST_DESCRIPTION_MAX, SIM_DAYS, type MatchPost, type MatchState, type PostOutcome } from './api.js';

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

/**
 * A post as its Founder's dashboard will draw it, accepted (2026-12-01, the owner: "make sure the admin can see how it
 * will look like in the founder dashboard if accepted"). The dashboard's own parts, loaded only when it is opened.
 */
const DashboardPreview = lazy(() => import('../../../surfaces/founder/FounderHomePreview.js').then((module) => ({ default: module.DashboardPreview })));

/** Who handed a post in, for drawing it as their Founder's dashboard will: their card for some posts shows them. */
export interface PostMaker {
  name: string;
  handle: string | null;
  /** What they are on Proovd (`student_affiliate`, `course_instructor`…): a post's card where it did not say its channel. */
  platform: string | null;
  photo: string | null;
}

/**
 * Where Proovd's check of a post stands (§17), in words. One still waiting says nothing (2026-12-02, the owner: "remove
 * the not checked yet status"): its Accept and Ask for a change say it.
 */
const POST_STATUS: Record<string, string> = {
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
 * Changes what is written about a post (2026-12-02, the owner: "you should be able to edit this from the admin dash").
 * Resolves to true once it went through; the screen says what happened.
 */
export type EditPostWords = (post: MatchPost, words: { caption: string; description: string }) => Promise<boolean>;

/**
 * Replaces a post's picture with a file Admin chose (2026-12-03, the owner: "admin should be able to edit these and
 * replace the image itself"). Resolves to true once it went through; the screen says what happened.
 */
export type ReplacePostPicture = (post: MatchPost, file: File) => Promise<boolean>;

/** What a post's new picture can be. */
const PICTURE_TYPES = 'image/png,image/jpeg,image/webp,image/gif';

/**
 * Keeps how a post's picture is framed on a dashboard (2026-12-01), null for its middle. Resolves to null once it is
 * kept, or to the server's refusal in words. Either is said beside the picture, quietly, and not in the screen's own
 * line: it is sent each time a change is let go.
 */
export type MovePostStill = (post: MatchPost, crop: ThumbnailCrop | null, layout: PictureLayout) => Promise<string | null>;

/** A post on X: its card shows its attachments as X does, so it has no picture of Proovd's to frame (2026-12-02). */
const isXPost = (post: Pick<MatchPost, 'url'>): boolean => /^https?:\/\/((www|m|mobile)\.)?(x|twitter)\.com\/\w{1,15}\/status(es)?\/\d/i.test(post.url);

/* ── A post's picture, framed as the dashboard draws it ──────────────────── */

/** A post's picture: its still where it has one, or the picture it was handed in as. */
export const postPictureOf = (post: MatchPost): string | null =>
  post.still ?? (/^image\//.test(directPostType(post.url) ?? '') ? post.url : null);

const sameCrop = (a: ThumbnailCrop | null, b: ThumbnailCrop | null) => JSON.stringify(a) === JSON.stringify(b);

/**
 * A post's picture in the frames the dashboard draws it in, to frame it (2026-12-01): drag it, zoom, show it whole, or
 * reset it (`PictureCrop`), for Live Posts and for Active posts, each its own (2026-12-02, the owner: "add a crop
 * editor in the admin for both layouts"). A picture slid left or right before this starts Live Posts' framing from
 * where it was slid. Nothing is sent until a change is let go, and then one quiet word says it is saved; a refusal puts
 * the frame back as it is kept.
 */
function PostPicture({ post, kind, src, busy, onMove }: { post: MatchPost; kind: string | null; src: string; busy: boolean; onMove: MovePostStill }) {
  const given: LayoutCrops = {
    live: post.stillCrop ?? (typeof post.stillX === 'number' ? { ...DEFAULT_THUMBNAIL_CROP, x: post.stillX } : null),
    tile: post.stillCropTile ?? null,
  };
  const givenMark = JSON.stringify(given);
  // How it is framed as drawn here, which follows each change; and what is kept.
  const [crops, setCrops] = useState<LayoutCrops>(given);
  const [said, setSaid] = useState<{ words: string; problem: boolean } | null>(null);
  const [broken, setBroken] = useState(false);
  const kept = useRef<LayoutCrops>(given);
  // One save at a time: a change made while one is being sent waits, and only the latest for each place is sent after.
  const sending = useRef(false);
  const waiting = useRef(new Map<PictureLayout, ThumbnailCrop | null>());
  const move = useRef<(layout: PictureLayout, crop: ThumbnailCrop | null) => Promise<string | null>>(async () => null);
  move.current = (layout, next) => onMove(post, next, layout);

  // The record read again, after another write, says what is kept.
  useEffect(() => {
    const now = JSON.parse(givenMark) as LayoutCrops;
    kept.current = now;
    setCrops(now);
  }, [givenMark]);

  const save = useRef(async (layout: PictureLayout, next: ThumbnailCrop | null): Promise<void> => {
    waiting.current.set(layout, next);
    if (sending.current) return;
    sending.current = true;
    for (let item = waiting.current.entries().next(); !item.done; item = waiting.current.entries().next()) {
      const [place, want] = item.value;
      waiting.current.delete(place);
      // Let go where it already is: there is nothing to keep, and nothing is said.
      if (sameCrop(want, kept.current[place])) continue;
      setSaid(null);
      let refused: string | null;
      try {
        refused = await move.current(place, want);
      } catch {
        refused = 'That did not go through. Nothing was changed.';
      }
      if (refused) {
        waiting.current.clear();
        sending.current = false;
        setSaid({ words: refused, problem: true });
        // Not kept, so the frame goes back to how it is kept: what is drawn here is what the dashboard draws.
        setCrops({ ...kept.current });
        return;
      }
      kept.current = { ...kept.current, [place]: want };
      setSaid({ words: 'Saved', problem: false });
    }
    sending.current = false;
  }).current;

  // A picture that does not load is not one to frame: the row is as it is for a post with none.
  if (broken) return null;

  return (
    <div className="post-still" role="group" aria-label={`${postName(post)} as the Founder’s dashboard shows it`}>
      <small>On the Founder’s dashboard</small>
      <LayoutCrop
        src={src}
        frames={pictureFramesOf(post.channel, kind, post.url, !!(post.caption?.trim() || post.description?.trim()))}
        crops={crops}
        label="Frame the picture"
        disabled={busy}
        onChange={(layout, next) => { setCrops((now) => ({ ...now, [layout]: next })); setSaid(null); }}
        onSettle={(layout, next) => void save(layout, next)}
        onBroken={() => setBroken(true)}
      />
      {said ? (
        <small role={said.problem ? 'alert' : 'status'} data-problem={said.problem || undefined}>
          {said.words}
        </small>
      ) : null}
    </div>
  );
}

/* ── One post ─────────────────────────────────────────────────────────────── */

/**
 * Said under Admin's look at a linked post whose page has not given its picture or title yet (2026-12-01): Proovd reads
 * them as the post is handed in, and again when this list is read, so they come in a moment. A file handed in is its
 * own picture, and one with its picture or title read needs no word.
 */
function dashboardNote(post: MatchPost): string | null {
  // A post on X is read from X itself, with the post it quotes (2026-12-02).
  if (isXPost(post)) return post.xPost ? null : 'Proovd reads the post from X, with any post it quotes. Reload in a moment to see it here.';
  if (post.still || post.article || post.url.startsWith('/api/post-media/')) return null;
  return 'Proovd reads its picture, and a newsletter’s title, from where it was posted. Reload in a moment to see them here. If none comes, the dashboard shows a plain frame or the placeholder.';
}

/**
 * One handed-in post: its link first, then when it came in and where its check stands. One not checked yet can be
 * accepted or sent back with what to change, when the screen passes a way to decide. An accepted one can be
 * removed, when the screen passes a way to: the button opens what removing does, and only the answer under it
 * sends anything. An accepted one that has a picture shows it as the dashboard frames it, to slide left or right,
 * when the screen passes a way to keep that. Any other post only reads.
 */
function PostRow({ post, who, maker, busy, onDecide, onRemove, onMoveStill, onEditWords, onReplacePicture }: {
  post: MatchPost;
  who: string;
  maker: PostMaker | undefined;
  busy: boolean;
  onDecide: DecidePost | undefined;
  onRemove: RemovePost | undefined;
  onMoveStill: MovePostStill | undefined;
  onEditWords?: EditPostWords | undefined;
  onReplacePicture?: ReplacePostPicture | undefined;
}) {
  // Its picture replaced (2026-12-03): one chosen goes up at once, and the button says so until it is on the post. It
  // is what every card of the post draws; a video keeps playing, with it as its cover.
  const pictureInput = useRef<HTMLInputElement>(null);
  const [replacing, setReplacing] = useState(false);
  const replace = async (file: File | undefined) => {
    if (!file || !onReplacePicture || busy || replacing) return;
    setReplacing(true);
    try {
      await onReplacePicture(post, file);
    } finally {
      setReplacing(false);
    }
  };
  // A post on X draws what is attached to it on X, so it has no picture of Proovd's to replace.
  const canReplace = onReplacePicture !== undefined && post.status !== 'removed' && !isXPost(post);
  // What is written about it, changed where it is read (2026-12-02).
  const [editingWords, setEditingWords] = useState(false);
  const [captionDraft, setCaptionDraft] = useState('');
  const [descriptionDraft, setDescriptionDraft] = useState('');
  const wordsId = useId();
  const startWords = () => { setCaptionDraft(post.caption ?? ''); setDescriptionDraft(post.description ?? ''); setEditingWords(true); };
  const saveWords = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!onEditWords || busy) return;
    if (await onEditWords(post, { caption: captionDraft, description: descriptionDraft })) setEditingWords(false);
  };
  const [previewing, setPreviewing] = useState(false);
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
      {/* How it will look is the dashboard's own card (2026-12-02, the owner: "remove the preview post button just keep
          the see it on the dashboard"). */}
      {maker ? (
        <button type="button" aria-describedby={linkId} onClick={() => setPreviewing(true)}>
          See it on the dashboard
        </button>
      ) : null}
      {maker && previewing ? (
        <Suspense fallback={null}>
          <DashboardPreview post={post} maker={maker} note={dashboardNote(post)} onClose={() => setPreviewing(false)} />
        </Suspense>
      ) : null}
      <small>Handed in {relativeTime(post.submittedAt)}</small>
      {post.status === 'submitted' ? null : <small data-status={post.status}>{POST_STATUS[post.status] ?? post.status}</small>}
      {/* The affiliate's own words about it (2026-12-01, the owner: "it doesn't show the caption or description for
          the non link posts"): a post handed in as a file has nothing else to read it by. */}
      {!editingWords && (post.caption?.trim() || post.description?.trim()) ? (
        <div className="match-post__words">
          {post.caption?.trim() ? <p><span>Caption</span>{post.caption}</p> : null}
          {post.description?.trim() ? <p><span>Description</span>{post.description}</p> : null}
        </div>
      ) : null}
      {(onEditWords && post.status !== 'removed' && !editingWords) || (canReplace && !editingWords) ? (
        <span className="inline-actions">
          {onEditWords && post.status !== 'removed' ? (
            <button type="button" disabled={busy || replacing} aria-describedby={linkId} onClick={startWords}>
              {post.caption?.trim() || post.description?.trim() ? 'Edit caption and description' : 'Add a caption and description'}
            </button>
          ) : null}
          {canReplace ? (
            <>
              <button type="button" disabled={busy || replacing} aria-describedby={linkId} onClick={() => pictureInput.current?.click()}>
                {replacing ? 'Uploading…' : 'Replace picture'}
              </button>
              <input
                ref={pictureInput}
                type="file"
                hidden
                accept={PICTURE_TYPES}
                aria-label={`New picture for ${postName(post)}`}
                onChange={(event) => { const file = event.target.files?.[0]; event.target.value = ''; void replace(file); }}
              />
            </>
          ) : null}
        </span>
      ) : null}
      {onEditWords && editingWords ? (
        <form className="post-ask post-words" onSubmit={(event) => void saveWords(event)} onKeyDown={(event) => { if (event.key === 'Escape' && !busy) setEditingWords(false); }} noValidate aria-label={`What ${postName(post)} says`}>
          <label htmlFor={`${wordsId}-caption`}>Caption</label>
          <input id={`${wordsId}-caption`} className="inline-input" maxLength={POST_CAPTION_MAX} value={captionDraft} readOnly={busy} autoFocus onChange={(event) => setCaptionDraft(event.target.value)} />
          <label htmlFor={`${wordsId}-description`}>Description</label>
          <textarea id={`${wordsId}-description`} className="inline-input" rows={3} maxLength={POST_DESCRIPTION_MAX} value={descriptionDraft} readOnly={busy} onChange={(event) => setDescriptionDraft(event.target.value)} />
          <span className="inline-actions">
            <button type="submit" disabled={busy}>Save</button>
            <button type="button" disabled={busy} onClick={() => setEditingWords(false)}>Cancel</button>
          </span>
        </form>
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
      {/* Its picture to frame (2026-12-01): an accepted post's still, one its affiliate chose, or the picture it is. */}
      {post.status !== 'removed' && postPictureOf(post) && onMoveStill && !isXPost(post) && !post.chosenVideo ? <PostPicture post={post} kind={maker?.platform ?? null} src={postPictureOf(post)!} busy={busy} onMove={onMoveStill} /> : null}
    </li>
  );
}

/* ── Handing a post in for an affiliate (2026-12-02) ─────────────────────── */

/** Where a post went up, as an affiliate says it when they hand one in. */
const HAND_IN_CHANNELS: readonly { id: string; label: string }[] = [
  { id: 'tiktok', label: 'TikTok' }, { id: 'instagram', label: 'Instagram' }, { id: 'youtube', label: 'YouTube' }, { id: 'x', label: 'X' },
  { id: 'newsletter', label: 'Newsletter or blog' }, { id: 'podcast', label: 'Podcast' }, { id: 'community', label: 'Community' },
  { id: 'course', label: 'Course' }, { id: 'student', label: 'Student club' }, { id: 'niche_marketer', label: 'Niche marketing' }, { id: 'other', label: 'Somewhere else' },
];
/** The channel an affiliate's kind most often posts on, to start the choice from. */
const CHANNEL_OF_KIND: Readonly<Record<string, string>> = {
  social_creator: 'tiktok', newsletter_blog_operator: 'newsletter', podcast_host: 'podcast', community_owner: 'community',
  course_instructor: 'course', student_affiliate: 'student',
};

/**
 * Admin hands a post in for an affiliate (2026-12-02, the owner: "you should also be able to post for an affiliate from
 * the admin dash"): its link, where it went up, and what is written about it, as the affiliate would hand it in. It
 * waits to be checked as theirs do. A button that opens the fields in the record, under the same rule as asking for a
 * change: never a dialog.
 */
export function HandInForAffiliate({ who, platform, busy, onHandIn }: {
  who: string;
  /** What they are on Proovd, or the channel they post on: where the choice starts. */
  platform: string | null;
  busy: boolean;
  onHandIn: (post: { url: string; channel: string; caption?: string; description?: string }) => Promise<boolean>;
}) {
  const id = useId();
  const start = HAND_IN_CHANNELS.some((option) => option.id === platform) ? platform! : CHANNEL_OF_KIND[platform ?? ''] ?? 'other';
  const [open, setOpen] = useState(false);
  const [url, setUrl] = useState('');
  const [channel, setChannel] = useState(start);
  const [caption, setCaption] = useState('');
  const [description, setDescription] = useState('');
  const close = () => { setOpen(false); setUrl(''); setCaption(''); setDescription(''); setChannel(start); };
  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !url.trim()) return;
    const done = await onHandIn({
      url: url.trim(),
      channel,
      ...(caption.trim() ? { caption: caption.trim() } : {}),
      ...(description.trim() ? { description: description.trim() } : {}),
    });
    if (done) close();
  }
  if (!open) {
    return <span className="inline-actions post-hand-in"><button type="button" disabled={busy} onClick={() => setOpen(true)}>Hand in a post for {who}</button></span>;
  }
  return (
    <form className="post-ask post-hand-in" onSubmit={(event) => void send(event)} onKeyDown={(event) => { if (event.key === 'Escape' && !busy) close(); }} noValidate aria-label={`Hand in a post for ${who}`}>
      <strong>Hand in a post for {who}</strong>
      <label htmlFor={`${id}-url`}>Link to the post</label>
      <input id={`${id}-url`} className="inline-input" type="url" inputMode="url" required autoFocus placeholder="https://" value={url} readOnly={busy} onChange={(event) => setUrl(event.target.value)} />
      <label htmlFor={`${id}-channel`}>Where it went up</label>
      <select id={`${id}-channel`} className="inline-input" value={channel} disabled={busy} onChange={(event) => setChannel(event.target.value)}>
        {HAND_IN_CHANNELS.map((option) => <option key={option.id} value={option.id}>{option.label}</option>)}
      </select>
      <label htmlFor={`${id}-caption`}>Caption <small>optional</small></label>
      <input id={`${id}-caption`} className="inline-input" maxLength={POST_CAPTION_MAX} value={caption} readOnly={busy} onChange={(event) => setCaption(event.target.value)} />
      <label htmlFor={`${id}-description`}>Description <small>optional</small></label>
      <textarea id={`${id}-description`} className="inline-input" rows={3} maxLength={POST_DESCRIPTION_MAX} value={description} readOnly={busy} onChange={(event) => setDescription(event.target.value)} />
      <p>It waits to be checked, as {who}’s own posts do.</p>
      <span className="inline-actions">
        <button type="submit" disabled={busy || !url.trim()}>Hand it in</button>
        <button type="button" disabled={busy} onClick={close}>Cancel</button>
      </span>
    </form>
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
export function MatchPosts({ posts, who, maker, state, busy = false, onDecide, onRemove, onMoveStill, onEditWords, onReplacePicture, sim }: {
  posts: readonly MatchPost[];
  who: string;
  /** Who handed them in: with it, each post can be seen as its Founder's dashboard will draw it. */
  maker?: PostMaker | undefined;
  state: MatchState;
  /** True while the screen is sending a write: every button here waits for it. */
  busy?: boolean;
  onDecide?: DecidePost | undefined;
  onRemove?: RemovePost | undefined;
  onMoveStill?: MovePostStill | undefined;
  /** Changes what is written about a post (2026-12-02); without it, what is written only reads. */
  onEditWords?: EditPostWords | undefined;
  /** Replaces a post's picture with a file Admin chose (2026-12-03); without it, the picture stays as it was handed in. */
  onReplacePicture?: ReplacePostPicture | undefined;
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
              <PostRow key={post.id} post={post} who={who} maker={maker} busy={busy} onDecide={onDecide} onRemove={onRemove} onMoveStill={onMoveStill} onEditWords={onEditWords} onReplacePicture={onReplacePicture} />
            ))}
          </ul>
        </>
      )}
      {sim ? <SimDay day={sim.day} busy={busy} onMove={sim.onMove} {...(sim.label ? { label: sim.label } : {})} /> : null}
    </div>
  );
}
