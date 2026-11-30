-- The Creator's notifications (2026-11-29): what a Creator has read of the news
-- on their homepage. A pitch matched to them, the Founder's answer, a post
-- Proovd checked, a campaign of theirs going live, a partnership ending.
--
-- Only the read state is stored. The news is worked out when the list is read,
-- from the records it is about, each with its own time, so nothing here can
-- drift from them. A notification's id names the record behind it
-- (`kind:record`), and a row here says this account has read that id.
CREATE TABLE "creator_notification_reads" (
  "user_id" text NOT NULL REFERENCES "user"("id") ON DELETE CASCADE,
  "notification_id" text NOT NULL,
  "read_at" timestamp with time zone DEFAULT now() NOT NULL,
  PRIMARY KEY ("user_id", "notification_id")
);
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON "creator_notification_reads" TO "proovd_app";
