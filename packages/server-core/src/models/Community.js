import mongoose from 'mongoose';
import { BUSINESS_CONFIG } from '@borrowloop/shared';

const CommunitySchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      minlength: 2,
      maxlength: 60,
    },
    slug: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      index: true,
    },
    description: {
      type: String,
      trim: true,
      maxlength: 500,
      default: '',
    },
    category: {
      type: String,
      enum: BUSINESS_CONFIG.COMMUNITY_CATEGORIES,
      default: 'Neighborhood',
      index: true,
    },
    coverImageUrl: {
      type: String,
      trim: true,
      default: '',
    },
    type: {
      type: String,
      enum: ['public', 'private'],
      default: 'public',
      index: true,
    },
    membershipApproval: {
      type: String,
      enum: BUSINESS_CONFIG.COMMUNITY_APPROVAL_MODES,
      default: 'auto',
    },
    rules: {
      type: String,
      trim: true,
      maxlength: 2000,
      default: '',
    },
    maxMembers: {
      type: Number,
      default: null,
      min: 2,
    },
    ownerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    location: {
      type: {
        type: String,
        enum: ['Point'],
        default: 'Point',
      },
      coordinates: {
        type: [Number], // [longitude, latitude]
        required: true,
      },
    },
    country: {
      type: String,
      trim: true,
      default: '',
    },
    state: {
      type: String,
      trim: true,
      default: '',
    },
    city: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },
    locality: {
      type: String,
      trim: true,
      default: '',
    },
    pinCode: {
      type: String,
      trim: true,
      default: '',
    },
    formattedAddress: {
      type: String,
      trim: true,
      default: '',
    },
    placeId: {
      type: String,
      trim: true,
      default: '',
    },
    memberCount: {
      type: Number,
      default: 1,
      min: 0,
    },
    inviteCode: {
      type: String,
      select: false, // Protected: owner-only
      trim: true,
    },
    status: {
      type: String,
      enum: ['active', 'suspended', 'deleted'],
      default: 'active',
      index: true,
    },
  },
  {
    timestamps: true,
    collation: { locale: 'en', strength: 2 }, // Case-insensitive collation for uniqueness and searches
  },
);

// Indexes
CommunitySchema.index({ location: '2dsphere' });
CommunitySchema.index(
  { name: 'text', description: 'text', city: 'text' },
  { collation: { locale: 'simple' } },
);
CommunitySchema.index({ status: 1, city: 1 });

export const Community = mongoose.models.Community || mongoose.model('Community', CommunitySchema);
export default Community;
