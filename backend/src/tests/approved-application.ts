import { campaignApplicationReviews } from '../db/schema/admin-founder-panel.js';
import type { Harness } from './app-harness.js';

/** A checkout-ready legacy campaign has already passed application review. */
export async function approvedApplication(h: Harness, campaignId: string) {
  await h.db.insert(campaignApplicationReviews).values({
    campaignId, round: 1, outcome: 'approved', reviewer: 'admin:test',
    decidedAt: new Date(), internalReason: 'Approved for the legacy checkout scenario.',
    customerExplanation: 'Your application is approved.',
  });
}
