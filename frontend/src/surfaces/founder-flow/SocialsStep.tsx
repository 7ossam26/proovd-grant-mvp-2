import { FlowHeading } from './FlowHeading.js';
import { FlowPageHeader, FlowBackButton } from './FlowMobileChrome.js';
/** Social link cards with expanding inline editors and server-backed saved states. */
import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useParams, useSearchParams } from 'react-router';
import { founderFlowPath } from '@proovd/shared';
import { SurfaceLoading } from '../../features/public/states.js';
import { NO_ACTION, LoadFailure } from '../../components/index.js';
import { socialCardsResize, stageRelayIn } from '../../components/anim.js';
import {
  addSocial,
  recheckSocial,
  removeSocial,
  type SocialState,
  type WorkspaceState,
} from '../founder/api.js';
import { FlowPage, HelpDrawer, flowDirection, useFlowNav } from './FlowPage.js';
import { bonusReturn } from './bonusReturn.js';
import { useSetupWorkspace } from './useSetup.js';
import { DiscountPill } from './DiscountPill.js';
import './socials.css';

const RELAY = ['pill', 'head', 'panel', 'cta'] as const;
const ROWS = [
  {
    id: 'instagram',
    icon: '/assets/social-instagram.svg',

    label: 'Instagram',
    hosts: ['instagram.com'],
  },
  { id: 'x', icon: '/assets/community/x.svg', label: 'X', hosts: ['x.com', 'twitter.com'] },
  // TikTok where Discord was (2026-11-30, the owner).
  { id: 'tiktok', icon: '/assets/community/tiktok.svg', label: 'TikTok', hosts: ['tiktok.com'] },
  { id: 'website', icon: '/assets/social-website.svg', label: 'Website', hosts: [] },
] as const;

/** A brand's one SVG, as it is. */
function socialIcon(row: (typeof ROWS)[number]) {
  return <img src={row.icon} alt="" />;
}

/** What a card is called: the website one is the company's, "Vxbe’s website", as the logo step says "Vxbe’s logo". */
function rowLabel(index: number, businessName?: string | null) {
  const name = businessName?.trim();
  return index === 3 && name ? `${name}’s website` : ROWS[index]!.label;
}

function bindProfiles(
  profiles: readonly SocialState[],
  writtenFrom: Readonly<Record<string, number>>,
): {
  bound: (SocialState | null)[];
  extra: SocialState[];
} {
  const bound: (SocialState | null)[] = ROWS.map(() => null);
  const left = [...profiles];

  const take = (index: number, at: number) => {
    if (at >= 0) bound[index] = left.splice(at, 1)[0]!;
  };

  ROWS.forEach((_, index) =>
    take(
      index,
      left.findIndex((p) => writtenFrom[p.id] === index),
    ),
  );
  ROWS.forEach((row, index) => {
    if (bound[index] || !row.hosts.length) return;
    take(
      index,
      left.findIndex((p) =>
        (row.hosts as readonly string[]).includes((p.platform ?? '').toLowerCase()),
      ),
    );
  });
  // Unrecognized hosts belong to Website, never an empty social-network card.
  if (!bound[3]) take(3, left.findIndex(profile =>
    !ROWS.some(row => (row.hosts as readonly string[]).includes((profile.platform ?? '').toLowerCase())),
  ));

  return { bound, extra: left };
}

export function SocialsStep() {
  const { campaignId = '' } = useParams();
  const setup = useSetupWorkspace(campaignId);

  if (setup.failure) {
    return (
      <FlowPage pageId="socials" param={campaignId}>
        <div className="ff-soc__failure">
          <LoadFailure
            state="We could not open your campaign"
            whatHappened={setup.failure}
            next="Reload the page. Nothing you have saved is affected — this is only about reading it back."
            owner="Proovd"
            nextUpdate="As soon as you reload"
            action={NO_ACTION}
            reference={campaignId}
            getHelp={{ href: '/support' }}
            ring
          />
        </div>
      </FlowPage>
    );
  }

  if (!setup.state) {
    return <SurfaceLoading subject="your socials" reference="Your campaign" />;
  }

  return (
    <FlowPage pageId="socials" param={campaignId}>
      <SocialsScreen campaignId={campaignId} state={setup.state} refresh={setup.refresh} />
    </FlowPage>
  );
}

