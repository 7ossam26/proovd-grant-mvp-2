ALTER TABLE "affiliate_showcases" ADD COLUMN "messages" jsonb NOT NULL DEFAULT '[]'::jsonb;--> statement-breakpoint
ALTER TABLE "affiliate_showcases" ADD COLUMN "channels" jsonb NOT NULL DEFAULT '[]'::jsonb;
