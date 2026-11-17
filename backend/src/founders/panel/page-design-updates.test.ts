import { describe, expect, it } from 'vitest';
import { MAX_UPDATES, describePageDesign, normalizeUpdates, pageDesignOf, readPageDesign } from './page-design.js';

const update = (title: string, date = '2026-11-15') => ({ title, date, lead: 'A first line.', body: 'The rest.' });

describe('the page design’s update inbox (2026-11-17)', () => {
  it('keeps each update’s title, day, lead and body, in order, with whitespace tidied', () => {
    expect(normalizeUpdates({ items: [{ title: '  We hit   40 ', date: '2026-11-15', lead: ' Thanks ', body: 'One.\r\n\r\n\r\nTwo.  ' }, update('Prototype done', '2026-11-02')] })).toEqual({
      items: [
        { title: 'We hit 40', date: '2026-11-15', lead: 'Thanks', body: 'One.\n\nTwo.' },
        { title: 'Prototype done', date: '2026-11-02', lead: 'A first line.', body: 'The rest.' },
      ],
    });
  });

  it('keeps an empty list (the page shows no updates) apart from null (the page’s samples)', () => {
    expect(normalizeUpdates({ items: [] })).toEqual({ items: [] });
    expect(normalizeUpdates(null)).toBeNull();
    expect(pageDesignOf({ brand: null, items: {}, updates: { items: [] } }).updates).toEqual({ items: [] });
    expect(pageDesignOf({ brand: null, items: {}, updates: null })).not.toHaveProperty('updates');
  });

  it('refuses an update without a title or a real day, and more than the inbox holds', () => {
    expect(normalizeUpdates({ items: [{ title: ' ', date: '2026-11-15' }] })).toBe('invalid');
    expect(normalizeUpdates({ items: [{ title: 'No day' }] })).toBe('invalid');
    expect(normalizeUpdates({ items: [update('Not a day', '2026-02-30')] })).toBe('invalid');
    expect(normalizeUpdates({ items: [update('Wrong shape', '15/11/2026')] })).toBe('invalid');
    expect(normalizeUpdates({ items: Array.from({ length: MAX_UPDATES + 1 }, (_, i) => update(`Update ${i}`)) })).toBe('invalid');
    expect(normalizeUpdates('three updates')).toBe('invalid');
  });

  it('reads a stored document tolerantly and says what it holds in History', () => {
    const design = readPageDesign({ v: 1, brand: null, items: {}, updates: { items: [update('Kept')] } });
    expect(design?.updates?.items.map((item) => item.title)).toEqual(['Kept']);
    expect(describePageDesign(design)).toContain('1 update in the inbox');
    expect(readPageDesign({ v: 1, brand: null, items: {}, updates: { items: [{ title: 'Broken' }] } })).not.toHaveProperty('updates');
  });
});
