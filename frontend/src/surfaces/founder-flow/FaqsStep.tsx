import { FlowHeading } from './FlowHeading.js';
import { FlowPageHeader, FlowBackButton } from './FlowMobileChrome.js';
import { useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useParams } from 'react-router';
import { SurfaceLoading } from '../../features/public/states.js';
import { NO_ACTION, LoadFailure } from '../../components/index.js';
import { describeSaveState } from '../../lib/autosave.js';
import { useAutosave } from '../../lib/useAutosave.js';
import { removeFaq, saveFaq, type FaqView } from '../founder/api.js';
import { stageRelayIn } from '../../components/anim.js';
import { FlowPage, HelpDrawer, flowDirection, useFlowNav } from './FlowPage.js';
import { useBuildFlow, type BuildFlowState } from './useBuild.js';
import { type SupportBook } from './SupportBookReader.js';
import { SingleSupportBook } from './SupportBookshelf.js';
import { FaqsPreview } from './FaqsPreview.js';
import { CHECKOUT_PHONE, usePhoneLayout } from './usePhoneLayout.js';
import { isReferenceWalkthrough, readReferenceDraft, writeReferenceDraft } from './referenceWalkthrough.js';
import { useWindowReveal } from './phoneWindow.js';
import './faqs-editor.css';
import './faqs-phone.css';

interface Card { key: string; id?: string; t: string; b: string }
type FaqPatch = Record<string, true>;
const EDITABLE_STATUSES = ['affiliate_response_and_build', 'changes_required'];
/*
 * The suggested questions, each with an answer drafted for the Founder to edit (2026-11-30, the owner: "make the ones
 * on the left prefill the answer too"). The answers keep to how a preorder works on Proovd: nothing charged today, a
 * $3 reservation fee only if enough people reserve (on top of the plan, not part of it), and the plan only once the
 * product is out.
 */
const SUGGESTIONS: readonly { question: string; answer: string }[] = [
  { question: 'When will I get access?', answer: 'As soon as it’s ready. Everyone who preorders gets in first, and we’ll email you the day it opens.' },
  { question: 'What if the order threshold isn’t reached?', answer: 'Then nothing goes ahead and you pay nothing. Your card is never charged.' },
  { question: 'Can I cancel my pre-order?', answer: 'Yes. Cancel before preorders close and you pay nothing. After that you can still cancel any time before the full charge; only the $3 pre-order fee isn’t refunded.' },
  { question: 'What do I get for preordering?', answer: 'A lower price than after launch, early access, and updates from us while we build it.' },
];
/** At least this many questions with answers before the page moves on (2026-11-30). */
const MIN_FAQS = 3;
const FAQ_BOOK: SupportBook = { page: 'faqs', file: 'faqs', cover: '/assets/faq-guide.webp', title: 'Predicting questions', color: '#ff0c61' };
/**
 * Phones: the question list scrolls on its own above the keyboard, so the card
 * being typed in is scrolled into it whole (or, when it is taller than the
 * list, the field itself).
 */
function revealCard(field: HTMLElement) {
  const list = field.closest<HTMLElement>('.faqs-editor__questions');
  const card = field.closest<HTMLElement>('.faqs-editor__question');
  if (!list || !card) return;
  const room = list.getBoundingClientRect();
  const whole = card.getBoundingClientRect();
  if (list.scrollWidth > list.clientWidth && (whole.left < room.left || whole.right > room.right)) {
    list.scrollLeft += whole.left - room.left;
  }
  const box = whole.height <= room.height ? whole : field.getBoundingClientRect();
  if (box.bottom > room.bottom) list.scrollTop += box.bottom - room.bottom;
  else if (box.top < room.top) list.scrollTop -= room.top - box.top;
}
/**
 * A question just added glides to the top of the list's window, where the one before it sat
 * (2026-11-30, the owner), so its fields are in view without hunting for them. The last
 * question cannot scroll that high on its own, so the list gets just enough room under it.
 * Returns false when the list is not its own scrolling window (the page scrolls instead).
 */
