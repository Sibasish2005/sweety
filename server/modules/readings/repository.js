import { slots } from '../../../shared/reading.js';

const fields = 'id, to_char(reading_date, \'YYYY-MM-DD\') AS date, slot, value, version';
const slotOrder = slots.map(slot => slot.id);

export async function listReadings(db, patientId, date) {
  const { rows } = await db.query(
    `SELECT ${fields} FROM readings
     WHERE patient_id = $1 AND reading_date = $2
     ORDER BY array_position($3::text[], slot)`,
    [patientId, date, slotOrder]
  );
  return rows;
}

export async function findReading(db, patientId, id) {
  const { rows: [reading] } = await db.query(
    `SELECT ${fields} FROM readings WHERE patient_id = $1 AND id = $2`, [patientId, id]
  );
  return reading;
}

export async function insertReading(db, patientId, { date, slot, value }) {
  const { rows: [reading] } = await db.query(
    `INSERT INTO readings (patient_id, reading_date, slot, value)
     VALUES ($1, $2, $3, $4) RETURNING ${fields}`, [patientId, date, slot, value]
  );
  return reading;
}

export async function updateReading(db, patientId, id, { date, slot, value, version }) {
  const params = [patientId, date, slot, value, id];
  const versionClause = version === undefined ? '' : ' AND version = $6';
  if (version !== undefined) params.push(version);
  const { rows: [reading] } = await db.query(
    `UPDATE readings SET reading_date = $2, slot = $3, value = $4, version = version + 1
     WHERE patient_id = $1 AND id = $5${versionClause} RETURNING ${fields}`, params
  );
  return reading;
}

export async function deleteReading(db, patientId, id) {
  const result = await db.query('DELETE FROM readings WHERE patient_id = $1 AND id = $2', [patientId, id]);
  return result.rowCount > 0;
}

export async function addDemoReadings(db, patientId, readings) {
  for (const reading of readings) {
    await db.query(
      `INSERT INTO readings (patient_id, reading_date, slot, value)
       VALUES ($1, $2, $3, $4) ON CONFLICT (patient_id, reading_date, slot) DO NOTHING`, [patientId, ...reading]
    );
  }
}

export async function readReadingRevision(db, patientId) {
  const { rows: [reading] } = await db.query(
    'SELECT revision::text FROM reading_revisions WHERE patient_id = $1', [patientId]
  );
  return reading?.revision ?? '0';
}

export async function countReadingsByPatient(db, date) {
  const { rows } = await db.query(
    `SELECT patient_id AS "patientId", count(*)::int AS count
     FROM readings WHERE reading_date = $1 GROUP BY patient_id`, [date]
  );
  return rows;
}

export async function readReadingSummary(db, patientId, { date, currentMonthStart, previousMonthStart }) {
  // PostgreSQL has no year zero. For January 0001 the previous period has no stored data.
  const start = previousMonthStart.startsWith('0000') ? '0001-01-01' : previousMonthStart;
  const { rows: [summary] } = await db.query(
    `SELECT count(*) FILTER (WHERE reading_date >= $2)::int AS current_count,
            max(value) FILTER (WHERE reading_date >= $2) AS current_highest,
            min(value) FILTER (WHERE reading_date >= $2) AS current_lowest,
            round(avg(value) FILTER (WHERE reading_date >= $2), 1)::float8 AS current_average,
            count(*) FILTER (WHERE reading_date < $2)::int AS prior_count,
            max(value) FILTER (WHERE reading_date < $2) AS prior_highest,
            min(value) FILTER (WHERE reading_date < $2) AS prior_lowest,
            round(avg(value) FILTER (WHERE reading_date < $2), 1)::float8 AS prior_average,
            coalesce(json_agg(json_build_object(
              'id', id, 'date', to_char(reading_date, 'YYYY-MM-DD'), 'slot', slot, 'value', value, 'version', version
            ) ORDER BY array_position($5::text[], slot))
            FILTER (WHERE reading_date = $4::date), '[]'::json) AS daily_readings
     FROM readings WHERE patient_id = $1 AND reading_date BETWEEN $3 AND $4`,
    [patientId, currentMonthStart, start, date, slotOrder]
  );
  return {
    dailyReadings: summary.daily_readings,
    current: {
      count: summary.current_count, highest: summary.current_highest,
      lowest: summary.current_lowest, average: summary.current_average
    },
    previous: {
      count: summary.prior_count, highest: summary.prior_highest,
      lowest: summary.prior_lowest, average: summary.prior_average
    }
  };
}
