import type { ShowcaseStat } from '@proovd/shared';

const normalized = (label: string) => label.trim().toLowerCase().replace(/\s+/g, ' ');
const noun = (label: string) => label.replace(/^total /, '').replace(/ count$/, '').replace(/s$/, '');

export function repeatsAudience(label: string): boolean {
  return ['follower', 'subscriber', 'listener', 'reader', 'member', 'student'].includes(noun(normalized(label)));
}

export const isTotalFollowers = (label: string) => /^total followers?(?: count)?$/.test(normalized(label));

/** Compare a manual figure with this account's audience. Other platforms and cross-platform totals have their own rows. */
export function namesAudience(label: string, audience: string, platform?: string | null): boolean {
  const name = normalized(label);
  if (isTotalFollowers(name)) return false;
  const word = normalized(audience);
  if (name === word) return true;
  const unit = (value: string) => {
    let unqualified = value.replace(/^total /, '');
    const prefix = platform && platform.toLowerCase() + ' ';
    if (prefix && unqualified.startsWith(prefix)) unqualified = unqualified.slice(prefix.length);
    return noun(unqualified).replace(/^subscriber$/, 'follower');
  };
  return unit(name) === unit(word);
}

export function manualAudience(stats: readonly ShowcaseStat[] | undefined, word: string, platform?: string | null) {
  return stats?.find(stat => stat.value.trim() && namesAudience(stat.label, word, platform));
}
