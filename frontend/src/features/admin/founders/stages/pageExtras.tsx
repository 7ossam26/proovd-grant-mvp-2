/**
 * Two parts of the campaign page Admin sets outside the page editor
 * (2026-11-16), shown under the page on Application review and Campaign setup:
 *
 *  · Reviews — the drifting "what people are saying" section. Admin writes the
 *    heading and every review (quote, name, label), orders them, and switches
 *    the section on once there are enough. A campaign's page leaves it out
 *    until then. It changes at any time, live included: a live change carries
 *    its reason, which History keeps.
 *  · Founder interview — the recording under "3 mins with …" (an upload, like
 *    a product shot) and its transcript, typed or read from a text file. Before
 *    launch only, like every other upload and design change.
 *  · How it works picture (2026-11-20) — the picture in "Keep the moment",
 *    which is the Founder's first product shot until Admin puts another there.
 *    An upload too, and it can be taken off again to go back to the default.
 *  · Checkout questions (2026-11-20) — the three parts of the checkout form
 *    that are the campaign's own: the job, the alternatives the Founder named
 *    and the kinds of people it offers. Not on the page, but set here with it
 *    (`checkoutQuestions.tsx`). They can change once live, with a reason.
 *
 * Both save to the campaign's page design (`PUT …/setup/page-design`,
 * `backend/src/founders/panel/page-design.ts`); the recording uses the upload
 * path every other campaign file does. `onSaved` reloads the panel, so the
 * page above shows the change.
 */

import { useEffect, useId, useRef, useState } from 'react';
import type { CampaignPageContent } from '@proovd/shared';
import { asRequestError, refusalLine } from './recordGroup.js';
import { removeRow, savePageDesign, uploadFile } from './contentEdits.js';
import { CheckoutQuestionsEditor } from './checkoutQuestions.js';

type Review = { quote: string; name: string; label: string };

/** As the server keeps them (`page-design.ts`). */
const MAX_REVIEWS = 40;
const MAX_QUOTE = 600;
const MAX_TRANSCRIPT = 20_000;
/** The size cap every campaign upload has (`backend/src/storage/media.ts`). */
const MAX_AUDIO_BYTES = 25 * 1024 * 1024;
const AUDIO_ACCEPT = 'audio/mpeg,audio/mp4,audio/x-m4a,audio/wav,audio/x-wav,audio/webm,.mp3,.m4a,.wav,.webm';
const AUDIO_TYPE = /^(audio\/(mpeg|mp3|mp4|x-m4a|m4a|aac|wav|wave|x-wav|vnd\.wave|webm)|video\/webm)$/i;
const AUDIO_NAME = /\.(mp3|m4a|wav|webm)$/i;

const failed = (e: unknown) => refusalLine(asRequestError(e)) ?? 'That could not be saved. Nothing has changed.';

export function PageExtras(props: {
  campaignId: string;
  content: CampaignPageContent | null;
  live: boolean;
  onSaved: () => void;
}) {
  return (
    <>
      <WorkflowShotEditor {...props} />
      <ReviewsEditor {...props} />
      <UpdatesEditor {...props} />
      <InterviewEditor {...props} />
      <CheckoutQuestionsEditor {...props} />
    </>
  );
}

/* ── The picture in "Keep the moment" (2026-11-20) ───────────────────────── */

const PICTURE_ACCEPT = 'image/png,image/jpeg,image/webp,image/gif';
const PICTURE_TYPE = /^image\/(png|jpeg|webp|gif)$/i;
/** The page's own sample, which it shows there until a campaign has a picture (`Main.dc.html`). */

/** Why a file cannot be that picture, or null when it can go up. Said before anything is sent. */
export function workflowShotProblem(file: File): string | null {
  if (!PICTURE_TYPE.test(file.type)) return `${file.name} is not a PNG, JPEG, WebP or GIF.`;
  if (file.size > MAX_AUDIO_BYTES) return `${file.name} is over 25 MB.`;
  return null;
}

