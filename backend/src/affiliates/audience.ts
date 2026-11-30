/**
 * An affiliate's audience as Proovd shows it: Admin's list and the Creator's
 * own "how we have you on file" read it the same way (2026-11-29), so a figure
 * Admin entered (a showcase stat such as "Members 150", the channel reading's
 * audience, or the recruitment record's size) reaches the Creator too.
 */
const text = (value: unknown): string | null => (typeof value === 'string' && value.trim() ? value.trim() : null);

/** What each kind of channel calls its audience. */
export const directoryAudienceUnits: Record<string, [string, string]> = {
  podcast: ['listener', 'listeners'], podcast_host: ['listener', 'listeners'],
  newsletter: ['reader', 'readers'], newsletter_blog_operator: ['reader', 'readers'],
  community: ['member', 'members'], community_owner: ['member', 'members'],
  student: ['member', 'members'], student_affiliate: ['member', 'members'],
  course: ['student', 'students'], course_instructor: ['student', 'students'],
  niche_marketer: ['person', 'people'],
};

/**
 * The audience for a channel of this kind: a showcase stat named for it first
 * ("Members", "Total followers"…), then the other figures in order, worded
 * with the channel's own unit ("150" → "150 members").
 */
export function directoryAudience(platform: string | null | undefined, stats: unknown, ...audiences: (string | null | undefined)[]): string | null {
  const unit = directoryAudienceUnits[platform ?? ''];
  const [singular, plural] = unit ?? ['follower', 'followers'];
  const labels = new RegExp(unit
    ? '^(?:(?:total|monthly|weekly|active|club|community|course|newsletter|blog|podcast|spotify|enrolled)\\s+)*(?:' + singular + '|' + plural + ')(?: count| reached)?$'
    : '^total\\s+followers?(?:\\s+count)?$', 'i');
  const manual = Array.isArray(stats) && stats.find(stat => typeof stat?.label === 'string' && labels.test(stat.label.trim()) && text(stat.value));
  const quantity = /^[~≈<>]?[\d,.]+\s*[kmb]?\+?$/i;
  const namedUnit = new RegExp('\\b(?:' + singular + '|' + plural + ')\\b', 'i');
  for (const value of [text(manual?.value), ...audiences]) {
    if (!value) continue;
    if (namedUnit.test(value)) return value;
    if (quantity.test(value) && (unit || manual)) return value + ' ' + (Number(value) === 1 ? singular : plural);
    if (!unit || manual) return value;
  }
  return null;
}
