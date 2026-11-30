import { Injectable, HttpStatus } from '@nestjs/common';
import { ApiException } from '../common/api-exception.js';
import { GeoService } from '../geo/geo.service.js';
import { ClubConfigService } from '../club/config/club-config.service.js';
import {
  expandSlotTemplates,
  calculateSlotPrice,
  type SlotTemplateHour,
} from '@sportsapp/shared';

export interface VenueEntity {
  id: string;
  clubId: string;
  name: string;
  addressLine1: string;
  postcode: string;
  latitude: number;
  longitude: number;
  photos: string[];
  amenities: string[];
}

function calculateHaversineDistanceMiles(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
): number {
  const R = 3958.8; // Radius of Earth in miles
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 10) / 10;
}

@Injectable()
export class VenuesService {
  private venues = new Map<string, VenueEntity>();

  constructor(
    private readonly geoService: GeoService,
    private readonly clubConfigService: ClubConfigService,
  ) {
    this.seedVenues();
  }

  private seedVenues() {
    this.venues.set('ven_wrfc', {
      id: 'ven_wrfc',
      clubId: 'club_wrfc',
      name: 'WRFC Main Hall',
      addressLine1: 'Cranbrook Road',
      postcode: 'SW19 4HD',
      latitude: 51.4215,
      longitude: -0.2064,
      photos: [
        'https://images.unsplash.com/photo-1626224583764-f87db24ac4ea',
        'https://images.unsplash.com/photo-1546519638-68e109498ffc',
      ],
      amenities: [
        'parking',
        'showers',
        'lockers',
        'cafe',
        'bar',
        'pro_shop',
        'wifi',
      ],
    });
  }

  async searchVenues(params: {
    lat?: number;
    lng?: number;
    postcode?: string;
    radius?: number;
    sport?: string;
    date?: string;
  }) {
    let searchLat = params.lat;
    let searchLng = params.lng;
    const maxRadius = params.radius ?? 5;

    if (
      (searchLat === undefined || searchLng === undefined) &&
      params.postcode
    ) {
      const geo = await this.geoService.lookupPostcode(params.postcode);
      searchLat = geo.latitude;
      searchLng = geo.longitude;
    }

    if (searchLat === undefined || searchLng === undefined) {
      // Default to central London coordinates if none provided
      searchLat = 51.5074;
      searchLng = -0.1278;
    }

    const results: any[] = [];

    for (const venue of this.venues.values()) {
      const distanceMiles = calculateHaversineDistanceMiles(
        searchLat,
        searchLng,
        venue.latitude,
        venue.longitude,
      );

      if (distanceMiles <= maxRadius) {
        // Find minimum starting hourly rate from price rules
        const rules = this.clubConfigService.getPriceRules(venue.clubId);
        let fromPricePence = 1000;
        if (rules.length > 0) {
          fromPricePence = Math.min(
            ...rules.map((r) => r.hourlyRatePence ?? 1000),
          );
        }

        results.push({
          id: venue.id,
          name: venue.name,
          clubId: venue.clubId,
          addressLine1: venue.addressLine1,
          postcode: venue.postcode,
          latitude: venue.latitude,
          longitude: venue.longitude,
          distanceMiles,
          fromPricePence,
          photos: venue.photos,
          amenities: venue.amenities,
          nextSlots: ['18:00', '19:00', '20:00'],
        });
      }
    }

    results.sort((a, b) => a.distanceMiles - b.distanceMiles);
    return { venues: results };
  }

  getVenueById(id: string) {
    const venue = this.venues.get(id);
    if (!venue) {
      throw new ApiException(
        'NOT_FOUND',
        `Venue ${id} not found`,
        HttpStatus.NOT_FOUND,
      );
    }

    const facilities = this.clubConfigService.getFacilities(venue.clubId);
    const bookingRules = this.clubConfigService.getBookingRules(venue.clubId);
    const cancellationPolicies = this.clubConfigService.getCancellationPolicies(
      venue.clubId,
    );
    const priceRules = this.clubConfigService.getPriceRules(venue.clubId);

    const memberRule = priceRules.find((r) => r.audience === 'member');
    const visitorRule = priceRules.find((r) => r.audience === 'visitor');

    return {
      ...venue,
      facilities: facilities.filter((f) => f.isActive),
      priceMatrix: {
        memberHourlyPence: memberRule?.hourlyRatePence ?? 1000,
        visitorHourlyPence: visitorRule?.hourlyRatePence ?? 2600,
      },
      bookingRules,
      cancellationPolicy: cancellationPolicies[0] ?? {
        hoursBeforeStart: 48,
        refundPercentage: 100,
      },
    };
  }

