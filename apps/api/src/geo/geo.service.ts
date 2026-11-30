import { Injectable, HttpStatus } from '@nestjs/common';
import { ApiException } from '../common/api-exception.js';

export interface PostcodeResult {
  postcode: string;
  latitude: number;
  longitude: number;
  outcode: string;
}

@Injectable()
export class GeoService {
  private cache = new Map<string, PostcodeResult>();

  // Fallback centroids table for seeded UK outcodes (Spec §9.8)
  private fallbackOutcodes: Record<string, { lat: number; lng: number }> = {
    SW19: { lat: 51.4215, lng: -0.2064 }, // Wimbledon WRFC area
    SW20: { lat: 51.411, lng: -0.231 },
    KT1: { lat: 51.41, lng: -0.301 },
    KT2: { lat: 51.425, lng: -0.292 },
    SM4: { lat: 51.397, lng: -0.198 },
    EC1A: { lat: 51.52, lng: -0.099 },
    W1D: { lat: 51.5135, lng: -0.1337 },
    SE1: { lat: 51.5033, lng: -0.1195 },
  };

  constructor() {
    // Seed exact WRFC venue postcode
    this.cache.set('SW194HD', {
      postcode: 'SW19 4HD',
      latitude: 51.4215,
      longitude: -0.2064,
      outcode: 'SW19',
    });
  }

  async lookupPostcode(rawPc: string): Promise<PostcodeResult> {
    if (!rawPc || typeof rawPc !== 'string') {
      throw new ApiException(
        'VALIDATION_FAILED',
        'Postcode parameter is required',
        HttpStatus.BAD_REQUEST,
      );
    }

    const clean = rawPc.replace(/\s+/g, '').toUpperCase();
    if (clean.length < 2 || clean.length > 8) {
      throw new ApiException(
        'VALIDATION_FAILED',
        'Invalid UK postcode format',
        HttpStatus.BAD_REQUEST,
      );
    }

    // 1. Check in-memory cache
    if (this.cache.has(clean)) {
      return this.cache.get(clean)!;
    }

    // 2. Check outcode fallback first for seeded regions
    const outcodeMatch = clean.match(/^[A-Z]{1,2}\d[A-Z\d]?/);
    const outcode = outcodeMatch ? outcodeMatch[0] : clean;

    // 3. Try external postcodes.io lookup with safety
    try {
      const response = await fetch(
        `https://api.postcodes.io/postcodes/${encodeURIComponent(clean)}`,
        {
          signal: AbortSignal.timeout(2000),
        },
      );

      if (response.ok) {
        const data = (await response.json()) as any;
        if (data?.result) {
          const res: PostcodeResult = {
            postcode: data.result.postcode,
            latitude: Number(data.result.latitude),
            longitude: Number(data.result.longitude),
            outcode: data.result.outcode ?? outcode,
          };
          this.cache.set(clean, res);
          return res;
        }
      }
    } catch {
      // External service down or timed out - fall back to seeded outcode dictionary
    }

    // 4. Outcode fallback
    const fallback = this.fallbackOutcodes[outcode];
    if (fallback) {
      const res: PostcodeResult = {
        postcode: rawPc.toUpperCase().trim(),
        latitude: fallback.lat,
        longitude: fallback.lng,
        outcode,
      };
      this.cache.set(clean, res);
      return res;
    }

    throw new ApiException(
      'POSTCODE_NOT_FOUND',
      `Postcode ${rawPc} not found`,
      HttpStatus.NOT_FOUND,
    );
  }
}
