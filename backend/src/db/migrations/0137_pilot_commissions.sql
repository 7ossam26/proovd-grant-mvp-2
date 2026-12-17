CREATE TABLE pilot_commissions (
 id uuid PRIMARY KEY,campaign uuid NOT NULL REFERENCES pilot_campaigns(id),creator text NOT NULL,
 earned bigint NOT NULL,amount integer NOT NULL CHECK(amount>0),data jsonb NOT NULL
);
CREATE INDEX pilot_earnings ON pilot_commissions(campaign,creator);
CREATE TABLE pilot_credit_requests (
 id uuid PRIMARY KEY,campaign uuid NOT NULL REFERENCES pilot_campaigns(id),creator text NOT NULL,data jsonb NOT NULL
);
GRANT SELECT,INSERT,UPDATE ON pilot_commissions,pilot_credit_requests TO proovd_app;
