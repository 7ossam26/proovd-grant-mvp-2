ALTER TABLE "affiliate_signup_profiles" DROP CONSTRAINT "affiliate_signup_channel_type_known";--> statement-breakpoint
ALTER TABLE "affiliate_signup_profiles" ADD CONSTRAINT "affiliate_signup_channel_type_known"
  CHECK ("channel_type" IS NULL OR "channel_type" IN (
    'youtube', 'tiktok', 'instagram', 'x', 'newsletter', 'podcast', 'community', 'course', 'student', 'niche_marketer'
  ));
