/** Problem and solution share the responsive review, editable frame and GSAP motion.
 * Saved answers, autosave and each step's next destination remain independent. */
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { useParams, useSearchParams } from 'react-router';
import { createPortal } from 'react-dom';
import { ANSWER_STICKERS, ClipSticker } from './ClipSticker.js';
import { MobileAnswerEditor } from './MobileAnswerEditor.js';
import { usePhoneLayout } from './usePhoneLayout.js';
import { founderFlowPath } from '@proovd/shared';
import { Measure, Section, StatePanel } from '../../components/index.js';
import {
  problemGroupGlide,
  problemReviewFlourish,
  problemReviewIntro,
  problemToggle,
} from '../../components/anim.js';
import './problem-review.css';
import { describeSaveState } from '../../lib/autosave.js';
import { useAutosave } from '../../lib/useAutosave.js';
import { LinkUnavailable } from '../LinkUnavailable.js';
import {
  fetchVetting,
  saveVetting,
  type VettingPatch,
  type VettingState,
} from '../draft/api.js';
import { FlowPage, useFlowNav } from './FlowPage.js';

type AnswerField = 'problem' | 'solution';

interface Config {
  field: AnswerField;
  /** The word after the sticker. The reference's own `probWord`. */
  word: string;
  /** Where Next goes. */
  nextPageId: string;
  /** The field's accessible name. The reference gives it none. */
  label: string;
}

const CONFIG: Record<AnswerField, Config> = {
  problem: {
    field: 'problem',
    word: 'problem',
    nextPageId: 'solution',
    label: 'How we understood your problem',
  },
  solution: {
    field: 'solution',
    word: 'solution',
    // The reach orbit, built 2026-08-20 — the reference's own
    // `onProbNext:()=>this.pageGo(c==='solution'?'reach':'solution')`.
    nextPageId: 'reach',
    label: 'How we understood your solution',
  },
};

/**
 * What `Next` says when the box is empty, per answer.
 *
 * Written so it is true whether Proovd drafted this answer or not: an Admin who
 * recorded nothing at intake and a Founder who deleted what was drafted arrive
 * at the same empty box, and a sentence naming a draft that never existed would
 * be wrong for one of them.
 */
const EMPTY_ANSWER: Record<AnswerField, string> = {
  problem:
    'Your campaign cannot be submitted without the problem, so this one cannot be skipped. Write it in your own words — a sentence or two is plenty.',
  solution:
    'Your campaign cannot be submitted without the solution, so this one cannot be skipped. Write it in your own words — a sentence or two is plenty.',
};

/** The read headline before the sticker, word by word for the entrance. */
const HEAD_WORDS = ['This', 'is', 'how', 'we', 'understood', 'your'];

/** The headline's stickers (ClipSticker's ANSWER_STICKERS): the affiliate's pitch shows the same two. */
const HEAD_STICKER: Record<AnswerField, (typeof ANSWER_STICKERS)[AnswerField]> = ANSWER_STICKERS;

function HeadSticker({ field, className }: { field: AnswerField; className: string }) {
  return <ClipSticker className={className} {...HEAD_STICKER[field]} />;
}

export function ProblemConfirm() {
  return <ConfirmAnswer config={CONFIG.problem} />;
}

export function SolutionConfirm() {
  return <ConfirmAnswer config={CONFIG.solution} />;
}

function ConfirmAnswer({ config }: { config: Config }) {
  const { token = '' } = useParams();
  const [loaded, setLoaded] = useState<VettingState | null>(null);
  const [unavailable, setUnavailable] = useState(false);
  const [value, setValue] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetchVetting(token)
      .then((state) => {
        if (cancelled) return;
        setLoaded(state);
        setValue(state[config.field] ?? '');
      })
      .catch(() => {
        if (!cancelled) setUnavailable(true);
      });
    return () => {
      cancelled = true;
    };
  }, [token, config.field]);

  if (unavailable) return <LinkUnavailable />;

  if (loaded === null || value === null) {
    return (
      <Section>
        <Measure>
          <StatePanel
            state="Opening your saved answers"
            whatHappened="We're finding anything you've already written. Nothing has been submitted."
            next="Your answer appears in a moment."
            owner="Proovd"
            nextUpdate="Within a few seconds"
            action="No action needed"
            reference="Your invitation link"
          />
        </Measure>
      </Section>
    );
  }

  return (
    <FlowPage pageId={config.field} param={token}>
      <PaperScreen config={config} token={token} initial={value} />
    </FlowPage>
  );
}

