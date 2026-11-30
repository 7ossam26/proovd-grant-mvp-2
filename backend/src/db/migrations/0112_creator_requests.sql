-- What a Creator asks of the Founder they partner with (2026-11-29): a change
-- to the brand tone, a meeting, or a message, sent from their campaign's own
-- page and answered in the Founder's Creator Management (Review). Only new
-- rows in a new table; nothing existing changes.
CREATE TABLE "creator_requests" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "association_id" uuid NOT NULL REFERENCES "campaign_affiliate_associations"("id") ON DELETE CASCADE,
  "campaign_id" uuid NOT NULL REFERENCES "campaigns"("id") ON DELETE CASCADE,
  "kind" text NOT NULL CHECK ("kind" IN ('tone', 'meeting', 'message')),
  "detail" text CHECK ("detail" IS NULL OR char_length("detail") BETWEEN 1 AND 40),
  "message" text NOT NULL CHECK (char_length("message") BETWEEN 1 AND 1000),
  "status" text DEFAULT 'open' NOT NULL CHECK ("status" IN ('open', 'accepted', 'declined', 'replied')),
  "reply" text CHECK ("reply" IS NULL OR char_length("reply") BETWEEN 1 AND 1000),
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "answered_at" timestamp with time zone
);
--> statement-breakpoint
CREATE INDEX "creator_requests_association_idx" ON "creator_requests" ("association_id", "created_at");
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "creator_requests" TO "proovd_app";
