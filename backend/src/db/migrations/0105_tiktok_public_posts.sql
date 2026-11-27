CREATE TABLE "tiktok_public_posts" (
  "account_id" text NOT NULL,
  "post_id" text NOT NULL,
  "views" bigint,
  "video" jsonb,
  "seen_at" timestamptz NOT NULL,
  PRIMARY KEY ("account_id", "post_id")
);
--> statement-breakpoint
CREATE INDEX "tiktok_public_posts_seen_at_idx" ON "tiktok_public_posts" ("seen_at");
