import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { test } from 'node:test';
import bcrypt from 'bcrypt';
import { createApp } from '../server/app.js';
import { createPool } from '../server/platform/db.js';
import { migrate } from '../server/migrate.js';

function browser(base) {
  let cookie;
  return async (path, method = 'GET', data) => {
    const headers = {};
    if (cookie) headers.cookie = cookie;
    if (method !== 'GET') headers['Content-Type'] = 'application/json';
    const res = await fetch(`${base}/api${path}`, {
      method, headers, body: method === 'GET' ? undefined : JSON.stringify(data ?? {})
    });
    const signedCookie = res.headers.get('set-cookie');
    if (signedCookie) cookie = signedCookie.split(';')[0];
    return { status: res.status, body: res.status === 204 ? null : await res.json(), signedCookie };
  };
}

const databaseUrl = process.env.TEST_DATABASE_URL;
test('Sweety API with PostgreSQL', { skip: !databaseUrl && 'Set TEST_DATABASE_URL to run PostgreSQL tests.' }, async t => {
  const admin = createPool(databaseUrl);
  const schema = `sweety_test_${randomUUID().replaceAll('-', '')}`;
  await admin.query(`CREATE SCHEMA ${schema}`);
  t.after(async () => {
    await admin.query(`DROP SCHEMA ${schema} CASCADE`);
    await admin.end();
  });
  const url = new URL(databaseUrl);
  url.searchParams.set('options', `-c search_path=${schema}`);
  const pool = createPool(url.href);
  await migrate(pool);
  await migrate(pool);
  const app = createApp({
    pool, sessionSecret: randomUUID(), clock: () => new Date('2026-10-16T10:00:00Z')
  });
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(async () => {
    await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    await app.locals.closePatientSession();
    await pool.end();
  });
  const base = `http://127.0.0.1:${server.address().port}`;
  const alice = browser(base);
  const bob = browser(base);
  const anon = browser(base);
  const date = '2026-10-15';
  const reading = { date, slot: 'lunch', value: '104' };
  const password = 'a test password';
  const missing = { status: 404, body: { error: 'Reading not found.' }, signedCookie: null };
  let aliceReading;

  await t.test('Accounts use bcrypt and private routes require a session', async () => {
    for (const path of ['/auth/me', '/readings', '/reports']) assert.equal((await anon(path)).status, 401);
    assert.equal((await alice('/auth/register', 'POST', { name: 'Alice', email: ' ALICE@example.test ', password })).status, 201);
    assert.equal((await alice('/auth/register', 'POST', { name: 'Alice', email: 'alice@example.test', password })).status, 409);
    const { rows: [stored] } = await pool.query('SELECT password_hash FROM patients WHERE email = $1', ['alice@example.test']);
    assert.match(stored.password_hash, /^\$2[aby]\$/);
    assert.ok(await bcrypt.compare(password, stored.password_hash));
    assert.equal((await alice('/auth/login', 'POST', { email: 'alice@example.test', password: 'wrong password' })).status, 401);
    const login = await alice('/auth/login', 'POST', { email: 'ALICE@example.test', password });
    assert.deepEqual(login.body.patient, { id: login.body.patient.id, name: 'Alice', email: 'alice@example.test' });
    assert.match(login.signedCookie, /HttpOnly.*SameSite=Lax/);
    assert.equal((await alice('/auth/me')).body.patient.name, 'Alice');
    assert.equal((await bob('/auth/register', 'POST', { name: 'Bob', email: 'bob@example.test', password })).status, 201);
    assert.equal((await bob('/auth/login', 'POST', { email: 'bob@example.test', password })).status, 200);
  });

  await t.test('Reading errors apply to input, concurrent additions, and full days', async () => {
    for (const [changes, field, message] of [
      [{ value: '' }, 'value', 'Please enter a glucose value.'],
      [{ value: 100.5 }, 'value', 'Enter a whole number from 40 to 600 mg/dl.'],
      [{ value: 601 }, 'value', 'Enter a whole number from 40 to 600 mg/dl.'],
      [{ date: '2026-02-30' }, 'date', 'Enter a valid date.'],
      [{ date: '2026-10-17' }, 'date', 'Date cannot be in the future.'],
      [{ slot: 'other' }, 'slot', 'Select one of the four time slots.']
    ]) {
      const result = await alice('/readings', 'POST', { ...reading, ...changes });
      assert.equal(result.status, 400);
      assert.deepEqual(result.body, { error: message, field });
    }
    const concurrent = await Promise.all(Array.from({ length: 2 }, () => alice('/readings', 'POST', reading)));
    assert.deepEqual(concurrent.map(result => result.status).sort(), [201, 409]);
    aliceReading = concurrent.find(result => result.status === 201).body.reading;
    assert.match(concurrent.find(result => result.status === 409).body.error, /After lunch/);
    assert.equal((await alice(`/readings?date=${date}`)).body.readings.length, 1);
    for (const slot of ['morning', 'breakfast', 'dinner']) {
      assert.equal((await alice('/readings', 'POST', { ...reading, slot })).status, 201);
    }
    assert.match((await alice('/readings', 'POST', reading)).body.error, /only 4/);
    assert.equal((await alice(`/readings/${aliceReading.id}`, 'PATCH', { ...reading, value: 600 })).status, 200);
    const other = (await alice('/readings', 'POST', { ...reading, date: '2026-10-16', value: 40 })).body.reading;
    assert.match((await alice(`/readings/${other.id}`, 'PATCH', reading)).body.error, /only 4/);
    assert.equal((await alice(`/readings/${other.id}`)).body.reading.value, 40);
    assert.equal((await alice(`/readings/${other.id}`, 'PATCH', { ...reading, date: '2026-10-14', slot: 'dinner' })).status, 200);
    assert.equal((await alice('/readings?date=2026-10-16')).body.readings.length, 0);
    assert.equal((await alice('/readings?date=2026-10-14')).body.readings[0].slot, 'dinner');
    assert.equal((await alice(`/readings/${other.id}`, 'DELETE')).status, 204);
    assert.equal((await alice('/reports?date=2026-10-14')).body.daily.count, 0);
  });

  await t.test('Isolation, daily slot order, report totals, date boundaries, and logout', async () => {
    assert.deepEqual(await bob(`/readings/${aliceReading.id}`), missing);
    assert.deepEqual(await bob(`/readings/${aliceReading.id}`, 'PATCH', reading), missing);
    assert.deepEqual(await bob(`/readings/${aliceReading.id}`, 'DELETE'), missing);
    assert.deepEqual((await bob(`/readings?date=${date}`)).body.readings, []);
    for (const data of [
      { date: '2026-09-30', value: 90 }, { date: '2026-10-01', value: 110 },
      { date, slot: 'morning', value: 101 }, { date, value: 104 }, { date: '2026-10-16', value: 180 }
    ]) assert.equal((await bob('/readings', 'POST', { ...reading, ...data })).status, 201);
    const { daily, monthToDate, monthly } = (await bob(`/reports?date=${date}`)).body;
    assert.deepEqual(daily.readings.map(item => [item.slot, item.value]), [['morning', 101], ['lunch', 104]]);
    assert.deepEqual([daily.count, daily.highest, daily.lowest, daily.average], [2, 104, 101, 102.5]);
    assert.deepEqual(monthToDate, { start: '2026-10-01', end: date, count: 3, highest: 110, lowest: 101, average: 105 });
    assert.deepEqual(monthly, { start: '2026-09-01', end: '2026-09-30', count: 1, highest: 90, lowest: 90, average: 90 });
    assert.equal((await alice(`/reports?date=${date}`)).body.monthly.count, 0);
    assert.deepEqual((await bob('/reports?date=2025-01-01')).body.monthly,
      { start: '2024-12-01', end: '2024-12-31', count: 0, highest: null, lowest: null, average: null });
    assert.equal((await bob('/reports?date=0001-01-01')).status, 200);
    assert.equal((await bob('/reports?date=2026-10-17')).status, 400);
    assert.equal((await bob('/auth/logout', 'POST')).status, 204);
    assert.equal((await bob('/reports')).status, 401);
  });

  await t.test('Stale version edits return 409 conflict without overwriting newer values', async () => {
    const created = (await alice('/readings', 'POST', { date: '2026-10-14', slot: 'morning', value: '101' })).body.reading;
    assert.equal(created.version, 1);

    const updated = await alice(`/readings/${created.id}`, 'PATCH', {
      date: '2026-10-14', slot: 'morning', value: '122', version: created.version
    });
    assert.equal(updated.status, 200);
    assert.equal(updated.body.reading.value, 122);
    assert.equal(updated.body.reading.version, 2);

    const stale = await alice(`/readings/${created.id}`, 'PATCH', {
      date: '2026-10-14', slot: 'morning', value: '117', version: created.version
    });
    assert.equal(stale.status, 409);
    assert.equal(stale.body.currentReading.value, 122);
    assert.equal(stale.body.currentReading.version, 2);
    assert.equal((await alice(`/readings/${created.id}`)).body.reading.value, 122);
  });
});
