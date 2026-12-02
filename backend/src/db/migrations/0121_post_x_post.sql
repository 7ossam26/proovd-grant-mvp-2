-- A post on X as its card draws it (2026-12-02, the owner: "this is not the X posts format take it from the founder
-- dashboard ... a link with a quote tweet should also get the quote tweet in it").
--
-- An X post was read as a web page: its page's title ("Name (@handle) on X") became an article and its preview picture
-- (the author's profile picture) its still, so it was drawn as a written card. `x_post` keeps the post itself as X
-- hands it over: who posted it (name, handle, picture, check mark), its words and attachments, when, and the post it
-- quotes, in the same shape. `x_post_checked_at` is when it was last asked for; one that could not be read is asked for
-- again after a while, as a still is. Read when the post is handed in and when Admin's list is read. No part of the §17
-- record, and not one of the columns the submission's trigger keeps as they were handed in (0020).
ALTER TABLE "creator_post_submissions" ADD COLUMN "x_post" jsonb;
ALTER TABLE "creator_post_submissions" ADD COLUMN "x_post_checked_at" timestamp with time zone;
