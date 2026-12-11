import path from 'node:path';
import { fileURLToPath } from 'node:url';
import compression from 'compression';
import express from 'express';
import { createApp } from './app.js';
import { createPool } from './platform/db.js';
import { createReportCache } from './modules/reports/index.js';
import { startDailyReminders } from './modules/reminders/index.js';

const pool = createPool(process.env.DATABASE_URL);
const port = Number(process.env.PORT || 3000);
const timeZone = process.env.APP_TIME_ZONE || 'Asia/Kolkata';
const redisUrl = process.env.REDIS_URL;
const namespace = process.env.REDIS_PREFIX || 'sweety';
const reportCache = redisUrl ? createReportCache(redisUrl, namespace) : undefined;
const app = createApp({
  pool,
  sessionSecret: process.env.SESSION_SECRET,
  secure: process.env.NODE_ENV === 'production',
  trustProxy: Number(process.env.TRUST_PROXY_HOPS || 0),
  timeZone,
  reportCache
});
app.use(compression());
app.use(express.static(fileURLToPath(new URL('../dist/', import.meta.url)), {
  setHeaders(res, filePath) {
    if (filePath.includes(`${path.sep}assets${path.sep}`)) {
      res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    }
  }
}));
app.use((req, res, next) => {
  if (
    req.method === 'GET' &&
    !req.path.startsWith('/api') &&
    !req.path.startsWith('/assets/') &&
    !path.extname(req.path)
  ) {
    return res.sendFile(fileURLToPath(new URL('../dist/index.html', import.meta.url)));
  }
  next();
});

const reminders = redisUrl ? startDailyReminders({ pool, url: redisUrl, namespace, timeZone }) : undefined;
const server = app.listen(port, '0.0.0.0', () => {
  console.log(`Sweety is listening on port ${port}.`);
});

function stop() {
  server.close(async () => {
    await reminders?.close();
    reportCache?.close();
    await app.locals.closePatientSession();
    await pool.end();
  });
}

process.once('SIGINT', stop);
process.once('SIGTERM', stop);
