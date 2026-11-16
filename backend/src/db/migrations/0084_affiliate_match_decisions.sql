-- What each side said about a match (2026-11-16).
--
-- A match is an affiliate Admin set for a Founder's campaign: the campaign↔
-- affiliate association with a live Admin offer (`association_admin_offers`,
-- the percentage). The Founder sees their matches and accepts or passes on
-- each; the affiliate sees the Founder's pitch and accepts or passes. The
-- partnership is on when both accepted. `ended_at` is the affiliate ending one
-- they had accepted.
--
-- One row per association, written the first time either side answers. Kept
-- apart from the §14 decision records (`proposal_versions`, compensation
-- agreements): those are the formal, deadline-bound decision the listing fee
-- opens; this is the answer the matching screens collect.
CREATE TABLE "affiliate_match_decisions" (
  "association_id" uuid PRIMARY KEY REFERENCES "campaign_affiliate_associations"("id") ON DELETE CASCADE,
  "campaign_id" uuid NOT NULL REFERENCES "campaigns"("id") ON DELETE CASCADE,
  "founder_decision" text CHECK ("founder_decision" IN ('accept', 'pass')),
  "founder_decided_at" timestamptz,
  "affiliate_decision" text CHECK ("affiliate_decision" IN ('accept', 'pass')),
  "affiliate_decided_at" timestamptz,
  "ended_at" timestamptz,
  "updated_at" timestamptz NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE INDEX "affiliate_match_decisions_campaign_idx" ON "affiliate_match_decisions" ("campaign_id");
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON "affiliate_match_decisions" TO "proovd_app";
