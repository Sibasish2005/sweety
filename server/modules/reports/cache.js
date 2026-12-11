import Redis from 'ioredis';

const ttlSeconds = 300;

export function createReportCache(url, namespace) {
  const redis = new Redis(url, {
    connectTimeout: 500, commandTimeout: 300, enableOfflineQueue: false, maxRetriesPerRequest: 0
  });
  // The API can still read fresh reports from PostgreSQL during a Redis outage.
  redis.on('error', () => {});
  const prefix = `${namespace}:reports:v1:`;

  return {
    async get(key) {
      try {
        const value = await redis.get(prefix + key);
        return value === null ? null : JSON.parse(value);
      } catch {
        return null;
      }
    },
    async set(key, report) {
      try {
        await redis.set(prefix + key, JSON.stringify(report), 'EX', ttlSeconds);
      } catch {
        // Redis is optional for each request.
      }
    },
    close: () => redis.disconnect()
  };
}

export function withReportCache(readSummary, readRevision, cache) {
  if (!cache) return readSummary;
  return async (patientId, period) => {
    const revision = await readRevision(patientId);
    const key = `${patientId}:${revision}:${period.date}`;
    const cached = await cache.get(key);
    if (cached !== null) return cached;

    const summary = await readSummary(patientId, period);
    await cache.set(key, summary);
    return summary;
  };
}
