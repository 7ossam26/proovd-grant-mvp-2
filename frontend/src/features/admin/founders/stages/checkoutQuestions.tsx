/**
 * The checkout form's questions, as Admin sets them for a campaign (2026-11-20).
 *
 * A backer who preorders fills in a form the owner wrote: who they are, four
 * questions, and a last box for the Founder (`shared/checkout/checkout-form.ts`).
 * Its wording is fixed. Three things in it are the campaign's own, and Admin
 * sets them here, under the page, where the rest of the campaign page is set:
 *
 *  · the job question 1 asks about ("What do you mostly use today to [job]?");
 *  · the two to four alternatives the Founder named, which question 1 lists;
 *  · the kinds of people question 4 offers: the Founder's target segments and
 *    a couple of neighbouring ones. Roles or situations only.
 *
 * [founder], [company] and [product] come from the campaign and are not set
 * here. Until Admin sets anything the form still works: question 1 asks what
 * the backer uses "for this" and names no alternative, and question 4 is a
 * line the backer writes. Nothing is made up on the Founder's behalf.
 *
 * Saved to the campaign's page design (`PUT …/setup/page-design`, `checkout`).
 * Unlike most of the page it can change once the campaign is live, with a
 * reason that History keeps, as the reviews can.
 */

import { useEffect, useId, useState } from 'react';
import {
  CHECKOUT_ALTERNATIVES_MAX,
  CHECKOUT_ALTERNATIVES_MIN,
  CHECKOUT_CHOICE_MAX,
  CHECKOUT_JOB_MAX,
  CHECKOUT_SEGMENTS_MAX,
  checkoutJob,
  checkoutUsesQuestion,
  type CampaignPageContent,
} from '@proovd/shared';
import { asRequestError, refusalLine } from './recordGroup.js';
import { savePageDesign } from './contentEdits.js';

interface Draft {
  job: string;
  /** One alternative a line. */
  alternatives: string;
  /** One kind of person a line. */
  segments: string;
}

const draftOf = (content: CampaignPageContent | null): Draft => {
  const saved = content?.design?.checkout;
  return { job: saved?.job ?? '', alternatives: (saved?.alternatives ?? []).join('\n'), segments: (saved?.segments ?? []).join('\n') };
};

/** A box of lines as a list: tidied, with empty lines and repeats left out, as the server keeps it. */
export function linesOf(text: string): string[] {
  const out: string[] = [];
  for (const line of text.split(/\r?\n/)) {
    const name = line.replace(/\s+/g, ' ').trim();
    if (name && !out.some((kept) => kept.toLowerCase() === name.toLowerCase())) out.push(name);
  }
  return out;
}

/** Why the questions cannot be saved as written, or null. Said before anything is sent. */
export function checkoutQuestionsProblem(draft: Draft): string | null {
  const alternatives = linesOf(draft.alternatives);
  const segments = linesOf(draft.segments);
  if (alternatives.length > 0 && alternatives.length < CHECKOUT_ALTERNATIVES_MIN) return 'Name two to four alternatives, or none yet.';
  if (alternatives.length > CHECKOUT_ALTERNATIVES_MAX) return 'Name at most four alternatives.';
  if (segments.length > CHECKOUT_SEGMENTS_MAX) return 'List at most eight kinds of people.';
  const long = [...alternatives, ...segments].find((name) => name.length > CHECKOUT_CHOICE_MAX);
  if (long) return `“${long}” is over ${CHECKOUT_CHOICE_MAX} characters. Shorten it.`;
  if (checkoutJob(draft.job).length > CHECKOUT_JOB_MAX) return `Keep the job to ${CHECKOUT_JOB_MAX} characters.`;
  return null;
}

const failed = (e: unknown) => refusalLine(asRequestError(e)) ?? 'That could not be saved. Nothing has changed.';

