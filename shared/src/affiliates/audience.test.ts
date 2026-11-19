import { describe, expect, it } from 'vitest';
import { compactAudience, compactCount, parseAudience } from './audience.js';

describe('audience sizes', () => {
  it('shortens whole counts the way people say them', () => {
    expect(compactCount(850)).toBe('850');
    expect(compactCount(1000)).toBe('1K');
    expect(compactCount(1250)).toBe('1.2K');
    expect(compactCount(12_500)).toBe('12.5K');
    expect(compactCount(250_000)).toBe('250K');
    expect(compactCount(1_000_000)).toBe('1M');
    expect(compactCount(1_250_000)).toBe('1.2M');
    expect(compactCount(3_400_000_000)).toBe('3.4B');
  });

  it('never shows an audience bigger than it is', () => {
    expect(compactCount(999_999)).toBe('999K');
    expect(compactCount(1_999)).toBe('1.9K');
    expect(compactCount(99_999)).toBe('99.9K');
  });

  it('reads what was typed: plain, separated, suffixed, worded and "+"', () => {
    expect(compactAudience('250000')).toBe('250K');
    expect(compactAudience('250,000')).toBe('250K');
    expect(compactAudience('2 500')).toBe('2.5K');
    expect(compactAudience('184K followers')).toBe('184K');
    expect(compactAudience('184k')).toBe('184K');
    expect(compactAudience('1.5m')).toBe('1.5M');
    expect(compactAudience('1,5M')).toBe('1.5M');
    expect(compactAudience('10k+')).toBe('10K+');
    expect(compactAudience('1200000 subscribers')).toBe('1.2M');
    expect(compactAudience('3 million followers')).toBe('3M');
    expect(compactAudience('12 thousand')).toBe('12K');
  });

  it('does not take the first letter of a word for a thousand, a million or a billion', () => {
    // A club's size, as Admin types it: 240 members is 240, not 240 million.
    expect(compactAudience('240 members')).toBe('240');
    expect(compactAudience('85 backers')).toBe('85');
    expect(compactAudience('1,200 members')).toBe('1.2K');
    expect(compactAudience('40 kids')).toBe('40');
  });

  it('gives back what it cannot read rather than a wrong number', () => {
    expect(compactAudience('a lot')).toBe('a lot');
    expect(compactAudience('  ')).toBe('');
    expect(compactAudience(null)).toBe('');
    expect(parseAudience('1.2.3')).toBeNull();
  });
});