/**
 * The picture in the page's "Keep the moment" section (the editor calls the
 * section How it works). Left alone it is the Founder's first product shot,
 * and the page's sample until there is one. Admin can put another picture
 * there, and take it off again to go back to that. It is an upload like every
 * campaign file, under its own purpose (`workflow_shot`), so it never becomes
 * a product card; a new one takes the place of the one before. Before launch
 * only, like every upload. In the page editor, a click on the picture does the
 * same replacing (`AdminPageEditor`).
 */
export function WorkflowShotEditor({
  campaignId,
  content,
  live,
  onSaved,
}: {
  campaignId: string;
  content: CampaignPageContent | null;
  live: boolean;
  onSaved: () => void;
}) {
  const id = useId();
  const own = content?.workflowShot ?? null;
  // The page's own rule for its default: the first product visual that is a picture (`Main.dc.html`).
  const first = (content?.visuals ?? []).find((visual) => visual.kind !== 'video') ?? null;
  const [busy, setBusy] = useState<string | null>(null);
  const [note, setNote] = useState<{ text: string; bad: boolean } | null>(null);
  const picker = useRef<HTMLInputElement>(null);

  async function run(what: string, work: () => Promise<unknown>, done: string) {
    setBusy(what);
    setNote(null);
    try {
      await work();
      setNote({ text: done, bad: false });
      onSaved();
    } catch (e: unknown) {
      setNote({ text: failed(e), bad: true });
    } finally {
      setBusy(null);
    }
  }

  function pick(file: File | undefined) {
    if (!file) return;
    const problem = workflowShotProblem(file);
    if (problem) {
      setNote({ text: problem, bad: true });
      return;
    }
    void run('upload', () => uploadFile(campaignId, file, 'workflow_shot', ''), 'Picture replaced. The page shows it now.');
  }

  const shown = own
    ? { src: own.src, from: 'Replaced with your picture' }
    : first
      ? { src: first.src, from: 'The Founder’s first product shot' }
      : { src: null, from: 'No product shot yet' };
  const off = live || busy !== null;
  return (
    <section className="record-group page-extras" aria-labelledby={`${id}-title`}>
      <header>
        <h2 id={`${id}-title`}>How it works picture</h2>
        <span>{shown.from}</span>
      </header>
      <div className="page-extras__body">
        <p className="page-extras__hint">
          {live
            ? 'The campaign is live. This picture changes before launch, like the page’s other files.'
            : 'The picture in the page’s “Keep the moment” section. Left alone, it is the Founder’s first product shot (a placeholder until there is one). Put another picture there, or go back to the default at any time before launch. PNG, JPEG, WebP or GIF, up to 25 MB.'}
        </p>
        <ul className="content-media__visuals">
          <li>
            {shown.src
              ? <img src={shown.src} alt="The picture in “Keep the moment” now" loading="lazy" />
              : <span className="content-media__none">The page shows a placeholder until the Founder adds a product shot.</span>}
            <span className="content-media__tile-actions">
              <span>On the page now</span>
            </span>
          </li>
        </ul>
        <input
          ref={picker}
          type="file"
          accept={PICTURE_ACCEPT}
          hidden
          aria-label="How it works picture file"
          onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ''; }}
        />
      </div>
      <div className="record-group__footer">
        <button type="button" disabled={off} onClick={() => picker.current?.click()}>
          {busy === 'upload' ? 'Uploading…' : 'Replace picture'}
        </button>
        {own ? (
          <button
            type="button"
            disabled={off}
            onClick={() =>
              void run(
                'remove',
                () => removeRow(campaignId, 'upload', own.id, ''),
                first ? 'Your picture is off the page. It shows the Founder’s first product shot again.' : 'Your picture is off the page. It shows its sample again.',
              )
            }
          >
            Use the default again
          </button>
        ) : null}
        {note ? <small role="status" className={note.bad ? 'page-extras__bad' : undefined}>{note.text}</small> : null}
      </div>
    </section>
  );
}

/* ── Product shots (Application review, 2026-11-17) ──────────────────────── */

