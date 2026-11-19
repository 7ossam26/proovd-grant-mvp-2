-- What an affiliate has to show a Founder (2026-11-19), set by Admin on the
-- affiliate's record: up to three of their videos, picked from their channel;
-- up to three pictures, for an affiliate with nothing to link (a university
-- club); and the numbers a Founder weighs them by (average views, engagement
-- rate, how often they post, how many members).
--
-- A table of its own rather than more columns on `affiliate_prospects`: the
-- pictures are held the way a profile picture is (0085), as small data URLs,
-- and every list of affiliates reads the whole prospect row. Kept apart, they
-- are read only where they are shown: the affiliate's own record in the Admin
-- panel, and a Founder's "Choose your affiliates".
--
-- A Founder sees it as part of what the affiliate shows publicly (§11). It
-- goes with the affiliate: deleting the prospect removes it.
CREATE TABLE "affiliate_showcases" (
  "prospect_id" uuid PRIMARY KEY REFERENCES "affiliate_prospects"("id") ON DELETE CASCADE,
  "videos" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "pictures" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "stats" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "updated_by" text NOT NULL
);
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON "affiliate_showcases" TO "proovd_app";
