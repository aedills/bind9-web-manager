const API_PREFIX = import.meta.env.VITE_API_URL || '';

export async function apiRequest(path, { method = 'GET', token, body, onUnauthorized } = {}) {
  const headers = {};
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }

  const response = await fetch(`${API_PREFIX}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined
  });

  if (response.status === 401) {
    if (onUnauthorized) {
      onUnauthorized();
    }
    throw new Error('Session expired. Please sign in again.');
  }

  let data = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }

  if (!response.ok) {
    const message = (data && (data.error || data.output || data.msg || data.message)) || `Request failed (${response.status})`;
    const err = new Error(message);
    err.data = data;
    err.status = response.status;
    throw err;
  }

  return data;
}
