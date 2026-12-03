import type { AffiliateShowcase } from '@proovd/shared';

export type CreatorDecision = 'accepted' | 'passed';

export interface CreatorMatch {
  id: string;
  name: string;
  handle: string;
  avatar: string;
  portrait: string;
  followers: string;
  reach: string;
  engagement: string;
  bio: string;
  /** A real match: what they make, in a few words (`Teaching AI`), where Proovd has it. Shown under their name on a phone. */
  niche?: string;
  socials: { platform: 'instagram' | 'tiktok'; url: string }[];
  decision?: CreatorDecision;
  /** A real match: the share of each sale Proovd set for this affiliate, in percent. */
  share?: number;
  /** A real match: what the affiliate has said about this campaign so far. */
  theirAnswer?: 'accept' | 'pass' | null;
  /** A real match: what their audience is called on their channel — Subscribers, Listeners… */
  audienceWord?: string;
  rawAudience?: string | null;
  /**
   * A real match (2026-11-17): their channel's logo and their username, opening
   * their public profile where Proovd has its address.
   */
  profile?: { platform: string | null; handle: string; url: string | null };
  /**
   * A real match (2026-11-19): what Admin chose for them to show. Up to three videos and pictures, which the
   * portrait flips to, and the numbers a Founder weighs them by.
   */
  showcase?: AffiliateShowcase;
  /**
   * The icons of their links, kept on their record when Admin added them (2026-12-03): each link's address to its icon.
   * A link not in it shows its platform's own mark; nothing is fetched from their sites. Absent: Admin's own view, which reads them live.
   */
  siteIcons?: Record<string, string>;
}

const asset = (name: string) => `/assets/creator-matches/${name}.png`;

/** Supplied Screen 3 reference, used only by the explicitly enabled pitch demo.
 * The other exports contain avatars, not names, metrics, biographies, or portraits.
 * Keep those missing facts empty rather than attributing invented claims to people.
 */
export const REFERENCE_CREATOR_MATCHES: CreatorMatch[] = [
  {
    id: 'reference-david', name: 'David warhul', handle: '@davewarhul',
    avatar: asset('avatar-1'), portrait: '/assets/creator-matches/david-portrait.webp',
    followers: '96K', reach: '410K', engagement: '9.2%',
    bio: 'Fast product discovery videos for Cairo and Alexandria. Good at turning comments into follow-up videos.',
    socials: [
      { platform: 'instagram', url: 'https://www.instagram.com/davewarhul/' },
      { platform: 'tiktok', url: 'https://www.tiktok.com/@davewarhul' },
    ],
  },
  ...[2, 3, 4, 5, 6].map((number): CreatorMatch => ({
    id: `reference-creator-${number}`, name: `Creator ${number}`, handle: '',
    avatar: asset(`avatar-${number}`), portrait: '',
    followers: '—', reach: '—', engagement: '—',
    bio: 'This creator’s profile details have not been added yet.', socials: [],
    ...(number === 2 || number === 4 ? { decision: 'accepted' as const } : {}),
  })),
];

export function readCreatorDecisions(campaignId: string): Record<string, CreatorDecision> {
  try {
    const value: unknown = JSON.parse(sessionStorage.getItem(`proovd:creator-matches:${campaignId}`) ?? '{}');
    if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
    return Object.fromEntries(Object.entries(value).filter(([, decision]) => decision === 'accepted' || decision === 'passed'));
  } catch { return {}; }
}

export function writeCreatorDecisions(campaignId: string, decisions: Record<string, CreatorDecision>) {
  sessionStorage.setItem(`proovd:creator-matches:${campaignId}`, JSON.stringify(decisions));
}
