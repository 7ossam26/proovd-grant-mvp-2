CREATE TABLE "public_account_insights" (
  "url" text PRIMARY KEY,
  "snapshot" jsonb,
  "scanned_at" timestamptz,
  "run_id" text
);
