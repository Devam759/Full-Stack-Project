import { z } from 'zod';
import { geoPointSchema } from './common.js';
import { BUSINESS_CONFIG } from '../config.js';

const coverImageSchema = z
  .string()
  .trim()
  .refine(
    (val) => {
      if (!val) return true;
      if (val.startsWith('data:')) {
        const match = /^data:image\/(jpeg|jpg|png|webp);base64,([A-Za-z0-9+/=]+)$/i.exec(val);
        if (!match) return false;
        const base64 = match[2];
        const padding = base64.endsWith('==') ? 2 : base64.endsWith('=') ? 1 : 0;
        const decodedBytes = Math.floor((base64.length * 3) / 4) - padding;
        return decodedBytes > 0 && decodedBytes <= BUSINESS_CONFIG.COMMUNITY_COVER_MAX_BYTES;
      }
      try {
        const parsed = new URL(val);
        return parsed.protocol === 'https:' || parsed.protocol === 'http:';
      } catch {
        return false;
      }
    },
    { message: 'Cover image must be a valid JPG, PNG, or WebP image (max 5 MB)' },
  )
  .default('');

export const createCommunitySchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, 'Community name must be at least 2 characters')
      .max(60, 'Community name must not exceed 60 characters')
      .refine(
        (val) => !BUSINESS_CONFIG.RESERVED_COMMUNITY_NAMES.includes(val.toLowerCase()),
        (val) => ({ message: `"${val}" is a reserved name and cannot be used` }),
      ),
    description: z.string().trim().max(500, 'Description cannot exceed 500 characters').default(''),
    category: z.enum(BUSINESS_CONFIG.COMMUNITY_CATEGORIES).default('Neighborhood'),
    coverImageUrl: coverImageSchema,
    country: z.string().trim().max(80).default(''),
    state: z.string().trim().max(80).default(''),
    city: z.string().trim().min(2, 'City is required').max(50),
    locality: z.string().trim().max(100).default(''),
    pinCode: z
      .string()
      .trim()
      .refine((v) => !v || /^\d{6}$/.test(v), 'PIN code must be a 6-digit number')
      .default(''),
    formattedAddress: z.string().trim().max(300).default(''),
    placeId: z.string().trim().max(200).default(''),
    type: z.enum(['public', 'private']),
    membershipApproval: z.enum(BUSINESS_CONFIG.COMMUNITY_APPROVAL_MODES).optional(),
    rules: z.string().trim().max(2000, 'Rules cannot exceed 2000 characters').default(''),
    maxMembers: z.preprocess(
      (v) => (v === '' || v === undefined ? null : v),
      z.coerce
        .number()
        .int('Maximum member limit must be a whole number')
        .min(2, 'Minimum limit is 2 members')
        .max(100000, 'Maximum limit is 100,000 members')
        .nullable(),
    ),
    location: geoPointSchema,
  })
  .strict();

export const updateCommunitySchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, 'Community name must be at least 2 characters')
      .max(60, 'Community name must not exceed 60 characters')
      .refine(
        (val) => !BUSINESS_CONFIG.RESERVED_COMMUNITY_NAMES.includes(val.toLowerCase()),
        (val) => ({ message: `"${val}" is a reserved name and cannot be used` }),
      )
      .optional(),
    description: z.string().trim().max(500).optional(),
    category: z.enum(BUSINESS_CONFIG.COMMUNITY_CATEGORIES).optional(),
    coverImageUrl: coverImageSchema.optional(),
    country: z.string().trim().max(80).optional(),
    state: z.string().trim().max(80).optional(),
    city: z.string().trim().min(2).max(50).optional(),
    locality: z.string().trim().max(100).optional(),
    pinCode: z
      .string()
      .trim()
      .refine((v) => !v || /^\d{6}$/.test(v), 'PIN code must be a 6-digit number')
      .optional(),
    formattedAddress: z.string().trim().max(300).optional(),
    placeId: z.string().trim().max(200).optional(),
    location: geoPointSchema.optional(),
    type: z.enum(['public', 'private']).optional(),
    membershipApproval: z.enum(BUSINESS_CONFIG.COMMUNITY_APPROVAL_MODES).optional(),
    rules: z.string().trim().max(2000).optional(),
    maxMembers: z
      .preprocess(
        (v) => (v === '' ? null : v),
        z.coerce.number().int().min(2).max(100000).nullable(),
      )
      .optional(),
  })
  .strict();

export const joinCommunitySchema = z
  .object({
    inviteCode: z.string().trim().min(8).max(32).optional(),
  })
  .strict();

export const nearbyCommunityQuerySchema = z.object({
  lat: z.coerce.number().min(-90).max(90),
  lng: z.coerce.number().min(-180).max(180),
  radius: z.coerce.number().positive().max(50000).default(10000), // In meters (max 50km)
});

export const searchCommunityQuerySchema = z.object({
  q: z.string().trim().optional(),
  city: z.string().trim().optional(),
  cursor: z.string().trim().optional(),
  limit: z.coerce.number().int().positive().max(50).default(20),
});

export const transferOwnerSchema = z
  .object({
    newOwnerId: z.string().trim().min(1, 'New owner user ID is required'),
  })
  .strict();

export const updateMemberRoleSchema = z
  .object({
    role: z.enum(['member', 'moderator']),
  })
  .strict();

export const deleteCommunitySchema = z
  .object({
    confirmName: z.string().trim().min(1).max(60).optional(),
  })
  .strict()
  .optional()
  .default({});
