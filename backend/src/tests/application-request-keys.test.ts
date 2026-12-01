/**
 * The Admin panel's Application review rows link a change request to the server's own name for each field
 * (2026-12-01). Before, the rows sent their older names (`phone`, `dob`, `problem`) and every Request change on the
 * stage was refused as "not a field on the application". The backend never imports frontend code, so the frontend's
 * map is read here as text and held to the register: every name it sends is one the server knows, and every field
 * the server knows can be asked about.
 */

import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { APPLICATION_FIELD_KEYS, applicationFieldByKey } from '../founders/panel/application-fields.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const stage = readFileSync(
  path.resolve(here, '../../../frontend/src/features/admin/founders/stages/ApplicationReviewStage.tsx'),
  'utf8',
);

function requestKeys(): Map<string, string> {
  const block = /export const REQUEST_FIELD_KEYS[^{]*\{([\s\S]*?)\n\};/.exec(stage)?.[1];
  if (!block) throw new Error('REQUEST_FIELD_KEYS is not in ApplicationReviewStage.tsx');
  return new Map(Array.from(block.matchAll(/^\s*'?([\w.]+)'?:\s*'([\w.]+)',/gm), (m) => [m[1]!, m[2]!]));
}

describe('Application review Request change keys', () => {
  it('sends only field names the server knows', () => {
    const keys = requestKeys();
    expect(keys.size).toBeGreaterThan(0);
    for (const [row, field] of keys) expect(applicationFieldByKey(field), `${row} → ${field}`).toBeDefined();
  });

  it('can ask about every field the server knows, except the affiliate ones set on the stage itself', () => {
    const sent = new Set(requestKeys().values());
    const missing = APPLICATION_FIELD_KEYS.filter((key) => !sent.has(key) && !key.startsWith('answers.affiliate_'));
    expect(missing).toEqual([]);
  });
});
