import { useEffect, useState } from 'react';
import { useParams } from 'react-router';
import { SurfaceLoading } from '../../features/public/states.js';
import { fetchMatches } from '../founder/api.js';
import { FlowPage, useFlowNav } from './FlowPage.js';
import { AffiliateReel } from './AffiliateReel.js';
import { PITCH_DEMO } from './referenceWalkthrough.js';
import { founderPracticePath } from '../tour/tours.js';

const PARADE = Array.from({ length: 6 }, (_, index) => ({
  src: `/assets/affiliates-parade/affiliate-${index + 1}.webp`,
  alt: '',
}));

/** The headline says how many affiliates Proovd set for this campaign, never a number it did not count. */
export function paradeLines(count: number): string[] {
  if (count <= 0) return ['Your affiliates are', 'on their way!'];
  if (count === 1) return ['You’re about to meet', 'your affiliate!'];
  return ['You’re about to choose from', `your ${count} affiliates!`];
}

/**
 * The screen before "Choose your affiliates": their pictures in a column, the
 * headline and its button beside it (`AffiliateReel`, 2026-11-19). It counts the matches Proovd set
 * for this campaign (2026-11-16); the pitch demo's `reference` campaign keeps
 * its sample six. With none set yet there is nobody to choose from, so the
 * button goes on past the matches: to the homepage's practice run in the
 * pitch build, and to the dashboard's own first run (the `password` address)
 * in production.
 */
export function AffiliatesParadeStep() {
  const { campaignId = '' } = useParams();
  const sample = PITCH_DEMO && campaignId === 'reference';
  const [count, setCount] = useState<number | null>(sample ? 6 : null);
  const [faces, setFaces] = useState<string[]>([]);

  useEffect(() => {
    if (sample) return;
    let cancelled = false;
    fetchMatches(campaignId)
      .then(({ matches }) => {
        if (cancelled) return;
        const current = matches.filter(match => match.state !== 'ended');
        setCount(current.length);
        setFaces(current.map(match => match.photo ?? ''));
      })
      // The parade still plays if the count cannot be read; it just promises no number.
      .catch(() => { if (!cancelled) setCount(0); });
    return () => { cancelled = true; };
  }, [campaignId, sample]);

  if (count === null) return <SurfaceLoading subject="your affiliates" reference="Your campaign" />;
  return <FlowPage pageId="live" param={campaignId}><ParadeScreen count={count} faces={faces} /></FlowPage>;
}

function ParadeScreen({ count, faces }: { count: number; faces: readonly string[] }) {
  const { leave, leaveToPage, param } = useFlowNav();
  return <AffiliateReel
    lines={paradeLines(count)}
    // One picture for each affiliate, up to the six the sample was drawn with: their own where Proovd has one.
    images={count > 0 ? PARADE.slice(0, Math.min(count, PARADE.length)).map((stock, index) => (faces[index] ? { src: faces[index]!, alt: '' } : stock)) : PARADE}
    ctaLabel={count > 0 ? 'Take me to matches' : 'Continue to my homepage'}
    onCtaClick={() => (count > 0 ? leaveToPage('creator-matches') : PITCH_DEMO ? leave(founderPracticePath(param), 1) : leaveToPage('password'))}
  />;
}
