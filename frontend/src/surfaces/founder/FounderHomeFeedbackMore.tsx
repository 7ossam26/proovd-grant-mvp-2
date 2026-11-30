import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { Copy, liveGsap, type Timeline } from './FounderHomeScreens.js';
import {
  BACKERS_TOTAL,
  BACKER_AGES,
  BACKER_OCCUPATIONS,
  OCCUPATION_SCALE,
  type BackerQuestion,
} from './founder-feedback-data.js';
import { headingName, useFeedback } from './home-kit.js';

/*
 * Backers Feedback, after the Sentiment Overview: what backers recommend, who
 * they are, why they backed, what they use now and what they're asking. One
 * full screen each, placed in reference pixels from the screen's top-left.
 */

type Vars = Record<string, unknown>;
interface Gsap {
  fromTo: (target: unknown, from: Vars, to: Vars) => unknown;
  timeline: (vars: Vars) => Timeline;
}
const gsapNow = () => liveGsap() as unknown as Gsap | null;
const two = (value: number) => String(value).padStart(2, '0');

function Arrow({ back = false }: { back?: boolean }) {
  return <svg viewBox="0 0 20 16" aria-hidden="true"><path d={back ? 'M19 8H1.5M8 1.2 1.2 8 8 14.8' : 'M1 8h17.5M12 1.2 18.8 8 12 14.8'} /></svg>;
}

/** A row of cards that steps one card along at a time, its arrows greying out at either end. */
function useStepper(count: number, visible: number) {
  const [at, setAt] = useState(0);
  const last = Math.max(0, count - visible);
  return {
    at,
    last,
    go: (index: number) => setAt(Math.max(0, Math.min(last, index))),
    back: () => setAt(index => Math.max(0, index - 1)),
    on: () => setAt(index => Math.min(last, index + 1)),
  };
}
type StepperState = ReturnType<typeof useStepper>;

/** Pixels the pointer must travel sideways before a press becomes a drag, so clicks on a card still land. */
const DRAG_START = 6;
/** How far past either end the row will stretch, as a share of the pointer's travel. */
const DRAG_STRETCH = 0.35;
/** Milliseconds of the pointer's last speed a release carries on for, so a flick goes further. */
const DRAG_FLING = 160;
/** A pointer still for this many milliseconds before letting go was placing the row, not flicking it. */
const DRAG_REST = 90;

/**
 * Lets a row of cards be grabbed and moved. On a wide screen the row follows
 * the pointer, stretches a little past either end, and on release lands on the
 * card nearest where it was thrown. On a phone the row already scrolls under a
 * finger, so only a mouse drags it there. A drag never counts as a click on
 * whatever card it started on; fields keep their own pointer.
 */
