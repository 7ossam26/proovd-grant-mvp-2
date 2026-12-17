CREATE TABLE pilot_cases (
 id uuid PRIMARY KEY, payment uuid NOT NULL REFERENCES pilot_payments(id), data jsonb NOT NULL
);
CREATE INDEX pilot_case_payment ON pilot_cases(payment);
CREATE TABLE pilot_search (
 campaign uuid REFERENCES pilot_campaigns(id),actor text NOT NULL,lookup text NOT NULL,PRIMARY KEY(campaign,actor)
);
CREATE TABLE pilot_refunds (
 id uuid PRIMARY KEY,payment uuid NOT NULL REFERENCES pilot_payments(id),cause text NOT NULL,
 requested bigint NOT NULL,amount integer NOT NULL CHECK(amount>0),started bigint NOT NULL,posted bigint,
 provider text UNIQUE NOT NULL,UNIQUE(payment,cause)
);
GRANT SELECT,INSERT,UPDATE ON pilot_cases,pilot_search,pilot_refunds TO proovd_app;
