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
      <ReviewsEditor {...props} />
      <InterviewEditor {...props} />
    </>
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
