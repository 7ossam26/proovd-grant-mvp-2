-- The picture in the page's "Keep the moment" section (2026-11-20).
--
-- The page shows the Founder's first product picture there, and its own sample
-- until there is one. Admin can put another picture in its place. That picture
-- is an upload like a product shot, a logo or the interview's recording — the
-- same one-object grant, the same check of the bytes that arrived, the same
-- campaign_assets row — under its own purpose, so it never becomes a product
-- card and nothing that lists product visuals or logos counts it as one.
-- Taking it off the campaign puts the page back to its default.
ALTER TYPE "asset_purpose" ADD VALUE 'workflow_shot';
