import { Router } from 'express';
import { calendarDate } from '../../../shared/reading.js';
import { selectedDate } from '../../platform/dates.js';

export { createReportCache, withReportCache } from './cache.js';

const iso = date => date.toISOString().slice(0, 10);

export function reportPeriods(date) {
  const first = calendarDate(date);
  first.setUTCDate(1);
  const previousStart = new Date(first);
  previousStart.setUTCMonth(previousStart.getUTCMonth() - 1);
  const previousEnd = new Date(first);
  previousEnd.setUTCDate(0);
  return {
    daily: { start: date, end: date },
    monthToDate: { start: iso(first), end: date },
    monthly: { start: iso(previousStart), end: iso(previousEnd) }
  };
}

function dailyStats(readings) {
  const values = readings.map(reading => reading.value);
  const count = values.length;
  if (!count) return { count, highest: null, lowest: null, average: null };
  return {
    count,
    highest: Math.max(...values),
    lowest: Math.min(...values),
    average: Math.round(values.reduce((sum, value) => sum + value, 0) * 10 / count) / 10
  };
}

export function reportRoutes({ today, readSummary }) {
  const router = Router();
  router.get('/', async (req, res) => {
    const currentDate = today();
    const date = selectedDate(req.query.date ?? currentDate, currentDate);
    const periods = reportPeriods(date);
    const { daily, monthToDate, monthly } = periods;
    const { dailyReadings: readings, current, previous } = await readSummary(req.session.patientId, {
      date, currentMonthStart: monthToDate.start, previousMonthStart: monthly.start
    });
    res.json({
      daily: { ...daily, ...dailyStats(readings), readings },
      monthToDate: { ...monthToDate, ...current },
      monthly: { ...monthly, ...previous }
    });
  });
  return router;
}
