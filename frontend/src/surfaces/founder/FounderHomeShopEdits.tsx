import { useMemo, useState, type FormEvent } from 'react';
import { CommunityScreen } from '../founder-flow/CommunityStep.js';
import { FaqScreen, type FaqStore } from '../founder-flow/FaqsStep.js';
import { PlansEditor, highlightPlan } from '../founder-flow/PlansEditor.js';
import type { FaqView } from './api.js';

/*
 * Manage Shop's own page, behind the editor's Pricing, FAQs & more button: the invite
 * flow's pricing, FAQ and community screens, as they are there, and a screen
 * for posting an update, under a bar like the editor's. The homepage is a
 * pitch demo, so what's edited here is kept for the visit in this browser;
 * every change is reported, because every change goes to Proovd for approval.
 */

export type ShopSection = 'pricing' | 'faqs' | 'update' | 'community';
export const SHOP_SECTIONS: readonly { id: ShopSection; label: string }[] = [
  { id: 'pricing', label: 'Pricing' },
  { id: 'faqs', label: 'FAQs' },
  { id: 'update', label: 'Post an update' },
  { id: 'community', label: 'Community link' },
];

type Plan = { title: string; price: string; afterLaunchPrice?: string; body: string; commitment: string; date: string };
export interface ShopUpdate { id: string; title: string; body: string; sentAt: string; emailed: boolean }
export interface ShopEdits { plans: Plan[]; faqs: FaqView[]; community: string; updates: ShopUpdate[] }

/** The sample shop's own, before anything is edited: Clipzy's plans, FAQs and Discord. */
export const SAMPLE_SHOP: ShopEdits = {
  plans: [
    { title: 'Early access', price: '3', afterLaunchPrice: '6', body: 'Captions on every clip\nExport to TikTok, Reels and Shorts', commitment: 'For creators who want to try it first.', date: '' },
    { title: 'Creator', price: '9', afterLaunchPrice: '15', body: 'Auto-clips from your streams\nYour brand’s fonts and colours', commitment: 'For creators posting every day.', date: '' },
  ],
  faqs: [
    { id: 'shop-faq-1', question: 'When will I get access?', answer: 'Backers get the app the week it ships, before it opens to everyone else.' },
    { id: 'shop-faq-2', question: 'What if the funding goal isn’t reached?', answer: 'You aren’t charged. Your preorder is cancelled and nothing is taken.' },
  ],
  community: 'https://discord.gg/clipzy',
  updates: [],
};

const editsKey = (campaignId: string) => `proovd:founder-home:${campaignId}:shop-edits`;

export function readShopEdits(campaignId: string): ShopEdits {
  try {
    const saved = JSON.parse(window.sessionStorage.getItem(editsKey(campaignId)) ?? 'null') as Partial<ShopEdits> | null;
    return { ...SAMPLE_SHOP, ...(saved && typeof saved === 'object' ? saved : {}) };
  } catch {
    return SAMPLE_SHOP;
  }
}

function writeShopEdits(campaignId: string, edits: ShopEdits) {
  try {
    window.sessionStorage.setItem(editsKey(campaignId), JSON.stringify(edits));
  } catch {
    // Kept on the page for this visit only.
  }
}

const blankPlan = (): Plan => ({ title: '', price: '', afterLaunchPrice: '', body: '', commitment: '', date: '' });

