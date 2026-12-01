import { AppError, ERROR_CODES } from '@borrowloop/shared';
import config from '../config/index.js';
import logger from '../common/logger.js';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);
const EXEMPT_PATHS = new Set([
  '/auth/refresh',
  '/auth/logout',
  '/portal/auth/refresh',
  '/portal/auth/logout',
]);

/**
 * Verifies Google reCAPTCHA v3 tokens on mutating `/v1` requests when
 * `RECAPTCHA_SECRET_KEY` is configured.
 */
export async function verifyRecaptcha(req, _res, next) {
  if (!config.RECAPTCHA_SECRET_KEY) {
    return next();
  }

  if (SAFE_METHODS.has(req.method) || EXEMPT_PATHS.has(req.path)) {
    return next();
  }

  const token = req.headers['x-recaptcha-token'];
  if (!token || typeof token !== 'string') {
    return next(
      new AppError(
        ERROR_CODES.FORBIDDEN,
        'reCAPTCHA verification token is required. Please refresh and try again.',
        403,
      ),
    );
  }

  try {
    const body = new URLSearchParams({
      secret: config.RECAPTCHA_SECRET_KEY,
      response: token,
    });
    if (req.ip) {
      body.set('remoteip', req.ip);
    }

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 5000);
    let data;
    try {
      const response = await fetch('https://www.google.com/recaptcha/api/siteverify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: body.toString(),
        signal: controller.signal,
      });
      data = await response.json();
    } finally {
      clearTimeout(timeoutId);
    }

    const scoreOk = typeof data?.score !== 'number' || data.score >= config.RECAPTCHA_MIN_SCORE;
    if (!data?.success || !scoreOk) {
      logger.warn(
        {
          requestId: req.id,
          path: req.path,
          score: data?.score,
          errorCodes: data?.['error-codes'],
        },
        'reCAPTCHA verification rejected',
      );
      return next(
        new AppError(
          ERROR_CODES.FORBIDDEN,
          'reCAPTCHA verification failed. Please refresh and try again.',
          403,
        ),
      );
    }

    return next();
  } catch (err) {
    logger.warn({ requestId: req.id, err: err?.message }, 'reCAPTCHA verification error');
    return next(
      new AppError(
        ERROR_CODES.FORBIDDEN,
        'Unable to verify reCAPTCHA right now. Please try again.',
        403,
      ),
    );
  }
}

export default verifyRecaptcha;
