-- The Founder's notifications (2026-11-19): what a Founder is told on their
-- homepage as it happens on their campaign. A new backer, a cancellation, the
-- goal crossed, an affiliate's answer to their pitch, a post handed in and
-- approved, and the steps of getting paid.
--
-- A list to open, with what is new marked until it is read. It is apart from
-- `notification_deliveries`, which records the emails Proovd sent and keeps no
-- read state on purpose.
--
-- One row per thing that happened. `dedupe_key` names that thing (a
-- reservation, a crossing, a match's answer), so a retried request or a
-- redelivered webhook cannot tell a Founder twice. `detail` holds only what the
-- row's sentence needs. A campaign has one Founder, so `read_at` on the row is
-- that Founder's.
CREATE TABLE "founder_notifications" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "campaign_id" uuid NOT NULL REFERENCES "campaigns"("id") ON DELETE CASCADE,
  "kind" text NOT NULL,
  "dedupe_key" text NOT NULL,
  "detail" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "read_at" timestamp with time zone
);
--> statement-breakpoint
CREATE UNIQUE INDEX "founder_notifications_dedupe_uq" ON "founder_notifications" ("campaign_id", "dedupe_key");
--> statement-breakpoint
CREATE INDEX "founder_notifications_feed_idx" ON "founder_notifications" ("campaign_id", "created_at");
--> statement-breakpoint
-- Which kinds of news a Founder wants, by group. No row means all of them.
CREATE TABLE "founder_notification_preferences" (
  "campaign_id" uuid PRIMARY KEY NOT NULL REFERENCES "campaigns"("id") ON DELETE CASCADE,
  "backers" boolean DEFAULT true NOT NULL,
  "affiliates" boolean DEFAULT true NOT NULL,
  "posts" boolean DEFAULT true NOT NULL,
  "payouts" boolean DEFAULT true NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
