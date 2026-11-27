import { AFFILIATE_SUBTYPE_DEFINITIONS, CREATOR_CHANNEL_TILES } from '@proovd/shared';

/*
 * How a match's channel and audience are named, shared by the matches screen and the affiliates reveal before it
 * (2026-11-26). No stylesheets here, so the reveal does not pull in the matches screen's.
 */

/** What an audience is called on each channel; everything else has followers. */
export const AUDIENCE_WORDS: Record<string, string> = {
  youtube: 'YouTube subscribers',
  podcast: 'Listeners', podcast_host: 'Listeners',
  newsletter: 'Readers', newsletter_blog_operator: 'Readers',
  community: 'Members', community_owner: 'Members',
  course: 'Students', course_instructor: 'Students',
};

/** The stored value is the tile the affiliate confirmed, or the type Proovd recorded for them. */
export const channelOf = (platform: string | null): string =>
  CREATOR_CHANNEL_TILES.find(tile => tile.id === platform)?.label
  ?? AFFILIATE_SUBTYPE_DEFINITIONS.find(subtype => subtype.id === platform)?.label
  ?? '';