function useDragTrack(stepper: StepperState) {
  const track = useRef<HTMLOListElement>(null);
  const latest = useRef(stepper);
  latest.current = stepper;

  useEffect(() => {
    const row = track.current;
    if (!row) return;
    let press: { id: number; x: number; y: number; at: number; pitch: number; scroll: number; native: boolean } | null = null;
    let dragging = false;
    let speed = 0;
    let lastX = 0;
    let lastTime = 0;

    const grabbing = (on: boolean) => {
      row.classList.toggle('is-dragging', on);
      document.documentElement.classList.toggle('is-grabbing', on);
    };
    const swallowClick = (event: MouseEvent) => { event.preventDefault(); event.stopPropagation(); };

    const down = (event: PointerEvent) => {
      if (event.button !== 0 || (event.target as Element).closest('textarea, input, select, label, [contenteditable="true"]')) return;
      // The phone's row scrolls itself; the wide screen's is moved by its transform.
      const native = /auto|scroll/.test(getComputedStyle(row).overflowX);
      if (native && event.pointerType !== 'mouse') return;
      const [first, second] = Array.from(row.children) as HTMLElement[];
      const pitch = first && second ? second.offsetLeft - first.offsetLeft : row.clientWidth;
      if (pitch <= 0) return;
      press = { id: event.pointerId, x: event.clientX, y: event.clientY, at: latest.current.at, pitch, scroll: row.scrollLeft, native };
      speed = 0;
      lastX = event.clientX;
      lastTime = event.timeStamp;
    };

    const move = (event: PointerEvent) => {
      if (!press || event.pointerId !== press.id) return;
      const dx = event.clientX - press.x;
      if (!dragging) {
        if (Math.abs(event.clientY - press.y) > DRAG_START && Math.abs(event.clientY - press.y) > Math.abs(dx)) { press = null; return; }
        if (Math.abs(dx) < DRAG_START) return;
        dragging = true;
        grabbing(true);
        window.getSelection()?.removeAllRanges();
        // Keeps the drag going when the pointer leaves the row; a pointer that can't be held still drags while over it.
        try { row.setPointerCapture?.(event.pointerId); } catch { /* not capturable */ }
      }
      const elapsed = Math.max(1, event.timeStamp - lastTime);
      speed = speed * 0.4 + ((event.clientX - lastX) / elapsed) * 0.6;
      lastX = event.clientX;
      lastTime = event.timeStamp;
      if (press.native) {
        row.scrollLeft = press.scroll - dx;
        return;
      }
      const end = latest.current.last * press.pitch;
      const along = press.at * press.pitch - dx;
      const shown = along < 0 ? along * DRAG_STRETCH : along > end ? end + (along - end) * DRAG_STRETCH : along;
      row.style.setProperty('--drag', `${press.at * press.pitch - shown}px`);
    };

    const up = (event: PointerEvent) => {
      if (!press || event.pointerId !== press.id) return;
      const { pitch, native, at } = press;
      press = null;
      if (!dragging) return;
      dragging = false;
      grabbing(false);
      // Dragging left moves along the row, so a leftward flick carries it further along: at
      // most one card, and not at all if the pointer had stopped before letting go.
      const flicked = event.type !== 'pointercancel' && event.timeStamp - lastTime < DRAG_REST;
      const thrown = flicked ? Math.max(-pitch, Math.min(pitch, -speed * DRAG_FLING)) : 0;
      if (native) {
        const card = Math.round((row.scrollLeft + thrown) / pitch);
        row.scrollTo?.({ left: Math.max(0, card) * pitch, behavior: 'smooth' });
      } else {
        const along = at * pitch - Number.parseFloat(row.style.getPropertyValue('--drag') || '0') + thrown;
        row.classList.add('is-thrown');
        latest.current.go(Math.round(along / pitch));
        row.style.setProperty('--drag', '0px');
      }
      // The release would otherwise click whatever card the drag began on.
      row.addEventListener('click', swallowClick, { capture: true, once: true });
      window.setTimeout(() => row.removeEventListener('click', swallowClick, { capture: true }), 0);
    };

    const settled = (event: TransitionEvent) => { if (event.target === row) row.classList.remove('is-thrown'); };
    const noNativeDrag = (event: DragEvent) => event.preventDefault();
    row.addEventListener('pointerdown', down);
    row.addEventListener('pointermove', move);
    row.addEventListener('pointerup', up);
    row.addEventListener('pointercancel', up);
    row.addEventListener('transitionend', settled);
    row.addEventListener('dragstart', noNativeDrag);
    return () => {
      grabbing(false);
      row.removeEventListener('pointerdown', down);
      row.removeEventListener('pointermove', move);
      row.removeEventListener('pointerup', up);
      row.removeEventListener('pointercancel', up);
      row.removeEventListener('transitionend', settled);
      row.removeEventListener('dragstart', noNativeDrag);
    };
  }, []);

  return track;
}

function Stepper({ at, last, back, on, className, label }: StepperState & { className: string; label: string }) {
  return <div className={className} role="group" aria-label={label}>
    <button type="button" className="home-fb-step" aria-label="Previous" disabled={at === 0} onClick={back}><Arrow back /></button>
    <button type="button" className="home-fb-step" aria-label="Next" disabled={at === last} onClick={on}><Arrow /></button>
  </div>;
}

