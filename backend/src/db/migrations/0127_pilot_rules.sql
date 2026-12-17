-- A separate namespace keeps the legacy charge/launch queues and their FKs
-- incapable of targeting a new pilot id. Never derive identity from a URL.
ALTER TABLE campaigns ADD COLUMN rules_version text NOT NULL DEFAULT 'legacy'
 CHECK (rules_version IN ('legacy','review','superseded'));
CREATE TABLE pilot_products (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 seller text NOT NULL, name text NOT NULL, synthetic boolean NOT NULL DEFAULT false,
 UNIQUE(id,seller)
);
CREATE TABLE pilot_campaigns (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 product_id uuid NOT NULL, seller text NOT NULL,
 FOREIGN KEY(product_id,seller) REFERENCES pilot_products(id,seller),
 predecessor uuid UNIQUE REFERENCES campaigns(id),
 rules_version integer NOT NULL DEFAULT 10 CHECK(rules_version=10),
 stage text NOT NULL DEFAULT 'setup' CHECK(stage IN ('setup','paid','ready','live','replacement','referrals','closed','archived')),
 revision integer NOT NULL DEFAULT 0,
 data jsonb NOT NULL DEFAULT '{}', clock_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX pilot_seller ON pilot_campaigns(seller);
CREATE TABLE pilot_events (
 campaign_id uuid NOT NULL REFERENCES pilot_campaigns(id), revision integer NOT NULL,
 request_id uuid NOT NULL, actor text NOT NULL, role text NOT NULL,
 kind text NOT NULL, occurred_at timestamptz NOT NULL,
 recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 evidence jsonb NOT NULL DEFAULT '{}',
 PRIMARY KEY(campaign_id,revision), UNIQUE(campaign_id,request_id)
);
CREATE FUNCTION pilot_no_change() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'immutable pilot record'; END $$;
CREATE TRIGGER pilot_history BEFORE UPDATE OR DELETE ON pilot_events FOR EACH ROW EXECUTE FUNCTION pilot_no_change();
CREATE TRIGGER pilot_identity BEFORE UPDATE OF product_id,seller,rules_version,predecessor,id ON pilot_campaigns FOR EACH ROW EXECUTE FUNCTION pilot_no_change();
CREATE TRIGGER pilot_product_identity BEFORE UPDATE OF id,seller,synthetic ON pilot_products FOR EACH ROW EXECUTE FUNCTION pilot_no_change();
GRANT SELECT,INSERT,UPDATE ON pilot_campaigns,pilot_products TO proovd_app;
GRANT SELECT,INSERT ON pilot_events TO proovd_app;

-- Conservatively keep every signed/financial record in place. Isolate ambiguous
-- listing setups for an operator. Unclaimed drafts require a fresh invitation.
CREATE TEMP TABLE pilot_import ON COMMIT DROP AS
SELECT c.id,gen_random_uuid() product_id,c.status,
 coalesce(p.claimed_user_id,'prospect:'||p.id) seller,
 coalesce(d.override_product,p.product_name,'Product') name,
 jsonb_strip_nulls(jsonb_build_object('problem',nullif(trim(v.problem_text),''),
 'solution',nullif(trim(v.solution_text),''),'suggestedSite',coalesce(d.override_website,p.product_url))) answers
FROM campaigns c JOIN campaign_drafts d ON d.campaign_id=c.id
JOIN founder_prospects p ON p.id=d.prospect_id LEFT JOIN campaign_vetting v ON v.campaign_id=c.id
WHERE c.archived_at IS NULL AND c.listing_paid_at IS NULL AND d.anonymised_at IS NULL AND d.status NOT IN ('revoked','expired')
 AND c.status IN ('invited_draft','vetting_submitted','account_claimed','stripe_onboarding_pending','listing_fee_pending')
 AND NOT EXISTS(SELECT FROM listing_fee_payments WHERE campaign_id=c.id)
 AND NOT EXISTS(SELECT FROM reservations WHERE campaign_id=c.id)
 AND NOT EXISTS(SELECT FROM association_compensation_agreements WHERE campaign_id=c.id)
 AND NOT EXISTS(SELECT FROM creator_payment_funding_attempts WHERE campaign_id=c.id)
 AND NOT EXISTS(SELECT FROM campaign_payment_flags WHERE campaign_id=c.id)
 AND NOT EXISTS(SELECT FROM provider_objects WHERE campaign_id=c.id);
UPDATE campaigns SET rules_version='review' WHERE id IN (SELECT id FROM pilot_import WHERE status='listing_fee_pending');
DELETE FROM pilot_import WHERE status='listing_fee_pending';
INSERT INTO pilot_products(id,seller,name) SELECT product_id,seller,name FROM pilot_import;
INSERT INTO pilot_campaigns(product_id,seller,predecessor,data) SELECT product_id,seller,id,answers FROM pilot_import;
UPDATE campaigns SET rules_version='superseded',archived_at=now(),archived_reason='pilot_successor',archived_by='system:0127'
 WHERE id IN (SELECT id FROM pilot_import);
