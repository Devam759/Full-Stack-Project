import React from 'react';
import ReactDOM from 'react-dom/client';
import { Analytics } from '@vercel/analytics/react';
import { getRecaptchaToken, loadRecaptcha } from './utils/recaptcha.js';
import App from './App.jsx';
import './index.css';

loadRecaptcha();

const MUTATING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);
const RECAPTCHA_EXEMPT_PATHS = new Set(['/v1/portal/auth/refresh', '/v1/portal/auth/logout']);

// Route relative /v1/* portal API calls to VITE_API_URL and attach reCAPTCHA v3 tokens on mutations
const apiBase = (import.meta.env.VITE_API_URL || '/v1').replace(/\/$/, '');
if (typeof window !== 'undefined') {
  const origFetch = window.fetch.bind(window);
  window.fetch = async (input, init) => {
    const isRelativeApi = typeof input === 'string' && input.startsWith('/v1/');
    const targetUrl = isRelativeApi && apiBase !== '/v1' ? `${apiBase}${input.slice(3)}` : input;

    if (isRelativeApi) {
      const method = (init?.method || 'GET').toUpperCase();
      const pathOnly = input.split('?')[0];
      if (MUTATING_METHODS.has(method) && !RECAPTCHA_EXEMPT_PATHS.has(pathOnly)) {
        const token = await getRecaptchaToken(method.toLowerCase());
        if (token) {
          const headers = new Headers(init?.headers || {});
          if (!headers.has('X-Recaptcha-Token')) {
            headers.set('X-Recaptcha-Token', token);
          }
          return origFetch(targetUrl, { ...init, headers });
        }
      }
    }

    return origFetch(targetUrl, init);
  };
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
    <Analytics />
  </React.StrictMode>,
);