/** The note icon in each card's header: a sheet with its corner turned. */
function NoteIcon() {
  return <svg viewBox="0 0 22 22" aria-hidden="true"><path d="M3 2.5h16a1 1 0 0 1 1 1V13l-7 6.5H3a1 1 0 0 1-1-1v-15a1 1 0 0 1 1-1Z M20 13h-6a1 1 0 0 0-1 1v5.5 M6.5 7.5h9" /></svg>;
}

/* ── User Recommendations ─────────────────────────────────────────────── */

const NOTE_TILTS = [-0.6, 0.55, -0.35, 0.8, -0.5, 0.4, -0.7, 0.6];

export function RecommendationNotes() {
  const { content, company } = useFeedback();
  const BACKER_NOTES = content.notes;
  const whose = headingName(company);
  const stepper = useStepper(BACKER_NOTES.length, 3);
  const track = useDragTrack(stepper);
  return <>
    <Copy x={84} base={322} size={51} weight={700} className="home-fb-title">User Recommendations</Copy>
    <Copy x={86.5} base={410.5} size={18.6} weight={400} className="home-fb-kicker">{whose ? `BACKERS EXPECT FROM ${whose.toUpperCase()}...` : 'BACKERS EXPECT...'}</Copy>
    <Copy center base={410.5} size={18.6} weight={400} className="home-fb-kicker">{`${two(BACKER_NOTES.length)} NOTES`}</Copy>
    <Stepper {...stepper} className="home-fb-steps home-fb-steps--notes" label="Notes" />
    <ol ref={track} className="home-fb-track home-fb-track--notes" style={{ '--at': stepper.at } as CSSProperties} aria-label="What backers expect">
      {BACKER_NOTES.map((note, index) => <li
        key={index}
        className="home-fb-note"
        style={{ '--i': index, '--tilt': `${NOTE_TILTS[index % NOTE_TILTS.length]}deg` } as CSSProperties}
      >
        <div className="home-fb-note__head"><NoteIcon /><span className="home-fb-note__num">{two(index + 1)}</span></div>
        <p className="home-fb-note__quote">{note.quote}</p>
        <p className="home-fb-note__name">{note.name}</p>
        <p className="home-fb-note__role">{note.role}</p>
        {/* A real backer was never asked their age. */}
        {note.age !== undefined && <span className="home-fb-note__age">AGE {note.age}</span>}
      </li>)}
    </ol>
  </>;
}

/* ── Who's Buying ─────────────────────────────────────────────────────── */

export function WhosBuying() {
  // A real campaign's backers say what they are (the checkout's last question), and nobody is asked their age.
  const { real } = useFeedback();
  const OCCUPATIONS = real ? real.occupations : BACKER_OCCUPATIONS;
  const AGES = real ? [] : BACKER_AGES;
  // The bars run full at a share near the biggest, so it nearly fills its track; the example's is its own.
  const scale = real ? Math.max(1, ...OCCUPATIONS.map(entry => entry.share)) / 0.9 : OCCUPATION_SCALE;
  const [occupation, setOccupation] = useState(0);
  const biggestAge = AGES.reduce((best, age, index) => (age.share > AGES[best]!.share ? index : best), 0);
  const [age, setAge] = useState(biggestAge);
  return <>
    <Copy x={137} base={313} size={43.3} weight={700} className="home-fb-title">Who’s Buying</Copy>
    <Copy x={136} base={385.3} size={22} weight={600} className="home-fb-sub">By Occupation</Copy>
    {AGES.length > 0 && <Copy x={1267} base={385.5} size={22} weight={600} className="home-fb-sub">By Age</Copy>}
    <div className="home-fb-window">
      <div className="home-fb-window__bar" aria-hidden="true">
        <span className="home-fb-window__button"><svg viewBox="0 0 12 12"><path d="M3 6h6" /></svg></span>
        <span className="home-fb-window__button"><svg viewBox="0 0 12 12"><rect x="3" y="3" width="6" height="6" rx="1" /></svg></span>
        <span className="home-fb-window__button"><svg viewBox="0 0 12 12"><path d="m3.5 3.5 5 5m0-5-5 5" /></svg></span>
      </div>
      <span className="home-fb-window__highlight" style={{ '--row': occupation } as CSSProperties} aria-hidden="true" />
      <ol className="home-fb-occupations" onPointerLeave={() => setOccupation(0)}>
        {OCCUPATIONS.map((entry, index) => <li
          key={entry.label}
          className={`home-fb-occupation${index === occupation ? ' is-active' : ''}`}
          style={{ '--row': index, '--fill': Math.min(1, entry.share / scale) } as CSSProperties}
          onPointerEnter={() => setOccupation(index)}
        >
          <span className="home-fb-occupation__num">{two(index + 1)}</span>
          <span className="home-fb-occupation__label" title={entry.label}>{entry.label}</span>
          <span className="home-fb-occupation__track"><span className="home-fb-occupation__fill" /></span>
          <span className="home-fb-occupation__share" data-to={entry.share}>{`${entry.share}%`}</span>
        </li>)}
      </ol>
    </div>
    {AGES.length > 0 && <span className="home-fb-divider" aria-hidden="true" />}
    {AGES.length > 0 && <ol className="home-fb-ages" aria-label="Backers by age" onPointerLeave={() => setAge(biggestAge)}>
      {AGES.map((entry, index) => <li
        key={entry.label}
        className={`home-fb-age${index === age ? ' is-active' : ''}`}
        style={{ '--col': index, '--share': entry.share } as CSSProperties}
        onPointerEnter={() => setAge(index)}
      >
        <span className="home-fb-age__share" data-to={entry.share}>{`${entry.share}%`}</span>
        <span className="home-fb-age__column" />
        <span className="home-fb-age__label">{entry.label}</span>
      </li>)}
    </ol>}
  </>;
}

