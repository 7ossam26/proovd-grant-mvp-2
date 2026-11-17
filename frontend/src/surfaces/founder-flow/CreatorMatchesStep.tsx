/**
 * Choose your affiliates — the Founder's matches, one profile at a time.
 *
 * ── Where the profiles come from (2026-11-16) ──────────────────────────────
 * Proovd sets a Founder's affiliates while approving them for payment, each
 * with the share of every sale they would earn. This screen shows those
 * matches (`GET /api/founder/campaigns/:id/matches`) and saves the Founder's
 * Accept or Pass on each (`…/matches/:id/decision`). The affiliate answers the
 * same match from their side, and the partnership is on when both accepted.
 * An answer can be changed here until the affiliate ends the partnership.
 *
 * A Founder sees what the affiliate shows publicly — handle, channel, audience
 * and bio — and never a legal name or contact detail (§11).
 *
 * The sample six are the pitch demo's, at the `reference` campaign only. A real
 * campaign never shows them, and nothing chosen on the sample is sent anywhere.
 */

import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react';
import { useParams } from 'react-router';
import { Dialog } from 'radix-ui';
import { AFFILIATE_SUBTYPE_DEFINITIONS, CREATOR_CHANNEL_TILES, compactAudience } from '@proovd/shared';
import { decideMatch, fetchMatches, requestMeeting, type FounderMatch } from '../founder/api.js';
import { OpenIcon } from '../founder/FounderHomeHead.js';
import { FlowPage, useFlowNav } from './FlowPage.js';
import { PITCH_DEMO } from './referenceWalkthrough.js';
import { founderPracticePath } from '../tour/tours.js';
import { REFERENCE_CREATOR_MATCHES, readCreatorDecisions, writeCreatorDecisions, type CreatorDecision, type CreatorMatch } from './creator-matches-reference.js';
import './creator-matches.css';

/** What an audience is called on each channel; everything else has followers. */
const AUDIENCE_WORDS: Record<string, string> = {
  youtube: 'Subscribers',
  podcast: 'Listeners', podcast_host: 'Listeners',
  newsletter: 'Readers', newsletter_blog_operator: 'Readers',
  community: 'Members', community_owner: 'Members',
  course: 'Students', course_instructor: 'Students',
};

/** The stored value is the tile the affiliate confirmed, or the type Proovd recorded for them. */
const channelOf = (platform: string | null): string =>
  CREATOR_CHANNEL_TILES.find(tile => tile.id === platform)?.label
  ?? AFFILIATE_SUBTYPE_DEFINITIONS.find(subtype => subtype.id === platform)?.label
  ?? '';

/** One of this campaign's matches, as the profile screen draws it. */
export function matchCreator(match: FounderMatch, index: number): CreatorMatch {
  return {
    id: match.associationId,
    name: match.handle || `Affiliate ${index + 1}`,
    handle: channelOf(match.platform),
    // Their profile picture, when Proovd has one; the screen draws their initial otherwise.
    avatar: match.photo ?? '', portrait: match.photo ?? '',
    // `250000` → `250K`, `184K followers` → `184K`: the channel supplies the word.
    followers: compactAudience(match.audience) || '—', reach: '—', engagement: '—',
    bio: match.bio || match.niche || 'This affiliate has not added a bio yet.',
    socials: [],
    ...(match.decision ? { decision: match.decision === 'accept' ? 'accepted' as const : 'passed' as const } : {}),
    share: match.percent,
    theirAnswer: match.affiliateDecision,
    audienceWord: AUDIENCE_WORDS[match.platform ?? ''] ?? 'Followers',
    ...(match.handle ? { profile: { platform: match.platform, handle: match.handle.startsWith('@') ? match.handle : `@${match.handle}`, url: match.profileUrl ?? null } } : {}),
  };
}

/** Each channel's own mark, where it has one; a web link's globe for the rest (2026-11-17). */
function ChannelLogo({ platform }: { platform: string | null }) {
  if (platform === 'instagram') return <img src="/assets/social-instagram.svg" alt="" />;
  if (platform === 'tiktok') return <img src="/assets/community/tiktok.svg" className="creator-matches__tiktok" alt="" />;
  if (platform === 'youtube') return <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="1.5" y="5" width="21" height="14" rx="4" fill="#ff0000" /><path d="m10 9 5.5 3-5.5 3z" fill="#fff" /></svg>;
  if (platform === 'podcast' || platform === 'podcast_host') return <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="#8a4dff" strokeWidth="2" strokeLinecap="round"><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21" /></svg>;
  return <img src="/assets/social-website.svg" alt="" />;
}

export function CreatorMatchesStep() {
  const { campaignId = '' } = useParams();
  return <FlowPage pageId="creator-matches" param={campaignId}><MatchesLoader key={campaignId} campaignId={campaignId} /></FlowPage>;
}

