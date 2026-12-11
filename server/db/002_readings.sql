CREATE TABLE readings (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  patient_id integer NOT NULL REFERENCES patients (id),
  reading_date date NOT NULL,
  slot text NOT NULL CHECK (slot IN ('morning', 'breakfast', 'lunch', 'dinner')),
  value integer NOT NULL CHECK (value BETWEEN 40 AND 600),
  CONSTRAINT readings_patient_date_slot UNIQUE (patient_id, reading_date, slot)
);