/* ── Reasons To Back ──────────────────────────────────────────────────── */

export function ReasonsToBack() {
  const { content, company } = useFeedback();
  const BACKER_REASONS = content.reasons;
  const whose = headingName(company);
  // The headline is the reason picked; it starts as the most common, and a stat below can swap in.
  const [featured, setFeatured] = useState(0);
  const head = BACKER_REASONS[featured]!;
  const rest = BACKER_REASONS.map((reason, index) => ({ reason, index })).filter(entry => entry.index !== featured);
  const headline = useRef<HTMLDivElement>(null);
  const shown = useRef(featured);
  useLayoutEffect(() => {
    if (shown.current === featured || !headline.current) return;
    shown.current = featured;
    gsapNow()?.fromTo(headline.current.children, { autoAlpha: 0, y: 24, scale: 0.97 }, { autoAlpha: 1, y: 0, scale: 1, duration: 0.55, stagger: 0.06, ease: 'expo.out' });
  }, [featured]);
  return <>
    <Copy x={260} base={333.7} size={38.8} weight={700} className="home-fb-title">{whose ? `Reasons To Back ${whose}` : 'Reasons To Back'}</Copy>
    <div className="home-fb-reason" ref={headline}>
      <span className="home-fb-reason__pill"><span className="home-fb-reason__share" data-to={head.share}>{`${head.share}%`}</span></span>
      <p className="home-fb-reason__quote">{`“${head.label}”`}</p>
    </div>
    <ul className="home-fb-reasons" aria-label="Other reasons to back">
      {rest.map(({ reason, index }, place) => <li key={reason.label} className="home-fb-reasons__item" style={{ '--col': place } as CSSProperties}>
        <button type="button" className="home-fb-reasons__button" onClick={() => setFeatured(index)} aria-label={`${reason.share}% ${reason.label}. Show it large`}>
          <span className="home-fb-reasons__share" data-to={reason.share}>{`${reason.share}%`}</span>
          <span className="home-fb-reasons__label">{reason.label}</span>
        </button>
      </li>)}
    </ul>
  </>;
}

/* ── Most Backers Currently Use ───────────────────────────────────────── */

/** The widest bar the screen has room for, as a share: the example's biggest, drawn. */
const TOOL_SCALE = 38;

/** "3 Backers", or "3 of 5 Backers" when not all of them answered: who the shares are of. */
function answeredWords(answered: number, backing: number): string {
  const word = (count: number) => `${count.toLocaleString('en-US')} Backer${count === 1 ? '' : 's'}`;
  return answered >= backing ? word(answered) : `${answered.toLocaleString('en-US')} of ${word(backing)}`;
}