export function ShopEditPage({ campaignId, section, pending, onSection, onDone, onEdited }: {
  campaignId: string;
  section: ShopSection;
  /** Whether any edit is waiting on Proovd's approval. */
  pending: boolean;
  onSection: (section: ShopSection) => void;
  /** Back to the campaign page and its editor. */
  onDone: () => void;
  /** Called on every saved change. */
  onEdited: () => void;
}) {
  const [edits, setEdits] = useState(() => readShopEdits(campaignId));
  const change = (next: ShopEdits) => {
    setEdits(next);
    writeShopEdits(campaignId, next);
    onEdited();
  };
  const latest = () => readShopEdits(campaignId);

  // The FAQ editor saves each question as it's finished, and removes one when it's deleted.
  const faqStore = useMemo<FaqStore>(() => ({
    save: async faq => {
      const current = latest();
      const id = faq.faqId ?? `shop-faq-${Date.now().toString(36)}-${Math.round(Math.random() * 1e6).toString(36)}`;
      const rest = current.faqs.filter(item => item.id !== id);
      const at = Math.min(faq.sortOrder ?? rest.length, rest.length);
      change({ ...current, faqs: [...rest.slice(0, at), { id, question: faq.question, answer: faq.answer }, ...rest.slice(at)] });
      return { id };
    },
    remove: async faqId => {
      const current = latest();
      change({ ...current, faqs: current.faqs.filter(item => item.id !== faqId) });
    },
    // `change` and `latest` only read storage and the callbacks this page was given.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [campaignId]);

  const patchPlan = (index: number, patch: Partial<Plan>) => change({ ...edits, plans: edits.plans.map((plan, at) => (at === index ? { ...plan, ...patch } : plan)) });
  const removePlan = (index: number) => change({ ...edits, plans: edits.plans.filter((_, at) => at !== index) });
  const next = (from: ShopSection) => {
    const at = SHOP_SECTIONS.findIndex(entry => entry.id === from);
    const after = SHOP_SECTIONS[at + 1];
    if (after) onSection(after.id); else onDone();
  };
  const back = (from: ShopSection) => {
    const at = SHOP_SECTIONS.findIndex(entry => entry.id === from);
    const before = SHOP_SECTIONS[at - 1];
    if (before) onSection(before.id); else onDone();
  };

  return <div className="home-shop-edit" data-section={section}>
    <header className="home-shop-bar">
      <div className="home-shop-bar__state">
        <span className={`home-shop-bar__saved${pending ? ' is-saved' : ''}`} role="status">
          {pending && <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5" /></svg>}
          {pending ? 'Saved' : 'No changes yet'}
        </span>
        {pending && <ApprovalChip />}
      </div>
      <nav className="home-shop-bar__tabs" aria-label="Manage shop">
        {SHOP_SECTIONS.map(entry => <button
          key={entry.id}
          type="button"
          className="home-shop-bar__tab"
          aria-current={entry.id === section ? 'page' : undefined}
          onClick={() => onSection(entry.id)}
        >{entry.label}</button>)}
      </nav>
      <button type="button" className="home-shop-bar__done" aria-label="Back to my campaign" onClick={onDone}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 12H4m7-7-7 7 7 7" /></svg>
        <span className="home-shop-bar__done-label">Back to my campaign</span>
      </button>
    </header>

    {section === 'pricing' && <PlansEditor
      campaignId={campaignId}
      card={edits.plans[0] ?? blankPlan()}
      plans={edits.plans.length ? edits.plans : [blankPlan()]}
      index={0}
      count={Math.max(1, edits.plans.length)}
      busy={false}
      error={null}
      onPatch={patch => patchPlan(0, patch)}
      onPatchAt={patchPlan}
      onRemoveAt={removePlan}
      onHighlight={i => change({ ...edits, plans: highlightPlan(edits.plans, i) })}
      onRemove={() => removePlan(0)}
      onAdd={() => change({ ...edits, plans: [...edits.plans, blankPlan()] })}
      onMove={() => undefined}
      onNext={() => next('pricing')}
      onBack={() => back('pricing')}
    />}
    {section === 'faqs' && <FaqScreen
      campaignId={campaignId}
      faqs={edits.faqs}
      walkthrough={false}
      locked={false}
      store={faqStore}
      onBack={() => back('faqs')}
      onNext={() => next('faqs')}
      backLabel="Back to your pricing"
    />}
    {section === 'update' && <UpdateScreen
      updates={edits.updates}
      onSend={update => change({ ...edits, updates: [update, ...edits.updates] })}
      onBack={() => back('update')}
      onNext={() => next('update')}
    />}
    {section === 'community' && <CommunityScreen
      campaignId={campaignId}
      initialUrl={edits.community}
      locked={false}
      save={async url => { change({ ...latest(), community: url }); }}
      onBack={() => back('community')}
      onContinue={() => next('community')}
      backLabel="Back to your update"
    />}
  </div>;
}

/** The bar's chip says it of all the edits; a single posted update just says "Not approved yet". */
export function ApprovalChip({ label = 'Updates not approved yet' }: { label?: string }) {
  return <span className="home-shop-approval" title="Your edits are with the Proovd team. You’ll get an email and a notification once they’re approved.">{label}</span>;
}

/** Posting an update: what backers will read, in the invite flow's manner. */
function UpdateScreen({ updates, onSend, onBack, onNext }: {
  updates: readonly ShopUpdate[];
  onSend: (update: ShopUpdate) => void;
  onBack: () => void;
  onNext: () => void;
}) {
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [emailed, setEmailed] = useState(true);
  const [error, setError] = useState('');
  const send = (event: FormEvent) => {
    event.preventDefault();
    if (!title.trim() || !body.trim()) {
      setError(title.trim() ? 'Write what you want to tell your backers.' : 'Give your update a title.');
      return;
    }
    onSend({ id: `shop-update-${Date.now().toString(36)}`, title: title.trim(), body: body.trim(), sentAt: new Date().toISOString(), emailed });
    setTitle('');
    setBody('');
    setError('');
  };
  return <section className="home-shop-update" aria-labelledby="shop-update-heading">
    <div className="home-shop-update__inner">
      <h1 id="shop-update-heading">Post an update.</h1>
      <p className="home-shop-update__lead">Tell your backers how it’s going. It goes out once Proovd has approved it.</p>
      <form className="home-shop-update__form" onSubmit={send} noValidate>
        <input aria-label="Update title" placeholder="Give it a title" value={title} onChange={event => { setTitle(event.target.value); setError(''); }} />
        <textarea aria-label="Update" placeholder="What’s new? Progress, a photo of the build, a date you can promise…" value={body} onChange={event => { setBody(event.target.value); setError(''); }} />
        <label className="home-shop-update__email">
          <input type="checkbox" checked={emailed} onChange={event => setEmailed(event.target.checked)} />
          <span>Also email it to your backers</span>
        </label>
        {error && <p className="home-shop-update__error" role="alert">{error}</p>}
        <button type="submit" className="home-shop-update__send">Send for approval</button>
      </form>
      {updates.length > 0 && <ol className="home-shop-update__sent" aria-label="Your updates">
        {updates.map(update => <li key={update.id}>
          <div><b>{update.title}</b><ApprovalChip label="Not approved yet" /></div>
          <p>{update.body}</p>
        </li>)}
      </ol>}
      <div className="home-shop-update__nav">
        <button type="button" className="home-shop-update__back" aria-label="Back to your FAQs" onClick={onBack}><span aria-hidden="true">←</span> Back</button>
        <button type="button" className="home-shop-update__next" onClick={onNext}>Next</button>
      </div>
    </div>
  </section>;
}
