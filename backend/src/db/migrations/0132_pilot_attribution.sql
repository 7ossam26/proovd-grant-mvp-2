CREATE TABLE pilot_payers (
 product_id uuid REFERENCES pilot_products(id), buyer_key text NOT NULL, source text NOT NULL CHECK(source IN ('import','payment')),
 reference uuid NOT NULL, paid_at timestamptz NOT NULL, PRIMARY KEY(product_id,buyer_key)
);
CREATE TABLE pilot_placements (
 id uuid PRIMARY KEY, campaign_id uuid NOT NULL REFERENCES pilot_campaigns(id), creator text NOT NULL,
 code text NOT NULL UNIQUE, authorized_at timestamptz NOT NULL, invalidated_at timestamptz,
 UNIQUE(campaign_id,creator)
);
CREATE TABLE pilot_clicks (
 id uuid PRIMARY KEY, placement_id uuid NOT NULL REFERENCES pilot_placements(id),
 browser_key text NOT NULL, clicked_at timestamptz NOT NULL
);
CREATE INDEX pilot_last_click ON pilot_clicks(browser_key,clicked_at DESC);
GRANT SELECT,INSERT ON pilot_payers,pilot_clicks TO proovd_app;
GRANT SELECT,INSERT,UPDATE ON pilot_placements TO proovd_app;
