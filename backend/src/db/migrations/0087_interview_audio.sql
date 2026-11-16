-- The founder interview's audio (2026-11-16).
--
-- Admin uploads the recording for a campaign's "3 mins with …" section, and the
-- page plays it. It is an upload like a product shot or a logo — the same
-- one-object grant, the same check of the bytes that arrived, the same
-- campaign_assets row — under its own purpose, so nothing that lists product
-- visuals or logos ever counts it as one. Its transcript is text and lives in
-- the page design (campaign_build.page_design, `interview`).
ALTER TYPE "asset_purpose" ADD VALUE 'interview_audio';
