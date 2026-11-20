/**
 * What the Founder sees of an affiliate, drawn for Admin while it is being set
 * (2026-11-20).
 *
 * Admin typed an affiliate's numbers into one place and their audience into
 * another, and could not tell that a Founder was then shown the same figure
 * twice. So the Founder's own view (`AffiliatePreview`, the same component the
 * Founder's screen draws) stands beside the form in "Add affiliate" and on an
 * affiliate's record, and changes as things are typed and picked: what would
 * show twice shows twice here first.
 *
 * `founderMatch` puts what Admin holds into the shape that view reads: what a
 * Founder may see of an affiliate, with no answer given by either side and the
 * fixed share of each sale.
 */

import type { AffiliateShowcase } from '@proovd/shared';
import { AffiliatePreview } from '../../../surfaces/founder-flow/AffiliatePreview.js';
import type { FounderMatch } from '../../../surfaces/founder/api.js';
import { AFFILIATE_SHARE_PERCENT } from './api.js';

/** What Admin holds of an affiliate that a Founder is shown. */
export interface FounderViewOf {
  handle: string | null;
  /** Their profile picture, a small data URL. */
  photo: string | null;
  /** Their main platform: a channel tile's id, or the type Proovd recorded. */
  platform: string | null;
  /** Their main link. */
  link: string | null;
  /** Their audience on their main platform, as it is written: `250K subscribers`. */
  audience: string | null;
  niche: string | null;
  bio: string | null;
  /** What they have to show, as it would be saved: their other platforms are rows of it. */
  showcase: AffiliateShowcase;
}

const said = (value: string | null): string | null => value?.trim() || null;

/** An affiliate as a Founder is shown them before either side has answered. */
export function founderMatch(of: FounderViewOf): FounderMatch {
  return {
    associationId: 'preview',
    handle: said(of.handle),
    photo: of.photo,
    platform: of.platform,
    profileUrl: said(of.link),
    audience: said(of.audience),
    niche: said(of.niche),
    bio: said(of.bio),
    percent: AFFILIATE_SHARE_PERCENT,
    decision: null,
    affiliateDecision: null,
    state: 'waiting',
    showcase: of.showcase,
  };
}

export function FounderView({ of, title = 'What the Founder sees', lead }: { of: FounderViewOf; title?: string; lead: string }) {
  return (
    <aside className="founder-view" aria-label={title}>
      <div className="founder-view__head">
        <h3>{title}</h3>
        <p>{lead}</p>
      </div>
      <div className="founder-view__frame">
        <AffiliatePreview match={founderMatch(of)} />
      </div>
    </aside>
  );
}
