CREATE TABLE pilot_access_keys (
 fingerprint text PRIMARY KEY,
 purpose text NOT NULL CHECK(purpose IN ('purchase','trial'))
);
--> statement-breakpoint
INSERT INTO pilot_access_keys SELECT fingerprint,'purchase' FROM pilot_inventory;
--> statement-breakpoint
GRANT SELECT,INSERT ON pilot_access_keys TO proovd_app;
