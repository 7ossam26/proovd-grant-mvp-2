/**
 * The Founder's notifications (2026-11-19, migration 0093): the list a Founder
 * opens on their homepage, and which kinds of news they want in it.
 *
 * Apart from `notification_deliveries` (`integrity.ts`), which records the
 * emails Proovd sent and keeps no read state on purpose.
 */

import { boolean, index, jsonb, pgTable, text, timestamp, uniqueIndex, uuid } from 'drizzle-orm/pg-core';
import { campaigns } from './domain.js';

export const founderNotifications = pgTable(
  'founder_notifications',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    campaignId: uuid('campaign_id')
      .notNull()
      .references(() => campaigns.id, { onDelete: 'cascade' }),
    kind: text('kind').notNull(),
    /** The thing that happened, so telling it twice writes one row. */
    dedupeKey: text('dedupe_key').notNull(),
    /** Only what the row's sentence needs. */
    detail: jsonb('detail').notNull().default({}),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    /** A campaign has one Founder, so this is theirs. */
    readAt: timestamp('read_at', { withTimezone: true }),
  },
  (t) => ({
    dedupeIdx: uniqueIndex('founder_notifications_dedupe_uq').on(t.campaignId, t.dedupeKey),
    feedIdx: index('founder_notifications_feed_idx').on(t.campaignId, t.createdAt),
  }),
);

/** Which kinds of news a Founder wants, by group. No row means all of them. */
export const founderNotificationPreferences = pgTable('founder_notification_preferences', {
  campaignId: uuid('campaign_id')
    .primaryKey()
    .references(() => campaigns.id, { onDelete: 'cascade' }),
  backers: boolean('backers').notNull().default(true),
  affiliates: boolean('affiliates').notNull().default(true),
  posts: boolean('posts').notNull().default(true),
  payouts: boolean('payouts').notNull().default(true),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export type FounderNotification = typeof founderNotifications.$inferSelect;
