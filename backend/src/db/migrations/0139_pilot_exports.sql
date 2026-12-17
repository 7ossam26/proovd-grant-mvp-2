CREATE TABLE pilot_exports(id uuid PRIMARY KEY,campaign uuid REFERENCES pilot_campaigns(id),actor text NOT NULL,exported_at timestamptz NOT NULL,row_count integer NOT NULL);
CREATE TRIGGER pilot_export_history BEFORE UPDATE OR DELETE ON pilot_exports FOR EACH ROW EXECUTE FUNCTION pilot_no_change();
GRANT SELECT,INSERT ON pilot_exports TO proovd_app;
