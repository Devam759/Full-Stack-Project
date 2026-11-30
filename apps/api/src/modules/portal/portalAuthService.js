import { v4 as uuidv4 } from 'uuid';
import { AppError, ERROR_CODES, BUSINESS_CONFIG } from '@borrowloop/shared';
import User from '../../models/User.js';
import RefreshToken from '../../models/RefreshToken.js';
import {
  verifyPassword,
  hashToken,
  generateRandomToken,
  DUMMY_ARGON2_HASH,
} from '../../common/crypto.js';
import { signAccessToken } from '../../common/jwt.js';

const { TOKEN_AUDIENCES } = BUSINESS_CONFIG;

/**
 * Portal Login: Email + Password check.
 * Issues portal session tokens directly.
 */
export async function portalLogin({ email, password, userAgent }) {
  const user = await User.findOne({ email }).select('+passwordHash');

  if (!user || !['care_agent', 'admin'].includes(user.role)) {
    await verifyPassword(DUMMY_ARGON2_HASH, password);
    throw new AppError(ERROR_CODES.INVALID_CREDENTIALS, 'Invalid portal credentials', 401);
  }

  const isValidPassword = await verifyPassword(user.passwordHash, password);
  if (!isValidPassword) {
    throw new AppError(ERROR_CODES.INVALID_CREDENTIALS, 'Invalid portal credentials', 401);
  }

  if (user.status !== 'active') {
    throw new AppError(ERROR_CODES.FORBIDDEN, `Portal account is ${user.status}`, 403);
  }

  user.lastLoginAt = new Date();
  await user.save();

  const rawRefreshToken = generateRandomToken(40);
  const familyId = uuidv4();
  const tokenHash = hashToken(rawRefreshToken);
  const expiresAt = new Date(Date.now() + BUSINESS_CONFIG.REFRESH_TOKEN_EXPIRY_SECONDS * 1000);

  await RefreshToken.create({
    userId: user._id,
    tokenHash,
    familyId,
    expiresAt,
    userAgent: userAgent || 'portal',
  });

  const accessToken = signAccessToken(
    { sub: user._id.toString(), role: user.role },
    TOKEN_AUDIENCES.PORTAL,
  );

  return {
    user,
    accessToken,
    refreshToken: rawRefreshToken,
  };
}
