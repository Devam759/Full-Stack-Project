import { Router } from 'express';
import { z } from 'zod';
import validate from '../../common/validate.js';
import getGeocoder from '../../services/geocoder/index.js';
import { getRedisClient } from '../../redis.js';

export const locationRouter = Router();

const searchSchema = z.object({
  q: z.string().trim().min(2, 'Search query must be at least 2 characters'),
});

const reverseSchema = z.object({
  lat: z.coerce.number().min(-90).max(90),
  lng: z.coerce.number().min(-180).max(180),
});

const pinCodeParamsSchema = z.object({
  pinCode: z
    .string()
    .trim()
    .regex(/^\d{6}$/, 'PIN code must be exactly 6 numeric digits'),
});

locationRouter.get(
  '/pincode/:pinCode',
  validate({ params: pinCodeParamsSchema }),
  async (req, res, next) => {
    try {
      const { pinCode } = req.params;
      const cacheKey = `geo:pincode:${pinCode}`;
      const redis = getRedisClient();

      if (redis && redis.status === 'ready') {
        try {
          const cached = await redis.get(cacheKey);
          if (cached) {
            return res.status(200).json(JSON.parse(cached));
          }
        } catch {
          // Ignore cache read failures
        }
      }

      const response = await fetch(`https://api.postalpincode.in/pincode/${pinCode}`, {
        signal: AbortSignal.timeout(6000),
      });

      if (!response.ok) {
        return res.status(502).json({
          error: {
            code: 'PINCODE_LOOKUP_FAILED',
            message: 'Unable to reach PIN code directory. Please select location on the map.',
          },
        });
      }

      const data = await response.json();
      const entry = Array.isArray(data) ? data[0] : null;
      const postOffices = Array.isArray(entry?.PostOffice) ? entry.PostOffice : [];

      if (!entry || entry.Status !== 'Success' || postOffices.length === 0) {
        return res.status(404).json({
          error: {
            code: 'PINCODE_NOT_FOUND',
            message: `No location found for PIN code ${pinCode}.`,
          },
        });
      }

      const primary = postOffices[0];
      const country = primary.Country || 'India';
      const state = primary.State || '';
      const city = primary.District || primary.Division || primary.Region || '';
      const localities = Array.from(
        new Set(postOffices.map((po) => po.Name).filter((name) => Boolean(name && name.trim()))),
      );

      let coordinates = null;
      try {
        const geocoder = getGeocoder();
        const geoResults = await geocoder.search(`${pinCode}, ${city}, ${state}, ${country}`);
        if (geoResults.length > 0) {
          coordinates = {
            lat: Number(geoResults[0].lat),
            lng: Number(geoResults[0].lng),
          };
        }
      } catch {
        // Coordinates are optional; frontend can still geocode via Google Maps
      }

      const result = {
        pinCode,
        country,
        state,
        city,
        localities,
        coordinates,
      };

      if (redis && redis.status === 'ready') {
        await redis.set(cacheKey, JSON.stringify(result), 'EX', 86400).catch(() => {});
      }

      return res.status(200).json(result);
    } catch (err) {
      return next(err);
    }
  },
);

locationRouter.get('/search', validate({ query: searchSchema }), async (req, res, next) => {
  try {
    const geocoder = getGeocoder();
    const results = await geocoder.search(req.query.q);
    res.status(200).json({ results });
  } catch (err) {
    next(err);
  }
});

locationRouter.get('/reverse', validate({ query: reverseSchema }), async (req, res, next) => {
  try {
    const geocoder = getGeocoder();
    const result = await geocoder.reverse(Number(req.query.lat), Number(req.query.lng));
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
});

export default locationRouter;
