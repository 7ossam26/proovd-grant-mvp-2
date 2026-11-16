-- The text on each product card of the campaign page: a heading and a line,
-- written by Admin for one uploaded product visual (2026-11-15). Keyed by the
-- upload, so a visual taken off the page takes its card's text with it, and a
-- campaign with three visuals has at most three cards of text. Kept apart from
-- `campaign_assets`, which records what was uploaded and checked, not copy.
CREATE TABLE "campaign_visual_cards" (
  "asset_id" uuid PRIMARY KEY REFERENCES "campaign_assets"("id"),
  "campaign_id" uuid NOT NULL REFERENCES "campaigns"("id"),
  "title" text,
  "body" text,
  "updated_by" text NOT NULL,
  "updated_at" timestamptz NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE INDEX "campaign_visual_cards_campaign_idx" ON "campaign_visual_cards" ("campaign_id");
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "campaign_visual_cards" TO "proovd_app";
