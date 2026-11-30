/**
 * A service key Admin sets from the panel (2026-11-30, migration 0116): today
 * only Apify's, which Admin's account imports run on. Stored encrypted
 * (`integrations/apify-token.ts`), with its last four characters to tell one
 * key from another; the server's environment holds the fallback.
 */

import { pgTable, text, timestamp } from 'drizzle-orm/pg-core';

export const integrationSecrets = pgTable('integration_secrets', {
  /** Which service: `apify`. */
  name: text('name').primaryKey(),
  /** The key, encrypted: never the key as written. */
  sealed: text('sealed').notNull(),
  /** Its last four characters, to tell one key from another. */
  last4: text('last4').notNull(),
  /** The account the service said the key belongs to when it was saved. */
  account: text('account'),
  /** `user:<id>` of the Admin who saved it. */
  updatedBy: text('updated_by').notNull(),
  /** What that Admin is called, as the panel names them. */
  updatedByName: text('updated_by_name'),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});
