-- A podcast episode as its card draws and plays it (2026-12-02, the owner: "remove the title and caption and grab them
-- automatically from spotify and make sure has the min time", and "I just need the outside thing to have a play button
-- and that plays or stops the pod").
--
-- `episode` keeps what Spotify's embed of the episode says (its title, its show, how long it runs, its art, when it
-- came out) and the whole episode's sound from its show's feed, found by the same title in Apple's podcast directory;
-- an Apple link is read from Apple alone. `episode_checked_at` is when it was last asked for; one that could not be read
-- is asked for again after a while, as a still is. Read when the post is handed in and when Admin's list is read. No
-- part of the §17 record, and not one of the columns the submission's trigger keeps as they were handed in (0020).
ALTER TABLE "creator_post_submissions" ADD COLUMN "episode" jsonb;
ALTER TABLE "creator_post_submissions" ADD COLUMN "episode_checked_at" timestamp with time zone;
