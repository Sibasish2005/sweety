ALTER TABLE readings ADD COLUMN version integer NOT NULL DEFAULT 1;
ALTER TABLE patients ADD COLUMN created_at timestamptz NOT NULL DEFAULT now();
