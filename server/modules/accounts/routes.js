import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { authenticatePatient, getPatient, registerPatient } from './patients.js';
import { cookieName, requirePatient, sessionAction } from './session.js';

export function authRoutes(pool) {
  const router = Router();
  const attemptLimit = rateLimit({
    windowMs: 15 * 60_000,
    limit: 30,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { error: 'Too many attempts. Try again in 15 minutes.' }
  });

  router.post('/register', attemptLimit, async (req, res) => {
    await registerPatient(pool, req.body);
    res.status(201).json({ message: 'Your account is ready. Log in to continue.' });
  });

  router.post('/login', attemptLimit, async (req, res) => {
    const patient = await authenticatePatient(pool, req.body);
    await sessionAction(req.session, 'regenerate');
    req.session.patientId = patient.id;
    await sessionAction(req.session, 'save');
    res.json({ patient });
  });

  router.get('/session', async (req, res) => {
    if (!req.session?.patientId) return res.json({ patient: null });
    try {
      res.json({ patient: await getPatient(pool, req.session.patientId) });
    } catch {
      res.json({ patient: null });
    }
  });

  router.get('/me', requirePatient, async (req, res) => {
    res.json({ patient: await getPatient(pool, req.session.patientId) });
  });

  router.post('/logout', async (req, res) => {
    await sessionAction(req.session, 'destroy');
    res.clearCookie(cookieName).status(204).end();
  });

  return router;
}
