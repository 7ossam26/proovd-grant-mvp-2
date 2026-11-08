import { pgTable, uuid, text } from 'drizzle-orm/pg-core';
import { campaignDrafts } from './invitations.js';

/** Server-only password hash, consumed when the draft becomes an account. */
export const draftCredentials = pgTable('founder_draft_credentials', {
  draftId: uuid('draft_id').primaryKey().references(() => campaignDrafts.id, { onDelete: 'cascade' }),
  passwordHash: text('password_hash').notNull(),
});
