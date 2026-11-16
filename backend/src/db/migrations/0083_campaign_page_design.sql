-- The campaign page's design, as Admin sets it in the page editor (2026-11-16):
-- the brand (colour, light or dark, Vibe, palette) and the editor's per-element
-- changes (text in the page's own sections, text and background colours). The
-- page's copy is not here — headline, description, story, card copy, plans and
-- FAQs keep their own columns, which the editor writes through the register.
-- Shown on the Founder's page under any edits the Founder makes in their own
-- browser. NULL until Admin first saves a design.
ALTER TABLE "campaign_build" ADD COLUMN "page_design" jsonb;
