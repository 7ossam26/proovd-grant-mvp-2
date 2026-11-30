-- A post's own words, and a post its affiliate took back (2026-11-30).
--
-- An affiliate who is not a content creator with a public link (a student
-- club, a community) hands in the post itself as a file. The owner: "I want to
-- be able to write caption and description on them and display that in the
-- founder dashboard ... I need to also be able to remove or edit the post".
--
-- `caption` and `description` are the affiliate's words about the post, shown
-- with it to them and to the Founder. They are not the submission's facts:
-- `enforce_post_submission_identity` (0020) guards association_id,
-- campaign_id, post_url, submitted_at, submitted_by and created_at and lets
-- any other column change, so the affiliate can edit them later.
--
-- A submission is never deleted (0020 revokes DELETE). An affiliate removing
-- one of their posts sets `withdrawn_at` and moves it to `removed` (0098), the
-- state every reader already leaves out: it stops counting and the Founder no
-- longer sees it. `withdrawn_at` tells it apart from a post Admin removed, and
-- takes it off the affiliate's own list too. Handing the same link in again
-- brings it back, to be checked again.
ALTER TABLE "creator_post_submissions" ADD COLUMN "caption" text;
--> statement-breakpoint
ALTER TABLE "creator_post_submissions" ADD COLUMN "description" text;
--> statement-breakpoint
ALTER TABLE "creator_post_submissions" ADD COLUMN "withdrawn_at" timestamp with time zone;
