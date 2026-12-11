import { readdir, readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { createPool, transaction } from './platform/db.js';

export async function migrate(pool) {
  const directory = new URL('./db/', import.meta.url);
  const files = (await readdir(directory)).filter(name => name.endsWith('.sql')).sort();

  await transaction(pool, async client => {
    await client.query('SELECT pg_advisory_xact_lock(736221)');
    await client.query('CREATE TABLE IF NOT EXISTS schema_migrations (name text PRIMARY KEY)');
    const { rows } = await client.query('SELECT name FROM schema_migrations');
    const applied = new Set(rows.map(row => row.name));
    for (const file of files) {
      if (applied.has(file)) continue;
      await client.query(await readFile(new URL(file, directory), 'utf8'));
      await client.query('INSERT INTO schema_migrations (name) VALUES ($1)', [file]);
    }
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const pool = createPool(process.env.DATABASE_URL);
  try {
    await migrate(pool);
    console.log('Database migrations complete.');
  } finally {
    await pool.end();
  }
}
