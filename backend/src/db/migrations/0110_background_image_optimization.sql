CREATE TABLE image_optimizations (
  asset_id uuid PRIMARY KEY REFERENCES campaign_assets(id) ON DELETE CASCADE,
  state text NOT NULL DEFAULT 'pending' CHECK (state IN ('pending', 'complete', 'failed', 'skipped')),
  attempts integer NOT NULL DEFAULT 0,
  next_attempt_at timestamptz NOT NULL DEFAULT now(),
  storage_key text,
  byte_size integer,
  completed_at timestamptz
);
--> statement-breakpoint
CREATE INDEX image_optimizations_pending_idx ON image_optimizations(state, next_attempt_at);
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON image_optimizations TO proovd_app;
