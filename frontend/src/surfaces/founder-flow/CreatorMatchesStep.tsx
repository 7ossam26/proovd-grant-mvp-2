import { useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router';
import { Dialog } from 'radix-ui';
import { formatUsd } from '@proovd/shared';
import { fetchRoster, requestMeeting, respondToProposal, type RosterCreator } from '../founder/api.js';
import { FlowPage, useFlowNav } from './FlowPage.js';
import { PITCH_DEMO } from './referenceWalkthrough.js';
import { REFERENCE_CREATOR_MATCHES, readCreatorDecisions, writeCreatorDecisions, type CreatorDecision, type CreatorMatch } from './creator-matches-reference.js';
import './creator-matches.css';

export function rosterMatch(creator: RosterCreator, index: number, basePercent: number | undefined): CreatorMatch {
  const proposal = creator.openProposal;
  const fixed = proposal?.fixedPaymentRequestCents;
  // The roster's base excludes fixed-payment adjustments. A fixed-only offer
  // cannot be accepted here without showing its effective compensation rate.
  const percent = proposal?.bidTotalPercent ?? (fixed == null ? basePercent : undefined);
  return {
    id: creator.associationId, name: creator.handle || `Creator ${index + 1}`, handle: '',
    avatar: '', portrait: '',
    followers: creator.audienceMetric || '—', reach: '—', engagement: '—',
    bio: creator.bio || creator.niche || 'This creator’s profile details have not been added yet.', socials: [],
    ...(creator.statusLabel === 'Declined' ? { decision: 'passed' as const } : creator.lockedTerms ? { decision: 'accepted' as const } : {}),
    ...(proposal?.awaitingYou ? {
      proposalId: proposal.versionId,
      terms: [percent == null ? '' : `${percent}% creator compensation`, fixed == null ? '' : `${formatUsd(BigInt(fixed))} fixed payment`].filter(Boolean).join(' · '),
      reviewInDashboard: percent == null,
    } : {}),
  };
}

export function CreatorMatchesStep() {
  const { campaignId = '' } = useParams();
  return <FlowPage pageId="creator-matches" param={campaignId}><MatchesLoader key={campaignId} campaignId={campaignId} /></FlowPage>;
}

function MatchesLoader({ campaignId }: { campaignId: string }) {
  const { leaveToPage } = useFlowNav();
  const [creators, setCreators] = useState<CreatorMatch[] | null>(PITCH_DEMO ? REFERENCE_CREATOR_MATCHES : null);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (PITCH_DEMO) return;
    let active = true;
    setError('');
    fetchRoster(campaignId).then(({ roster }) => {
      if (active) setCreators(roster.creators.map((creator, index) => rosterMatch(creator, index, roster.terms?.basePercent)));
    }).catch(() => { if (active) setError('We couldn’t load your creator matches. Please try again.'); });
    return () => { active = false; };
  }, [campaignId, attempt]);

  if (!creators?.length) return <section className="creator-matches creator-matches--status" data-page-stage>
    <h1>{error ? 'Your matches couldn’t load' : creators ? 'Your creator matches are on their way.' : 'Loading your creator matches…'}</h1>
    {error && <p role="alert">{error}</p>}
    {error ? <button onClick={() => setAttempt(value => value + 1)}>Try again</button> : creators && <button onClick={() => leaveToPage('password')}>Continue to dashboard</button>}
    <button onClick={() => leaveToPage('live', -1)}>Back</button>
  </section>;

  return <CreatorMatchesScreen campaignId={campaignId} creators={creators} demo={PITCH_DEMO} onFinalize={() => leaveToPage('password')} onBack={() => leaveToPage('live', -1)} />;
}

function Arrow({ direction }: { direction: 'left' | 'right' }) {
  return <svg viewBox="0 0 28 28" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><path d={direction === 'left' ? 'M24 14H4m9-9-9 9 9 9' : 'M4 14h20m-9-9 9 9-9 9'} /></svg>;
}

