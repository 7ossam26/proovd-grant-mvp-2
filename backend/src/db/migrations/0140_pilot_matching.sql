ALTER TABLE pilot_payers ADD COLUMN corrected boolean NOT NULL DEFAULT false,
 ADD CONSTRAINT pilot_correct_imports_only CHECK (NOT corrected OR source='import');
--> statement-breakpoint
CREATE TABLE pilot_match_reviews (
 id uuid PRIMARY KEY, campaign_id uuid NOT NULL REFERENCES pilot_campaigns(id),
 product_id uuid NOT NULL REFERENCES pilot_products(id), buyer_key text NOT NULL,
 reported_by text NOT NULL, reported_at timestamptz NOT NULL,
 reviewed_by text, reviewed_at timestamptz, accepted boolean, previous_reference uuid,
 CHECK (reviewed_by IS NULL OR reviewed_by <> reported_by)
);
--> statement-breakpoint
CREATE INDEX pilot_match_pending ON pilot_match_reviews(campaign_id) WHERE reviewed_at IS NULL;
--> statement-breakpoint
GRANT SELECT, INSERT ON pilot_match_reviews TO proovd_app;
--> statement-breakpoint
GRANT UPDATE (reviewed_by,reviewed_at,accepted,previous_reference) ON pilot_match_reviews TO proovd_app;
--> statement-breakpoint
GRANT UPDATE (corrected,source,reference,paid_at) ON pilot_payers TO proovd_app;
