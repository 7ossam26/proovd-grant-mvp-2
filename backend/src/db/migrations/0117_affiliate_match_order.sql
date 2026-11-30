-- The order a Founder meets their affiliates in, set by Admin (2026-12-01, the owner: "I want to order them from the
-- admin by which affiliate appears first").
--
-- Matches were listed by when Admin set each one. A position is kept on the association instead, written only by
-- Admin's reorder (`orderCampaignMatches`): the Founder's choosing screens, the match count's faces and Admin's own
-- list all read the same order. Null is "not placed yet" and comes after every placed one, oldest first, so a newly
-- set affiliate joins the end until Admin moves them. Who reordered and when are in `audit_events`.
ALTER TABLE "campaign_affiliate_associations" ADD COLUMN "display_order" integer;