export function CurrentTools() {
  const { content, real } = useFeedback();
  const BACKER_CURRENT_TOOLS = content.tools;
  // A share bigger than the screen has room for (a real campaign's few backers can all say one thing) sets the scale.
  const widest = Math.max(TOOL_SCALE, ...BACKER_CURRENT_TOOLS.map(tool => tool.share));
  const bar = (share: number) => (widest > TOOL_SCALE ? (share * TOOL_SCALE) / widest : share);
  const [active, setActive] = useState(0);
  return <>
    <Copy x={187.7} base={335} size={43.2} weight={700} className="home-fb-title">Most Backers Currently Use</Copy>
    <Copy x={188} base={398.5} size={13.8} weight={600} className="home-fb-total">{real ? answeredWords(real.answered, real.backing) : `${BACKERS_TOTAL.toLocaleString('en-US')} Backers`}</Copy>
    <span className="home-fb-tools__grid" aria-hidden="true">{[0, 1, 2, 3, 4].map(line => <span key={line} style={{ '--line': line } as CSSProperties} />)}</span>
    <ol className="home-fb-tools" onPointerLeave={() => setActive(0)}>
      {BACKER_CURRENT_TOOLS.map((tool, index) => <li
        key={tool.label}
        className={`home-fb-tool${index === active ? ' is-active' : ''}`}
        style={{ '--row': index, '--share': bar(tool.share) } as CSSProperties}
        onPointerEnter={() => setActive(index)}
      >
        <span className="home-fb-tool__label" title={tool.label}>{tool.label}</span>
        <span className="home-fb-tool__bar" />
        <span className="home-fb-tool__share" data-to={tool.share}>{`${tool.share}%`}</span>
      </li>)}
    </ol>
  </>;
}

/* ── Questions ────────────────────────────────────────────────────────── */

const answersKey = (campaignId: string) => `proovd:founder-home:${campaignId}:faq-answers`;
interface Answer { text: string; inUpdate: boolean }

function rememberedAnswers(campaignId: string): Record<string, Answer> {
  try {
    const saved: unknown = JSON.parse(window.sessionStorage.getItem(answersKey(campaignId)) ?? '{}');
    return saved && typeof saved === 'object' ? saved as Record<string, Answer> : {};
  } catch {
    return {};
  }
}

