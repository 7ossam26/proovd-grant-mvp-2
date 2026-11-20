/**
 * What a Founder sees of one affiliate, for Admin to look at while setting it
 * (2026-11-20).
 *
 * Admin typed an affiliate's audience into one field and their numbers into
 * another, and could not see that a Founder was then shown the same figure
 * twice. So Admin is shown the Founder's own screen of them, as it is being
 * made.
 *
 * It is that screen's profile and nothing else (`MatchProfile`, in
 * CreatorMatchesStep): the same numbers, the same card going through their
 * work, their name, where they are found and their words, drawn by the same
 * parts under the same rules. A change to how the screen draws a profile is a
 * change here, with nothing to keep in step by hand.
 *
 * What is left out is everything that answers, calls or leaves: Accept and
 * Pass, "Schedule a call", Back, Finalize, the row of the other affiliates'
 * faces, and what is said under the buttons. The card still goes through
 * their work by its dots and arrows, plays a video and opens a post to read,
 * and their marks still open where they lead, in a new tab.
 *
 * It stands in a page rather than over a window: see affiliate-preview.css for
 * how it takes the width it is given.
 */

import { useMemo, type JSX } from 'react';
import type { FounderMatch } from '../founder/api.js';
import { MatchProfile, matchCreator } from './CreatorMatchesStep.js';
import './affiliate-preview.css';

/** What a Founder sees of one affiliate, drawn by the Founder screen's own parts, to fit the width it is given. Nothing in it can be pressed to answer, call or leave. */
export function AffiliatePreview({ match }: { match: FounderMatch }): JSX.Element {
  // As the screen reads a match. One with no handle yet is named as the first of a campaign's affiliates would be.
  const creator = useMemo(() => matchCreator(match, 0), [match]);
  return (
    <div className="affiliate-preview">
      {/* The Founder's window, and the canvas its profile is set on: the screen's own two, stood in this box. */}
      <div className="creator-matches">
        <div className="creator-matches__canvas">
          <MatchProfile creator={creator} nameAs="p" />
        </div>
      </div>
    </div>
  );
}

export { metricRows, repeatsAudience } from './CreatorMatchesStep.js';
