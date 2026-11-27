import type { AffiliateShowcase } from '@proovd/shared';

/** A link as it is compared: without `https://`, `www.`, a closing slash, or the tracking after a `?`. */
const bare = (raw: string): string => raw.trim().replace(/[?#].*$/, '').replace(/\/+$/, '').replace(/^https?:\/\/(www\.)?/i, '').toLowerCase();

/** The same link, however each was typed. Two empty fields are not a link given twice. */
export const sameLink = (a: string, b: string): boolean => bare(a) !== '' && bare(a) === bare(b);

/** Why the link on this row of their other platforms cannot stay, or null when it can. The first of a pair is left be. */
export function linkRepeat(channels: readonly { url: string }[], at: number, mainLink?: string | null): string | null {
  const link = channels[at]?.url ?? '';
  if (!link.trim()) return null;
  if (mainLink && sameLink(link, mainLink)) return 'This is their main link again, which a Founder already has. Change it, or remove this row.';
  return channels.slice(0, at).some((row) => sameLink(row.url, link)) ? 'This link is on a row above already. Change it, or remove this row.' : null;
}

/** The first repeat in what they show, in the words said beside it. Null when there is none, and it can be saved. */
export function showcaseRepeat(showcase: AffiliateShowcase, mainLink?: string | null): string | null {
  const channels = showcase.channels ?? [];
  for (let at = 0; at < channels.length; at += 1) {
    if (!channels[at]!.url.trim() && channels[at]!.lifetimeViews !== undefined) return 'Add a channel link for its lifetime views, or clear the views.';
    const said = linkRepeat(channels, at, mainLink);
    if (said) return said;
  }
  return null;
}
