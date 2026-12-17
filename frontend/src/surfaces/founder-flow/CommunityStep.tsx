import { FlowPageHeader, FlowBackButton } from './FlowMobileChrome.js';
import { useEffect, useRef, useState, type CSSProperties, type PointerEvent } from 'react';
import { useParams } from 'react-router';
import { SurfaceLoading } from '../../features/public/states.js';
import { NO_ACTION, LoadFailure } from '../../components/index.js';
import { saveBuild } from '../founder/api.js';
import { FlowPage, HelpDrawer, useFlowNav } from './FlowPage.js';
import { useBuildFlow, type BuildFlowState } from './useBuild.js';
import { isReferenceWalkthrough, PITCH_DEMO } from './referenceWalkthrough.js';
import './community.css';

// The supplied community-submit-options.html interactions on its 2048 × 1265 frame.
const COMMUNITIES = [
  { id: 'discord', name: 'Discord', color: '#6561f4', x: 629, y: 584, size: 175, nx: 29, ny: 11, hosts: ['discord.gg', 'discord.com'] },
  { id: 'reddit', name: 'Reddit', color: '#ff4500', x: 946, y: 542, size: 159, nx: 74, ny: 15, hosts: ['reddit.com', 'redd.it'] },
  { id: 'twitch', name: 'Twitch', color: '#9742ff', x: 1262, y: 568, size: 185, nx: 71, ny: 39, hosts: ['twitch.tv'] },
  { id: 'youtube', name: 'YouTube', color: '#ff0015', x: 1537, y: 648, size: 198, nx: 28, ny: 37, hosts: ['youtube.com', 'youtu.be'] },
  { id: 'tiktok', name: 'TikTok', color: '#000000', x: 767, y: 819, size: 166, nx: 30, ny: 63, hosts: ['tiktok.com'] },
  { id: 'kick', name: 'Kick', color: '#53fc18', x: 1097, y: 766, size: 135, nx: 75, ny: 62, hosts: ['kick.com'] },
  { id: 'instagram', name: 'Instagram', color: '#df2c70', x: 1400, y: 829, size: 148, nx: 72, ny: 87, hosts: ['instagram.com'] },
  { id: 'x', name: 'X', color: '#000000', x: 478, y: 777, size: 145, nx: 28, ny: 88, hosts: ['x.com', 'twitter.com'] },
] as const;
type Community = typeof COMMUNITIES[number];

function normalizedLink(value: string): string | null {
  const raw = value.trim();
  if (!raw || /\s/.test(raw)) return null;
  try {
    const url = new URL(/^[a-z][a-z\d+.-]*:/i.test(raw) ? raw : `https://${raw}`);
    if (!['http:', 'https:'].includes(url.protocol) || !url.hostname.includes('.') || url.username || url.password) return null;
    return url.href;
  } catch { return null; }
}
function communityFor(url: string) {
  try {
    const host = new URL(url).hostname.toLowerCase();
    return COMMUNITIES.find(community => community.hosts.some(domain => host === domain || host.endsWith(`.${domain}`)))?.id ?? null;
  } catch { return null; }
}
function Mark({ community, className = '' }: { community: Community; className?: string }) {
  return <span className={`community__mark ${className}`} aria-hidden="true"><img src={`/assets/community/${community.id}.svg`} alt="" draggable="false" /></span>;
}
function Check({ className }: { className: string }) {
  return <svg className={className} viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"><path d="M5.5 12.5l4.3 4.3L18.5 7.6" /></svg>;
}

export function CommunityStep() {
  const { campaignId = '' } = useParams();
  const build = useBuildFlow(campaignId);
  if (build.failure) return <FlowPage pageId="community" param={campaignId}><LoadFailure state="We could not open your community" whatHappened={build.failure} next="Reload the page. Your saved community link is unchanged." owner="Proovd" nextUpdate="As soon as you reload" action={NO_ACTION} reference={campaignId} getHelp={{ href: '/support' }} ring /></FlowPage>;
  if (!build.state) return <SurfaceLoading subject="your community" reference="Your campaign" />;
  return <FlowPage pageId="community" param={campaignId}><CommunityStepScreen campaignId={campaignId} build={build} /></FlowPage>;
}

