/**
 * The Creator's notifications (2026-11-29, migration 0111): which of the news
 * on their homepage a Creator has read.
 *
 * Only the read state is stored. The news itself is worked out when the list
 * is read, from the records it is about: the match and both answers, the posts
 * Proovd checked, the campaign going live (`creator-notifications/feed.ts`).
 * Each piece of news has an id made from the record behind it, and a row here
 * says that account has read that id.
 */

import { pgTable, primaryKey, text, timestamp } from 'drizzle-orm/pg-core';
import { user } from './auth.js';

export const creatorNotificationReads = pgTable(
  'creator_notification_reads',
  {
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    /** `${kind}:${the record it is about}`, as the feed names it. */
    notificationId: text('notification_id').notNull(),
    readAt: timestamp('read_at', { withTimezone: true }).notNull().defaultNow(),
  },
  // One row per account and id; the key's first column also serves reading one account's rows.
  (t) => ({
    pk: primaryKey({ columns: [t.userId, t.notificationId] }),
  }),
);

export type CreatorNotificationRead = typeof creatorNotificationReads.$inferSelect;