const SHOT_ACCEPT = 'image/png,image/jpeg,image/webp,image/gif,video/mp4,video/quicktime';
const SHOT_TYPE = /^(image\/(png|jpeg|webp|gif)|video\/(mp4|quicktime))$/i;

/**
 * The page's product shots, added by Admin when the Founder has not uploaded
 * any (or enough) on their Visuals step. Each becomes one card in the page's
 * product section, after the ones already there; its heading and line are
 * written on the page above. Before launch only, like every upload.
 */
export function ProductShotsEditor({
  campaignId,
  content,
  live,
  onSaved,
}: {
  campaignId: string;
  content: CampaignPageContent | null;
  live: boolean;
  onSaved: () => void;
}) {
  const id = useId();
  const visuals = content?.visuals ?? [];
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ text: string; bad: boolean } | null>(null);
  const picker = useRef<HTMLInputElement>(null);

  async function add(files: File[]) {
    if (!files.length) return;
    const wrong = files.find((file) => !SHOT_TYPE.test(file.type));
    if (wrong) return setNote({ text: `${wrong.name} is not a PNG, JPEG, WebP, GIF, MP4 or MOV.`, bad: true });
    const big = files.find((file) => file.size > MAX_AUDIO_BYTES);
    if (big) return setNote({ text: `${big.name} is over 25 MB.`, bad: true });
    setBusy(true);
    let done = 0;
    try {
      for (const file of files) {
        setNote({ text: files.length > 1 ? `Uploading ${done + 1} of ${files.length}: ${file.name}…` : `Uploading ${file.name}…`, bad: false });
        await uploadFile(campaignId, file, 'visual', '');
        done += 1;
      }
      setNote({ text: `${done} product shot${done === 1 ? '' : 's'} added. The page shows ${done === 1 ? 'it' : 'them'} now.`, bad: false });
    } catch (e: unknown) {
      setNote({ text: `${done ? `${done} of ${files.length} uploaded before this one failed. ` : ''}${failed(e)}`, bad: true });
    } finally {
      setBusy(false);
      if (done) onSaved();
    }
  }

  async function remove(assetId: string, which: number) {
    setBusy(true);
    setNote(null);
    try {
      await removeRow(campaignId, 'upload', assetId, '');
      setNote({ text: `Shot ${which} removed from the page.`, bad: false });
      onSaved();
    } catch (e: unknown) {
      setNote({ text: failed(e), bad: true });
    } finally {
      setBusy(false);
    }
  }

  const off = live || busy;
  return (
    <section className="record-group page-extras" aria-labelledby={`${id}-title`}>
      <header>
        <h2 id={`${id}-title`}>Product shots</h2>
        <span>{visuals.length} shot{visuals.length === 1 ? '' : 's'} · one card each on the page</span>
      </header>
      <div className="page-extras__body">
        <p className="page-extras__hint">
          {live
            ? 'The campaign is live. Product shots change before launch, like the page’s other files.'
            : 'The Founder adds these on their Visuals step. If they haven’t, add them here: each becomes a card in the page’s product section, and you write its heading on the page above. Images or MP4/MOV video, up to 25 MB each.'}
        </p>
        {visuals.length ? (
          <ul className="content-media__visuals">
            {visuals.map((visual, index) => (
              <li key={visual.id}>
                {visual.kind === 'video' ? (
                  <video src={visual.src} controls preload="metadata" aria-label={visual.alt} />
                ) : (
                  <img src={visual.src} alt={visual.alt} loading="lazy" />
                )}
                <span className="content-media__tile-actions">
                  <span>Shot {index + 1}</span>
                  {live ? null : (
                    <button type="button" disabled={off} onClick={() => void remove(visual.id, index + 1)} aria-label={`Remove shot ${index + 1}`}>
                      Remove
                    </button>
                  )}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="page-extras__hint">No product shots yet. The page leaves its product section out until there is one.</p>
        )}
        <input
          ref={picker}
          type="file"
          accept={SHOT_ACCEPT}
          multiple
          hidden
          aria-label="Product shot files"
          onChange={(e) => { void add(Array.from(e.target.files ?? [])); e.target.value = ''; }}
        />
      </div>
      <div className="record-group__footer">
        <button type="button" disabled={off} onClick={() => picker.current?.click()}>
          {busy ? 'Working…' : 'Add product shots'}
        </button>
        {note ? <small role="status" className={note.bad ? 'page-extras__bad' : undefined}>{note.text}</small> : null}
      </div>
    </section>
  );
}

/* ── Updates (2026-11-17) ────────────────────────────────────────────────── */

type Update = { title: string; date: string; lead: string; body: string };

/** As the server keeps them (`page-design.ts`). */
const MAX_UPDATES = 20;
const MAX_UPDATE_TITLE = 140;
const MAX_UPDATE_LEAD = 400;
const MAX_UPDATE_BODY = 4000;

/**
 * The page's sample updates (`public/campaign-reference/Main.dc.html`,
 * `renderVals`): what the inbox shows until Admin saves the campaign's own, so
 * they are where Admin starts — keep, change, reorder or remove them.
 */
const SAMPLE_UPDATES: readonly Update[] = [
  { title: 'A closer look at the editor', date: '2026-10-10', lead: 'The screenshots show vertical framing, trimming, and editable captions.', body: 'Have a look through the gallery to see each part of the workflow.' },
  { title: 'Your clips. Your call.', date: '2026-10-08', lead: 'Choose what to keep from your own Twitch channel.', body: 'Download a keeper, shape the frame, and finish the captions before you export.' },
  { title: 'Start small. Follow the build.', date: '2026-10-07', lead: 'Reserve now, with the $3 fee charged only if the campaign reaches its target.', body: 'The plan’s price comes later, after the promised release is real and usable and you confirm the payment.' },
];

/** Today, as the date field writes it (`YYYY-MM-DD`, local). */
const today = () => new Date().toLocaleDateString('en-CA');

/**
 * The page's update inbox: add, change, reorder and remove updates. Saved to
 * the page design (`updates`); until then the page shows its samples. Removing
 * every update and saving leaves the inbox out of the page. Before launch
 * only — a live campaign's updates are the Founder's own posts.
 */
export function UpdatesEditor({
  campaignId,
  content,
  live,
  onSaved,
}: {
  campaignId: string;
  content: CampaignPageContent | null;
  live: boolean;
  onSaved: () => void;
}) {
  const id = useId();
  const saved = content?.design?.updates?.items ?? null;
  const savedJson = JSON.stringify(saved ?? SAMPLE_UPDATES);
  const [draft, setDraft] = useState<Update[]>(() => JSON.parse(savedJson) as Update[]);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ text: string; bad: boolean } | null>(null);
  useEffect(() => { setDraft(JSON.parse(savedJson) as Update[]); }, [savedJson]);

  const dirty = saved === null || JSON.stringify(draft) !== savedJson;
  const setItem = (index: number, change: Partial<Update>) =>
    setDraft((d) => d.map((item, i) => (i === index ? { ...item, ...change } : item)));
  const move = (index: number, by: number) =>
    setDraft((d) => {
      const items = [...d];
      const [item] = items.splice(index, 1);
      items.splice(index + by, 0, item!);
      return items;
    });

  async function save(items: Update[] | null, done: string) {
    const untitled = items?.findIndex((item) => !item.title.trim()) ?? -1;
    if (items && untitled >= 0) return setNote({ text: `Give update ${untitled + 1} a title, or remove it.`, bad: true });
    const undated = items?.findIndex((item) => !/^\d{4}-\d{2}-\d{2}$/.test(item.date)) ?? -1;
    if (items && undated >= 0) return setNote({ text: `Give update ${undated + 1} a date.`, bad: true });
    setBusy(true);
    setNote(null);
    try {
      await savePageDesign(campaignId, {
        updates: items === null ? null : { items: items.map((item) => ({ title: item.title.trim(), date: item.date, lead: item.lead.trim(), body: item.body.trim() })) },
      });
      setNote({ text: done, bad: false });
      onSaved();
    } catch (e: unknown) {
      setNote({ text: failed(e), bad: true });
    } finally {
      setBusy(false);
    }
  }

  const off = live || busy;
  return (
    <section className="record-group page-extras" aria-labelledby={`${id}-title`}>
      <header>
        <h2 id={`${id}-title`}>Updates</h2>
        <span>
          {draft.length} update{draft.length === 1 ? '' : 's'} · {saved === null ? 'the page’s samples' : saved.length ? 'written for this campaign' : 'none shown'}
        </span>
      </header>
      <div className="page-extras__body">
        <p className="page-extras__hint">
          {live
            ? 'The campaign is live, so its updates are the Founder’s own posts.'
            : saved === null
              ? 'The page shows these sample updates until you save the campaign’s own. Change, reorder or remove them, add new ones, then save. Saving with none leaves the inbox off the page.'
              : 'The page’s inbox shows these, newest first as you order them. Saving with none leaves the inbox off the page.'}
        </p>
        <ol className="page-extras__reviews">
          {draft.map((item, index) => (
            <li key={index} className="page-extras__review">
              <div className="page-extras__review-head">
                <strong>Update {index + 1}</strong>
                <span className="page-extras__review-actions">
                  <button type="button" disabled={off || index === 0} onClick={() => move(index, -1)} aria-label={`Move update ${index + 1} up`}>Up</button>
                  <button type="button" disabled={off || index === draft.length - 1} onClick={() => move(index, 1)} aria-label={`Move update ${index + 1} down`}>Down</button>
                  <button type="button" disabled={off} onClick={() => setDraft((d) => d.filter((_, i) => i !== index))} aria-label={`Remove update ${index + 1}`}>
                    Remove
                  </button>
                </span>
              </div>
              <div className="page-extras__pair">
                <label className="page-extras__field">
                  <span>Title</span>
                  <input type="text" maxLength={MAX_UPDATE_TITLE} value={item.title} disabled={off} aria-label={`Update ${index + 1} title`} onChange={(e) => setItem(index, { title: e.target.value })} />
                </label>
                <label className="page-extras__field">
                  <span>Date</span>
                  <input type="date" value={item.date} disabled={off} aria-label={`Update ${index + 1} date`} onChange={(e) => setItem(index, { date: e.target.value })} />
                </label>
              </div>
              <label className="page-extras__field">
                <span>First line</span>
                <input type="text" maxLength={MAX_UPDATE_LEAD} value={item.lead} disabled={off} aria-label={`Update ${index + 1} first line`} onChange={(e) => setItem(index, { lead: e.target.value })} />
              </label>
              <label className="page-extras__field">
                <span>Message</span>
                <textarea rows={3} maxLength={MAX_UPDATE_BODY} value={item.body} disabled={off} aria-label={`Update ${index + 1} message`} onChange={(e) => setItem(index, { body: e.target.value })} />
              </label>
            </li>
          ))}
        </ol>
        {draft.length ? null : <p className="page-extras__hint">No updates. Saved like this, the page leaves its inbox out.</p>}
      </div>
      <div className="record-group__footer">
        <button
          type="button"
          disabled={off || draft.length >= MAX_UPDATES}
          onClick={() => setDraft((d) => [{ title: '', date: today(), lead: '', body: '' }, ...d])}
        >
          Add update
        </button>
        <button type="button" disabled={off || !dirty} onClick={() => void save(draft, draft.length ? 'Updates saved. The page shows them now.' : 'Saved with no updates. The page leaves its inbox out.')}>
          Save updates
        </button>
        {saved !== null ? (
          <button type="button" disabled={off} onClick={() => void save(null, 'The page shows its sample updates again.')}>
            Use the samples again
          </button>
        ) : null}
        {note ? <small role="status" className={note.bad ? 'page-extras__bad' : undefined}>{note.text}</small> : null}
      </div>
    </section>
  );
}

/* ── Reviews ─────────────────────────────────────────────────────────────── */

const reviewsOf = (content: CampaignPageContent | null) => {
  const saved = content?.design?.reviews;
  return {
    on: saved?.on === true,
    heading: saved?.heading ?? '',
    items: (saved?.items ?? []).map((item) => ({ quote: item.quote, name: item.name, label: item.label })),
  };
};

export function ReviewsEditor({
  campaignId,
  content,
  live,
  onSaved,
}: {
  campaignId: string;
  content: CampaignPageContent | null;
  live: boolean;
  onSaved: () => void;
}) {
  const id = useId();
  const savedJson = JSON.stringify(reviewsOf(content));
  const [draft, setDraft] = useState(() => reviewsOf(content));
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ text: string; bad: boolean } | null>(null);
  // What the campaign holds, again, whenever it changes (after a save, or a reload).
  useEffect(() => { setDraft(JSON.parse(savedJson) as ReturnType<typeof reviewsOf>); }, [savedJson]);

  const dirty = JSON.stringify(draft) !== savedJson;
  const brand = content?.name ?? 'the product';
  const written = draft.items.filter((item) => item.quote.trim());

  const setItem = (index: number, change: Partial<Review>) =>
    setDraft((d) => ({ ...d, items: d.items.map((item, i) => (i === index ? { ...item, ...change } : item)) }));
  const move = (index: number, by: number) =>
    setDraft((d) => {
      const items = [...d.items];
      const [item] = items.splice(index, 1);
      items.splice(index + by, 0, item!);
      return { ...d, items };
    });

  /** Why `next` cannot be saved as it stands, or null. */
  const problem = (next: typeof draft): string | null => {
    if (live && !reason.trim()) return 'The campaign is live, so say why the reviews change now.';
    if (next.on && !next.items.some((item) => item.quote.trim())) return 'Add a review first — the section shows only with at least one.';
    return null;
  };

  /** Saves `next`; true once it is saved. A refusal is said under the buttons. */
  async function save(next: typeof draft, done: string): Promise<boolean> {
    const why = problem(next);
    if (why) {
      setNote({ text: why, bad: true });
      return false;
    }
    setBusy(true);
    setNote(null);
    try {
      const items = next.items.filter((item) => item.quote.trim());
      await savePageDesign(campaignId, { reviews: { on: next.on, heading: next.heading.trim() || null, items } }, live ? reason.trim() : '');
      setNote({ text: done, bad: false });
      setReason('');
      onSaved();
      return true;
    } catch (e: unknown) {
      setNote({ text: failed(e), bad: true });
      return false;
    } finally {
      setBusy(false);
    }
  }

  /** The switch saves at once (with any edits waiting), and stays where it was if that fails. */
  function toggle(on: boolean) {
    const next = { ...draft, on };
    const why = problem(next);
    if (why) {
      setNote({ text: why, bad: true });
      return;
    }
    setDraft(next);
    void save(next, on ? 'The reviews section is on. The page shows it now.' : 'The reviews section is off. The page leaves it out.').then((ok) => {
      if (!ok) setDraft((d) => ({ ...d, on: !on }));
    });
  }

  return (
    <section className="record-group page-extras" aria-labelledby={`${id}-title`}>
      <header>
        <h2 id={`${id}-title`}>Reviews</h2>
        <span>{written.length} review{written.length === 1 ? '' : 's'} · {draft.on ? 'shown on the page' : 'hidden'}</span>
      </header>
      <div className="page-extras__body">
        <label className="page-extras__switch">
          <input
            type="checkbox"
            role="switch"
            checked={draft.on}
            disabled={busy}
            onChange={(e) => toggle(e.target.checked)}
          />
          <span>Show the reviews section on the page</span>
        </label>
        <p className="page-extras__hint">
          Off until you switch it on — turn it on when there are enough reviews. You can switch it off again at any time{live ? '; the campaign is live, so each change carries a reason' : ''}.
        </p>

        <label className="page-extras__field">
          <span>Heading</span>
          <input
            type="text"
            maxLength={200}
            value={draft.heading}
            placeholder={`Here’s what people like you are saying about ${brand}.`}
            onChange={(e) => setDraft((d) => ({ ...d, heading: e.target.value }))}
          />
        </label>

        <ol className="page-extras__reviews">
          {draft.items.map((item, index) => (
            <li key={index} className="page-extras__review">
              <div className="page-extras__review-head">
                <strong>Review {index + 1}</strong>
                <span className="page-extras__review-actions">
                  <button type="button" disabled={index === 0} onClick={() => move(index, -1)} aria-label={`Move review ${index + 1} up`}>Up</button>
                  <button type="button" disabled={index === draft.items.length - 1} onClick={() => move(index, 1)} aria-label={`Move review ${index + 1} down`}>Down</button>
                  <button
                    type="button"
                    onClick={() => setDraft((d) => ({ ...d, items: d.items.filter((_, i) => i !== index) }))}
                    aria-label={`Remove review ${index + 1}`}
                  >
                    Remove
                  </button>
                </span>
              </div>
              <label className="page-extras__field">
                <span>Quote</span>
                <textarea
                  rows={3}
                  maxLength={MAX_QUOTE}
                  value={item.quote}
                  aria-label={`Review ${index + 1} quote`}
                  onChange={(e) => setItem(index, { quote: e.target.value })}
                />
              </label>
              <div className="page-extras__pair">
                <label className="page-extras__field">
                  <span>Name</span>
                  <input type="text" maxLength={80} value={item.name} placeholder="Sam K." aria-label={`Review ${index + 1} name`} onChange={(e) => setItem(index, { name: e.target.value })} />
                </label>
                <label className="page-extras__field">
                  <span>Label</span>
                  <input type="text" maxLength={60} value={item.label} placeholder="Backer" aria-label={`Review ${index + 1} label`} onChange={(e) => setItem(index, { label: e.target.value })} />
                </label>
              </div>
            </li>
          ))}
        </ol>
        {draft.items.length ? null : <p className="page-extras__hint">No reviews yet.</p>}

        {live ? (
          <label className="page-extras__field">
            <span>Reason for this change</span>
            <textarea rows={2} value={reason} onChange={(e) => setReason(e.target.value)} />
          </label>
        ) : null}
      </div>
      <div className="record-group__footer">
        <button
          type="button"
          disabled={busy || draft.items.length >= MAX_REVIEWS}
          onClick={() => setDraft((d) => ({ ...d, items: [...d.items, { quote: '', name: '', label: '' }] }))}
        >
          Add review
        </button>
        <button type="button" disabled={busy || !dirty} onClick={() => void save(draft, 'Reviews saved.')}>
          Save reviews
        </button>
        {note ? <small role="status" className={note.bad ? 'page-extras__bad' : undefined}>{note.text}</small> : null}
      </div>
    </section>
  );
}

