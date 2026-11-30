-- A Founder may raise the bonus they gifted an affiliate (2026-11-29, the owner:
-- "when I increase the bonus for an affiliate it doesn't show in the affiliate
-- dashboard"). An offer stays immutable (0017's trigger): a raise is a new,
-- higher offer row beside the first, and the highest is the one that counts
-- (close/logic.ts `provisionalPercent` already takes the highest of a
-- Creator's bonuses). So one association may hold several rows now, never two
-- of the same percent. Admin's §14.3 offer keeps one per Creator in its own
-- code (affiliates/decisions.ts).
DROP INDEX IF EXISTS "creator_bonuses_association_idx";--> statement-breakpoint
CREATE INDEX "creator_bonuses_association_idx" ON "creator_bonuses" USING btree ("association_id");--> statement-breakpoint
CREATE UNIQUE INDEX "creator_bonuses_association_percent_idx" ON "creator_bonuses" USING btree ("association_id", "additional_percent");
