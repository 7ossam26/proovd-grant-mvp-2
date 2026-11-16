import { describe, expect, it } from 'vitest';
import { bonusReturn } from './bonusReturn.js';
import { joinPerk, splitPerk } from './perkLine.js';

describe('a perk and its description share one line', () => {
  it('splits at the first " — " and joins back the same way', () => {
    expect(splitPerk('Lifetime updates — every release, free')).toEqual({ name: 'Lifetime updates', detail: 'every release, free' });
    expect(splitPerk('Lifetime updates')).toEqual({ name: 'Lifetime updates', detail: '' });
    expect(joinPerk('Lifetime updates', 'every release, free')).toBe('Lifetime updates — every release, free');
  });

  it('drops an empty description and never lets one break the line', () => {
    expect(joinPerk('Stickers', '   ')).toBe('Stickers');
    expect(joinPerk('Stickers', 'two packs,\nsigned')).toBe('Stickers — two packs, signed');
    expect(splitPerk(joinPerk('', 'only a description'))).toEqual({ name: '', detail: 'only a description' });
  });
});

describe('where a bonus step returns to', () => {
  it('goes back to Last look from ?from=review and to the fee page from ?from=fee', () => {
    expect(bonusReturn(new URLSearchParams('from=review'))).toEqual({ fromReview: true, backPage: 'last-look', backQuery: '?from=review' });
    expect(bonusReturn(new URLSearchParams('from=fee'))).toEqual({ fromReview: true, backPage: 'fee', backQuery: '?from=fee' });
  });

  it('walks on through the flow otherwise', () => {
    expect(bonusReturn(new URLSearchParams('')).fromReview).toBe(false);
  });
});
