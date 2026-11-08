/**
 * Appendix A.5 — exact-text and resolution tests.
 *
 * The expected copy is preserved in a test fixture independently of the
 * implementation. Removing the superseded specification must not weaken
 * these checks or change the existing customer-facing wording.
 */

import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join, dirname } from 'node:path';
import {
  LISTING_FEE_CONSENT_TEMPLATE,
  LISTING_FEE_NEWSLETTER_LABEL,
  LISTING_FEE_PAY_ACTION_TEMPLATE,
  resolveListingFeeConsent,
} from './consent.js';

const here = dirname(fileURLToPath(import.meta.url));
const CONSENT_COPY_PATH = join(here, '__fixtures__', 'consent-copy.json');

/** Existing A.5 copy, retained as a regression expectation. */
function consentCopyBlock(): string {
  const copy = JSON.parse(readFileSync(CONSENT_COPY_PATH, 'utf8')) as { listing: string };
  return copy.listing;
}

describe('Appendix A.5 is exact text', () => {
  it('the consent body matches the preserved copy', () => {
    const block = consentCopyBlock();
    // The block also carries the optional checkbox and the action; the body is
    // everything before the checkbox line.
    const body = block.split('[ ]')[0]!.trim();
    expect(LISTING_FEE_CONSENT_TEMPLATE.trim()).toBe(body);
  });

  it('the newsletter consent and the action match the preserved copy', () => {
    const block = consentCopyBlock();
    // The fixture wraps the label across two lines; compare with wrapping folded.
    const folded = block.replace(/\s+/g, ' ');
    expect(folded).toContain(LISTING_FEE_NEWSLETTER_LABEL.replace(/\s+/g, ' '));
    expect(block).toContain(`[${LISTING_FEE_PAY_ACTION_TEMPLATE}]`);
    // The preserved copy explicitly marks the checkbox optional and unchecked.
    const checkboxLine = block.split('\n').find((l) => l.startsWith('[ ]'));
    expect(checkboxLine).toContain('(optional; unchecked by default)');
  });
});

describe('resolution', () => {
  it('substitutes both markers everywhere they appear', () => {
    const resolved = resolveListingFeeConsent({ subtotal: '25.00', total: '27.06' });
    expect(resolved.body).toContain('US$25.00');
    expect(resolved.body).toContain('US$27.06');
    expect(resolved.body).not.toContain('[SUBTOTAL]');
    expect(resolved.body).not.toContain('[TOTAL]');
    expect(resolved.action).toBe('Agree and Pay US$27.06');
  });

  it('refuses an unformatted amount rather than rendering a bracket', () => {
    expect(() => resolveListingFeeConsent({ subtotal: '[SUBTOTAL]', total: '27.06' })).toThrow();
    expect(() => resolveListingFeeConsent({ subtotal: '25', total: '27.06' })).toThrow();
    expect(() => resolveListingFeeConsent({ subtotal: '25.00', total: '' })).toThrow();
  });
});
