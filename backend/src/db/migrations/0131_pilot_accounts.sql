CREATE TABLE pilot_accounts (
 campaign_id uuid PRIMARY KEY REFERENCES pilot_campaigns(id), owner_id text NOT NULL,
 request_id uuid NOT NULL UNIQUE, route text NOT NULL, mode text NOT NULL CHECK(mode IN ('synthetic','test','live')),
 account_ref text, state_digest text UNIQUE, created_at timestamptz NOT NULL,
 checked_at timestamptz, facts jsonb
);
CREATE UNIQUE INDEX pilot_account_binding ON pilot_accounts(mode,account_ref,campaign_id);
GRANT SELECT,INSERT,UPDATE ON pilot_accounts TO proovd_app;
