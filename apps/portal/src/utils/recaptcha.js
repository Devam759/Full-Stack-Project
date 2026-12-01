let recaptchaScriptPromise = null;

/**
 * Loads Google reCAPTCHA v3 once when VITE_RECAPTCHA_SITE_KEY is configured.
 * @returns {Promise<object | null>}
 */
export function loadRecaptcha() {
  if (typeof window === 'undefined') return Promise.resolve(null);
  const siteKey = import.meta.env.VITE_RECAPTCHA_SITE_KEY;
  if (!siteKey) return Promise.resolve(null);

  if (window.grecaptcha?.execute) {
    return Promise.resolve(window.grecaptcha);
  }
  if (recaptchaScriptPromise) return recaptchaScriptPromise;

  recaptchaScriptPromise = new Promise((resolve) => {
    const existing = document.querySelector('script[data-borrowloop-recaptcha="true"]');
    if (existing) {
      existing.addEventListener('load', () => resolve(window.grecaptcha || null), { once: true });
      existing.addEventListener('error', () => resolve(null), { once: true });
      return;
    }

    const script = document.createElement('script');
    script.src = `https://www.google.com/recaptcha/api.js?render=${encodeURIComponent(siteKey)}`;
    script.async = true;
    script.defer = true;
    script.dataset.borrowloopRecaptcha = 'true';
    script.onload = () => resolve(window.grecaptcha || null);
    script.onerror = () => resolve(null);
    document.head.appendChild(script);
  });

  return recaptchaScriptPromise;
}

/**
 * Executes reCAPTCHA v3 for an action and returns the token, or null if not configured.
 * @param {string} action
 * @returns {Promise<string | null>}
 */
export async function getRecaptchaToken(action = 'portal_action') {
  const siteKey = import.meta.env.VITE_RECAPTCHA_SITE_KEY;
  if (!siteKey || typeof window === 'undefined') return null;

  const grecaptcha = await loadRecaptcha();
  if (!grecaptcha?.ready || !grecaptcha?.execute) return null;

  return new Promise((resolve) => {
    grecaptcha.ready(() => {
      grecaptcha
        .execute(siteKey, { action })
        .then((token) => resolve(token || null))
        .catch(() => resolve(null));
    });
  });
}
