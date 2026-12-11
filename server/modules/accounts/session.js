import session from 'express-session';
import connectPgSimple from 'connect-pg-simple';
import { HttpError } from '../../platform/http.js';

const PgStore = connectPgSimple(session);
export const cookieName = 'sweety.sid';

export function createPatientSession({ pool, sessionSecret, secure }) {
  if (!sessionSecret || sessionSecret.length < 32) {
    throw new Error('Set SESSION_SECRET to at least 32 characters.');
  }
  const store = new PgStore({ pool, tableName: 'user_sessions' });
  const middleware = session({
    name: cookieName,
    secret: sessionSecret,
    store,
    saveUninitialized: false,
    resave: false,
    cookie: { httpOnly: true, sameSite: 'lax', secure, maxAge: 7 * 24 * 60 * 60 * 1000 }
  });
  return { middleware, close: () => store.close() };
}

export function requirePatient(req, _res, next) {
  if (!req.session.patientId) throw new HttpError(401, 'Log in to continue.');
  next();
}

export function sessionAction(session, action) {
  return new Promise((resolve, reject) => {
    session[action](error => error ? reject(error) : resolve());
  });
}