function glideToTop(field: HTMLElement): boolean {
  const list = field.closest<HTMLElement>('.faqs-editor__questions');
  const card = field.closest<HTMLElement>('.faqs-editor__question');
  if (!list || !card || !/auto|scroll/.test(getComputedStyle(list).overflowY)) return false;
  list.style.paddingBottom = '';
  const room = list.getBoundingClientRect();
  const target = list.scrollTop + card.getBoundingClientRect().top - room.top;
  const short = target - (list.scrollHeight - list.clientHeight);
  if (short > 0) list.style.paddingBottom = `${parseFloat(getComputedStyle(list).paddingBottom) + short}px`;
  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;
  if (typeof list.scrollTo === 'function') list.scrollTo({ top: target, behavior: reduced ? 'auto' : 'smooth' });
  else list.scrollTop = target;
  return true;
}
function seed(campaignId: string, faqs: readonly FaqView[], walkthrough: boolean): Card[] {
  const draft = walkthrough ? readReferenceDraft(campaignId, 'faqs') : null;
  if (Array.isArray(draft) && draft.length && draft.every((v: unknown) => typeof v === 'object' && v !== null && typeof (v as Card).t === 'string' && typeof (v as Card).b === 'string')) {
    return draft.map((card: Card, i: number) => ({ ...card, key: `stored-${i}` }));
  }
  return faqs.length ? faqs.map(faq => ({ key: faq.id, id: faq.id, t: faq.question, b: faq.answer })) : [{ key: 'initial', t: '', b: '' }];
}
export function FaqsStep() {
  const { campaignId = '' } = useParams();
  const build = useBuildFlow(campaignId);
  if (build.failure) return <FlowPage pageId="faqs" param={campaignId}>
    <LoadFailure state="We could not open your campaign page" whatHappened={build.failure} next="Reload the page. Every question you have already saved is on your campaign." owner="Proovd" nextUpdate="As soon as you reload" action={NO_ACTION} reference={campaignId} getHelp={{ href: '/support' }} ring />
  </FlowPage>;
  if (!build.state) return <SurfaceLoading subject="your FAQs" reference="Your campaign" />;
  return <FlowPage pageId="faqs" param={campaignId}><FaqsStepScreen campaignId={campaignId} build={build} /></FlowPage>;
}
/** Where the FAQ editor keeps its questions: the campaign's own, through the build API, or somewhere a host chooses. */
export interface FaqStore {
  save: (faq: Parameters<typeof saveFaq>[1]) => Promise<{ id: string }>;
  remove: (faqId: string) => Promise<void>;
}
function FaqsStepScreen({ campaignId, build }: { campaignId: string; build: BuildFlowState }) {
  const { leaveToPage } = useFlowNav();
  const walkthrough = isReferenceWalkthrough(campaignId);
  const locked = !walkthrough && !EDITABLE_STATUSES.includes(build.state?.campaignStatus ?? '');
  const store = useMemo<FaqStore>(() => ({
    save: async faq => (await saveFaq(campaignId, faq)).faq,
    // A walkthrough's cards were never saved, so there's nothing on the server to remove.
    remove: async faqId => { if (!faqId.startsWith('walkthrough-faq-')) await removeFaq(campaignId, faqId); },
  }), [campaignId]);
  return <FaqScreen flow campaignId={campaignId} faqs={build.state?.faqs ?? []} walkthrough={walkthrough} locked={locked} store={store} onBack={() => leaveToPage('rewards', -1)} onNext={() => leaveToPage('community', 1)} />;
}
/**
 * The FAQ editor as the invite flow shows it. What it starts with, where it saves,
 * and where Back and Next lead come from its host, so Manage Shop can show it too.
 */
