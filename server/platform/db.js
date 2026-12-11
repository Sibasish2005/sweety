import pg from 'pg';

export function createPool(connectionString) {
  if (!connectionString) throw new Error('Set DATABASE_URL.');
  const pool = new pg.Pool({ connectionString });
  pool.on('error', error => console.error('PostgreSQL connection error:', error.code));
  return pool;
}

export async function transaction(pool, run) {
  const client = await pool.connect();
  let rollbackError;
  try {
    await client.query('BEGIN');
    const result = await run(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    try {
      await client.query('ROLLBACK');
    } catch (failure) {
      rollbackError = failure;
    }
    throw error;
  } finally {
    client.release(rollbackError);
  }
}
