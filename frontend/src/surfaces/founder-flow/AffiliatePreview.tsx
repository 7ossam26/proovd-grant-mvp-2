/** Admin's interactive preview of the founder's affiliate card. Preview choices stay local to this card. */
import { useMemo, useState, type JSX } from 'react';
import type { FounderMatch } from '../founder/api.js';
import type { CreatorDecision } from './creator-matches-reference.js';
import { MatchDecisionButtons, MatchProfile, matchCreator } from './CreatorMatchesStep.js';
import './affiliate-preview.css';

function PreviewDecisions({ initial }: { initial?: CreatorDecision }) {
  const [decision, setDecision] = useState(initial);
  return <MatchDecisionButtons preview decision={decision} onDecide={setDecision} />;
}
export function AffiliatePreview({ match }: { match: FounderMatch }): JSX.Element {
  // As the screen reads a match. One with no handle yet is named as the first of a campaign's affiliates would be.
  const creator = useMemo(() => matchCreator(match, 0), [match]);
  return (
    <div className="affiliate-preview">
      {/* The Founder's window, and the canvas its profile is set on: the screen's own two, stood in this box. */}
      <div className="creator-matches">
        <div className="creator-matches__canvas">
          <MatchProfile creator={creator} nameAs="p" startPaused>
            <PreviewDecisions key={creator.id} initial={creator.decision} />
          </MatchProfile>
        </div>
      </div>
    </div>
  );
}

export { metricRows } from './CreatorMatchesStep.js';
