-- Where a post's frame looks across its picture (2026-11-20,
-- `live/post-stills.ts`).
--
-- The Founder's dashboard draws an accepted post with its still, in a tall
-- frame cut around the picture's centre. A YouTube picture is wide, so the
-- person in it is often cut off. The owner: "I wanna be able to move the
-- youtube thumbnail from admin when I pull it as a post cause sometimes it
-- doesn't get the face so I wanna move it left or right".
--
-- So Admin slides the picture, and this is how far across it the frame looks:
-- 0 is its left edge, 100 its right. NULL is the centre, which is where every
-- post is until Admin moves it. Only left and right: a picture taller than its
-- frame is still cut around its middle.
--
-- Like the still itself (0095), it is not one of the submission's facts:
-- `enforce_post_submission_identity` (0020) guards association_id, campaign_id,
-- post_url, submitted_at, submitted_by and created_at and lets any other column
-- change, and `proovd_app` holds UPDATE on the whole table.
ALTER TABLE "creator_post_submissions" ADD COLUMN "still_x" smallint;
--> statement-breakpoint
ALTER TABLE "creator_post_submissions"
  ADD CONSTRAINT "creator_post_submissions_still_x_range"
  CHECK ("still_x" IS NULL OR "still_x" BETWEEN 0 AND 100);
