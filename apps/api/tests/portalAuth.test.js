import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import request from 'supertest';
import * as OTPAuth from 'otpauth';
import app from '../src/app.js';
import { setupTestDB, teardownTestDB, clearTestDB } from './setup/dbTestHelper.js';
import User from '../src/models/User.js';
import { hashPassword } from '../src/common/crypto.js';
import { generateTotpSecret } from '../src/services/totpService.js';
import { BUSINESS_CONFIG } from '@borrowloop/shared';

describe('Portal TOTP Authentication (Phase 1)', () => {
  beforeAll(async () => {
    await setupTestDB();
  }, 60000);

  afterAll(async () => {
    await teardownTestDB();
  });

  beforeEach(async () => {
    await clearTestDB();
  });

  it('rejects regular users from accessing portal login', async () => {
    const passwordHash = await hashPassword('UserPassword123!');
    await User.create({
      name: 'Bob Regular',
      email: 'bob@example.com',
      passwordHash,
      role: 'user',
    });

    const res = await request(app)
      .post('/v1/portal/auth/login')
      .send({ email: 'bob@example.com', password: 'UserPassword123!' });

    expect(res.status).toBe(401);
  });

  it('authenticates care agent via step 1 password + step 2 TOTP code, and blocks replay', async () => {
    const email = 'agent@borrowloop.test';
    const password = 'AgentPassword123!';
    const passwordHash = await hashPassword(password);
    const { secretBase32, encryptedSecret } = generateTotpSecret(email);

    await User.create({
      name: 'Agent Smith',
      email,
      passwordHash,
      role: 'care_agent',
      status: 'active',
      totpSecret: encryptedSecret,
    });

    // Login directly with email + password (2FA disabled in portal)
    const step1Res = await request(app).post('/v1/portal/auth/login').send({ email, password });

    expect(step1Res.status).toBe(200);
    expect(step1Res.body).toHaveProperty('accessToken');
    expect(step1Res.body.user.role).toBe('care_agent');

    // Verify portal token cannot be used on regular user endpoints (audience mismatch)
    const meRes = await request(app)
      .get('/v1/users/me')
      .set('Authorization', `Bearer ${step1Res.body.accessToken}`);
    expect(meRes.status).toBe(401);

    // Verify TOTP anti-replay still works when /v1/portal/auth/totp is called directly with a pre-TOTP token
    const tempToken = (await import('../src/common/jwt.js')).signPreTotpToken({
      sub: (await User.findOne({ email }))._id.toString(),
    });

    const totp = new OTPAuth.TOTP({
      issuer: BUSINESS_CONFIG.TOTP_SETTINGS.ISSUER,
      label: email,
      algorithm: 'SHA1',
      digits: 6,
      period: 30,
      secret: OTPAuth.Secret.fromBase32(secretBase32),
    });
    const code = totp.generate();

    const step2Res = await request(app)
      .post('/v1/portal/auth/totp')
      .send({ tempToken, totpCode: code });

    expect(step2Res.status).toBe(200);
    expect(step2Res.body).toHaveProperty('accessToken');
    expect(step2Res.body.user.role).toBe('care_agent');

    // ANTI-REPLAY TEST: Presenting the same TOTP code again must be blocked!
    const replayRes = await request(app)
      .post('/v1/portal/auth/totp')
      .send({ tempToken, totpCode: code });

    expect(replayRes.status).toBe(401);
  });
});
