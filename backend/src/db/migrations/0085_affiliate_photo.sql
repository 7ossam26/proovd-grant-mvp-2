-- An affiliate's profile picture (2026-11-16), set by Admin on the affiliate's
-- record. Held the way the Founder's own picture is (0081): resized in the
-- browser to a small square and stored as a PNG, JPEG or WebP data URL, under
-- 200 KB, so it needs no bucket. Nullable: nobody has to have one.
--
-- It is what the affiliate looks like wherever Proovd draws them: the Admin
-- panel, the Founder's "Choose your affiliates", and the affiliate's own
-- screens. A Founder sees it as part of what the affiliate shows publicly,
-- beside their handle (§11), never with a legal name or contact detail.
ALTER TABLE "affiliate_prospects" ADD COLUMN "photo" text;
