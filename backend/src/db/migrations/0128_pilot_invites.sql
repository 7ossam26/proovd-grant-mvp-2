CREATE TABLE pilot_claims (
 seller text PRIMARY KEY, founder_id text NOT NULL REFERENCES "user"(id),
 claimed_at timestamptz NOT NULL DEFAULT now()
);
CREATE TRIGGER pilot_owner BEFORE UPDATE OR DELETE ON pilot_claims FOR EACH ROW EXECUTE FUNCTION pilot_no_change();
CREATE TABLE pilot_outbox (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),recipient text NOT NULL, kind text NOT NULL,
 reference text NOT NULL, body text NOT NULL, synthetic boolean NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(), sent_at timestamptz,
 UNIQUE(recipient,kind,reference)
);
GRANT SELECT,INSERT ON pilot_claims TO proovd_app;
GRANT SELECT,INSERT,UPDATE ON pilot_outbox TO proovd_app;
CREATE FUNCTION pilot_frozen() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF OLD.rules_version<>'legacy' AND (NEW.status<>OLD.status OR NEW.rules_version<>OLD.rules_version) THEN
 RAISE EXCEPTION 'retired workflow';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER pilot_freeze BEFORE UPDATE ON campaigns FOR EACH ROW EXECUTE FUNCTION pilot_frozen();