function CommunityStepScreen({ campaignId, build }: { campaignId: string; build: BuildFlowState }) {
  const { leaveToPage } = useFlowNav();
  const locked = !isReferenceWalkthrough(campaignId) && !['affiliate_response_and_build', 'changes_required'].includes(build.state?.campaignStatus ?? '');
  return <CommunityScreen
    campaignId={campaignId}
    initialUrl={build.state?.build?.communityUrl ?? ''}
    locked={locked}
    save={async url => { await saveBuild(campaignId, { communityUrl: url }); }}
    onBack={() => leaveToPage('faqs', -1)}
    onContinue={() => leaveToPage(PITCH_DEMO ? 'campaign-reveal' : 'live', 1)}
  />;
}

/**
 * The community picker as the invite flow shows it. Where a link is saved and
 * where Back and Continue lead come from its host, so Manage Shop can show it too.
 */
export function CommunityScreen({ campaignId, initialUrl, locked, save, onBack, onContinue, backLabel = 'Back to your FAQs' }: {
  campaignId: string;
  initialUrl: string;
  locked: boolean;
  save: (url: string) => Promise<void>;
  onBack: () => void;
  onContinue: () => void;
  backLabel?: string;
}) {
  const [savedUrl, setSavedUrl] = useState(initialUrl);
  const [savedCommunity, setSavedCommunity] = useState(() => communityFor(savedUrl));
  const [picked, setPicked] = useState<Community['id'] | null>(null);
  const [value, setValue] = useState('');
  const [phase, setPhase] = useState<'cloud' | 'editing' | 'saving' | 'done'>('cloud');
  const [error, setError] = useState('');
  const [announcement, setAnnouncement] = useState('');
  const bubbles = useRef(new Map<string, HTMLDivElement>());
  const input = useRef<HTMLInputElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mounted = useRef(true);
  const submitting = useRef(false);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; if (timer.current) clearTimeout(timer.current); }; }, []);

  function clearDrift() {
    bubbles.current.forEach(element => { element.style.setProperty('--drift-x', '0px'); element.style.setProperty('--drift-y', '0px'); });
  }
  function drift(event: PointerEvent<HTMLDivElement>) {
    if (picked || event.pointerType === 'touch' || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    bubbles.current.forEach(element => {
      const rect = element.getBoundingClientRect();
      const dx = rect.left + rect.width / 2 - event.clientX;
      const dy = rect.top + rect.height / 2 - event.clientY;
      const distance = Math.hypot(dx, dy);
      const reach = rect.width / 2 + 90;
      const amount = distance > 1 && distance < reach ? (1 - distance / reach) * 14 : 0;
      element.style.setProperty('--drift-x', `${dx / (distance || 1) * amount}px`);
      element.style.setProperty('--drift-y', `${dy / (distance || 1) * amount}px`);
    });
  }
  function pick(community: Community) {
    if (picked || submitting.current) return;
    if (timer.current) clearTimeout(timer.current);
    clearDrift(); setPicked(community.id); setPhase('editing'); setError('');
    setValue(savedCommunity === community.id ? savedUrl : '');
    timer.current = setTimeout(() => input.current?.focus({ preventScroll: true }), 650);
  }
  function close() {
    if (submitting.current || !picked) return;
    if (timer.current) clearTimeout(timer.current);
    const previous = picked;
    setPicked(null); setPhase('cloud'); setError('');
    timer.current = setTimeout(() => bubbles.current.get(previous)?.focus({ preventScroll: true }), 600);
  }
  async function submit() {
    if (submitting.current || !picked || locked) return;
    const url = normalizedLink(value);
    if (!url) { setError(value.trim() ? 'That doesn’t look like a link.' : 'Paste a link first.'); input.current?.focus({ preventScroll: true }); return; }
    const selected = picked;
    submitting.current = true; setPhase('saving'); setError('');
    try {
      await save(url);
      if (!mounted.current) return;
      setSavedUrl(url); setSavedCommunity(selected); setPhase('done');
      setAnnouncement(`${COMMUNITIES.find(community => community.id === selected)!.name} community link saved.`);
      timer.current = setTimeout(() => {
        submitting.current = false; setPicked(null); setPhase('cloud');
        timer.current = setTimeout(() => bubbles.current.get(selected)?.focus({ preventScroll: true }), 600);
      }, window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 1100);
    } catch {
      if (!mounted.current) return;
      submitting.current = false; setPhase('editing');
      setError('We couldn’t save your link. Please try again.'); input.current?.focus({ preventScroll: true });
    }
  }

  return <div className="community" data-page-stage aria-labelledby="community-heading">
    <div className="community__canvas">
      <FlowPageHeader as="header" className="community__header">
        <img src="/assets/proovd-logo.svg" alt="Proovd" />
        <HelpDrawer pageId="community" param={campaignId} trigger={<button type="button">HELP</button>} />
      </FlowPageHeader>
      <h1 id="community-heading">Backers need a community</h1>
      <div className="community__field" role="group" aria-label="Choose your community" data-phase={phase} onPointerMove={drift} onPointerLeave={clearDrift}>
        {COMMUNITIES.map(community => {
          const active = picked === community.id;
          const style = { '--community-color': community.color, '--bubble-x': community.x, '--bubble-y': community.y, '--bubble-size': community.size, '--narrow-x': `${community.nx}%`, '--narrow-y': `${community.ny}%` } as CSSProperties;
          return <div key={community.id} ref={element => { if (element) bubbles.current.set(community.id, element); else bubbles.current.delete(community.id); }}
            className="community__bubble" style={style} data-community={community.id} data-active={active} data-hidden={!!picked && !active} data-done={active && phase === 'done'}
            role={active ? undefined : 'button'} tabIndex={picked ? -1 : 0} aria-label={active ? undefined : `${community.name}${savedCommunity === community.id ? ', saved' : ''}`} aria-hidden={!!picked && !active || undefined}
            onClick={() => pick(community)} onKeyDown={event => {
              if (!picked && (event.key === 'Enter' || event.key === ' ')) { event.preventDefault(); pick(community); }
              if (active && event.key === 'Escape') { event.preventDefault(); close(); }
            }}>
            <Mark community={community} className="community__big" />
            {savedCommunity === community.id && <span className="community__saved"><Check className="community__saved-check" /></span>}
            {active && <>
              <form className="community__input-row" onSubmit={event => { event.preventDefault(); void submit(); }} noValidate>
                <Mark community={community} className="community__avatar" />
                <input ref={input} type="url" inputMode="url" autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false} enterKeyHint="done" placeholder="Paste link" aria-label={`Community link for ${community.name}`} value={value} readOnly={locked} disabled={phase !== 'editing'} aria-invalid={!!error} aria-describedby={error ? 'community-error' : undefined} onChange={event => { setValue(event.target.value); setError(''); }} />
                <button className="community__send" type="submit" aria-label="Save community link" disabled={locked || phase !== 'editing'}>
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 18.5V5.5M6.5 11 12 5.5l5.5 5.5" /></svg>
                </button>
                <button className="community__close" type="button" aria-label="Close community link" onClick={close} disabled={phase !== 'editing'}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M6.5 6.5l11 11M17.5 6.5l-11 11" /></svg></button>
              </form>
              <Check className="community__confirmation" />
            </>}
          </div>;
        })}
        {picked && phase !== 'done' && <div className="community__input-help">
          <button type="button" onClick={close} disabled={phase !== 'editing'}>Change community</button>
          <p id="community-error" role="alert">{error}</p>
          {phase === 'saving' && <p role="status">Saving…</p>}
          {locked && <p>This campaign’s community link is read-only.</p>}
        </div>}
      </div>
      {!picked && <button className="community__continue" aria-label={savedUrl ? "Continue to your campaign" : "Skip community setup"} type="button" onClick={onContinue}>{savedUrl ? 'Continue' : 'Skip'}</button>}
      <p className="community__sr" aria-live="polite">{announcement}</p>
    </div>
    <FlowBackButton type="button" className="community__back" aria-label={backLabel} disabled={phase === 'saving' || phase === 'done'} onClick={onBack}>
      <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M20 12H4m7-7-7 7 7 7" /></svg>
      Back
    </FlowBackButton>
  </div>;
}
