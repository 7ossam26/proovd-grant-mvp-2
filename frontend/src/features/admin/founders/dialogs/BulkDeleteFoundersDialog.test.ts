import { describe, expect, it } from 'vitest';
import { bulkOutcomeLead } from './BulkDeleteFoundersDialog.js';

const target = (id: string) => ({ prospectId: id, legalName: id, email: `${id}@example.com` });
const none = { deleted: [], missing: [], failed: [], notAttempted: [], stopReason: null };

describe('the line over Founders a bulk deletion left (2026-11-17)', () => {
  it('names a lone refusal plainly, with nothing "not attempted" and no "everyone else"', () => {
    expect(bulkOutcomeLead({ ...none, failed: [{ target: target('a'), message: 'refused' }], stopReason: 'refused' }))
      .toBe('The Founder below was not deleted and is still selected.');
  });

  it('counts what was waiting behind a refusal that stopped the run', () => {
    expect(bulkOutcomeLead({ ...none, failed: [{ target: target('a'), message: 'refused' }], notAttempted: [target('b'), target('c')], stopReason: 'refused' }))
      .toBe('Deletion stopped at a refusal that would apply to every Founder after it, so 2 were not attempted. The Founders below are still selected.');
  });

  it('says everyone else is gone only when somebody was deleted', () => {
    expect(bulkOutcomeLead({ ...none, deleted: [target('a')], failed: [{ target: target('b'), message: 'blocked' }, { target: target('c'), message: 'blocked' }] }))
      .toBe('The Founders below were not deleted and are still selected. Everyone else is gone.');
  });
});
