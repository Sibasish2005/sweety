import assert from 'node:assert/strict';
import { once } from 'node:events';
import { randomUUID } from 'node:crypto';
import { setTimeout } from 'node:timers/promises';
import { test } from 'node:test';
import Redis from 'ioredis';
import { createApp } from '../server/app.js';
import { migrate } from '../server/migrate.js';
import { createPool } from '../server/platform/db.js';
import { createReportCache } from '../server/modules/reports/index.js';
import { startDailyReminders } from '../server/modules/reminders/index.js';

const dbUrl = process.env.TEST_DATABASE_URL;
const redisUrl = process.env.TEST_REDIS_URL;

test('Redis reports and BullMQ reminders', {
  skip: !(dbUrl && redisUrl) && 'Set TEST_DATABASE_URL and TEST_REDIS_URL.',
  timeout: 20_000
}, async t => {
  const namespace = `sweety_bonus_${randomUUID().replaceAll('-', '')}`;
  const admin = createPool(dbUrl);
  const db = new URL(dbUrl);
  db.searchParams.set('options', `-c search_path=${namespace}`);
  const pool = createPool(db.href);
  const redis = new Redis(redisUrl, { maxRetriesPerRequest: 1 });
  const cache = createReportCache(redisUrl, namespace);
  let server;
  let restartServer;
  let reminders;
  t.after(async () => {
    await reminders?.close();
    await restartServer?.stop();
    await server?.stop();
    cache.close();
    // This Redis namespace belongs to this test run.
    let cursor = '0';
    do {
      const [next, keys] = await redis.scan(cursor, 'MATCH', `${namespace}:*`);
      if (keys.length) await redis.del(...keys);
      cursor = next;
    } while (cursor !== '0');
    redis.disconnect();
    await pool.end();
    await admin.query(`DROP SCHEMA IF EXISTS ${namespace} CASCADE`);
    await admin.end();
  });

  await redis.ping();
  await admin.query(`CREATE SCHEMA ${namespace}`);
  await migrate(pool);
  const sessionSecret = randomUUID();
  const clock = () => new Date('2026-10-16T10:00:00Z');
  let cacheHits = 0;
  const instrumentedCache = {
    async get(key) {
      const summary = await cache.get(key);
      if (summary !== null) cacheHits++;
      return summary;
    },
    set: cache.set
  };
  async function startServer(reportCache) {
    const app = createApp({ pool, sessionSecret, clock, reportCache });
    const listener = app.listen(0, '127.0.0.1');
    await once(listener, 'listening');
    return {
      base: `http://127.0.0.1:${listener.address().port}/api`,
      async stop() {
        await new Promise((resolve, reject) => listener.close(error => error ? reject(error) : resolve()));
        await app.locals.closePatientSession();
      }
    };
  }
  server = await startServer(instrumentedCache);
  const date = '2026-10-15';
  const reading = { date, slot: 'lunch', value: 100 };
  const password = 'synthetic demo password';
  async function request(path, { method = 'GET', cookie, body, base = server.base } = {}) {
    return fetch(base + path, {
      method,
      headers: { 'Content-Type': 'application/json', ...(cookie && { cookie }) },
      body: method === 'GET' ? undefined : JSON.stringify(body ?? {})
    });
  }
  async function register(name) {
    const account = { name, email: `${name.toLowerCase()}@example.test`, password };
    assert.equal((await request('/auth/register', { method: 'POST', body: account })).status, 201);
    const response = await request('/auth/login', { method: 'POST', body: account });
    assert.equal(response.status, 200);
    return { id: (await response.json()).patient.id, cookie: response.headers.get('set-cookie').split(';')[0] };
  }
  const alice = await register('Alice');
  const bob = await register('Bob');
  const casey = await register('Casey');

  async function daily(user) {
    const response = await request(`/reports?date=${date}`, { cookie: user.cookie });
    assert.equal(response.status, 200);
    return (await response.json()).daily;
  }
  async function change(user, method, body, id) {
    const response = await request(id ? `/readings/${id}` : '/readings', {
      cookie: user.cookie, method, body
    });
    assert.equal(response.status, { POST: 201, PATCH: 200, DELETE: 204 }[method]);
    if (method !== 'DELETE') return (await response.json()).reading;
  }

  await t.test('Sessions persist and reports remain available without Redis', async () => {
    restartServer = await startServer();
    const response = await request('/auth/me', { cookie: alice.cookie, base: restartServer.base });
    assert.equal(response.status, 200);
    assert.equal((await response.json()).patient.id, alice.id);
    assert.equal((await request(`/reports?date=${date}`, {
      cookie: alice.cookie, base: restartServer.base
    })).status, 200);
  });

  await t.test('Cache hits, patient isolation, and invalidation after add, edit, and delete', async () => {
    assert.equal((await daily(alice)).count, 0);
    assert.equal((await daily(alice)).count, 0);
    assert.equal(cacheHits, 1);
    const nextDay = '/reports?date=2026-10-16';
    const monthToDateCount = async () => {
      const response = await request(nextDay, { cookie: alice.cookie });
      assert.equal(response.status, 200);
      return (await response.json()).monthToDate.count;
    };
    assert.equal(await monthToDateCount(), 0);

    const saved = await change(alice, 'POST', reading);
    assert.equal((await daily(alice)).average, 100);
    assert.equal(await monthToDateCount(), 1);
    assert.equal((await daily(bob)).count, 0);
    await change(alice, 'PATCH', { ...reading, value: 130 }, saved.id);
    assert.equal((await daily(alice)).average, 130);
    await change(alice, 'DELETE', undefined, saved.id);
    assert.equal((await daily(alice)).count, 0);
    assert.equal(cacheHits, 1);
    await change(alice, 'POST', reading);
    for (const slot of ['morning', 'breakfast', 'lunch', 'dinner']) {
      await change(bob, 'POST', { ...reading, slot });
    }
    cache.close();
    assert.equal((await daily(bob)).count, 4);
  });

  await t.test('A real BullMQ worker logs patients with zero or fewer than four readings', async () => {
    await pool.query("UPDATE patients SET created_at = '2026-10-15T06:00:00Z'");
    await pool.query(
      "INSERT INTO patients (name, email, password_hash, created_at) VALUES ('Dana', 'dana@example.test', 'unused', '2026-10-16T06:00:00Z')"
    );
    const logs = [];
    reminders = startDailyReminders({
      pool, url: redisUrl, namespace, timeZone: 'Asia/Kolkata', log: (_message, entry) => logs.push(entry)
    });
    await reminders.scheduled;
    const schedule = await reminders.queue.getJobScheduler('previous-day-readings');
    assert.equal(schedule.pattern, '5 0 * * *');
    assert.equal(schedule.tz, 'Asia/Kolkata');

    // This instant is 00:05 on 16 October in Asia/Kolkata.
    const job = await reminders.queue.add('check-previous-day', {}, { timestamp: Date.parse('2026-10-15T18:35:00Z') });
    let completed;
    for (let attempt = 0; attempt < 50; attempt++) {
      completed = await reminders.queue.getJob(job.id);
      if (completed?.finishedOn) break;
      await setTimeout(100);
    }
    assert.equal(await completed.getState(), 'completed');
    assert.deepEqual(completed.returnvalue, { date, reminders: 2 });
    assert.deepEqual(logs, [
      { patientId: alice.id, date, count: 1 }, { patientId: casey.id, date, count: 0 }
    ]);
  });
});
