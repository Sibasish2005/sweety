import { Router } from 'express';
import { readingErrors, slots } from '../../../shared/reading.js';
import { transaction } from '../../platform/db.js';
import { HttpError } from '../../platform/http.js';
import { selectedDate } from '../../platform/dates.js';
import { lockPatient } from '../accounts/index.js';
import { deleteReading, findReading, insertReading, listReadings, updateReading } from './repository.js';

function missingReading() {
  return new HttpError(404, 'Reading not found.');
}

async function getReading(db, patientId, id) {
  const reading = await findReading(db, patientId, id);
  if (!reading) throw missingReading();
  return reading;
}

function duplicateSlot(slot) {
  const label = slots.find(entry => entry.id === slot).label;
  const article = slot === 'morning' ? 'a' : 'an';
  return new HttpError(409, `You already have ${article} ${label} reading for this date.`, 'slot');
}

async function saveReading(pool, patientId, input, today, id) {
  const body = input ?? {};
  const [problem] = Object.entries(readingErrors(body, today));
  if (problem) throw new HttpError(400, problem[1], problem[0]);
  const { date, slot, value, version } = body;
  if (id && version !== undefined && (!Number.isInteger(version) || version < 1)) {
    throw new HttpError(400, 'Invalid reading version.');
  }

  try {
    return await transaction(pool, async db => {
      // Give concurrent changes for one patient the same order as the slot checks.
      await lockPatient(db, patientId);
      if (id) {
        const existing = await getReading(db, patientId, id);
        if (version !== undefined && existing.version !== version) {
          throw new HttpError(
            409,
            `This reading was updated to ${existing.value} mg/dl on ${existing.date} in another tab. Review the latest value before saving.`,
            'form',
            { currentReading: existing }
          );
        }
      }
      const readings = (await listReadings(db, patientId, date)).filter(reading => reading.id !== id);
      if (readings.length >= slots.length) {
        throw new HttpError(409, 'You can add only 4 readings per day.', 'slot');
      }
      if (readings.some(reading => reading.slot === slot)) throw duplicateSlot(slot);

      const values = { date, slot, value: Number(value), version };
      const reading = id
        ? await updateReading(db, patientId, id, values)
        : await insertReading(db, patientId, values);
      if (!reading) throw missingReading();
      return reading;
    });
  } catch (error) {
    if (error.constraint === 'readings_patient_date_slot') throw duplicateSlot(slot);
    throw error;
  }
}

export function readingRoutes(pool, today) {
  const router = Router();
  router.param('id', (req, _res, next, value) => {
    if (!/^[1-9][0-9]*$/.test(value) || Number(value) > 2147483647) throw missingReading();
    req.readingId = Number(value);
    next();
  });
  router.get('/', async (req, res) => {
    const currentDate = today();
    const date = selectedDate(req.query.date ?? currentDate, currentDate);
    res.json({ readings: await listReadings(pool, req.session.patientId, date) });
  });
  router.get('/:id', async (req, res) => {
    res.json({ reading: await getReading(pool, req.session.patientId, req.readingId) });
  });
  router.post('/', async (req, res) => {
    const reading = await saveReading(pool, req.session.patientId, req.body, today());
    res.status(201).json({ reading });
  });
  router.patch('/:id', async (req, res) => {
    const reading = await saveReading(pool, req.session.patientId, req.body, today(), req.readingId);
    res.json({ reading });
  });
  router.delete('/:id', async (req, res) => {
    const patientId = req.session.patientId;
    const deleted = await transaction(pool, async db => {
      await lockPatient(db, patientId);
      return deleteReading(db, patientId, req.readingId);
    });
    if (!deleted) throw missingReading();
    res.status(204).end();
  });
  return router;
}