const PREFIXES = ['instagram.com/', 'x.com/', 'tiktok.com/@', 'https://'];
const PLACEHOLDERS = ['yourname', 'yourname', 'yourname', 'yoursite.com'];
function shortValue(url: string, index: number) {
  const plain = url.replace(/^https?:\/\/(www\.)?/i, '');
  if (index === 3) return plain;
  return plain.replace(index === 0 ? /^instagram\.com\//i : index === 1 ? /^(x|twitter)\.com\//i : /^tiktok\.com\//i, '').replace(/^@/, '');
}
function profileLabel(profile: SocialState, index: number) {
  const value = profile.handle || shortValue(profile.url, index).replace(/\/$/, '');
  return index < 3 ? `@${value.replace(/^@/, '')}` : value;
}
function SocialsScreen({ campaignId, state, refresh }: {
  campaignId: string; state: WorkspaceState;
  refresh: (promise: Promise<{ workspace: WorkspaceState }>) => Promise<void>;
}) {
  const { leave, leaveToPage } = useFlowNav();
  const [params] = useSearchParams();
  const { fromReview, backPage } = bonusReturn(params);
  const root = useRef<HTMLDivElement>(null);
  const pairs = useRef<(HTMLDivElement | null)[]>([]);
  const input = useRef<HTMLInputElement>(null);
  const direction = useRef(flowDirection());
  const [writtenFrom, setWrittenFrom] = useState<Record<string, number>>({});
  const { bound } = useMemo(() => bindProfiles(state.socials, writtenFrom), [state.socials, writtenFrom]);
  const [active, setActive] = useState<number | null>(null);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState('');
  const [said, setSaid] = useState('');
  const [celebration, setCelebration] = useState(0);
  const locked = state.listingPaid;
  useLayoutEffect(() => stageRelayIn(root.current, direction.current, RELAY), []);
  useLayoutEffect(() => {
    const cleanups = pairs.current.map((pair, row) => pair ? socialCardsResize(pair, active !== null && Math.floor(active / 2) === row ? active % 2 : null) : () => {});
    input.current?.focus({ preventScroll:true });
    return () => cleanups.forEach(cleanup => cleanup());
  }, [active]);

  function open(index: number) {
    if (locked || busy) return;
    setDraft(bound[index] ? shortValue(bound[index]!.url, index) : '');
    setFailure(''); setActive(index);
  }
  async function submit(index: number) {
    if (busy || locked) return;
    const entered = draft.trim();
    if (!entered) { setFailure('Add your link first.'); return; }
    const value = index === 3 ? `https://${shortValue(entered, index)}` : `https://${PREFIXES[index]}${shortValue(entered, index)}`;
    try {
      const parsed = new URL(value);
      if (!parsed.hostname.includes('.') || /\s/.test(value) || (index < 3 && (parsed.pathname === '/' || parsed.pathname.includes('://')))) throw new Error();
    } catch { setFailure('Enter a valid link.'); return; }
    setBusy(true); setFailure('');
    try {
      const existing = bound[index];
      if (existing && existing.url.replace(/\/$/, '') === value.replace(/\/$/, '')) {
        await refresh(recheckSocial(campaignId, existing.id));
      } else {
        const before = new Set(state.socials.map(profile => profile.id));
        const result = await addSocial(campaignId, { url:value, controlsConfirmed:true });
        const created = result.workspace.socials.find(profile => !before.has(profile.id));
        if (created) setWrittenFrom(current => ({ ...current, [created.id]:index }));
        await refresh(Promise.resolve(result));
        // Keep the previous saved link until its replacement has succeeded.
        if (existing) await refresh(removeSocial(campaignId, existing.id));
      }
      setActive(null); setCelebration(value => value + 1);
      setSaid(`${rowLabel(index, state.businessName)} link saved.`);
    } catch { setFailure('We could not save that link. Try again.'); }
    finally { setBusy(false); }
  }
  return <div className="ff-socials" ref={root}>
    <FlowPageHeader as="header" className="ff-socials__top"><img src="/assets/proovd-logo.svg" alt="Proovd" /><HelpDrawer pageId="socials" param={campaignId} trigger={<button type="button" className="ff-socials__help">Help</button>} /></FlowPageHeader>
    <div className="ff-socials__stage"><div className="ff-socials__col" data-kb-group>

      <FlowHeading guides={0} discount={<div className="ff-socials__discount"><DiscountPill fee={state.fee} item="socials" className="ff-socials__pill" celebration={celebration} /></div>}><h1 data-stage-anim="head">Links to your socials?</h1></FlowHeading>
      <div className="ff-socials__grid" data-stage-anim="panel">
        {[0, 1].map(pair => <div className="ff-socials__pair" key={pair} ref={element => { pairs.current[pair] = element; }} data-expanded={active !== null && Math.floor(active / 2) === pair || undefined}>
          {ROWS.slice(pair * 2, pair * 2 + 2).map((row, column) => {
            const index = pair * 2 + column;
            const profile = bound[index];
            const editing = active === index;
            const displaced = active !== null && Math.floor(active / 2) === pair && !editing;
            const label = rowLabel(index, state.businessName);
            return <div key={row.id} className="ff-socials__card" data-active={editing || undefined} data-displaced={displaced || undefined} data-saved={!!profile || undefined} aria-hidden={displaced || undefined}>
              {editing ? <form className="ff-socials__editor" data-social-editor="1" data-kb-anchor onSubmit={event => { event.preventDefault(); void submit(index); }}>
                {socialIcon(row)}
                <label className="ff-socials__entry"><span>{PREFIXES[index]}</span><input ref={input} aria-label={`${label} link`} type="text" inputMode="url" autoComplete="off" autoCapitalize="none" autoCorrect="off" enterKeyHint="done" spellCheck={false} value={draft} placeholder={PLACEHOLDERS[index]} disabled={busy} onChange={event => { setDraft(shortValue(event.target.value, index)); setFailure(''); }} /></label>
                <button type="button" className="ff-socials__cancel" aria-label={`Cancel ${label} edit`} disabled={busy} onClick={() => { setActive(null); setFailure(''); }}>×</button>
                <button type="submit" className="ff-socials__add" disabled={busy}>{busy ? 'Saving…' : 'Add'}</button>
              </form> : <button type="button" className="ff-socials__summary" aria-label={`${profile ? 'Edit' : 'Add'} ${label} link`} aria-expanded={false} disabled={locked || busy || displaced} tabIndex={displaced ? -1 : 0} onClick={() => open(index)}>
                {socialIcon(row)}<span className="ff-socials__text"><strong>{label}</strong><span>{profile ? profileLabel(profile,index) : 'Add link'}</span></span>
                <span className="ff-socials__symbol" aria-hidden="true">{profile ? <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="m5 12 4 4 10-10" /></svg> : '+'}</span>
              </button>}
            </div>;
          })}
        </div>)}
      </div>
      {failure && <p className="ff-socials__error" role="alert">{failure}</p>}
      <button type="button" className="ff-socials__next" data-stage-anim="cta" aria-label={fromReview ? 'Continue to Your details' : 'Continue to Your profile picture'} disabled={busy} onClick={() => leave(founderFlowPath(fromReview ? backPage : 'profile-picture', campaignId), 1)}>Next</button>
      <p className="sr-only" role="status" aria-live="polite">{said}</p>
    </div></div>
    <FlowBackButton type="button" className="ff-socials__back" disabled={busy} aria-label={fromReview ? 'Back to Last look' : 'Back to Your story'} onClick={() => leaveToPage(fromReview ? backPage : 'story', -1)}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M20 12H4m7-7-7 7 7 7" /></svg>Back</FlowBackButton>
  </div>;
}
