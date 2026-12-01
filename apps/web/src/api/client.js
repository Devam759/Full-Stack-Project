import { getRecaptchaToken } from '../utils/recaptcha.js';

const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:4000/v1';

const MUTATING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);
const RECAPTCHA_EXEMPT_ENDPOINTS = new Set(['/auth/refresh', '/auth/logout']);

let accessToken = null;
let inFlight401Refresh = null;

export function setAccessToken(token) {
  accessToken = token;
}

export function getAccessToken() {
  return accessToken;
}

/**
 * Converts any raw/system error into a clean, user-friendly message.
 */
export function toFriendlyErrorMessage(err, fallback = 'Something went wrong. Please try again.') {
  const raw = typeof err === 'string' ? err : err?.message || '';
  if (!raw) return fallback;
  const lower = raw.toLowerCase();
  if (
    lower.includes('failed to fetch') ||
    lower.includes('networkerror') ||
    lower.includes('network request failed') ||
    lower.includes('load failed') ||
    lower.includes('econnrefused')
  ) {
    return 'Unable to reach the server right now. Please try again in a moment.';
  }
  if (
    lower.includes('unexpected token') ||
    lower.includes('not valid json') ||
    lower.includes('syntaxerror') ||
    lower.includes('typeerror') ||
    lower.includes('referenceerror') ||
    lower.includes('mongodb') ||
    lower.includes('mongoose') ||
    lower.includes('redis')
  ) {
    return 'Something went wrong on our end. Please try again shortly.';
  }
  return raw;
}

/**
 * Universal fetch wrapper with authorization and standard error handling.
 */
export async function apiRequest(endpoint, options = {}) {
  const { timeoutMs, ...fetchOptions } = options;
  const url = endpoint.startsWith('http') ? endpoint : `${API_BASE}${endpoint}`;

  const headers = {
    'Content-Type': 'application/json',
    ...(fetchOptions.headers || {}),
  };

  if (accessToken) {
    headers.Authorization = `Bearer ${accessToken}`;
  }

  const method = (fetchOptions.method || 'GET').toUpperCase();
  if (
    !endpoint.startsWith('http') &&
    MUTATING_METHODS.has(method) &&
    !RECAPTCHA_EXEMPT_ENDPOINTS.has(endpoint) &&
    !headers['X-Recaptcha-Token']
  ) {
    const recaptchaToken = await getRecaptchaToken(method.toLowerCase());
    if (recaptchaToken) {
      headers['X-Recaptcha-Token'] = recaptchaToken;
    }
  }

  let controller = null;
  let timeoutId = null;
  if (typeof timeoutMs === 'number' && timeoutMs > 0 && !fetchOptions.signal) {
    controller = new AbortController();
    timeoutId = setTimeout(() => controller.abort(), timeoutMs);
  }

  let response;
  try {
    response = await fetch(url, {
      ...fetchOptions,
      headers,
      credentials: 'include', // for refresh cookies
      ...(controller ? { signal: controller.signal } : {}),
    });
  } catch (err) {
    if (err?.name === 'AbortError') {
      const timeoutErr = new Error(
        'Request timed out. The server may be waking up—please try again.',
      );
      timeoutErr.code = 'TIMEOUT';
      throw timeoutErr;
    }
    const netErr = new Error('Unable to reach the server right now. Please try again in a moment.');
    netErr.code = 'NETWORK_ERROR';
    throw netErr;
  } finally {
    if (timeoutId) clearTimeout(timeoutId);
  }

  // Handle 401 token expiration and attempt deduplicated refresh
  if (
    response.status === 401 &&
    !endpoint.includes('/auth/login') &&
    !endpoint.includes('/auth/refresh')
  ) {
    try {
      if (!inFlight401Refresh) {
        inFlight401Refresh = fetch(`${API_BASE}/auth/refresh`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
        })
          .then(async (refreshRes) => {
            if (!refreshRes.ok) return null;
            return refreshRes.json();
          })
          .finally(() => {
            inFlight401Refresh = null;
          });
      }
      const refreshData = await inFlight401Refresh;

      if (refreshData?.accessToken) {
        setAccessToken(refreshData.accessToken);
        headers.Authorization = `Bearer ${refreshData.accessToken}`;

        // Retry original request
        const retryRes = await fetch(url, { ...fetchOptions, headers, credentials: 'include' });
        const retryData = await retryRes.json().catch(() => null);
        if (!retryRes.ok) {
          if (retryRes.status >= 500 || !retryData) {
            throw new Error('Something went wrong on our end. Please try again shortly.');
          }
          throw retryData.error || retryData;
        }
        if (!retryData) {
          throw new Error('Something went wrong on our end. Please try again shortly.');
        }
        return retryData;
      }
    } catch (refreshErr) {
      setAccessToken(null);
      if (refreshErr?.message && !refreshErr.message.toLowerCase().includes('fetch')) {
        throw refreshErr;
      }
    }
  }

  const data = await response.json().catch(() => null);

  if (!response.ok) {
    if (response.status >= 500 || !data) {
      throw new Error('Something went wrong on our end. Please try again shortly.');
    }
    const msg = data.error?.message || data.message || 'Unable to complete this request.';
    const error = data.error
      ? { ...data.error, message: toFriendlyErrorMessage(msg) }
      : new Error(toFriendlyErrorMessage(msg));
    throw error;
  }

  if (data === null) {
    throw new Error('Something went wrong on our end. Please try again shortly.');
  }

  return data;
}

apiRequest.get = (endpoint, options = {}) => apiRequest(endpoint, { ...options, method: 'GET' });
apiRequest.post = (endpoint, body, options = {}) =>
  apiRequest(endpoint, {
    ...options,
    method: 'POST',
    body: body !== undefined ? (typeof body === 'string' ? body : JSON.stringify(body)) : undefined,
  });
apiRequest.patch = (endpoint, body, options = {}) =>
  apiRequest(endpoint, {
    ...options,
    method: 'PATCH',
    body: body !== undefined ? (typeof body === 'string' ? body : JSON.stringify(body)) : undefined,
  });
apiRequest.delete = (endpoint, options = {}) =>
  apiRequest(endpoint, { ...options, method: 'DELETE' });

export const api = apiRequest;
export default apiRequest;
