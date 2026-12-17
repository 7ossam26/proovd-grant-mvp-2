CREATE TABLE pilot_inventory (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), campaign_id uuid NOT NULL REFERENCES pilot_campaigns(id),
 plan_id uuid NOT NULL, secret text NOT NULL, fingerprint text NOT NULL UNIQUE,
 assigned uuid UNIQUE REFERENCES pilot_orders(id), consumed_at timestamptz, CHECK(consumed_at IS NULL OR assigned IS NOT NULL)
);
CREATE INDEX pilot_available ON pilot_inventory(campaign_id,plan_id) WHERE assigned IS NULL;
CREATE TABLE pilot_access_cases (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),order_id uuid UNIQUE NOT NULL REFERENCES pilot_orders(id),
 opened_at timestamptz NOT NULL, retries integer NOT NULL DEFAULT 0, resolved_at timestamptz,
 actor text
);
GRANT SELECT,INSERT,UPDATE ON pilot_inventory,pilot_access_cases TO proovd_app;
