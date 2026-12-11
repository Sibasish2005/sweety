import { createPool, transaction } from './platform/db.js';
import { createToday } from './platform/dates.js';
import { getOrCreateDemoPatient, lockPatient } from './modules/accounts/index.js';
import { addDemoReadings } from './modules/readings/index.js';
import { reportPeriods } from './modules/reports/index.js';

const today = createToday(process.env.APP_TIME_ZONE || 'Asia/Kolkata')();
const { monthToDate, monthly } = reportPeriods(today);
const sample = [
  [today, 'morning', 101], [today, 'breakfast', 137], [today, 'lunch', 119],
  [monthToDate.start, 'dinner', 124],
  [monthly.start, 'morning', 96], [monthly.start, 'lunch', 129],
  [monthly.end, 'morning', 99], [monthly.end, 'dinner', 141]
];
const pool = createPool(process.env.DATABASE_URL);
try {
  await transaction(pool, async db => {
    const id = await getOrCreateDemoPatient(db, {
      name: 'Avery Patel', email: process.env.DEMO_EMAIL, password: process.env.DEMO_PASSWORD
    });
    await lockPatient(db, id);
    await addDemoReadings(db, id, sample);
  });
  console.log('Demo account and readings are ready.');
} finally {
  await pool.end();
}
