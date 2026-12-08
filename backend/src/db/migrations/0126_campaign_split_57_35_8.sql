-- Product direction (2026-12-04): a campaign sale splits 57 / 35 / 8, Founder /
-- Creators / Proovd. The platform fee goes from 5% to 8% and the standard
-- Creator base from 30% to 35%. The 20% base where a Product fixed payment was
-- accepted and the 50% ceiling are unchanged.
--
-- Only a value still at the old default moves: a percentage an Admin set on
-- purpose is theirs and stays. The settings trigger writes each change to
-- `app_setting_versions`, so the history shows who moved it and why.
UPDATE "app_settings"
   SET "value" = '8',
       "spec_ref" = '§6 · Platform fee: 8% of captured pre-tax reward subtotal',
       "updated_by" = 'system:migration',
       "update_reason" = 'campaign split set to 57 / 35 / 8 by product direction'
 WHERE "key" = 'platform_fee_percent'
   AND "value" = '5';--> statement-breakpoint
UPDATE "app_settings"
   SET "value" = '35',
       "spec_ref" = '§6 · Base Affiliate percentages: 35%',
       "updated_by" = 'system:migration',
       "update_reason" = 'campaign split set to 57 / 35 / 8 by product direction'
 WHERE "key" = 'affiliate_base_percent_standard'
   AND "value" = '30';
