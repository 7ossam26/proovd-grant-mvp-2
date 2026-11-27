import { pgTable, uuid, text, integer, timestamp, index } from 'drizzle-orm/pg-core';
import { campaignAssets } from './workspace.js';

/** A durable work queue and optional derivative; the original asset never changes. */
export const imageOptimizations = pgTable('image_optimizations', {
  assetId: uuid('asset_id').primaryKey().references(() => campaignAssets.id, { onDelete: 'cascade' }),
  state: text('state').notNull().default('pending'),
  attempts: integer('attempts').notNull().default(0),
  nextAttemptAt: timestamp('next_attempt_at', { withTimezone: true }).notNull().defaultNow(),
  storageKey: text('storage_key'),
  byteSize: integer('byte_size'),
  completedAt: timestamp('completed_at', { withTimezone: true }),
}, t => ({ pendingIdx: index('image_optimizations_pending_idx').on(t.state, t.nextAttemptAt) }));