function MatchesLoader({ campaignId }: { campaignId: string }) {
  const { leave, leaveToPage } = useFlowNav();
  const sample = PITCH_DEMO && campaignId === 'reference';
  const [creators, setCreators] = useState<CreatorMatch[] | null>(sample ? REFERENCE_CREATOR_MATCHES : null);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (sample) return;
    let active = true;
    setError('');
    // A partnership the affiliate ended is over, so it is not offered again here.
    fetchMatches(campaignId).then(({ matches }) => {
      if (active) setCreators(matches.filter(match => match.state !== 'ended').map(matchCreator));
    }).catch(() => { if (active) setError('We couldn’t load your matches. Please try again.'); });
    return () => { active = false; };
  }, [campaignId, attempt, sample]);

  const save = useCallback(async (creator: CreatorMatch, next: CreatorDecision) => {
    const { match } = await decideMatch(campaignId, creator.id, next === 'accepted' ? 'accept' : 'pass');
    // The answer comes back with the affiliate's own, in case they answered meanwhile.
    setCreators(list => list?.map((item, index) => (item.id === creator.id ? matchCreator(match, index) : item)) ?? list);
  }, [campaignId]);

  // The matches close the setup flow. The pitch build goes on to the homepage's practice run, where the
  // letter's "Begin Tour" was heading; a production build to the dashboard's own first run, which the
  // `password` address hands over to.
  const finish = () => (PITCH_DEMO ? leave(founderPracticePath(campaignId), 1) : leaveToPage('password'));

  if (!creators?.length) return <section className="creator-matches creator-matches--status" data-page-stage>
    <h1>{error ? 'Your matches couldn’t load' : creators ? 'Your creator matches are on their way.' : 'Loading your creator matches…'}</h1>
    {error && <p role="alert">{error}</p>}
    {error ? <button onClick={() => setAttempt(value => value + 1)}>Try again</button> : creators && <button onClick={finish}>Continue to dashboard</button>}
    <button onClick={() => leaveToPage('live', -1)}>Back</button>
  </section>;

  return <CreatorMatchesScreen campaignId={campaignId} creators={creators} demo={sample} {...(sample ? {} : { onDecide: save })} onFinalize={finish} onBack={() => leaveToPage('live', -1)} />;
}

function Arrow({ direction }: { direction: 'left' | 'right' }) {
  return <svg viewBox="0 0 28 28" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><path d={direction === 'left' ? 'M24 14H4m9-9-9 9 9 9' : 'M4 14h20m-9-9 9 9-9 9'} /></svg>;
}

/** What the affiliate has said so far, in a line under the Founder's own buttons. */
function theirAnswerLine(creator: CreatorMatch): string {
  if (creator.theirAnswer === 'accept') return `${creator.name} has accepted your pitch.`;
  if (creator.theirAnswer === 'pass') return `${creator.name} passed on this campaign.`;
  return `${creator.name} has not answered your pitch yet.`;
}

