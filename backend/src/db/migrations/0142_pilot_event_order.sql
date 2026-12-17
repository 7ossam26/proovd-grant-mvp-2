-- UUIDs identify events but do not express their order. The campaign lock
-- serializes writes. Identity columns break ties within the same millisecond.
ALTER TABLE pilot_clicks ADD COLUMN click_sequence bigint GENERATED ALWAYS AS IDENTITY;
ALTER TABLE pilot_orders ADD COLUMN order_sequence bigint GENERATED ALWAYS AS IDENTITY;
CREATE INDEX pilot_click_sequence ON pilot_clicks (browser_key,placement_id,clicked_at DESC,click_sequence DESC);
CREATE INDEX pilot_order_sequence ON pilot_orders (campaign_id,browser_key,created_at DESC,order_sequence DESC);
