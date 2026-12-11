import express from 'express';
import { authRoutes, createPatientSession, requirePatient } from './modules/accounts/index.js';
import { readReadingRevision, readReadingSummary, readingRoutes } from './modules/readings/index.js';
import { reportRoutes, withReportCache } from './modules/reports/index.js';
import { HttpError } from './platform/http.js';
import { createToday } from './platform/dates.js';

export function createApp({
  pool, sessionSecret, secure = false, trustProxy = 0, timeZone = 'Asia/Kolkata', clock, reportCache
}) {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', trustProxy);
  const today = createToday(timeZone, clock);

  const patientSession = createPatientSession({ pool, sessionSecret, secure });
  app.locals.closePatientSession = patientSession.close;
  const api = express.Router();
  api.use((req, res, next) => {
    res.set('Cache-Control', 'no-store');
    if (['POST', 'PATCH', 'DELETE'].includes(req.method) && !req.is('application/json')) {
      throw new HttpError(415, 'Send an application/json request.');
    }
    next();
  });
  api.use(express.json({ limit: '16kb' }));
  api.use(patientSession.middleware);
  api.use('/auth', authRoutes(pool));
  api.get('/calendar', (_req, res) => res.json({ today: today(), timeZone }));
  api.use('/readings', requirePatient, readingRoutes(pool, today));
  api.use('/reports', requirePatient, reportRoutes({
    today,
    readSummary: withReportCache(
      (patientId, period) => readReadingSummary(pool, patientId, period),
      patientId => readReadingRevision(pool, patientId),
      reportCache
    )
  }));
  api.use((_req, _res) => { throw new HttpError(404, 'This API route does not exist.'); });
  app.use('/api', api);

  app.use((error, _req, res, next) => {
    if (res.headersSent) return next(error);
    if (error instanceof HttpError) {
      return res.status(error.status).json({ error: error.message, field: error.field, ...error.extra });
    }
    if (error.type === 'entity.parse.failed') return res.status(400).json({ error: 'Send valid JSON.' });
    if (error.type === 'entity.too.large') return res.status(413).json({ error: 'The request is too large.' });
    console.error('Request error:', error.code ?? error.name);
    res.status(500).json({ error: 'The server could not complete the request.' });
  });
  return app;
}
