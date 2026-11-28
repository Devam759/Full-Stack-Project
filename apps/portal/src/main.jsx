import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App.jsx';
import './index.css';

// Route relative /v1/* portal API calls to VITE_API_URL in production builds
const apiBase = (import.meta.env.VITE_API_URL || '/v1').replace(/\/$/, '');
if (apiBase !== '/v1' && typeof window !== 'undefined') {
  const origFetch = window.fetch.bind(window);
  window.fetch = (input, init) => {
    if (typeof input === 'string' && input.startsWith('/v1/')) {
      return origFetch(`${apiBase}${input.slice(3)}`, init);
    }
    return origFetch(input, init);
  };
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