export function CreatorMatchesScreen({ campaignId, creators, demo, onDecide, onFinalize, onBack }: {
  campaignId: string; creators: CreatorMatch[]; demo: boolean;
  /** Saves a real answer. Without it — and outside the demo — the profiles are read-only. */
  onDecide?: (creator: CreatorMatch, next: CreatorDecision) => Promise<void>;
  onFinalize: () => void; onBack?: () => void;
}) {
  const [index, setIndex] = useState(0);
  const [decisions, setDecisions] = useState<Record<string, CreatorDecision>>(() => ({
    ...Object.fromEntries(creators.filter(creator => creator.decision).map(creator => [creator.id, creator.decision!])),
    ...(demo ? readCreatorDecisions(campaignId) : {}),
  }));
  const [busy, setBusy] = useState(false);
  const saving = useRef(false);
  const finishSoon = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(finishSoon.current), []);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [dialog, setDialog] = useState<'accept' | 'call' | null>(null);
  const [message, setMessage] = useState('');
  const creator = creators[index]!;
  const decision = decisions[creator.id];
  const accepted = creators.filter(item => decisions[item.id] === 'accepted').length;
  const canDecide = demo || !!onDecide;
  const metrics: [string, string][] = creator.share == null
    ? [['Followers', compactAudience(creator.followers) || creator.followers], ['Reach', creator.reach], ['Engagement', creator.engagement]]
    : [[creator.audienceWord ?? 'Followers', compactAudience(creator.followers) || creator.followers], ['Their share', `${creator.share}%`]];

  function select(next: number) {
    if (saving.current) return;
    setIndex(Math.max(0, Math.min(creators.length - 1, next)));
    setError(''); setNotice('');
  }
  async function decide(next: CreatorDecision) {
    if (!canDecide || saving.current) return;
    if (decisions[creator.id] === next) { setDialog(null); return; }
    saving.current = true; setBusy(true); setError('');
    try {
      if (!demo) await onDecide!(creator, next);
      const updated = { ...decisions, [creator.id]: next };
      if (demo) writeCreatorDecisions(campaignId, updated);
      setDecisions(updated); setDialog(null);
      setNotice(next === 'accepted' ? `You accepted ${creator.name}.` : `You passed on ${creator.name}.`);
      // Accepting the last one still waiting goes on by itself (owner, 2026-11-17), a beat after the
      // confirmation shows, rather than leaving the Founder to find Finalize.
      if (next === 'accepted' && creators.every(item => updated[item.id])) finishSoon.current = setTimeout(onFinalize, 900);
      else if (index < creators.length - 1) setIndex(index + 1);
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
        {metrics.map(([label, value]) => <div key={label}><dt>{label}</dt><dd style={{ '--chars': Math.max(value.length, 4) } as CSSProperties}>{value}</dd></div>)}
      </dl>
      <div className="creator-matches__portrait" data-placeholder={!creator.portrait || undefined}>
        {creator.portrait || creator.avatar ? <img key={creator.id} src={creator.portrait || creator.avatar} alt={creator.name} draggable="false" /> : <span className="creator-matches__portrait-initials" aria-label={`No photo available for ${creator.name}`}>{creator.name.replace(/^@/, '').slice(0, 2).toUpperCase()}</span>}
      </div>
      <article className="creator-matches__details" aria-labelledby="creator-match-name">
        <h1 id="creator-match-name">{creator.name}</h1>
        {creator.profile ? <p className="creator-matches__handle creator-matches__handle--profile">
          {creator.profile.url
            ? <a className="creator-matches__profile-link" href={creator.profile.url} target="_blank" rel="noopener noreferrer" aria-label={`${creator.profile.handle} on ${creator.handle || 'their channel'}, opens in a new tab`}>
                <span className="creator-matches__logo"><ChannelLogo platform={creator.profile.platform} /></span>
                <span>{creator.profile.handle}</span>
                <span className="creator-matches__open"><OpenIcon /></span>
              </a>
            : <span className="creator-matches__profile-link" aria-label={`${creator.profile.handle} on ${creator.handle || 'their channel'}`}>
                <span className="creator-matches__logo"><ChannelLogo platform={creator.profile.platform} /></span>
                <span>{creator.profile.handle}</span>
              </span>}
        </p> : <p className="creator-matches__handle">{creator.handle}</p>}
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
          <button type="button" className="creator-matches__accept" disabled={busy || !canDecide} aria-pressed={decision === 'accepted'} onClick={() => demo ? void decide('accepted') : decision === 'accepted' ? undefined : setDialog('accept')}>{decision === 'accepted' ? 'Accepted' : 'Accept'}</button>
        </div>
        {creator.share != null && <p className="creator-matches__notice">{theirAnswerLine(creator)}</p>}
        {error && !dialog && <p className="creator-matches__notice" role="alert">{error}</p>}
        {notice && <p className="creator-matches__notice" role="status">{notice}</p>}
      </article>
      </div>
      <footer className="creator-matches__footer">
        <p aria-live="polite">{accepted} / {creators.length} Creators Accepted</p>
        <button type="button" disabled={busy} onClick={onFinalize}>Finalize</button>
      </footer>
    </div>
    {onBack && <button type="button" className="creator-matches__back" aria-label="Back to affiliate parade" disabled={busy} onClick={onBack}><Arrow direction="left" />Back</button>}
    <Dialog.Root open={dialog !== null} onOpenChange={open => { if (!open && !busy) { setDialog(null); setError(''); } }}>
      {/* Accepting asks with the title and its buttons alone: no terms line under it (owner, 2026-11-17). */}
      <Dialog.Portal><Dialog.Overlay className="creator-matches-dialog__overlay" /><Dialog.Content className="creator-matches-dialog" {...(dialog === 'accept' ? { 'aria-describedby': undefined } : {})}>
        <Dialog.Title>{dialog === 'accept' ? `Accept ${creator.name}` : 'Schedule a call'}</Dialog.Title>
        {dialog === 'call' && <Dialog.Description>{demo ? 'This reference profile has no booking link. Call requests become available when a creator is connected to your campaign.' : `Send a call request for ${creator.name}. Proovd will follow up to arrange a time.`}</Dialog.Description>}
        {dialog === 'call' && !demo && <label>Message<textarea value={message} onChange={event => setMessage(event.target.value)} disabled={busy} maxLength={1000} placeholder="What would you like to discuss?" /></label>}
        {error && <p role="alert">{error}</p>}
        <div className="creator-matches-dialog__actions">
          <Dialog.Close disabled={busy}>Close</Dialog.Close>
          {dialog === 'accept' && <button disabled={busy} onClick={() => void decide('accepted')}>{busy ? 'Saving…' : 'Accept these terms'}</button>}
          {dialog === 'call' && !demo && <button disabled={busy || !message.trim()} onClick={() => void sendMeeting()}>{busy ? 'Sending…' : 'Request a call'}</button>}
        </div>
      </Dialog.Content></Dialog.Portal>
    </Dialog.Root>
  </section>;
}