/* ── Founder interview ───────────────────────────────────────────────────── */

export function InterviewEditor({
  campaignId,
  content,
  live,
  onSaved,
}: {
  campaignId: string;
  content: CampaignPageContent | null;
  live: boolean;
  onSaved: () => void;
}) {
  const id = useId();
  const audio = content?.interview?.audio ?? null;
  const saved = content?.design?.interview?.transcript ?? '';
  const [transcript, setTranscript] = useState(saved);
  const [busy, setBusy] = useState<string | null>(null);
  const [note, setNote] = useState<{ text: string; bad: boolean } | null>(null);
  const recording = useRef<HTMLInputElement>(null);
  const textFile = useRef<HTMLInputElement>(null);
  useEffect(() => { setTranscript(saved); }, [saved]);

  async function run(what: string, work: () => Promise<unknown>, done: string) {
    setBusy(what);
    setNote(null);
    try {
      await work();
      setNote({ text: done, bad: false });
      onSaved();
    } catch (e: unknown) {
      setNote({ text: failed(e), bad: true });
    } finally {
      setBusy(null);
    }
  }

  function pickRecording(file: File | undefined) {
    if (!file) return;
    if (!AUDIO_TYPE.test(file.type) && !AUDIO_NAME.test(file.name)) {
      setNote({ text: 'Upload the recording as MP3, M4A, WAV or WebM.', bad: true });
      return;
    }
    if (file.size > MAX_AUDIO_BYTES) {
      setNote({ text: 'That recording is over 25 MB. An MP3 or M4A of a few minutes is well under.', bad: true });
      return;
    }
    void run('upload', () => uploadFile(campaignId, file, 'interview_audio', ''), 'Recording uploaded. The page plays it now.');
  }

  function readTranscript(file: File | undefined) {
    if (!file) return;
    if (file.size > MAX_TRANSCRIPT * 4) {
      setNote({ text: 'That file is too long for a transcript.', bad: true });
      return;
    }
    void file.text().then(
      (text) => {
        setTranscript(text.slice(0, MAX_TRANSCRIPT));
        setNote({ text: `${file.name} read. Check it, then save the transcript.`, bad: false });
      },
      () => setNote({ text: 'That file could not be read as text.', bad: true }),
    );
  }

  const off = live || busy !== null;
  return (
    <section className="record-group page-extras" aria-labelledby={`${id}-title`}>
      <header>
        <h2 id={`${id}-title`}>Founder interview</h2>
        <span>{audio ? 'Recording added' : 'No recording yet'} · {saved ? 'transcript written' : 'no transcript'}</span>
      </header>
      <div className="page-extras__body">
        {live ? <p className="page-extras__hint">The campaign is live. The interview changes before launch, like the page’s other files.</p> : null}
        <div className="page-extras__field">
          <span>Recording</span>
          {audio ? (
            <audio className="page-extras__audio" src={audio.src} controls preload="metadata" aria-label="Founder interview recording" />
          ) : (
            <p className="page-extras__hint">None yet. The page shows a sample player until there is one.</p>
          )}
          <p className="page-extras__hint">MP3, M4A, WAV or WebM, up to 25 MB.</p>
          <input
            ref={recording}
            type="file"
            accept={AUDIO_ACCEPT}
            hidden
            aria-label="Interview recording file"
            onChange={(e) => { pickRecording(e.target.files?.[0]); e.target.value = ''; }}
          />
        </div>

        <label className="page-extras__field">
          <span>Transcript</span>
          <textarea
            rows={8}
            maxLength={MAX_TRANSCRIPT}
            value={transcript}
            disabled={live}
            placeholder={'0:00 Who I am and what I’m building\n0:18 The problem I kept running into\n…'}
            onChange={(e) => setTranscript(e.target.value)}
          />
        </label>
        <p className="page-extras__hint">
          Lines that start with a time (“0:18 …”) become places to jump to in the player; plain text shows as paragraphs. A .txt, .srt or .vtt file can be read in.
        </p>
        <input
          ref={textFile}
          type="file"
          accept=".txt,.srt,.vtt,text/plain,text/vtt"
          hidden
          aria-label="Transcript file"
          onChange={(e) => { readTranscript(e.target.files?.[0]); e.target.value = ''; }}
        />
      </div>
      <div className="record-group__footer">
        <button type="button" disabled={off} onClick={() => recording.current?.click()}>
          {busy === 'upload' ? 'Uploading…' : audio ? 'Replace recording' : 'Upload recording'}
        </button>
        {audio ? (
          <button
            type="button"
            disabled={off}
            onClick={() => void run('remove', () => removeRow(campaignId, 'upload', audio.id, ''), 'Recording removed. The page shows its sample player.')}
          >
            Remove recording
          </button>
        ) : null}
        <button type="button" disabled={off} onClick={() => textFile.current?.click()}>
          Read transcript from a file
        </button>
        <button
          type="button"
          disabled={off || transcript.trim() === saved.trim()}
          onClick={() =>
            void run(
              'transcript',
              () => savePageDesign(campaignId, { interview: { transcript: transcript.trim() || null } }),
              transcript.trim() ? 'Transcript saved. The page shows it now.' : 'Transcript removed.',
            )
          }
        >
          Save transcript
        </button>
        {note ? <small role="status" className={note.bad ? 'page-extras__bad' : undefined}>{note.text}</small> : null}
      </div>
    </section>
  );
}
