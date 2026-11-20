-- The campaign's sim day (2026-11-19): which day of its 14 a campaign's
-- dashboards are showing, while Admin walks it through its run by hand.
--
-- NULL means there is no sim. It starts at day 1 when Admin accepts the first
-- post an affiliate handed in for the campaign, and from then it moves only
-- when Admin moves it: forward or back, never by itself. The Founder's and the
-- affiliate's dashboards both read it and work their numbers out from the day,
-- so the day is the only thing stored here.
--
-- It is not a lifecycle fact. Nothing about the launch, the close, a link or
-- any money reads it, and it never touches `status`, `campaign_live_at` or
-- `campaign_close_at`.
--
-- 1 to 14 is `CAMPAIGN_RUN_DAYS`, how long every campaign runs.
--
-- Nothing else is needed for the app to write it: `proovd_app` holds UPDATE on
-- the whole of "campaigns" (0001), and the five BEFORE UPDATE triggers on the
-- table each guard their own columns (status, type, archived_at,
-- discovery_opened_at, workflow_stage_reached) and let any other column change.
ALTER TABLE "campaigns" ADD COLUMN "sim_day" smallint;
--> statement-breakpoint
ALTER TABLE "campaigns"
  ADD CONSTRAINT "campaigns_sim_day_range"
  CHECK ("sim_day" IS NULL OR "sim_day" BETWEEN 1 AND 14);