export function CheckoutQuestionsEditor({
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
  const isSet = Boolean(content?.design?.checkout);
  const savedJson = JSON.stringify(draftOf(content));
  const [draft, setDraft] = useState<Draft>(() => draftOf(content));
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ text: string; bad: boolean } | null>(null);
  // What the campaign holds, again, whenever it changes (after a save, or a reload).
  useEffect(() => { setDraft(JSON.parse(savedJson) as Draft); }, [savedJson]);

  const dirty = JSON.stringify(draft) !== savedJson;
  const job = checkoutJob(draft.job);
  const alternatives = linesOf(draft.alternatives);
  const segments = linesOf(draft.segments);
  const empty = !job && alternatives.length === 0 && segments.length === 0;

  async function save(clear: boolean) {
    const problem = clear ? null : checkoutQuestionsProblem(draft);
    if (problem) return setNote({ text: problem, bad: true });
    if (live && !reason.trim()) return setNote({ text: 'The campaign is live, so say why the questions change now.', bad: true });
    setBusy(true);
    setNote(null);
    try {
      const nothing = clear || empty;
      await savePageDesign(campaignId, { checkout: nothing ? null : { job: job || null, alternatives, segments } }, live ? reason.trim() : '');
      setNote({
        text: nothing ? 'Cleared. The form asks its questions with nothing of this campaign’s in them.' : 'Checkout questions saved. The next backer is asked them.',
        bad: false,
      });
      setReason('');
      onSaved();
    } catch (e: unknown) {
      setNote({ text: failed(e), bad: true });
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="record-group page-extras" aria-labelledby={`${id}-title`}>
      <header>
        <h2 id={`${id}-title`}>Checkout questions</h2>
        <span>{isSet ? 'Set for this campaign' : 'Not set yet'}</span>
      </header>
      <div className="page-extras__body">
        <p className="page-extras__hint">
          What a backer is asked when they preorder. The questions are the same for every campaign; these three parts are this
          campaign’s own. The Founder’s name, the company and the product come from the campaign. Until you set them, question 1
          asks what the backer uses “for this” and names no alternatives, and question 4 is a line the backer writes
          {live ? '. The campaign is live, so each change carries a reason' : ''}.
        </p>

        <label className="page-extras__field">
          <span>The job in question 1</span>
          <input
            type="text"
            maxLength={CHECKOUT_JOB_MAX + 4}
            value={draft.job}
            disabled={busy}
            aria-describedby={`${id}-job`}
            onChange={(e) => setDraft((d) => ({ ...d, job: e.target.value }))}
          />
        </label>
        <p className="page-extras__hint" id={`${id}-job`}>
          Backers read: “{job ? checkoutUsesQuestion(job) : 'What do you mostly use today to …?'}”
        </p>

        <label className="page-extras__field">
          <span>Alternatives the Founder named</span>
          <textarea
            rows={4}
            value={draft.alternatives}
            disabled={busy}
            aria-describedby={`${id}-alternatives`}
            onChange={(e) => setDraft((d) => ({ ...d, alternatives: e.target.value }))}
          />
        </label>
        <p className="page-extras__hint" id={`${id}-alternatives`}>
          One a line, two to four, by the names the Founder gave. Question 1 lists them first; every backer is also offered a
          workaround, nothing, and Other.
        </p>

        <label className="page-extras__field">
          <span>Who question 4 offers</span>
          <textarea
            rows={5}
            value={draft.segments}
            disabled={busy}
            aria-describedby={`${id}-segments`}
            onChange={(e) => setDraft((d) => ({ ...d, segments: e.target.value }))}
          />
        </label>
        <p className="page-extras__hint" id={`${id}-segments`}>
          One a line, up to eight: the Founder’s target segments and a couple of neighbouring ones. Roles or situations only,
          nothing sensitive. Every backer is also offered Other.
        </p>

        {live ? (
          <label className="page-extras__field">
            <span>Reason for changing the questions</span>
            <textarea rows={2} value={reason} onChange={(e) => setReason(e.target.value)} />
          </label>
        ) : null}
      </div>
      <div className="record-group__footer">
        <button type="button" disabled={busy || !dirty} onClick={() => void save(false)}>
          {busy ? 'Saving…' : 'Save checkout questions'}
        </button>
        {isSet ? (
          <button type="button" disabled={busy} onClick={() => void save(true)}>
            Clear them
          </button>
        ) : null}
        {note ? <small role="status" className={note.bad ? 'page-extras__bad' : undefined}>{note.text}</small> : null}
      </div>
    </section>
  );
}
