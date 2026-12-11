import bcrypt from 'bcrypt';
import { HttpError } from '../../platform/http.js';

const hashCost = 12;
const dummyHash = bcrypt.hash('unused-password', hashCost);

function normalizeEmail(value) {
  return typeof value === 'string' ? value.trim().toLowerCase() : '';
}

function validEmail(email) {
  return email.length <= 254 && /^[^@\s]+@[^@\s]+\.[^@\s]+$/u.test(email);
}

function validPassword(password) {
  return typeof password === 'string' &&
    password.length >= 8 && Buffer.byteLength(password, 'utf8') <= 72;
}

async function insertPatient(db, name, email, password) {
  const hash = await bcrypt.hash(password, hashCost);
  const { rows: [patient] } = await db.query(
    'INSERT INTO patients (name, email, password_hash) VALUES ($1, $2, $3) ON CONFLICT (email) DO NOTHING RETURNING id',
    [name, email, hash]
  );
  return patient;
}

async function findPatientByEmail(db, email) {
  const { rows: [patient] } = await db.query(
    'SELECT id, name, email, password_hash FROM patients WHERE email = $1', [email]
  );
  return patient;
}

export async function registerPatient(db, input) {
  const name = typeof input?.name === 'string' ? input.name.trim() : '';
  const email = normalizeEmail(input?.email);
  const password = input?.password;
  if (!name || name.length > 100) throw new HttpError(400, 'Enter a name with 1 to 100 characters.', 'name');
  if (!validEmail(email)) throw new HttpError(400, 'Enter a valid email address.', 'email');
  if (!validPassword(password)) {
    throw new HttpError(400, 'Use at least 8 characters and no more than 72 UTF-8 bytes.', 'password');
  }
  const patient = await insertPatient(db, name, email, password);
  if (!patient) throw new HttpError(409, 'An account already uses this email address.', 'email');
}

export async function authenticatePatient(db, input) {
  const email = normalizeEmail(input?.email);
  const password = input?.password;
  const invalid = new HttpError(401, 'The email address or password is incorrect.');
  if (!validEmail(email) || !validPassword(password)) throw invalid;
  const patient = await findPatientByEmail(db, email);
  const matches = await bcrypt.compare(password, patient?.password_hash ?? await dummyHash);
  if (!patient || !matches) throw invalid;
  return { id: patient.id, name: patient.name, email: patient.email };
}

export async function getPatient(db, id) {
  const { rows: [patient] } = await db.query('SELECT id, name, email FROM patients WHERE id = $1', [id]);
  if (!patient) throw new HttpError(401, 'Log in to continue.');
  return patient;
}

export async function lockPatient(db, id) {
  await db.query('SELECT id FROM patients WHERE id = $1 FOR NO KEY UPDATE', [id]);
}

export async function listPatientIds(db, { beforeDate, timeZone } = {}) {
  const { rows } = beforeDate && timeZone
    ? await db.query(
      `SELECT id FROM patients
       WHERE created_at <= (($1::date + interval '1 day' - interval '1 millisecond') AT TIME ZONE $2)
       ORDER BY id`,
      [beforeDate, timeZone]
    )
    : await db.query('SELECT id FROM patients ORDER BY id');
  return rows.map(patient => patient.id);
}

export async function getOrCreateDemoPatient(db, { name, email: inputEmail, password }) {
  const email = normalizeEmail(inputEmail);
  if (!validEmail(email) || !validPassword(password)) {
    throw new Error('Set a valid DEMO_EMAIL and a DEMO_PASSWORD with 8 characters to 72 UTF-8 bytes.');
  }
  const created = await insertPatient(db, name, email, password);
  if (created) return created.id;

  const existing = await findPatientByEmail(db, email);
  if (existing?.name !== name || !(await bcrypt.compare(password, existing.password_hash))) {
    throw new Error('Use a separate DEMO_EMAIL for demo data, or use the original demo password.');
  }
  return existing.id;
}