type PilotSubmission = { busy: boolean; error: string; confirm: (answer: string) => void };
export function PilotAnswer({ kind, initial, ...pilot }: PilotSubmission & { kind: AnswerField; initial: string }) {
  return <PaperScreen config={CONFIG[kind]} initial={initial} token="" pilot={pilot} />;
}

function PaperScreen({
  pilot,
  config,
  token,
  initial,
}: {
  pilot?: PilotSubmission;
  config: Config;
  token: string;
  initial: string;
}) {
  const { leave } = useFlowNav();
  const [params] = useSearchParams();
  const root = useRef<HTMLDivElement>(null);
  const head = useRef<HTMLHeadingElement>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  const scrollRail = useRef<HTMLSpanElement>(null);
  const scrollThumb = useRef<HTMLSpanElement>(null);
  const col = useRef<HTMLDivElement>(null);
  const stopIntro = useRef<() => void>(() => {});
  // Where the card sat just before the read/edit swap, for the phone glide.
  const panelTopBefore = useRef<number | null>(null);
  const editorOrigin = useRef<DOMRect | null>(null);
  const phone = usePhoneLayout();

  /**
   * Where `Next` goes when Positioning sent somebody here to fill this in.
   *
   * `AnswerPage`'s `?from=review` contract, applied to the one other place in
   * the flow that sends a Founder back for an answer. Without it, filling the
   * problem costs seven screens to return — solution, reach, the campaign path,
   * the address, a NEW six-digit code, and both confirms — which is the ring
   * again, walked by hand rather than by the router.
   *
   * In the address rather than in state, for the reason Session D records: it
   * survives a reload in the middle of the edit.
   */
  const returnTo = params.get('from') === 'positioning' ? 'positioning' : null;

  const [value, setValue] = useState(initial);
  const [editing, setEditingState] = useState(false);
  const [moreBelow, setMoreBelow] = useState(false);
  const measureScroll = useCallback(() => {
    const el = field.current;
    if (!el) return;
    const room = el.scrollHeight - el.clientHeight;
    setMoreBelow(room - el.scrollTop > 1);
    const rail = scrollRail.current;
    const thumb = scrollThumb.current;
    if (rail && thumb) {
      rail.hidden = room <= 1;
      const travel = Math.max(0, rail.clientHeight - thumb.offsetHeight - 4);
      thumb.style.transform = `translateY(${room > 0 ? Math.min(1, Math.max(0, el.scrollTop / room)) * travel : 0}px)`;
    }
  }, []);
  useLayoutEffect(measureScroll, [measureScroll, value, editing]);
  useEffect(() => {
    const el = field.current;
    if (!el) return;
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measureScroll) : null;
    observer?.observe(el);
    document.fonts?.addEventListener('loadingdone', measureScroll);
    return () => {
      observer?.disconnect();
      document.fonts?.removeEventListener('loadingdone', measureScroll);
    };
  }, [measureScroll]);
  /** Every read/edit swap goes through here, so the card's spot is recorded first. */
  function setEditing(next: boolean | ((on: boolean) => boolean)) {
    editorOrigin.current = root.current?.querySelector('[data-prob-part="panel"]')?.getBoundingClientRect() ?? null;
    panelTopBefore.current =
      root.current?.querySelector('[data-prob-part="panel"]')?.getBoundingClientRect().top ?? null;
    setEditingState(next);
  }
  const [alert, setAlert] = useState<string | null>(null);

  const autosave = useAutosave<VettingPatch>(
    useCallback((patch: VettingPatch) => saveVetting(token, patch), [token]),
  );

  useLayoutEffect(() => {
    stopIntro.current = problemReviewIntro(root.current);
    const stopFlourish = problemReviewFlourish(root.current);
    return () => {
      stopIntro.current();
      stopFlourish();
    };
    // Mount only: re-running it would stage the page a second time.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // The read/edit swap.
  //
  // Keyed on the previous VALUE, not on a "skip the first invocation" flag.
  // React re-invokes an effect immediately after tearing it down on mount
  // under StrictMode, and a flag that has already been flipped lets the second
  // pass through — which here ran `problemToggle` before anybody had touched
  // anything, and its `clearProps` wiped every element the entrance had just
  // staged. The whole reveal was gone in development and present in
  // production, which is the worst way to find that out. Comparing values
  // makes a re-invocation with nothing changed a genuine no-op.
  const wasEditing = useRef(editing);
  useLayoutEffect(() => {
    if (wasEditing.current === editing) return;
    wasEditing.current = editing;
    stopIntro.current();
    if (phone) return;
    const stop = problemToggle(root.current, head.current, editing);

    // Focus first: on a phone that brings the keyboard and its layout
    // (keyboardLift.ts marks the page and its height), so the glide below
    // measures where the card really ends up.
    const ta = field.current;
    if (ta && editing) {
      ta.focus();
      const end = ta.value.length;
      try {
        ta.setSelectionRange(end, end);
      } catch {
        /* a field that refuses a caret is still an editable field */
      }
    }

    // Phones only: the group is centred while reading and sits on the
    // keyboard while editing. Glide it from the spot it was in rather than
    // letting the layout change cut. Desktop keeps its own behaviour.
    let stopGlide: () => void = () => {};
    const before = panelTopBefore.current;
    panelTopBefore.current = null;
    const panel = root.current?.querySelector('[data-prob-part="panel"]');
    if (before !== null && panel && window.matchMedia?.('(max-width: 600px)').matches) {
      stopGlide = problemGroupGlide(col.current, before - panel.getBoundingClientRect().top);
    }

    if (ta && !editing) ta.blur();
    return () => {
      stop();
      stopGlide();
    };
  }, [editing, phone]);

  function update(next: string) {
    setValue(next);
    // The refusal is about an empty box, so typing into it answers it. Leaving
    // it up while somebody writes would be the product arguing with them.
    if (alert && next.trim()) setAlert(null);
    if (!pilot) autosave.queue({ [config.field]: next } as VettingPatch);
  }

  async function next() {
    /*
      An empty answer does not go past this screen, and that is a routing fix
      rather than a new rule.

      §9 submits all three answers together and `submitVetting` refuses a short
      set by name, so letting an empty one through here saved nobody a step — it
      deferred the refusal to Positioning, six pages later, which answered it by
      navigating BACKWARD to this page. That closed a ring: problem → solution →
      reach → campaign type → email → code → the two confirms → positioning →
      back to problem, and `visuals` was never reached. The refusal belongs
      where the empty box is.

      It opens the editor rather than sitting under an inert button: the field
      is read-only until Edit, so a refusal with the box still closed names a
      control the person cannot see. The editing effect focuses it and puts the
      caret at the end.
    */
    if (!value.trim()) {
      setAlert(EMPTY_ANSWER[config.field]);
      setEditing(true);
      return;
    }

    setAlert(null);
    // Land what is typed before moving. Nothing here depends on the answer
    // having reached the server, but the next page reads it back — and when
    // Positioning is the next page, it reads it back as `completeness`, which
    // is the whole point of the flush.
    if (pilot) {
      if (!pilot.busy) pilot.confirm(value);
      return;
    }
    await autosave.flush();
    leave(founderFlowPath(returnTo ?? config.nextPageId, token), 1);
  }

  const status = describeSaveState(autosave.state);
  const loud =
    autosave.state.status === 'failed' || autosave.state.status === 'retrying';
  const mobileEditing = phone && editing;
  const desktopEditing = editing && !phone;

  return (
    <>
    <div className="ff-prob ff-prob--reference" data-answer={config.field} data-editing={desktopEditing} ref={root}
      inert={mobileEditing || undefined} aria-hidden={mobileEditing || undefined}>
      <div className="ff-prob__stage" data-page-stage="1">
        <div className="ff-prob__col" ref={col}>
          <div className="ff-prob__review">
          {desktopEditing ? (
            /* Both answer editors use the same quiet, sticker-free heading. */
            <h1
              className="ff-prob__head ff-prob__head--edit"
              data-prob-part="head"
              ref={head}
            >
              Tell us what we got wrong...
            </h1>
          ) : (
            /* The read headline. The sticker is inline in the sentence and
               sits on the baseline through its own negative `vertical-align`;
               the words either side of it carry no space of their own, because
               the reference's spacing is the image's margins.

               Desktop shows it before the last word (the reference's place);
               phones show it after the last word instead. Both are rendered and
               CSS shows one, so neither layout moves DOM that React owns. */
            <h1 className="ff-prob__head" data-prob-part="head" ref={head}>
              {/* Each word is its own span so the entrance can lift it in; the
                  spans are React's, so GSAP never splits DOM React owns. The
                  heading still reads as one sentence. */}
              {HEAD_WORDS.map((word, i) => (
                <span key={i}>
                  <span className="ff-prob__word" data-prob-word="lead"><span data-prob-ink="">{pilot && config.field === 'problem' && word === 'your' ? 'the' : word}</span></span>{' '}
                </span>
              ))}
              <HeadSticker field={config.field} className="ff-prob__sticker ff-prob__sticker--mid" />
              {' '}
              {/* The last word and the phone sticker never part: an image is a
                  line break opportunity, and a sticker alone on a line reads as
                  a stray. */}
              <span className="ff-prob__end">
                <span className="ff-prob__word" data-prob-word="last"><span data-prob-ink="">{config.word}</span></span>
                <span className="ff-prob__end-sticker">
                  {' '}
                  <HeadSticker field={config.field} className="ff-prob__sticker" />
                </span>
              </span>
            </h1>
          )}

          <div className="ff-prob__panel" data-prob-part="panel">
            <div className="ff-prob__sheet" data-more-below={moreBelow || undefined}>
              {desktopEditing && <div className="ff-prob__text ff-prob__measure" aria-hidden="true">{value}{'\u200b'}</div>}
              <textarea
                className="ff-prob__text"
                data-prob-part="field"
                ref={field}
                aria-label={config.label}
                readOnly={!desktopEditing}
                onScroll={measureScroll}
                value={value}
                onClick={() => setEditing(true)}
                onChange={(event) => update(event.target.value)}
              />
              <span className="ff-prob__scroll-track" ref={scrollRail} aria-hidden="true">
                <span className="ff-prob__scroll-handle" ref={scrollThumb} />
              </span>
            </div>

            <div className="ff-prob__editrow" data-prob-part="edit">
              <button
                type="button"
                className="ff-prob__edit"
                onClick={() => setEditing((on) => !on)}
              >
                <svg className="ff-prob__edit-outline" viewBox="0 0 170 55" preserveAspectRatio="none" aria-hidden="true">
                  <rect x="1" y="1" width="168" height="53" rx="26.5" />
                </svg>
                {desktopEditing ? null : (
                  /* The reference's own pencil, at its own weights. */
                  <svg
                    viewBox="0 0 24 24"
                    width="34"
                    height="34"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d="M17 3a2.828 2.828 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5L17 3z" />
                  </svg>
                )}
                {desktopEditing ? 'Done' : 'edit'}
              </button>
            </div>
          </div>

          </div>

          {/* Collapsed rather than hidden, exactly as there — its height and
              margin are what animate. `aria-hidden` and `tabIndex={-1}` while
              it is 0px tall, so a keyboard user cannot land on a control with
              no size; Done restores the forward control. */}
          <button
            type="button"
            className="ff-prob__cta"
            data-prob-part="cta"
            disabled={pilot?.busy}
            onClick={() => void next()}
            aria-hidden={editing || undefined}
            tabIndex={editing ? -1 : undefined}
          >
            {config.field === 'problem' ? 'Confirm Problem' : 'Confirm Solution'}
          </button>

          {/* Absolutely positioned under the column, so it can never move the
              composition. Announced in every state and drawn in one.

              The refusal replaces it rather than stacking beside it: they share
              one absolute slot, and it is its own element so mounting it is
              what announces it — swapping `role` on a live region does not. */}
          {alert || pilot?.error ? (
            <p className="ff-prob__save is-loud" role="alert" data-state="blocked">
              {alert || pilot?.error}
            </p>
          ) : (
            <p
              className={loud ? 'ff-prob__save is-loud' : 'ff-prob__save sr-only'}
              role="status"
              aria-live="polite"
              data-state={autosave.state.status}
            >
              {status}
            </p>
          )}
        </div>
      </div>
    </div>
    {mobileEditing && root.current && editorOrigin.current && createPortal(
      <MobileAnswerEditor value={value} label={config.label} review={root.current} origin={editorOrigin.current}
        message={alert ?? (loud ? status : null)} onChange={update} onDone={() => {
          setEditingState(false);
          requestAnimationFrame(() => root.current?.querySelector<HTMLButtonElement>('.ff-prob__edit')?.focus({ preventScroll: true }));
        }} />, document.body,
    )}
    </>
  );
}
