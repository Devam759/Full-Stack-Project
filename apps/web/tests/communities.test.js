import { describe, it, expect } from 'vitest';
import { formatDistanceBand } from '../../api/src/modules/communities/communityService.js';
import {
  createCommunitySchema,
  updateCommunitySchema,
  joinCommunitySchema,
  BUSINESS_CONFIG,
} from '@borrowloop/shared';
import { parseGoogleAddressResult } from '../src/components/CommunityLocationPicker.jsx';

describe('Web Communities Logic & Distance Bands', () => {
  it('formats distance bands for location privacy', () => {
    expect(formatDistanceBand(450)).toBe('< 1 km');
    expect(formatDistanceBand(1800)).toBe('~2 km');
    expect(formatDistanceBand(4200)).toBe('~5 km');
    expect(formatDistanceBand(8500)).toBe('~10 km');
    expect(formatDistanceBand(23400)).toBe('~23 km');
  });

  it('validates community creation constraints', () => {
    const valid = {
      name: 'Indiranagar Circle',
      description: 'Neighborhood sharing',
      type: 'public',
      city: 'Bengaluru',
      location: { type: 'Point', coordinates: [77.64, 12.98] },
    };
    expect(createCommunitySchema.safeParse(valid).success).toBe(true);

    // Reserved name
    const reserved = { ...valid, name: 'admin' };
    expect(createCommunitySchema.safeParse(reserved).success).toBe(false);
  });

  it('validates join community invite code constraint', () => {
    expect(joinCommunitySchema.safeParse({}).success).toBe(true);
    expect(joinCommunitySchema.safeParse({ inviteCode: 'ABCDEF1234' }).success).toBe(true);
    expect(joinCommunitySchema.safeParse({ inviteCode: 'short' }).success).toBe(false); // min 8
  });

  it('validates coverImageUrl format and 5 MB size limit', () => {
    const base = {
      name: 'Indiranagar Circle',
      description: 'Neighborhood sharing',
      type: 'public',
      city: 'Bengaluru',
      location: { type: 'Point', coordinates: [77.64, 12.98] },
    };

    expect(
      createCommunitySchema.safeParse({
        ...base,
        coverImageUrl: 'https://res.cloudinary.com/demo/image/upload/v1/cover.jpg',
      }).success,
    ).toBe(true);

    expect(
      createCommunitySchema.safeParse({
        ...base,
        coverImageUrl: 'data:image/jpeg;base64,/9j/4AAQSkZJRg==',
      }).success,
    ).toBe(true);

    expect(
      createCommunitySchema.safeParse({
        ...base,
        coverImageUrl: 'data:image/png;base64,iVBORw0KGgo=',
      }).success,
    ).toBe(true);

    expect(
      createCommunitySchema.safeParse({
        ...base,
        coverImageUrl: 'data:image/webp;base64,UklGRh4AAABXRUJQVlA4',
      }).success,
    ).toBe(true);

    // Reject unsupported formats like SVG
    expect(
      createCommunitySchema.safeParse({
        ...base,
        coverImageUrl: 'data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=',
      }).success,
    ).toBe(false);

    // Reject base64 data URLs exceeding 5 MB decoded size
    const overLimitBase64Len = Math.ceil(((BUSINESS_CONFIG.COMMUNITY_COVER_MAX_BYTES + 1024) * 4) / 3);
    const oversizedPayload = 'A'.repeat(overLimitBase64Len + (4 - (overLimitBase64Len % 4)) % 4);
    expect(
      createCommunitySchema.safeParse({
        ...base,
        coverImageUrl: `data:image/jpeg;base64,${oversizedPayload}`,
      }).success,
    ).toBe(false);
  });

  it('parses Google Geocoder address_components and validates location metadata schemas', () => {
    const parsed = parseGoogleAddressResult({
      formatted_address: 'Indiranagar, Bengaluru, Karnataka 560038, India',
      place_id: 'ChIJ_indiranagar',
      address_components: [
        { long_name: '560038', types: ['postal_code'] },
        { long_name: 'Indiranagar', types: ['sublocality_level_1', 'sublocality'] },
        { long_name: 'Bengaluru', types: ['locality'] },
        { long_name: 'Karnataka', types: ['administrative_area_level_1'] },
        { long_name: 'India', types: ['country'] },
      ],
    });

    expect(parsed).toEqual({
      pinCode: '560038',
      country: 'India',
      state: 'Karnataka',
      city: 'Bengaluru',
      locality: 'Indiranagar',
      formattedAddress: 'Indiranagar, Bengaluru, Karnataka 560038, India',
      placeId: 'ChIJ_indiranagar',
    });

    expect(
      updateCommunitySchema.safeParse({
        pinCode: parsed.pinCode,
        city: 'Bengaluru',
        locality: 'Indiranagar',
        formattedAddress: parsed.formattedAddress,
        placeId: parsed.placeId,
        location: { type: 'Point', coordinates: [77.64, 12.98] },
      }).success,
    ).toBe(true);

    // Reject non-6-digit PIN codes
    expect(updateCommunitySchema.safeParse({ pinCode: '5600' }).success).toBe(false);
    expect(updateCommunitySchema.safeParse({ pinCode: '56003A' }).success).toBe(false);

    // Missing postal_code in Google Geocoder result returns empty pinCode without inventing one
    const withoutPostal = parseGoogleAddressResult({
      formatted_address: 'Jaipur, Rajasthan, India',
      place_id: 'ChIJ_jaipur',
      address_components: [
        { long_name: 'Jaipur', types: ['locality'] },
        { long_name: 'Rajasthan', types: ['administrative_area_level_1'] },
        { long_name: 'India', types: ['country'] },
      ],
    });
    expect(withoutPostal.pinCode).toBe('');
    expect(withoutPostal.city).toBe('Jaipur');

    // Places API (New) addressComponents format (longText/shortText, formattedAddress, id)
    const placesNewParsed = parseGoogleAddressResult({
      id: 'ChIJ_jklu_jaipur',
      formattedAddress: 'JK Lakshmipat University, Mahapura, Jaipur, Rajasthan 302026, India',
      addressComponents: [
        { longText: '302026', types: ['postal_code'] },
        { longText: 'Mahapura', types: ['sublocality_level_1', 'sublocality'] },
        { longText: 'Jaipur', types: ['locality'] },
        { longText: 'Rajasthan', types: ['administrative_area_level_1'] },
        { longText: 'India', types: ['country'] },
      ],
    });
    expect(placesNewParsed).toEqual({
      pinCode: '302026',
      country: 'India',
      state: 'Rajasthan',
      city: 'Jaipur',
      locality: 'Mahapura',
      formattedAddress: 'JK Lakshmipat University, Mahapura, Jaipur, Rajasthan 302026, India',
      placeId: 'ChIJ_jklu_jaipur',
    });
  });
});
