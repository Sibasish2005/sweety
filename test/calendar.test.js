import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createToday } from '../server/platform/dates.js';
import { reportPeriods } from '../server/modules/reports/index.js';
import { calendarDate, readingErrors } from '../shared/reading.js';

test('Calendar periods include the previous month across January and leap February', () => {
  assert.deepEqual(reportPeriods('2026-01-01').monthly, { start: '2025-12-01', end: '2025-12-31' });
  assert.deepEqual(reportPeriods('2024-03-01').monthly, { start: '2024-02-01', end: '2024-02-29' });
  assert.deepEqual(reportPeriods('2026-10-15').monthToDate, { start: '2026-10-01', end: '2026-10-15' });
  assert.equal(calendarDate('2026-02-29'), null);
  assert.equal(createToday('Asia/Kolkata', () => new Date('2026-10-14T20:00:00Z'))(), '2026-10-15');
});

test('Reading validation distinguishes an empty field, an invalid number, and valid limits', () => {
  const today = '2026-10-16';
  const reading = { date: today, slot: 'lunch' };
  assert.match(readingErrors({ ...reading, value: ' ' }, today).value, /Please enter/);
  for (const value of [39, 601, '100.5', '1e2', [], false, '100mg']) {
    assert.match(readingErrors({ ...reading, value }, today).value, /whole number/);
  }
  for (const value of ['40', 600]) assert.deepEqual(readingErrors({ ...reading, value }, today), {});
});
