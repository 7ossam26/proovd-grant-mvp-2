-- A blog's posts in what an affiliate shows a Founder (2026-11-19): up to three
-- of their posts, each kept as plain readable text (headings, paragraphs,
-- quotes, list items, code) with its title, its blog's name, its date and a
-- small cover picture, so a Founder can read them on Proovd while accepting or
-- passing. Admin chooses them from the blog's feed or pastes a post's address.
--
-- Beside the videos, pictures and numbers 0089 keeps, in the same row, and
-- read only where they are shown. No markup is kept: only words, and what kind
-- of words they are, so nothing from a blog is ever drawn as anything but text.
ALTER TABLE "affiliate_showcases" ADD COLUMN "posts" jsonb NOT NULL DEFAULT '[]'::jsonb;
