import React from 'react';
import ReactDOM from 'react-dom/client';
import { ClerkProvider } from '@clerk/react';
import { Analytics } from '@vercel/analytics/react';
import { loadRecaptcha } from './utils/recaptcha.js';
import App from './App.jsx';
import './index.css';

loadRecaptcha();

// Route relative /v1/* API calls through VITE_API_URL in all environments
const apiBase = (import.meta.env.VITE_API_URL || 'http://localhost:4000/v1').replace(/\/$/, '');
if (typeof window !== 'undefined') {
  const origFetch = window.fetch.bind(window);
  window.fetch = (input, init) => {
    if (typeof input === 'string' && input.startsWith('/v1/')) {
      return origFetch(`${apiBase}${input.slice(3)}`, init);
    }
    return origFetch(input, init);
  };
}

const clerkPublishableKey = import.meta.env.VITE_CLERK_PUBLISHABLE_KEY;
const clerkProxyUrl =
  clerkPublishableKey?.startsWith('pk_live_') && typeof window !== 'undefined'
    ? `${window.location.origin}/__clerk`
    : undefined;

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    {clerkPublishableKey ? (
      <ClerkProvider
        publishableKey={clerkPublishableKey}
        proxyUrl={clerkProxyUrl}
        signInUrl="/login"
        signUpUrl="/signup"
        signInFallbackRedirectUrl="/"
        signUpFallbackRedirectUrl="/"
      >
        <App />
      </ClerkProvider>
    ) : (
      <App />
    )}
    <Analytics />
  </React.StrictMode>,
);
