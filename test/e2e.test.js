import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { test } from 'node:test';
import path from 'node:path';
import express from 'express';
import { createApp } from '../server/app.js';
import { migrate } from '../server/migrate.js';
import { createPool } from '../server/platform/db.js';

const databaseUrl = process.env.TEST_DATABASE_URL;

test('End-to-end patient journey, static routes, and session lifecycle', {
  skip: !databaseUrl && 'Set TEST_DATABASE_URL to run end-to-end tests.'
}, async t => {
  const admin = createPool(databaseUrl);
  const schema = `sweety_e2e_${randomUUID().replaceAll('-', '')}`;
  await admin.query(`CREATE SCHEMA ${schema}`);
  t.after(async () => {
    await admin.query(`DROP SCHEMA ${schema} CASCADE`);
    await admin.end();
  });

  const url = new URL(databaseUrl);
  url.searchParams.set('options', `-c search_path=${schema}`);
  const pool = createPool(url.href);
  await migrate(pool);

  const app = createApp({
    pool,
    sessionSecret: randomUUID(),
    clock: () => new Date('2026-10-16T10:00:00Z')
  });

  // Mirror server/index.js static + SPA fallback behavior
  const distDir = path.resolve('dist');
  app.use(express.static(distDir));
  app.use((req, res, next) => {
    if (
      req.method === 'GET' &&
      !req.path.startsWith('/api') &&
      !req.path.startsWith('/assets/') &&
      !path.extname(req.path)
    ) {
      return res.sendFile(path.join(distDir, 'index.html'));
    }
    next();
  });

  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(async () => {
    await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    await app.locals.closePatientSession();
    await pool.end();
  });

  const base = `http://127.0.0.1:${server.address().port}`;
  let cookie = '';

  async function api(route, method = 'GET', data) {
    const res = await fetch(`${base}/api${route}`, {
      method,
      headers: {
        ...(cookie ? { cookie } : {}),
        ...(method !== 'GET' ? { 'Content-Type': 'application/json' } : {})
      },
      body: method === 'GET' ? undefined : JSON.stringify(data ?? {})
    });
    const setCookie = res.headers.get('set-cookie');
    if (setCookie) cookie = setCookie.split(';')[0];
    return { status: res.status, body: res.status === 204 ? null : await res.json() };
  }

  await t.test('Public HTML routes, favicon, missing asset 404, and anonymous session check', async () => {
    for (const p of ['/', '/login', '/login/', '/dashboard/']) {
      const res = await fetch(`${base}${p}`);
      assert.equal(res.status, 200);
      assert.match(res.headers.get('content-type') || '', /text\/html/);
    }
    const fav = await fetch(`${base}/favicon.svg`);
    assert.equal(fav.status, 200);

    const missingAsset = await fetch(`${base}/assets/nonexistent-bundle.css`);
    assert.equal(missingAsset.status, 404);

    const session = await api('/auth/session');
    assert.equal(session.status, 200);
    assert.deepEqual(session.body, { patient: null });
    assert.equal((await api('/auth/me')).status, 401);
  });

  await t.test('Full patient registration, login, reading CRUD, version conflict, reports, and logout', async () => {
    const email = 'e2e.patient@example.test';
    const password = 'E2EPassword123!';
    assert.equal((await api('/auth/register', 'POST', { name: 'E2E Patient', email, password })).status, 201);

    const login = await api('/auth/login', 'POST', { email, password });
    assert.equal(login.status, 200);
    assert.equal(login.body.patient.email, email);

    const session = await api('/auth/session');
    assert.equal(session.status, 200);
    assert.equal(session.body.patient.email, email);

    // Seed readings across previous month, month-to-date, and selected day
    assert.equal((await api('/readings', 'POST', { date: '2026-09-30', slot: 'morning', value: '90' })).status, 201);
    assert.equal((await api('/readings', 'POST', { date: '2026-10-01', slot: 'lunch', value: '110' })).status, 201);
    const created = await api('/readings', 'POST', { date: '2026-10-15', slot: 'morning', value: '101' });
    assert.equal(created.status, 201);
    assert.equal(created.body.reading.version, 1);

    // Edit with version 1 -> 200 (version 2)
    const edited = await api(`/readings/${created.body.reading.id}`, 'PATCH', {
      date: '2026-10-15', slot: 'morning', value: '104', version: 1
    });
    assert.equal(edited.status, 200);
    assert.equal(edited.body.reading.version, 2);

    // Stale edit with version 1 -> 409 conflict
    const stale = await api(`/readings/${created.body.reading.id}`, 'PATCH', {
      date: '2026-10-15', slot: 'morning', value: '130', version: 1
    });
    assert.equal(stale.status, 409);
    assert.equal(stale.body.currentReading.value, 104);

    // Verify all 3 report periods
    const reports = await api('/reports?date=2026-10-15');
    assert.equal(reports.status, 200);
    assert.equal(reports.body.daily.average, 104);
    assert.equal(reports.body.monthToDate.average, 107);
    assert.equal(reports.body.monthly.average, 90);

    // Delete & verify empty daily report
    assert.equal((await api(`/readings/${created.body.reading.id}`, 'DELETE')).status, 204);
    const afterDelete = await api('/reports?date=2026-10-15');
    assert.equal(afterDelete.body.daily.count, 0);

    // Logout clears session
    assert.equal((await api('/auth/logout', 'POST')).status, 204);
    assert.deepEqual((await api('/auth/session')).body, { patient: null });
    assert.equal((await api('/reports')).status, 401);
  });
});
