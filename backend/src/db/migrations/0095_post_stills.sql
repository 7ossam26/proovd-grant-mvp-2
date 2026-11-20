-- A post's still (2026-11-20): the picture its platform shows for it, which
-- the Founder's homepage draws the post with (`live/post-stills.ts`).
--
-- Proovd holds a post as its address. Its still is read from the platform when
-- Admin accepts the post: an address on the platform's own picture host
-- (YouTube), or a small data URL of the picture itself where the platform's
-- address is signed and stops working (TikTok, Spotify).
--
-- `still` is NULL until one has been read, and stays NULL for a post whose
-- platform gives none. `still_checked_at` is when it was last asked for, so a
-- post with no still is asked for again after a while and not on every read.
--
-- Neither is one of the submission's facts. `enforce_post_submission_identity`
-- (0020) guards association_id, campaign_id, post_url, submitted_at,
-- submitted_by and created_at, and lets any other column change; `proovd_app`
-- holds UPDATE on the whole table (0020), so nothing else is needed for the
-- app to write them.
ALTER TABLE "creator_post_submissions" ADD COLUMN "still" text;
--> statement-breakpoint
ALTER TABLE "creator_post_submissions" ADD COLUMN "still_checked_at" timestamp with time zone;