export function FaqScreen({ campaignId, faqs, walkthrough, locked, store, onBack, onNext, backLabel = 'Back to your plans', flow = false }: {
  /** The founder flow's own page: on a phone its one-screen layout (faqs-phone.css). Manage Shop leaves it off. */
  flow?: boolean;
  campaignId: string;
  faqs: readonly FaqView[];
  walkthrough: boolean;
  locked: boolean;
  store: FaqStore;
  onBack: () => void;
  onNext: () => void;
  backLabel?: string;
}) {
  const [cards, setCards] = useState(() => seed(campaignId, faqs, walkthrough));
  const cardsRef = useRef(cards);
  const nextKey = useRef(0);
  const saveFailed = useRef(false);
  const fields = useRef(new Map<string, HTMLInputElement | HTMLTextAreaElement>());
  const [preview, setPreview] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [focusKey, setFocusKey] = useState('');
  // The question add() just made, to glide to the top of the list once it is drawn.
  const glideKey = useRef('');
  // The entrance: title, the Preview switch, the suggestions cascading in,
  // the questions, Add a question, Next.
  const stageRoot = useRef<HTMLDivElement>(null);
  const arrival = useRef(flowDirection());
  const phone = usePhoneLayout(CHECKOUT_PHONE);
  // Phones in the flow (2026-11-26): the questions in one window that scrolls
  // on its own, the page pinned above the keyboard while typing (phoneWindow.ts).
  const pinned = usePhoneLayout() && flow;
  const win = useRef<HTMLDivElement>(null);
  useWindowReveal(win, '.faqs-editor__question', pinned && !preview);
  useLayoutEffect(() => { if (!phone) return stageRelayIn(stageRoot.current, arrival.current ?? 1, ['head', 'sub', 'panel', 'hint', 'cta']); }, [phone]);
  const onFieldFocus = (event: { currentTarget: HTMLElement }) => {
    if (!phone || pinned) return;
    const field = event.currentTarget;
    requestAnimationFrame(() => revealCard(field));
  };
  useLayoutEffect(() => {
    if (!focusKey) return;
    const field = fields.current.get(focusKey);
    const added = !!glideKey.current && focusKey.startsWith(`${glideKey.current}-`);
    glideKey.current = '';
    const glided = added && !pinned && !!field && glideToTop(field);
    field?.focus({ preventScroll: phone || glided });
    if (!glided && phone && !pinned && field) revealCard(field);
    setFocusKey('');
  }, [focusKey, preview, phone, pinned]);
  const commit = useCallback((next: Card[]) => {
    cardsRef.current = next; setCards(next);
    if (walkthrough) writeReferenceDraft(campaignId, 'faqs', next);
  }, [campaignId, walkthrough]);
  const persist = useCallback(async (patch: FaqPatch) => {
    saveFailed.current = false;
    try {
      for (const key of Object.keys(patch)) {
        const current = cardsRef.current.find(card => card.key === key);
        if (!current || !current.t.trim() || !current.b.trim()) continue;
        const faq = await store.save({
          ...(current.id && !current.id.startsWith('walkthrough-faq-') ? { faqId: current.id } : {}), question: current.t.trim(), answer: current.b.trim(), sortOrder: cardsRef.current.indexOf(current),
        });
        commit(cardsRef.current.map(card => card.key === key ? { ...card, id: faq.id } : card));
      }
    } catch (cause) { saveFailed.current = true; throw cause; }
  }, [commit, store]);
  const autosave = useAutosave<FaqPatch>(persist);
  function edit(key: string, patch: Partial<Pick<Card, 't' | 'b'>>) {
    const next = cardsRef.current.map(card => card.key === key ? { ...card, ...patch } : card);
    commit(next); setError('');
    const current = next.find(card => card.key === key)!;
    if (current.t.trim() && current.b.trim()) autosave.queue({ [key]: true });
  }
  function add(question = '', answer = '') {
    setPreview(false); setError('');
    const empty = question ? cardsRef.current.find(card => !card.t.trim() && !card.b.trim()) : undefined;
    const duplicate = question ? cardsRef.current.find(card => card.t === question) : undefined;
    const key = duplicate?.key ?? empty?.key ?? `draft-${nextKey.current++}`;
    if (!duplicate) {
      commit(empty ? cardsRef.current.map(card => card.key === key ? { ...card, t: question, b: answer } : card) : [...cardsRef.current, { key, t: question, b: answer }]);
      // A suggestion comes with its answer, so it is a whole question to keep.
      if (question && answer) autosave.queue({ [key]: true });
    }
    glideKey.current = key;
    setFocusKey(`${key}-${question ? 'answer' : 'question'}`);
  }
  async function drop(key: string) {
    setBusy(true); setError('');
    try {
      await autosave.flush();
      if (saveFailed.current) return;
      const current = cardsRef.current.find(card => card.key === key);
      if (current?.id) await store.remove(current.id);
      const remaining = cardsRef.current.filter(card => card.key !== key);
      commit(remaining.length ? remaining : [{ key: `draft-${nextKey.current++}`, t: '', b: '' }]);
      // The room a glide left under the last question goes with it.
      stageRoot.current?.querySelector<HTMLElement>('.faqs-editor__questions')?.style.removeProperty('padding-bottom');
      const reordered: FaqPatch = {};
      remaining.forEach(card => { if (card.t.trim() && card.b.trim()) reordered[card.key] = true; });
      if (Object.keys(reordered).length) autosave.queue(reordered);
    } catch { setError('We couldn’t remove this question. Please try again.'); }
    finally { setBusy(false); }
  }
  /* Too few: Next shakes its head and the line under it says why, centred and large enough to be read; nothing opens
     by itself (2026-12-01, the owner: "center the error in the middle and make it bigger and make the button shake, do
     not automatically open another FAQ"). */
  const nextButton = useRef<HTMLButtonElement>(null);
  const shakeNext = () => {
    const button = nextButton.current;
    if (!button?.animate || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    button.animate(
      [{ transform: 'none' }, { transform: 'translateX(-10px)' }, { transform: 'translateX(9px)' }, { transform: 'translateX(-6px)' }, { transform: 'translateX(4px)' }, { transform: 'translateX(-2px)' }, { transform: 'none' }],
      { duration: 460, easing: 'ease-out' },
    );
  };
  async function goNext() {
    if (locked) { onNext(); return; }
    const incomplete = cardsRef.current.find(card => (card.id || card.t.trim() || card.b.trim()) && (!card.t.trim() || !card.b.trim()));
    if (incomplete) {
      setError('Add a question and answer, or remove the incomplete question.'); setPreview(false);
      setFocusKey(`${incomplete.key}-${incomplete.t.trim() ? 'answer' : 'question'}`); return;
    }
    // At least three, so backers' first questions are answered (2026-11-30, the owner).
    const written = cardsRef.current.filter(card => card.t.trim() && card.b.trim()).length;
    if (written < MIN_FAQS) {
      setError(`Add at least ${MIN_FAQS} questions with answers. You have ${written}.`);
      shakeNext();
      return;
    }
    setBusy(true); await autosave.flush();
    if (!saveFailed.current) onNext();
    setBusy(false);
  }
  async function goBack() {
    setBusy(true); await autosave.flush();
    if (!saveFailed.current) onBack();
    setBusy(false);
  }
  const visibleCards = cards.filter(card => card.t.trim() || card.b.trim());
  const status = describeSaveState(autosave.state);
  const toggle = <button type="button" role="switch" aria-checked={preview} className="faqs-editor__toggle" data-guide-reveal data-stage-anim="sub" onClick={() => setPreview(value => !value)}><span aria-hidden="true" /><span>Preview Live</span></button>;
  const questions = <div className="faqs-editor__questions" data-stage-anim="panel">
    {cards.map((card, index) => <div key={card.key} className="faqs-editor__question">
      <div className="faqs-editor__question-line">
        <input aria-label={`FAQ ${index + 1} Title`} placeholder="Write your own question" value={card.t} disabled={locked || busy} enterKeyHint="next" onFocus={onFieldFocus}
          ref={element => { const key = `${card.key}-question`; if (element) fields.current.set(key, element); else fields.current.delete(key); }} onChange={event => edit(card.key, { t: event.target.value })}
          onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); fields.current.get(`${card.key}-answer`)?.focus({ preventScroll: true }); } }} />
        <button type="button" aria-label={`Delete FAQ ${index + 1}`} disabled={locked || busy} onClick={() => void drop(card.key)}>
          <svg viewBox="0 0 32 40" aria-hidden="true" fill="currentColor"><path d="M12 1h8l2 3h7a2 2 0 0 1 0 4H3a2 2 0 0 1 0-4h7l2-3ZM3 11h26l-1 25a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3L3 11Z" /><path d="M10 16v17m6-17v17m6-17v17" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" /></svg>
        </button>
      </div>
      <textarea aria-label={`FAQ ${index + 1} Body`} placeholder="Write your answer here..." value={card.b} disabled={locked || busy}
        enterKeyHint={phone ? 'done' : undefined} onFocus={onFieldFocus}
        // Phones: the keyboard's "done" closes the keyboard; an answer is a short paragraph.
        onKeyDown={event => { if (phone && event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); event.currentTarget.blur(); } }}
        ref={element => { const key = `${card.key}-answer`; if (element) fields.current.set(key, element); else fields.current.delete(key); }} onChange={event => edit(card.key, { b: event.target.value })} />
    </div>)}
  </div>;
  const addQuestion = <button type="button" className="faqs-editor__add" data-stage-anim="hint" disabled={locked || busy} onClick={() => add()}><span aria-hidden="true">+</span>Add a question</button>;
  return <div className="faqs-editor" ref={stageRoot} data-preview={preview} data-phone={pinned || undefined} aria-labelledby="faqs-heading">
    <div className="faqs-editor__canvas" {...(pinned ? { 'data-kb-group': '', 'data-kb-viewport': '' } : {})}>
      <FlowPageHeader as="header" className="faqs-editor__header">
        <img src="/assets/proovd-logo.svg" alt="Proovd" />
        <HelpDrawer pageId="faqs" param={campaignId} trigger={<button type="button">HELP</button>} />
      </FlowPageHeader>
      <aside className="faqs-editor__sidebar">
        <FlowHeading guides={1}><h1 id="faqs-heading" data-stage-anim="head">Edit your FAQs.</h1></FlowHeading>
        {!pinned && toggle}
        {/* Phones in the flow: Preview Live sits at the right of "Suggested questions", under the guide. */}
        <div className="faqs-editor__suggestions" data-guide-reveal>{pinned ? <div className="faqs-editor__suggestions-head"><p>Suggested questions</p>{toggle}</div> : <p>Suggested questions</p>}
          <div className="faqs-editor__chips">{SUGGESTIONS.map(({ question, answer }) => <button key={question} type="button" data-stage-each disabled={locked || busy} onClick={() => add(question, answer)}><span aria-hidden="true">+</span>{question}</button>)}</div>
        </div>
        <div className="faqs-editor__guide"><SingleSupportBook book={FAQ_BOOK} param={campaignId} /></div>
      </aside>
      {!preview && <FlowBackButton type="button" className="faqs-editor__back" disabled={busy} aria-label={backLabel} onClick={() => void goBack()}><span aria-hidden="true">←</span> Back</FlowBackButton>}
      <section className="faqs-editor__content" data-guide-reveal aria-label={preview ? 'FAQ live preview' : 'FAQ editor'}>
        {preview ? <FaqsPreview faqs={visibleCards} motion={pinned} /> : <>
          {pinned ? <div className="faqs-editor__scroll">
            {/* The questions and Add a question scroll together in one window; Next stays at the foot. */}
            <div className="faqs-editor__window" ref={win}>{questions}{addQuestion}</div>
            <span className="faqs-editor__rail" aria-hidden="true"><span className="faqs-editor__thumb" data-window-thumb /></span>
          </div> : <>{questions}{addQuestion}</>}
        </>}
        <button type="button" ref={nextButton} className="faqs-editor__next" aria-label="Next — set up your community" data-stage-anim="cta" disabled={busy}
          data-short={!locked && cards.filter(card => card.t.trim() && card.b.trim()).length < MIN_FAQS ? '' : undefined}
          onClick={() => void goNext()}>Next</button>
        <div className="faqs-editor__status" aria-live="polite" data-error={error ? '' : undefined}>
          {error ? <p role="alert">{error}</p> : <span>{locked ? 'These FAQs are currently read-only.' : status}</span>}
          {autosave.state.status === 'failed' && <button type="button" onClick={() => void autosave.flush()}>Try saving again</button>}
        </div>
      </section>
    </div>
  </div>;
}
