ALTER TABLE "affiliate_showcases" ADD COLUMN "captions" jsonb NOT NULL DEFAULT '[]'::jsonb;
