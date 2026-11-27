import { useEffect, useMemo, useRef, useState } from 'react';
import { useParams } from 'react-router';
import { compactAudience } from '@proovd/shared';
import { SurfaceLoading } from '../../features/public/states.js';
import { fetchMatches, type FounderMatch } from '../founder/api.js';
import { FlowPage, useFlowNav } from './FlowPage.js';
import { AffiliateReveal, type RevealLead, type RevealPerson } from './AffiliateReveal.js';
import { AffiliateSentence } from './AffiliateSentence.js';
import { AUDIENCE_WORDS, channelOf } from './matchWords.js';
import { usePhoneLayout } from './usePhoneLayout.js';
import { PITCH_DEMO } from './referenceWalkthrough.js';
import { founderPracticePath } from '../tour/tours.js';

/** The pitch demo's six, a person first: the phone's camera opens on the top match's face, and the first is a cartoon. */
const SAMPLE_PEOPLE: readonly RevealPerson[] = [2, 4, 6, 1, 3, 5].map(n => ({ src: `/assets/affiliates-parade/affiliate-${n}.webp`, initial: '' }));

/** The headline says how many affiliates Proovd set for this campaign, never a number it did not count. */
export function paradeLines(count: number): string[] {
  if (count <= 0) return ['Your affiliates are', 'on their way!'];
  if (count === 1) return ['You’re about to meet', 'your affiliate!'];
  return ['You’re about to choose from', `your ${count} affiliates!`];
}

/** The most pictures decoded ahead, as many as the reveal draws. */
const WARM = 30;

/** A match's handle as the caption says it: `@maya`. */
const handleOf = (match: FounderMatch) => (match.handle ? (match.handle.startsWith('@') ? match.handle : `@${match.handle}`) : '');

/** The one affiliate's caption: `@maya`, then `YouTube · 48K subscribers`, each part only where Proovd has it. */
function leadOf(match: FounderMatch): RevealLead | null {
  const name = handleOf(match);
  if (!name) return null;
  const number = compactAudience(match.showcase?.reach?.audience ?? match.audience);
  const word = (AUDIENCE_WORDS[match.platform ?? ''] ?? 'Followers').replace(/^YouTube /, '').toLowerCase();
  return { name, detail: [channelOf(match.platform), number ? `${number} ${word}` : ''].filter(Boolean).join(' · ') };
}

/**
 * The screen before "Choose your affiliates": on computers, the headline with
 * their faces showing in the spaces between its words (`AffiliateSentence`,
 * 2026-11-27); on phones, the camera pulling back to all of them, orbiting the
 * headline (`AffiliateReveal`, 2026-11-26). It counts
 * the matches Proovd set for this campaign (2026-11-16); the pitch demo's `reference`
 * campaign keeps its sample six. With none set yet there is nobody to choose from,
 * so the button goes on past the matches: to the homepage's practice run in the
 * pitch build, and to the dashboard's own first run (the `password` address)
 * in production.
 */
export function AffiliatesParadeStep() {
  const { campaignId = '' } = useParams();
  const sample = PITCH_DEMO && campaignId === 'reference';
  const [count, setCount] = useState<number | null>(sample ? 6 : null);
  const [matches, setMatches] = useState<readonly FounderMatch[]>([]);

  useEffect(() => {
    if (sample) return;
    let cancelled = false;
    fetchMatches(campaignId)
      .then(({ matches }) => {
        if (cancelled) return;
        let current = matches.filter(match => match.state !== 'ended');
        // Development builds only: `?affiliates=1` shows the screen with just the first one (or 0, 2, 3 ...), to
        // see how it looks with fewer than a campaign has. Production builds drop this.
        if (import.meta.env.DEV) {
          const only = Number(new URLSearchParams(window.location.search).get('affiliates') ?? NaN);
          if (Number.isInteger(only) && only >= 0) current = current.slice(0, only);
        }
        // Their pictures decoded now, so the phone's reveal opens on them without waiting.
        current.slice(0, WARM).forEach(match => {
          if (!match.photo) return;
          const picture = new Image();
          picture.src = match.photo;
          void picture.decode?.().catch(() => undefined);
        });
        setCount(current.length);
        setMatches(current);
      })
      // The parade still plays if the count cannot be read; it just promises no number.
      .catch(() => { if (!cancelled) setCount(0); });
    return () => { cancelled = true; };
  }, [campaignId, sample]);

  if (count === null) return <SurfaceLoading subject="your affiliates" reference="Your campaign" />;
  return <FlowPage pageId="live" param={campaignId}><ParadeScreen count={count} matches={matches} sample={sample} /></FlowPage>;
}

function ParadeScreen({ count, matches, sample }: { count: number; matches: readonly FounderMatch[]; sample: boolean }) {
  const { leave, leaveToPage, param } = useFlowNav();
  const phone = usePhoneLayout();
  const ctaLabel = count > 0 ? 'Take me to matches' : 'Continue to my homepage';
  const onCtaClick = () => (count > 0 ? leaveToPage('creator-matches') : PITCH_DEMO ? leave(founderPracticePath(param), 1) : leaveToPage('password'));
  // Every affiliate, best match first, each with their own picture or their monogram.
  const people = useMemo<readonly RevealPerson[]>(() => (sample ? SAMPLE_PEOPLE : matches.map(match => ({
    src: match.photo || null,
    initial: (match.handle ?? '').replace(/^@/, '').slice(0, 1),
  }))), [matches, sample]);
  const lead = useMemo(() => (count === 1 && matches[0] ? leadOf(matches[0]) : null), [count, matches]);
  // Turned sideways, a phone is past the phone width and gets the reel; turned back, the reveal comes back as its
  // still frame rather than playing again. Set after the commit, so StrictMode's second render cannot see it.
  const shown = useRef(false);
  useEffect(() => { if (phone) shown.current = true; }, [phone]);
  if (phone) {
    return <AffiliateReveal count={count} people={people} lead={lead} title={paradeLines(count).join(' ')} ctaLabel={ctaLabel} onCtaClick={onCtaClick} replayKey={param} startStill={shown.current} />;
  }
  return <AffiliateSentence count={count} people={people} lines={paradeLines(count)} ctaLabel={ctaLabel} onCtaClick={onCtaClick} />;
}
