-- Keep credentials out of draft answers, provenance, and API responses.
CREATE TABLE "founder_draft_credentials" (
  "draft_id" uuid PRIMARY KEY REFERENCES "campaign_drafts"("id") ON DELETE CASCADE,
  "password_hash" text NOT NULL
);
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON "founder_draft_credentials" TO "proovd_app";
