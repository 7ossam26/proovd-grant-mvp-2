-- A post's picture as its affiliate chose it, and how it is framed (2026-12-01, the owner: "when its a newsletter I
-- want it to not have a caption or description instead I want you to scrape for all pics on that wesbite and let the
-- affiliate choose a pic or if for some reaosn you can't read any pic off for them to upload if they don't then use
-- the placeholder also add the pic cropping editor to the affiliate and admin side of all pics uploaded").
--
-- `still_chosen` is true once the affiliate said which picture the post is shown with (one of its page's, or one they
-- uploaded), or that it has none: Proovd then never reads one from the page in its place, and a post with none is
-- drawn with the placeholder. False for every post handed in before this, whose still is read as it always was.
--
-- `still_crop` is how the post's picture is framed wherever a dashboard draws it: { fit, x, y, zoom }, as the
-- showcase's pictures are (`ThumbnailCrop`). The affiliate sets it as they hand the post in, and Admin after. Null is
-- the picture's middle, filling its frame. Neither is part of the §17 record, and neither is one of the columns the
-- submission's trigger keeps as they were handed in (0020).
ALTER TABLE "creator_post_submissions" ADD COLUMN "still_chosen" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "creator_post_submissions" ADD COLUMN "still_crop" jsonb;
