/**
 * Nothing twice in what a Founder sees of an affiliate (2026-11-20).
 *
 * A Founder was shown "Followers 61.9K" two times over: once from the
 * affiliate's audience, and once from a number somebody had typed under "Their
 * numbers" with the word Followers. So a repeat is caught here, in Admin, where
 * it is typed, and what a Founder sees cannot be saved while it holds one.
 *
 * Two things can repeat:
 *
 *  · a number whose word is an audience word (followers, subscribers, …). The
 *    Founder's own screen says which words those are (`repeatsAudience`), so
 *    Admin refuses exactly what would show twice there.
 *  · a link given twice: their main link again among their other platforms, or
 *    the same link on two of those.
 *
 * Each answer is the sentence said beside the field: why, and what to do.
 */

import type { AffiliateShowcase } from '@proovd/shared';
import { repeatsAudience } from '../../../surfaces/founder-flow/AffiliatePreview.js';

/** A link as it is compared: without `https://`, `www.`, a closing slash, or the tracking after a `?`. */
const bare = (raw: string): string => raw.trim().replace(/[?#].*$/, '').replace(/\/+$/, '').replace(/^https?:\/\/(www\.)?/i, '').toLowerCase();

/** The same link, however each was typed. Two empty fields are not a link given twice. */
export const sameLink = (a: string, b: string): boolean => bare(a) !== '' && bare(a) === bare(b);

/** Why this word cannot head one of their numbers, or null when it can. */
export function audienceRepeat(label: string): string | null {
  const word = label.trim();
  return word && repeatsAudience(word) ? `${word} is already shown from their audience above. Remove this number.` : null;
}

/** Why the link on this row of their other platforms cannot stay, or null when it can. The first of a pair is left be. */
export function linkRepeat(channels: readonly { url: string }[], at: number, mainLink?: string | null): string | null {
  const link = channels[at]?.url ?? '';
  if (!link.trim()) return null;
  if (mainLink && sameLink(link, mainLink)) return 'This is their main link again, which a Founder already has. Change it, or remove this row.';
  return channels.slice(0, at).some((row) => sameLink(row.url, link)) ? 'This link is on a row above already. Change it, or remove this row.' : null;
}

/** The first repeat in what they show, in the words said beside it. Null when there is none, and it can be saved. */
export function showcaseRepeat(showcase: AffiliateShowcase, mainLink?: string | null): string | null {
  for (const stat of showcase.stats) {
    const said = audienceRepeat(stat.label);
    if (said) return said;
  }
  const channels = showcase.channels ?? [];
  for (let at = 0; at < channels.length; at += 1) {
    const said = linkRepeat(channels, at, mainLink);
    if (said) return said;
  }
  return null;
}