function QuestionCard({ question, index, answer, open, onOpen, onClose, onPublish, real = null, saving = false, problem = null }: {
  question: BackerQuestion;
  index: number;
  answer: Answer | undefined;
  open: boolean;
  onOpen: () => void;
  onClose: () => void;
  onPublish: (answer: Answer) => void;
  /**
   * A real backer's question (2026-11-29, the owner: "when the backer puts a question it doesn't show the buttons on
   * the question card"): the same card and buttons, and they do what they say. Publish to FAQ puts the answer in the
   * campaign's own FAQ; the box under it posts it to the backers as an update; the Discord link is the campaign's own
   * community, and is left off where it has none.
   */
  real?: { backing: number; community: string | null } | null;
  saving?: boolean;
  /** Why the last answer did not save. */
  problem?: string | null;
}) {
  const [text, setText] = useState(answer?.text ?? '');
  const [inUpdate, setInUpdate] = useState(answer?.inUpdate ?? true);
  const field = useRef<HTMLTextAreaElement>(null);
  useEffect(() => { if (open) field.current?.focus(); }, [open]);
  // What it says once saved, kept to the card's text when the FAQ is read back.
  useEffect(() => { if (!open) setText(answer?.text ?? ''); }, [answer?.text, open]);
  const where = real ? real.community : 'https://discord.com/app';
  const discord = where ? <a className="home-fb-question__discord" href={where} target="_blank" rel="noreferrer">{real && !/discord/i.test(where) ? 'or discuss in your community' : 'or discuss in Discord'}<Arrow /></a> : null;
  const backers = real ? real.backing : BACKERS_TOTAL;
  let body: ReactNode;
  if (open) {
    body = <form className="home-fb-question__form" onSubmit={event => { event.preventDefault(); if (text.trim() && !saving) onPublish({ text: text.trim(), inUpdate }); }}>
      <textarea ref={field} className="home-fb-question__field" value={text} onChange={event => setText(event.target.value)} placeholder="Write your answer…" aria-label={`Your answer to ${question.question}`} />
      <label className="home-fb-question__check">
        <input type="checkbox" checked={inUpdate} onChange={event => setInUpdate(event.target.checked)} />
        <span className="home-fb-question__box" aria-hidden="true"><svg viewBox="0 0 14 14"><path d="m3 7.2 2.6 2.6L11 4.4" /></svg></span>
        <span className="home-fb-question__also">{real ? 'Also post it as an update' : 'Also add to next update'}</span>
        <span className="home-fb-question__emailed">{real ? `To your ${backers.toLocaleString('en-US')} ${backers === 1 ? 'backer' : 'backers'}` : `Emailed to all ${backers.toLocaleString('en-US')} backers`}</span>
      </label>
      {problem && <p className="home-fb-question__problem" role="alert">{problem}</p>}
      <button type="submit" className="home-fb-question__publish" disabled={!text.trim() || saving}>{saving ? 'Publishing…' : 'Publish to FAQ'}</button>
      <button type="button" className="home-fb-question__cancel" onClick={() => { setText(answer?.text ?? ''); onClose(); }}>Cancel</button>
    </form>;
  } else if (answer) {
    body = <>
      <p className="home-fb-question__answered"><svg viewBox="0 0 14 14" aria-hidden="true"><path d="m3 7.2 2.6 2.6L11 4.4" /></svg>{answer.inUpdate ? (real ? 'In your FAQ, and posted to your backers' : 'In the FAQ and the next update') : (real ? 'In your FAQ' : 'In the FAQ')}</p>
      <p className="home-fb-question__answer">{answer.text}</p>
      <button type="button" className="home-fb-question__button is-quiet" onClick={onOpen}>Edit answer</button>
      {/* Saved without its update: said where the Discord link sits, under the button. */}
      {problem ? <p className="home-fb-question__problem" role="alert">{problem}</p> : discord}
    </>;
  } else {
    body = <>
      <button type="button" className="home-fb-question__button" onClick={onOpen}>Answer</button>
      {discord}
    </>;
  }
  return <li className={`home-fb-question${open ? ' is-open' : ''}${answer && !open ? ' is-answered' : ''}`} style={{ '--i': index } as CSSProperties}>
    <p className="home-fb-question__text">{question.question}</p>
    {body}
  </li>;
}

