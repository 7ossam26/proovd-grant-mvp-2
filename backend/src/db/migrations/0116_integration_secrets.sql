-- A service key Admin sets from the panel (2026-11-30, the owner: an Apify
-- "link changer" in Admin; asked which, "The token").
--
-- Admin's account imports run on Apify with the token in the server's
-- environment. Admin can now paste a different one in the panel instead of
-- editing the environment and restarting; it is used in place of the
-- environment's until it is cleared.
--
-- The key itself is never stored as written: `sealed` is it encrypted with
-- AES-256-GCM under a key derived from the server's auth secret
-- (`integrations/apify-token.ts`), so neither the database nor its backups
-- hold a usable token. Only its last four characters are kept as they are,
-- for Admin to tell one token from another. It is not an app setting
-- (`app_settings`): that table copies every value into its history, and a
-- secret must not be. Who changed it and when are in `audit_events`, with
-- the last four characters and nothing more.
CREATE TABLE "integration_secrets" (
  "name" text PRIMARY KEY NOT NULL CHECK ("name" IN ('apify')),
  "sealed" text NOT NULL,
  "last4" text NOT NULL CHECK (char_length("last4") BETWEEN 1 AND 4),
  "account" text,
  "updated_by" text NOT NULL,
  "updated_by_name" text,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON "integration_secrets" TO "proovd_app";
