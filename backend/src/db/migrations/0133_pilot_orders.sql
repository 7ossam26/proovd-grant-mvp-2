CREATE TABLE pilot_orders (
 id uuid PRIMARY KEY, campaign_id uuid NOT NULL REFERENCES pilot_campaigns(id),
 product_id uuid NOT NULL REFERENCES pilot_products(id), browser_key text NOT NULL,
 buyer_key text NOT NULL, offer_id uuid NOT NULL, policy_id uuid NOT NULL,
 FOREIGN KEY (offer_id,campaign_id) REFERENCES pilot_snapshots(id,campaign_id),
 FOREIGN KEY (policy_id,campaign_id) REFERENCES pilot_snapshots(id,campaign_id),
 state text NOT NULL CHECK(state IN ('quoted','unknown','declined','paid','expired')),
 data jsonb NOT NULL, created_at timestamptz NOT NULL, paid_at timestamptz
);
CREATE INDEX pilot_purchase_lookup ON pilot_orders(product_id,buyer_key);
CREATE INDEX pilot_checkout_session ON pilot_orders(campaign_id,browser_key,created_at DESC);
CREATE UNIQUE INDEX pilot_uncertain ON pilot_orders(product_id,buyer_key) WHERE state='unknown';
CREATE TABLE pilot_payments (
 id uuid PRIMARY KEY, order_id uuid NOT NULL REFERENCES pilot_orders(id),
 period integer NOT NULL CHECK(period>=0), account_ref text NOT NULL,
 provider_id text NOT NULL UNIQUE, status text NOT NULL CHECK(status IN ('paid','declined','unknown')),
 subtotal integer NOT NULL CHECK(subtotal>0), tax integer NOT NULL CHECK(tax>=0),
 fee integer NOT NULL, commission integer NOT NULL, processing integer NOT NULL,
 creator text, evidence jsonb NOT NULL, occurred_at timestamptz NOT NULL,
 CHECK(fee>=commission AND commission>=0 AND fee<=subtotal),
 CHECK(period=0 OR fee=0)
);
CREATE UNIQUE INDEX pilot_paid_period ON pilot_payments(order_id,period) WHERE status='paid';
GRANT SELECT,INSERT,UPDATE ON pilot_orders,pilot_payments TO proovd_app;
