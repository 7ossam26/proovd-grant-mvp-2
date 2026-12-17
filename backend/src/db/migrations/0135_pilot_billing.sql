CREATE TABLE pilot_recovery (
 token_hash text PRIMARY KEY, campaign_id uuid NOT NULL REFERENCES pilot_campaigns(id),
 buyer_key text NOT NULL, requested_at timestamptz NOT NULL, expires_at timestamptz NOT NULL,
 browser_key text, used_at timestamptz
);
CREATE INDEX pilot_expiry ON pilot_recovery(campaign_id,buyer_key,requested_at);
CREATE TABLE pilot_cancellations (
 id uuid PRIMARY KEY, order_id uuid NOT NULL REFERENCES pilot_orders(id), actor text NOT NULL,
 channel text NOT NULL, received_at timestamptz NOT NULL, recorded_at timestamptz NOT NULL DEFAULT now()
);
CREATE TRIGGER pilot_cancel_history BEFORE UPDATE OR DELETE ON pilot_cancellations FOR EACH ROW EXECUTE FUNCTION pilot_no_change();
GRANT SELECT,INSERT ON pilot_cancellations TO proovd_app;
GRANT SELECT,INSERT,UPDATE ON pilot_recovery TO proovd_app;