export function BackerQuestions({ campaignId }: { campaignId: string }) {
  const { content, company, real } = useFeedback();
  const BACKER_QUESTIONS = content.questions;
  const whose = headingName(company);
  const stepper = useStepper(BACKER_QUESTIONS.length, 3);
  const track = useDragTrack(stepper);
  // A question that comes with its answer is in their FAQ already: its card opens on it. What they write here wins.
  const [answers, setAnswers] = useState<Record<string, Answer>>(() => ({
    ...Object.fromEntries(BACKER_QUESTIONS.filter(question => question.answer).map(question => [question.id, { text: question.answer!, inUpdate: false }])),
    ...rememberedAnswers(campaignId),
  }));
  const [open, setOpen] = useState<string | null>(null);
  // A real campaign's answers, as just saved (the FAQ read back has them after), and what is saving or failed.
  const [said, setSaid] = useState<Record<string, Answer>>({});
  const [saving, setSaving] = useState<string | null>(null);
  const [problems, setProblems] = useState<Record<string, string>>({});
  const publish = (id: string, answer: Answer) => {
    setAnswers(current => {
      const next = { ...current, [id]: answer };
      try { window.sessionStorage.setItem(answersKey(campaignId), JSON.stringify(next)); } catch { /* kept for this visit only */ }
      return next;
    });
    setOpen(null);
  };
  const publishReal = (question: BackerQuestion, answer: Answer) => {
    if (!real) return;
    setSaving(question.id);
    setProblems(current => ({ ...current, [question.id]: '' }));
    real.answer({ question: question.text ?? question.question, answer: answer.text, update: answer.inUpdate }).then(result => {
      setSaid(current => ({ ...current, [question.id]: { text: result.faq.answer, inUpdate: answer.inUpdate && result.update === 'posted' } }));
      if (result.update === 'not_posted') setProblems(current => ({ ...current, [question.id]: `In your FAQ, but not posted as an update: ${result.updateProblem ?? 'try again from Manage Shop.'}` }));
      setOpen(null);
    }, (caught: unknown) => {
      const detail = (caught as { detail?: { whatHappened?: string; next?: string } } | null)?.detail;
      setProblems(current => ({ ...current, [question.id]: [detail?.whatHappened ?? 'The answer wasn’t saved.', detail?.next].filter(Boolean).join(' ') }));
    }).finally(() => setSaving(null));
  };
  // A real question's answer: what was just saved here, else the one its FAQ already has.
  const realAnswer = (question: BackerQuestion): Answer | undefined => said[question.id] ?? (question.answer ? { text: question.answer, inUpdate: false } : undefined);
  return <>
    <Copy x={79} base={280.2} size={48.9} weight={700} className="home-fb-title">Questions</Copy>
    <Copy x={80} base={361.5} size={15.5} weight={400} className="home-fb-kicker">{whose ? `${whose.toUpperCase()}’S BACKERS ARE ASKING...` : 'BACKERS ARE ASKING...'}</Copy>
    <Copy x={989} base={361.5} size={15.5} weight={400} className="home-fb-kicker">{`${two(BACKER_QUESTIONS.length)} QUESTIONS`}</Copy>
    <Stepper {...stepper} className="home-fb-steps home-fb-steps--questions" label="Questions" />
    <ol ref={track} className="home-fb-track home-fb-track--questions" style={{ '--at': stepper.at } as CSSProperties} aria-label="What backers are asking">
      {BACKER_QUESTIONS.map((question, index) => <QuestionCard
        key={question.id}
        question={question}
        index={index}
        answer={real ? realAnswer(question) : answers[question.id]}
        open={open === question.id}
        onOpen={() => setOpen(question.id)}
        onClose={() => { setOpen(null); setProblems(current => ({ ...current, [question.id]: '' })); }}
        onPublish={answer => (real ? publishReal(question, answer) : publish(question.id, answer))}
        real={real ? { backing: real.backing, community: real.community } : null}
        saving={saving === question.id}
        problem={problems[question.id] || null}
      />)}
    </ol>
  </>;
}

/* ── Reveals ──────────────────────────────────────────────────────────── */

/**
 * One reveal per screen, paused until the screen is reached. Titles rise in;
 * cards are dealt in from the right; bars and columns grow from their start
 * with their figures counting alongside.
 */
