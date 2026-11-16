import { useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useParams } from 'react-router';
import { SurfaceLoading } from '../../features/public/states.js';
import { StatePanel, NO_ACTION } from '../../components/index.js';
import { describeSaveState } from '../../lib/autosave.js';
import { useAutosave } from '../../lib/useAutosave.js';
import { removeFaq, saveFaq, type FaqView } from '../founder/api.js';
import { stageRelayIn } from '../../components/anim.js';
import { FlowPage, HelpDrawer, flowDirection, useFlowNav } from './FlowPage.js';
import { useBuildFlow, type BuildFlowState } from './useBuild.js';
import { type SupportBook } from './SupportBookReader.js';
import { SingleSupportBook } from './SupportBookshelf.js';
import { FaqsPreview } from './FaqsPreview.js';
import { usePhoneLayout } from './usePhoneLayout.js';
import { isReferenceWalkthrough, readReferenceDraft, writeReferenceDraft } from './referenceWalkthrough.js';
import './faqs-editor.css';

interface Card { key: string; id?: string; t: string; b: string }
type FaqPatch = Record<string, true>;
const EDITABLE_STATUSES = ['affiliate_response_and_build', 'changes_required'];
const SUGGESTIONS = ['When will I get access?', 'What if the order threshold isn’t reached?', 'Can I cancel my reservation?', 'Whose clips can I use?'];
const FAQ_BOOK: SupportBook = { page: 'faqs', file: 'faqs', cover: '/assets/faq-guide.png', title: 'Predicting questions', color: '#ff0c61' };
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
  const box = whole.height <= room.height ? whole : field.getBoundingClientRect();
  if (box.bottom > room.bottom) list.scrollTop += box.bottom - room.bottom;
  else if (box.top < room.top) list.scrollTop -= room.top - box.top;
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
    <StatePanel state="We could not open your campaign page" whatHappened={build.failure} next="Reload the page. Every question you have already saved is on your campaign." owner="Proovd" nextUpdate="As soon as you reload" action={NO_ACTION} reference={campaignId} getHelp={{ href: '/support' }} ring />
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
  return <FaqScreen campaignId={campaignId} faqs={build.state?.faqs ?? []} walkthrough={walkthrough} locked={locked} store={store} onBack={() => leaveToPage('rewards', -1)} onNext={() => leaveToPage('community', 1)} />;
}
/**
 * The FAQ editor as the invite flow shows it. What it starts with, where it saves,
 * and where Back and Next lead come from its host, so Manage Shop can show it too.
 */
export function FaqScreen({ campaignId, faqs, walkthrough, locked, store, onBack, onNext, backLabel = 'Back to your plans' }: {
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
  // The entrance: title, the Preview switch, the suggestions cascading in,
  // the questions, Add a question, Next.
  const stageRoot = useRef<HTMLDivElement>(null);
  const arrival = useRef(flowDirection());
  useLayoutEffect(() => stageRelayIn(stageRoot.current, arrival.current ?? 1, ['head', 'sub', 'panel', 'hint', 'cta']), []);
  const phone = usePhoneLayout();
  const onFieldFocus = (event: { currentTarget: HTMLElement }) => {
    if (!phone) return;
    const field = event.currentTarget;
    requestAnimationFrame(() => revealCard(field));
  };
  useLayoutEffect(() => {
    if (!focusKey) return;
    fields.current.get(focusKey)?.focus();
    setFocusKey('');
  }, [focusKey, preview]);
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
  function add(question = '') {
    setPreview(false); setError('');
    const empty = question ? cardsRef.current.find(card => !card.t.trim() && !card.b.trim()) : undefined;
    const duplicate = question ? cardsRef.current.find(card => card.t === question) : undefined;
    const key = duplicate?.key ?? empty?.key ?? `draft-${nextKey.current++}`;
    if (!duplicate) commit(empty ? cardsRef.current.map(card => card.key === key ? { ...card, t: question } : card) : [...cardsRef.current, { key, t: question, b: '' }]);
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
      const reordered: FaqPatch = {};
      remaining.forEach(card => { if (card.t.trim() && card.b.trim()) reordered[card.key] = true; });
      if (Object.keys(reordered).length) autosave.queue(reordered);
    } catch { setError('We couldn’t remove this question. Please try again.'); }
    finally { setBusy(false); }
  }
  async function goNext() {
    if (locked) { onNext(); return; }
    const incomplete = cardsRef.current.find(card => (card.id || card.t.trim() || card.b.trim()) && (!card.t.trim() || !card.b.trim()));
    if (incomplete) {
      setError('Add a question and answer, or remove the incomplete question.'); setPreview(false);
      setFocusKey(`${incomplete.key}-${incomplete.t.trim() ? 'answer' : 'question'}`); return;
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
  return <div className="faqs-editor" ref={stageRoot} data-preview={preview} aria-labelledby="faqs-heading">
    <div className="faqs-editor__canvas">
      <header className="faqs-editor__header">
        <img src="/assets/proovd-logo.svg" alt="Proovd" />
        <HelpDrawer pageId="faqs" param={campaignId} trigger={<button type="button">HELP</button>} />
      </header>
      <aside className="faqs-editor__sidebar">
        <h1 id="faqs-heading" data-stage-anim="head">Edit your FAQs.</h1>
        <button type="button" role="switch" aria-checked={preview} className="faqs-editor__toggle" data-stage-anim="sub" onClick={() => setPreview(value => !value)}><span aria-hidden="true" /><span>Preview Live</span></button>
        <div className="faqs-editor__suggestions"><p>Suggested questions</p>
          <div className="faqs-editor__chips">{SUGGESTIONS.map(question => <button key={question} type="button" data-stage-each disabled={locked || busy} onClick={() => add(question)}><span aria-hidden="true">+</span>{question}</button>)}</div>
        </div>
        <div className="faqs-editor__guide"><SingleSupportBook book={FAQ_BOOK} param={campaignId} /></div>
      </aside>
      {!preview && <button type="button" className="faqs-editor__back" disabled={busy} aria-label={backLabel} onClick={() => void goBack()}><span aria-hidden="true">←</span> Back</button>}
      <section className="faqs-editor__content" aria-label={preview ? 'FAQ live preview' : 'FAQ editor'}>
        {preview ? <FaqsPreview faqs={visibleCards} /> : <>
          <div className="faqs-editor__questions" data-stage-anim="panel">
            {cards.map((card, index) => <div key={card.key} className="faqs-editor__question">
              <div className="faqs-editor__question-line">
                <input aria-label={`FAQ ${index + 1} Title`} placeholder="Write your own question" value={card.t} disabled={locked || busy} enterKeyHint="next" onFocus={onFieldFocus}
                  ref={element => { const key = `${card.key}-question`; if (element) fields.current.set(key, element); else fields.current.delete(key); }} onChange={event => edit(card.key, { t: event.target.value })}
                  onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); fields.current.get(`${card.key}-answer`)?.focus(); } }} />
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
          </div>
          <button type="button" className="faqs-editor__add" data-stage-anim="hint" disabled={locked || busy} onClick={() => add()}><span aria-hidden="true">+</span>Add a question</button>
        </>}
        <button type="button" className="faqs-editor__next" data-stage-anim="cta" disabled={busy} onClick={() => void goNext()}>Next</button>
        <div className="faqs-editor__status" aria-live="polite">
          {error ? <p role="alert">{error}</p> : <span>{locked ? 'These FAQs are currently read-only.' : status}</span>}
          {autosave.state.status === 'failed' && <button type="button" onClick={() => void autosave.flush()}>Try saving again</button>}
        </div>
      </section>
    </div>
  </div>;
}
