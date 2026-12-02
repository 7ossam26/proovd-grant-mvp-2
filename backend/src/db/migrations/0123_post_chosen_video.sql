-- A community's post shown by a video from its page (2026-12-02, the owner: "for communities make it so they aren't
-- like blogs or newsletters but they make you choose a pic or video on the page and put captions on them or videos no
-- caption").
--
-- An affiliate handing in a community's page chooses a picture from it (kept as the post's still, as a newsletter's
-- is, 0119) or one of its videos: a YouTube or Vimeo video it embeds, or a video file it plays. `chosen_video` keeps
-- that video as { url, poster, platform }; its poster, where it has one, is the post's still. A post with a video has
-- no caption. No part of the §17 record, and not one of the columns the submission's trigger keeps as they were handed
-- in (0020).
ALTER TABLE "creator_post_submissions" ADD COLUMN "chosen_video" jsonb;
