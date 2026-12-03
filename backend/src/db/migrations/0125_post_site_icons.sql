-- A community post's icon, kept with the post (2026-12-03, the owner: "if it is no recognized community this should
-- have the favicon from the community link or the affiliate also it should be black").
--
-- A post handed in for a community the dashboard has no mark of its own for (anything but Discord, Reddit, Facebook,
-- Twitch and Kick) is drawn on black with that community's own icon: the favicon of the post's link, else the icon kept
-- with its affiliate for a community of theirs. It is fetched once, in the background, when the post is handed in (or,
-- for one handed in before this, the first time it is listed), made small, and kept here as a data URL; an empty
-- string where none was found, so it is not looked for again. Null is not looked for yet.
ALTER TABLE "creator_post_submissions" ADD COLUMN "site_icon" text;