export function buildScreenReveal(screen: HTMLElement): Timeline | null {
  const gsap = gsapNow();
  if (!gsap) return null;
  const all = (selector: string) => Array.from(screen.querySelectorAll<HTMLElement>(selector));
  const timeline = gsap.timeline({ paused: true, defaults: { ease: 'expo.out' } });
  const countUp = (nodes: HTMLElement[], at: number, duration: number, stagger: number) => nodes.forEach((node, index) => {
    const to = Number(node.dataset.to);
    const state = { value: 0 };
    node.textContent = '0%';
    timeline.fromTo(state, { value: 0 }, { value: to, duration, ease: 'power2.out', onUpdate: () => { node.textContent = `${Math.round(state.value)}%`; } }, at + index * stagger);
  });
  timeline
    .fromTo(all('.home-fb-title, .home-fb-sub, .home-fb-kicker, .home-fb-total'), { autoAlpha: 0, y: 18 }, { autoAlpha: 1, y: 0, duration: 0.6, stagger: 0.05 }, 0)
    .fromTo(all('.home-fb-steps'), { autoAlpha: 0, x: 20 }, { autoAlpha: 1, x: 0, duration: 0.6 }, 0.1)
    // Cards: dealt in from the right, settling onto their tilt.
    .fromTo(all('.home-fb-note, .home-fb-question'), { autoAlpha: 0, x: 160, rotation: 6 }, { autoAlpha: 1, x: 0, rotation: (_: number, card: HTMLElement) => Number(getComputedStyle(card).getPropertyValue('--tilt').replace('deg', '')) || 0, duration: 0.8, stagger: 0.08, ease: 'back.out(1.2)' }, 0.15)
    // Who's Buying: the window drops into place, its bars run out, the age columns rise.
    .fromTo(all('.home-fb-window'), { autoAlpha: 0, y: -24, scale: 0.97 }, { autoAlpha: 1, y: 0, scale: 1, duration: 0.7 }, 0.12)
    .fromTo(all('.home-fb-occupation'), { autoAlpha: 0, x: -20 }, { autoAlpha: 1, x: 0, duration: 0.5, stagger: 0.05 }, 0.3)
    .fromTo(all('.home-fb-occupation__fill'), { scaleX: 0 }, { scaleX: 1, duration: 0.8, stagger: 0.05, ease: 'power3.out' }, 0.4)
    .fromTo(all('.home-fb-divider'), { scaleY: 0 }, { scaleY: 1, duration: 0.8, ease: 'power3.out' }, 0.2)
    .fromTo(all('.home-fb-age__column'), { scaleY: 0 }, { scaleY: 1, duration: 0.8, stagger: 0.08, ease: 'back.out(1.4)' }, 0.4)
    .fromTo(all('.home-fb-age__share, .home-fb-age__label'), { autoAlpha: 0, y: 12 }, { autoAlpha: 1, y: 0, duration: 0.5, stagger: 0.05 }, 0.55)
    // Reasons: the pill pops, the quote rises, the stats follow along their dividers.
    .fromTo(all('.home-fb-reason__pill'), { autoAlpha: 0, scale: 0.7 }, { autoAlpha: 1, scale: 1, duration: 0.7, ease: 'back.out(1.8)' }, 0.15)
    .fromTo(all('.home-fb-reason__quote'), { autoAlpha: 0, y: 30 }, { autoAlpha: 1, y: 0, duration: 0.7 }, 0.25)
    .fromTo(all('.home-fb-reasons__item'), { autoAlpha: 0, y: 26 }, { autoAlpha: 1, y: 0, duration: 0.6, stagger: 0.07 }, 0.45)
    // Most use: the grid drops in, the bars run out to their share.
    .fromTo(all('.home-fb-tools__grid span'), { scaleY: 0 }, { scaleY: 1, duration: 0.7, stagger: 0.05, ease: 'power3.out' }, 0.15)
    .fromTo(all('.home-fb-tool__label, .home-fb-tool__share'), { autoAlpha: 0, y: 12 }, { autoAlpha: 1, y: 0, duration: 0.5, stagger: 0.03 }, 0.25)
    .fromTo(all('.home-fb-tool__bar'), { scaleX: 0 }, { scaleX: 1, duration: 0.85, stagger: 0.07, ease: 'power3.out' }, 0.35)
    // The table: its controls settle in, then the rows one after another.
    .fromTo(all('.home-fb-table__bar, .home-fb-table__foot'), { autoAlpha: 0, y: 14 }, { autoAlpha: 1, y: 0, duration: 0.6, stagger: 0.1 }, 0)
    // Once in, the rows drop their transform: a transformed row is a layer of its own and would slide over the sticky header.
    .fromTo(all('.home-fb-table__grid thead tr, .home-fb-table__grid tbody tr'), { autoAlpha: 0, y: 18 }, { autoAlpha: 1, y: 0, duration: 0.55, stagger: 0.06, clearProps: 'transform' }, 0.15);
  countUp(all('.home-fb-occupation__share'), 0.4, 0.8, 0.05);
  countUp(all('.home-fb-age__share'), 0.45, 0.8, 0.08);
  countUp(all('.home-fb-reason__share'), 0.2, 0.9, 0);
  countUp(all('.home-fb-reasons__share'), 0.45, 0.7, 0.07);
  countUp(all('.home-fb-tool__share'), 0.35, 0.85, 0.07);
  return timeline;
}
