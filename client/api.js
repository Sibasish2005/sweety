export async function request(path, { method = 'GET', data, signal } = {}) {
  const response = await fetch(`/api${path}`, {
    method,
    signal,
    ...(method !== 'GET' && {
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data ?? {})
    })
  });
  if (response.status === 204) return null;

  let body = null;
  try {
    body = await response.json();
  } catch {
    if (!response.ok) {
      const fallback = response.status >= 500
        ? 'Sweety is temporarily unavailable. Try again.'
        : 'The request failed. Try again.';
      const error = new Error(fallback);
      error.status = response.status;
      throw error;
    }
    throw new Error('Sweety returned an unexpected response.');
  }

  if (!response.ok) {
    const error = new Error(body?.error || 'The request failed. Try again.');
    error.status = response.status;
    error.field = body?.field;
    error.currentReading = body?.currentReading;
    throw error;
  }
  return body;
}

export function messageFor(error) {
  if (!error.status && error.name !== 'AbortError') return 'Could not reach Sweety. Try again.';
  return error.message;
}
