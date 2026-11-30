import { Router } from 'express';
import { portalLoginSchema } from '@borrowloop/shared';
import validate from '../../common/validate.js';
import createRateLimiter from '../../common/rateLimiter.js';
import { getRedisClient } from '../../redis.js';
import * as portalAuthController from './portalAuthController.js';

export const portalAuthRouter = Router();

const redis = getRedisClient();

const portalLoginLimiter = createRateLimiter({
  redis,
  windowSeconds: 60,
  maxRequests: 5,
  keyPrefix: 'rl:portal:login',
});

portalAuthRouter.post(
  '/login',
  portalLoginLimiter,
  validate({ body: portalLoginSchema }),
  portalAuthController.login,
);

export default portalAuthRouter;
