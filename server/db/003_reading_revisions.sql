CREATE TABLE reading_revisions (
  patient_id integer PRIMARY KEY REFERENCES patients (id) ON DELETE CASCADE,
  revision bigint NOT NULL
);

CREATE FUNCTION advance_reading_revision() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO reading_revisions (patient_id, revision)
  VALUES (CASE WHEN TG_OP = 'DELETE' THEN OLD.patient_id ELSE NEW.patient_id END, 1)
  ON CONFLICT (patient_id) DO UPDATE
    SET revision = reading_revisions.revision + 1;

  IF TG_OP = 'UPDATE' AND OLD.patient_id <> NEW.patient_id THEN
    INSERT INTO reading_revisions (patient_id, revision)
    VALUES (OLD.patient_id, 1)
    ON CONFLICT (patient_id) DO UPDATE
      SET revision = reading_revisions.revision + 1;
  END IF;
  RETURN NULL;
END;
$$;

CREATE TRIGGER readings_advance_revision
AFTER INSERT OR UPDATE OR DELETE ON readings
FOR EACH ROW EXECUTE FUNCTION advance_reading_revision();
