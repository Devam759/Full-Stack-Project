import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import request from 'supertest';
import app from '../src/app.js';
import { setupTestDB, teardownTestDB, clearTestDB } from './setup/dbTestHelper.js';
import User from '../src/models/User.js';
import { hashPassword } from '../src/common/crypto.js';

describe('Portal Authentication (Phase 1)', () => {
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

  it('authenticates care agent via email and password and issues portal token', async () => {
    const email = 'agent@borrowloop.test';
    const password = 'AgentPassword123!';
    const passwordHash = await hashPassword(password);

    await User.create({
      name: 'Agent Smith',
      email,
      passwordHash,
      role: 'care_agent',
      status: 'active',
    });

    const loginRes = await request(app).post('/v1/portal/auth/login').send({ email, password });

    expect(loginRes.status).toBe(200);
    expect(loginRes.body).toHaveProperty('accessToken');
    expect(loginRes.body.user.role).toBe('care_agent');

    // Verify portal token cannot be used on regular user endpoints (audience mismatch)
    const meRes = await request(app)
      .get('/v1/users/me')
      .set('Authorization', `Bearer ${loginRes.body.accessToken}`);
    expect(meRes.status).toBe(401);
  });
});
