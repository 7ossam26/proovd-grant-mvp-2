ALTER TABLE "affiliate_signup_profiles" ADD COLUMN "test_archived_at" timestamptz;
--> statement-breakpoint
DROP INDEX "affiliate_signup_prospect_idx";
--> statement-breakpoint
CREATE UNIQUE INDEX "affiliate_signup_prospect_idx" ON "affiliate_signup_profiles" ("prospect_id") WHERE "test_archived_at" IS NULL;
