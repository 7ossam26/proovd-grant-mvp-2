/**
 * What a Creator asks of the Founder they partner with (2026-11-29, migration
 * 0112): sent from the foot of their campaign's own page, read and answered on
 * the Founder's homepage, in Creator Management's Review tab. A change to the
 * brand tone, a meeting, or a message; the Founder accepts, declines or
 * replies, and the Creator sees which.
 */

import { index, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';
import { campaignAffiliateAssociations, campaigns } from './domain.js';

export const creatorRequests = pgTable(
  'creator_requests',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    associationId: uuid('association_id')
      .notNull()
      .references(() => campaignAffiliateAssociations.id, { onDelete: 'cascade' }),
    campaignId: uuid('campaign_id')
      .notNull()
      .references(() => campaigns.id, { onDelete: 'cascade' }),
    /** `tone`, `meeting` or `message`. */
    kind: text('kind').notNull(),
    /** For a tone, the tone asked for ("witty"); otherwise null. */
    detail: text('detail'),
    message: text('message').notNull(),
    /** `open`, then `accepted`, `declined` or `replied`. */
    status: text('status').notNull().default('open'),
    /** The Founder's reply, when they replied. */
    reply: text('reply'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    answeredAt: timestamp('answered_at', { withTimezone: true }),
  },
  (t) => ({
    associationIdx: index('creator_requests_association_idx').on(t.associationId, t.createdAt),
  }),
);

export type CreatorRequest = typeof creatorRequests.$inferSelect;
