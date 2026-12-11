import { Queue, Worker } from 'bullmq';
import Redis from 'ioredis';
import { calendarDate, slots } from '../../../shared/reading.js';
import { listPatientIds } from '../accounts/index.js';
import { countReadingsByPatient } from '../readings/index.js';
import { createToday } from '../../platform/dates.js';

const queueName = 'daily-reminders';
const schedulerId = 'previous-day-readings';

export function startDailyReminders({ pool, url, namespace, timeZone, log = console.log }) {
  const connection = new Redis(url, { maxRetriesPerRequest: null });
  const options = { connection, prefix: `${namespace}:jobs` };
  const queue = new Queue(queueName, options);
  const worker = new Worker(queueName, async job => {
    // Use the scheduled time so a delayed job still checks the intended day.
    const scheduledAt = new Date(job.opts.prevMillis ?? job.timestamp);
    const date = calendarDate(createToday(timeZone, () => scheduledAt)());
    date.setUTCDate(date.getUTCDate() - 1);
    const readingDate = date.toISOString().slice(0, 10);

    const [patientIds, rows] = await Promise.all([
      listPatientIds(pool, { beforeDate: readingDate, timeZone }),
      countReadingsByPatient(pool, readingDate)
    ]);
    const counts = new Map(rows.map(row => [row.patientId, row.count]));
    let reminders = 0;
    for (const patientId of patientIds) {
      const count = counts.get(patientId) ?? 0;
      if (count >= slots.length) continue;
      log('Daily reading reminder', { patientId, date: readingDate, count });
      reminders++;
    }
    return { date: readingDate, reminders };
  }, options);

  let closing = false;
  let lastErrorAt = 0;
  function reportError(error) {
    const now = Date.now();
    if (closing || now - lastErrorAt < 30_000) return;
    lastErrorAt = now;
    console.error('Daily reminders error:', error.code ?? error.name);
  }

  connection.on('error', reportError);
  queue.on('error', reportError);
  worker.on('error', reportError);
  worker.on('failed', (_job, error) => reportError(error));
  const scheduled = queue.upsertJobScheduler(schedulerId, { pattern: '5 0 * * *', tz: timeZone }, {
    name: 'check-previous-day',
    opts: {
      attempts: 3,
      backoff: { type: 'exponential', delay: 1000 },
      removeOnComplete: { count: 14 },
      removeOnFail: { count: 30 }
    }
  });
  scheduled.catch(reportError);

  return {
    queue,
    scheduled,
    async close() {
      closing = true;
      if (connection.status !== 'ready') connection.disconnect();
      try {
        await worker.close();
        await queue.close();
      } finally {
        connection.disconnect();
      }
    }
  };
}
