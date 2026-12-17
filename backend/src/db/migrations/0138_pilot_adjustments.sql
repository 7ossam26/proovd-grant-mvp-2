CREATE TABLE pilot_adjustments (
 id uuid PRIMARY KEY REFERENCES pilot_refunds(id),payment uuid NOT NULL REFERENCES pilot_payments(id),
 protected boolean NOT NULL,credit integer NOT NULL, reduction integer NOT NULL, data jsonb NOT NULL
);
CREATE TABLE pilot_invoices (
 id uuid PRIMARY KEY,campaign uuid NOT NULL REFERENCES pilot_campaigns(id),reference text UNIQUE NOT NULL,
 data jsonb NOT NULL
);
GRANT SELECT,INSERT,UPDATE ON pilot_adjustments,pilot_invoices TO proovd_app;
