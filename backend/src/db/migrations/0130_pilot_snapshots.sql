CREATE TABLE pilot_snapshots (
 id uuid PRIMARY KEY, campaign_id uuid NOT NULL REFERENCES pilot_campaigns(id),
 kind text NOT NULL, digest text NOT NULL, body jsonb NOT NULL, actor text NOT NULL,
 recorded_at timestamptz NOT NULL, UNIQUE(id,campaign_id)
);
CREATE INDEX pilot_version_history ON pilot_snapshots(campaign_id,kind,recorded_at);
CREATE TRIGGER pilot_snapshot_history BEFORE UPDATE OR DELETE ON pilot_snapshots FOR EACH ROW EXECUTE FUNCTION pilot_no_change();
GRANT SELECT,INSERT ON pilot_snapshots TO proovd_app;