  getAvailability(
    venueId: string,
    date: string,
    durationMinutes = 60,
    sport = 'sport_badminton',
    audience: 'member' | 'visitor' = 'visitor',
  ) {
    const venue = this.venues.get(venueId);
    if (!venue) {
      throw new ApiException(
        'NOT_FOUND',
        `Venue ${venueId} not found`,
        HttpStatus.NOT_FOUND,
      );
    }

    // Determine Day of Week in local London context
    const [yStr, mStr, dStr] = date.split('-');
    const y = Number(yStr);
    const m = Number(mStr);
    const d = Number(dStr);
    const dateObj = new Date(Date.UTC(y, m - 1, d));
    const dayOfWeek = dateObj.getUTCDay(); // 0=Sun..6=Sat

    const activeFacilities = this.clubConfigService
      .getFacilities(venue.clubId)
      .filter((f) => f.isActive);

    const slotTemplates = this.clubConfigService
      .getSlotTemplates(venue.clubId)
      .filter((t) => t.dayOfWeek === dayOfWeek && t.isActive);

    // If no specific slot templates, use default opening hours (06:00 to 23:00)
    let openHour = 6;
    let closeHour = 23;
    if (slotTemplates.length > 0) {
      const firstT = slotTemplates[0]!;
      openHour = parseInt(firstT.startTime.split(':')[0] ?? '6', 10);
      closeHour = parseInt(firstT.endTime.split(':')[0] ?? '23', 10);
    }

    // Build hourly template chunks
    const hourlyChunks: SlotTemplateHour[] = [];
    for (let h = openHour; h < closeHour; h++) {
      hourlyChunks.push({ startHour: h, endHour: h + 1 });
    }

    // DST-safe expansion in Europe/London (Spec §6.12, R-TIME-1..4)
    const expandedBaseSlots = expandSlotTemplates(date, hourlyChunks);

    // Check platform inventory carving (Spec §6.4 R-RULE-4)
    const settings = this.clubConfigService.getSettings(venue.clubId);
    const platformAllocations = this.clubConfigService.getPlatformAllocations(
      venue.clubId,
    );

    // Price rules calculation
    const priceRules = this.clubConfigService.getPriceRules(venue.clubId);
    const audienceRule =
      priceRules.find((r) => r.audience === audience) ??
      priceRules.find((r) => r.audience === 'visitor');
    const hourlyRate =
      audienceRule?.hourlyRatePence ?? (audience === 'member' ? 1000 : 2600);
    const slotPrice = calculateSlotPrice(hourlyRate, durationMinutes);

    // Bookings for overlap subtraction
    const clubBookings =
      this.clubConfigService.bookings.get(venue.clubId) ?? [];

    const resultSlots: Array<{
      startUtc: string;
      endUtc: string;
      localLabel: string;
      facilityId: string;
      facilityName: string;
      pricePence: number;
      available: boolean;
    }> = [];

    for (const facility of activeFacilities) {
      for (const slot of expandedBaseSlots) {
        // If club enforces platform inventory only, filter non-allocated slots
        if (settings.platformInventoryOnly) {
          const slotLocalTime = slot.localLabel.split(' ')[0] ?? '';
          const hasAllocation = platformAllocations.some((pa) => {
            if (pa.facilityId !== facility.id || pa.dayOfWeek !== dayOfWeek)
              return false;
            const paStart = pa.startTime.substring(0, 5);
            const paEnd = pa.endTime.substring(0, 5);
            return slotLocalTime >= paStart && slotLocalTime < paEnd;
          });

          if (!hasAllocation) {
            continue; // Strip slot outside platform carve-out
          }
        }

        // Check if slot overlaps an active booking
        const isBooked = clubBookings.some(
          (b) =>
            b.facilityId === facility.id &&
            (b.status === 'confirmed' || b.status === 'pending_payment') &&
            !(slot.endUtc <= b.startsAt || slot.startUtc >= b.endsAt),
        );

        resultSlots.push({
          startUtc: slot.startUtc,
          endUtc: slot.endUtc,
          localLabel: slot.localLabel,
          facilityId: facility.id,
          facilityName: facility.name,
          pricePence: slotPrice,
          available: !isBooked,
        });
      }
    }

    return resultSlots;
  }
}