export function CreatorMatchesScreen({ campaignId, creators, demo, onFinalize, onBack }: {
  campaignId: string; creators: CreatorMatch[]; demo: boolean; onFinalize: () => void; onBack?: () => void;
}) {
  const [index, setIndex] = useState(0);
  const [decisions, setDecisions] = useState<Record<string, CreatorDecision>>(() => ({
    ...Object.fromEntries(creators.filter(creator => creator.decision).map(creator => [creator.id, creator.decision!])),
    ...(demo ? readCreatorDecisions(campaignId) : {}),
  }));
  const [busy, setBusy] = useState(false);
  const saving = useRef(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [dialog, setDialog] = useState<'accept' | 'call' | null>(null);
  const [message, setMessage] = useState('');
  const creator = creators[index]!;
  const decision = decisions[creator.id];
  const accepted = creators.filter(item => decisions[item.id] === 'accepted').length;
  const canDecide = demo || !!creator.proposalId && !decision;

  function select(next: number) {
    if (saving.current) return;
    setIndex(Math.max(0, Math.min(creators.length - 1, next)));
    setError(''); setNotice('');
  }
  async function decide(next: CreatorDecision) {
    if (!canDecide || saving.current) return;
    if (!demo && next === 'accepted' && creator.reviewInDashboard) return;
    saving.current = true; setBusy(true); setError('');
    try {
      if (!demo) await respondToProposal(creator.proposalId!, { action: next === 'accepted' ? 'accept' : 'decline' });
      const updated = { ...decisions, [creator.id]: next };
      if (demo) writeCreatorDecisions(campaignId, updated);
      setDecisions(updated); setDialog(null);
      setNotice(`${creator.name} ${next === 'accepted' ? 'accepted' : 'passed'}.`);
      if (index < creators.length - 1) setIndex(index + 1);
    } catch { setError('We couldn’t save your choice. Please try again.'); }
    finally { saving.current = false; setBusy(false); }
  }
  async function sendMeeting() {
    if (demo || saving.current || !message.trim()) return;
    saving.current = true; setBusy(true); setError('');
    try {
      await requestMeeting(campaignId, creator.id, message.trim());
      setDialog(null); setMessage(''); setNotice('Your call request has been sent.');
    } catch { setError('We couldn’t send your request. Please try again.'); }
    finally { saving.current = false; setBusy(false); }
  }

  return <section className="creator-matches" data-page-stage aria-label="Choose your creators">
    <div className="creator-matches__canvas">
      <nav className="creator-matches__nav" aria-label="Creator profiles">
        <button className="creator-matches__previous" type="button" disabled={index === 0 || busy} onClick={() => select(index - 1)}><Arrow direction="left" />Previous</button>
        <div className="creator-matches__avatars">
          {creators.map((item, number) => <button type="button" key={item.id} className="creator-matches__avatar" aria-label={`View ${item.name}`} aria-current={number === index ? 'true' : undefined} disabled={busy} onClick={() => select(number)}>
            {item.avatar ? <img src={item.avatar} alt="" draggable="false" /> : <span className="creator-matches__initials" aria-hidden="true">{item.name.replace(/^@/, '').slice(0, 2).toUpperCase()}</span>}
          </button>)}
        </div>
        <button className="creator-matches__next" type="button" disabled={index === creators.length - 1 || busy} onClick={() => select(index + 1)}>Next<Arrow direction="right" /></button>
      </nav>

      <div className="creator-matches__profile">
      <dl className="creator-matches__metrics">
        <div><dt>Followers</dt><dd>{creator.followers}</dd></div>
        <div><dt>Reach</dt><dd>{creator.reach}</dd></div>
        <div><dt>Engagement</dt><dd>{creator.engagement}</dd></div>
      </dl>
      <div className="creator-matches__portrait" data-placeholder={!creator.portrait || undefined}>
        {creator.portrait || creator.avatar ? <img key={creator.id} src={creator.portrait || creator.avatar} alt={creator.name} draggable="false" /> : <span className="creator-matches__portrait-initials" aria-label={`No photo available for ${creator.name}`}>{creator.name.replace(/^@/, '').slice(0, 2).toUpperCase()}</span>}
      </div>
      <article className="creator-matches__details" aria-labelledby="creator-match-name">
        <h1 id="creator-match-name">{creator.name}</h1>
        <p className="creator-matches__handle">{creator.handle}</p>
        <div className="creator-matches__links">
          <div className="creator-matches__socials">
            {creator.socials.map(social => <a href={social.url} key={social.platform} target="_blank" rel="noreferrer" aria-label={`${creator.name} on ${social.platform === 'instagram' ? 'Instagram' : 'TikTok'}`}>
              <img src={social.platform === 'instagram' ? '/assets/social-instagram.svg' : '/assets/community/tiktok.svg'} className={social.platform === 'tiktok' ? 'creator-matches__tiktok' : undefined} alt="" />
            </a>)}
          </div>
          <button type="button" className="creator-matches__call" onClick={() => { setDialog('call'); setError(''); }} disabled={busy}>Schedule a call</button>
        </div>
        <p className="creator-matches__bio">{creator.bio}</p>
        <div className="creator-matches__actions">
          <button type="button" className="creator-matches__pass" disabled={busy || !canDecide} aria-pressed={decision === 'passed'} onClick={() => void decide('passed')}>{decision === 'passed' ? 'Passed' : 'Pass'}</button>
          <button type="button" className="creator-matches__accept" disabled={busy || !canDecide} aria-pressed={decision === 'accepted'} onClick={() => demo ? void decide('accepted') : setDialog('accept')}>{decision === 'accepted' ? 'Accepted' : 'Accept'}</button>
        </div>
        {error && !dialog && <p className="creator-matches__notice" role="alert">{error}</p>}
        {notice && <p className="creator-matches__notice" role="status">{notice}</p>}
        {!demo && !canDecide && !decision && <p className="creator-matches__notice">Waiting for this creator’s proposal.</p>}
      </article>
      </div>
      <footer className="creator-matches__footer">
        <p aria-live="polite">{accepted} / {creators.length} Creators Accepted</p>
        <button type="button" disabled={busy} onClick={onFinalize}>Finalize</button>
      </footer>
    </div>
    {onBack && <button type="button" className="creator-matches__back" aria-label="Back to affiliate parade" disabled={busy} onClick={onBack}><Arrow direction="left" />Back</button>}
    <Dialog.Root open={dialog !== null} onOpenChange={open => { if (!open && !busy) { setDialog(null); setError(''); } }}>
      <Dialog.Portal><Dialog.Overlay className="creator-matches-dialog__overlay" /><Dialog.Content className="creator-matches-dialog">
        <Dialog.Title>{dialog === 'accept' ? `Accept ${creator.name}` : 'Schedule a call'}</Dialog.Title>
        <Dialog.Description>{dialog === 'accept' ? creator.reviewInDashboard ? 'The full compensation details for this offer are unavailable here. Contact Proovd before accepting. You can continue to your dashboard.' : `Review this creator’s proposed terms before accepting: ${creator.terms || 'Standard campaign compensation terms.'}` : demo ? 'This reference profile has no booking link. Call requests become available when a creator is connected to your campaign.' : `Send a call request for ${creator.name}. Proovd will follow up to arrange a time.`}</Dialog.Description>
        {dialog === 'call' && !demo && <label>Message<textarea value={message} onChange={event => setMessage(event.target.value)} disabled={busy} maxLength={2000} placeholder="What would you like to discuss?" /></label>}
        {error && <p role="alert">{error}</p>}
        <div className="creator-matches-dialog__actions">
          <Dialog.Close disabled={busy}>Close</Dialog.Close>
          {dialog === 'accept' && (creator.reviewInDashboard ? <button onClick={onFinalize}>Continue to dashboard</button> : <button disabled={busy} onClick={() => void decide('accepted')}>{busy ? 'Saving…' : 'Accept these terms'}</button>)}
          {dialog === 'call' && !demo && <button disabled={busy || !message.trim()} onClick={() => void sendMeeting()}>{busy ? 'Sending…' : 'Request a call'}</button>}
        </div>
      </Dialog.Content></Dialog.Portal>
    </Dialog.Root>
  </section>;
}
