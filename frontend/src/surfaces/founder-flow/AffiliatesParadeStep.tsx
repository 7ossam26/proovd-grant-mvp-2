import { useParams } from 'react-router';
import { FlowPage, useFlowNav } from './FlowPage.js';
import PartingLettersParade from './PartingLettersParade.js';

const IMAGES = Array.from({ length: 6 }, (_, index) => ({
  src: `/assets/affiliates-parade/affiliate-${index + 1}.webp`,
  alt: '',
}));
const LINES = ['You’re about to choose from', 'your 6 affiliates!'];

/** The supplied parade replaces the old celebration at the existing handoff URL. */
export function AffiliatesParadeStep() {
  const { campaignId = '' } = useParams();
  return <FlowPage pageId="live" param={campaignId}><ParadeScreen /></FlowPage>;
}

function ParadeScreen() {
  const { leaveToPage } = useFlowNav();
  return <PartingLettersParade
    lines={LINES}
    images={IMAGES}
    ctaLabel="Take me to matches"
    onCtaClick={() => leaveToPage('creator-matches')}
    mode="autoplay"
  />;
}
