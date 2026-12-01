-- Pictures attached to a change request (2026-12-01, the owner: "the request change button should send an email the
-- email should include the change the admin requested alsoo the admin can paste or upload pics to attach to that
-- email").
--
-- Each request keeps the pictures Admin attached: where each is in object storage, its name, type and size. The email
-- that goes to the Founder carries them, and a retried email reads them back from storage, so it carries them too.
-- Empty for every request made before this, and for any made without pictures.
ALTER TABLE "campaign_setup_change_requests" ADD COLUMN "attachments" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "campaign_application_change_requests" ADD COLUMN "attachments" jsonb DEFAULT '[]'::jsonb NOT NULL;
