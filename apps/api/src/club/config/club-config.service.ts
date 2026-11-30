import { Injectable, HttpStatus } from '@nestjs/common';
import { ApiException } from '../../common/api-exception.js';
import {
  validatePriceRuleGaps,
  type PriceRuleInput,
  type OperatingHoursInput,
  type FacilityInput,
  type SlotTemplateInput,
  type BookingRuleInput,
  type CancellationPolicyInput,
  type PlatformAllocationInput,
  type ClubProfileInput,
} from '@sportsapp/shared';

export interface BookingEntity {
  id: string;
  clubId: string;
  facilityId: string;
  userId: string;
  startsAt: string; // ISO
  endsAt: string; // ISO
  status: 'pending_payment' | 'confirmed' | 'cancelled_by_user' | 'completed';
}

@Injectable()
export class ClubConfigService {
  // In-memory data structures keyed by clubId
  public facilities = new Map<
    string,
    Array<FacilityInput & { id: string; clubId: string }>
  >();
  public slotTemplates = new Map<
    string,
    Array<SlotTemplateInput & { id: string; clubId: string }>
  >();
  public priceRules = new Map<
    string,
    Array<PriceRuleInput & { id: string; clubId: string }>
  >();
  public bookingRules = new Map<
    string,
    Array<BookingRuleInput & { id: string; clubId: string }>
  >();
  public cancellationPolicies = new Map<
    string,
    Array<CancellationPolicyInput & { id: string; clubId: string }>
  >();
  public platformAllocations = new Map<
    string,
    Array<PlatformAllocationInput & { id: string; clubId: string }>
  >();
  public clubProfiles = new Map<string, ClubProfileInput & { id: string }>();
  public clubSettings = new Map<
    string,
    {
      guestBookingEnabled: boolean;
      maxAdvanceBookingDays: number;
      cancellationGraceMinutes: number;
      platformInventoryOnly: boolean;
    }
  >();
  public bookings = new Map<string, BookingEntity[]>();

  constructor() {
    this.seedWrfcConfig();
  }

  private seedWrfcConfig() {
    const clubId = 'club_wrfc';

    // 7 Courts
    const wrfcFacilities: Array<
      FacilityInput & { id: string; clubId: string }
    > = [];
    for (let i = 1; i <= 7; i++) {
      wrfcFacilities.push({
        id: `fac_wrfc_court_${i}`,
        clubId,
        name: `Court ${i}`,
        number: i,
        sportId: 'sport_badminton',
        isActive: true,
      });
    }
    this.facilities.set(clubId, wrfcFacilities);

    // Slot Templates (Mon-Fri 06:00-23:00, Sat-Sun 07:00-22:00)
    const wrfcTemplates: Array<
      SlotTemplateInput & { id: string; clubId: string }
    > = [];
    for (let d = 1; d <= 5; d++) {
      wrfcTemplates.push({
        id: `st_wrfc_weekday_${d}`,
        clubId,
        dayOfWeek: d,
        startTime: '06:00:00',
        endTime: '23:00:00',
        slotDurationMinutes: 60,
        isActive: true,
      });
    }
    for (const d of [0, 6]) {
      wrfcTemplates.push({
        id: `st_wrfc_weekend_${d}`,
        clubId,
        dayOfWeek: d,
        startTime: '07:00:00',
        endTime: '22:00:00',
        slotDurationMinutes: 60,
        isActive: true,
      });
    }
    this.slotTemplates.set(clubId, wrfcTemplates);

    // Price Rules
    this.priceRules.set(clubId, [
      {
        id: 'pr_wrfc_member',
        clubId,
        name: 'Member Standard Rate',
        audience: 'member',
        days: [0, 1, 2, 3, 4, 5, 6],
        startLocal: '06:00',
        endLocal: '23:00',
        hourlyRatePence: 1000,
        guestFeePence: 0,
        isPeak: false,
        priority: 1,
      },
      {
        id: 'pr_wrfc_visitor',
        clubId,
        name: 'Visitor Standard Rate',
        audience: 'visitor',
        days: [0, 1, 2, 3, 4, 5, 6],
        startLocal: '06:00',
        endLocal: '23:00',
        hourlyRatePence: 2600,
        guestFeePence: 0,
        isPeak: false,
        priority: 1,
      },
    ]);

    // Booking Rules
    this.bookingRules.set(clubId, [
      {
        id: 'br_wrfc_member',
        clubId,
        name: 'Member Booking Rules',
        audience: 'member',
        maxAdvanceDays: 14,
        releaseTimeLocal: '11:00:00',
        maxDailyPeakBookings: 2,
      },
      {
        id: 'br_wrfc_visitor',
        clubId,
        name: 'Visitor Booking Rules',
        audience: 'visitor',
        maxAdvanceDays: 0,
        releaseTimeLocal: '00:00:00',
        maxDailyPeakBookings: 1,
      },
    ]);

    // Cancellation Policy
    this.cancellationPolicies.set(clubId, [
      {
        id: 'pol_wrfc_standard',
        clubId,
        hoursBeforeStart: 48,
        refundPercentage: 100,
        graceMinutes: 15,
      },
    ]);

    // Platform Allocations (Court 1 & 2 Mon 18:00-22:00)
    this.platformAllocations.set(clubId, [
      {
        id: 'pa_wrfc_c1_mon',
        clubId,
        facilityId: 'fac_wrfc_court_1',
        platformName: 'rally',
        dayOfWeek: 1,
        startTime: '18:00:00',
        endTime: '22:00:00',
      },
      {
        id: 'pa_wrfc_c2_mon',
        clubId,
        facilityId: 'fac_wrfc_court_2',
        platformName: 'rally',
        dayOfWeek: 1,
        startTime: '18:00:00',
        endTime: '22:00:00',
      },
    ]);

    // Profile & Settings
    this.clubProfiles.set(clubId, {
      id: clubId,
      name: 'Wimbledon Racquets & Fitness Club',
      description:
        'Premier badminton and squash club in SW19 with 7 performance courts.',
      email: 'reception@wimbledonclub.co.uk',
      phone: '+442089475806',
      amenities: [
        'parking',
        'showers',
        'lockers',
        'cafe',
        'bar',
        'pro_shop',
        'wifi',
      ],
      photos: ['https://images.unsplash.com/photo-1626224583764-f87db24ac4ea'],
    });

    this.clubSettings.set(clubId, {
      guestBookingEnabled: true,
      maxAdvanceBookingDays: 14,
      cancellationGraceMinutes: 15,
      platformInventoryOnly: false,
    });

    this.bookings.set(clubId, []);
  }

  // Facilities CRUD with deactivation blocker (Spec §5.2 A06)
  getFacilities(clubId: string) {
    return this.facilities.get(clubId) ?? [];
  }

  createFacility(clubId: string, input: FacilityInput) {
    const list = this.getFacilities(clubId);
    const newFacility = {
      ...input,
      id:
        input.id ??
        `fac_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      clubId,
    };
    list.push(newFacility);
    this.facilities.set(clubId, list);
    return newFacility;
  }

  updateFacility(
    clubId: string,
    facilityId: string,
    updates: Partial<FacilityInput>,
  ) {
    const list = this.getFacilities(clubId);
    const idx = list.findIndex((f) => f.id === facilityId);
    if (idx === -1) {
      throw new ApiException(
        'NOT_FOUND',
        'Facility not found',
        HttpStatus.NOT_FOUND,
      );
    }

    const current = list[idx]!;

    // Active booking blocker: Check if disabling an active court that has upcoming active bookings
    if (updates.isActive === false && current.isActive === true) {
      this.assertNoUpcomingBookings(clubId, facilityId);
    }

    const updated = { ...current, ...updates };
    list[idx] = updated;
    this.facilities.set(clubId, list);
    return updated;
  }

  deleteFacility(clubId: string, facilityId: string) {
    const list = this.getFacilities(clubId);
    const idx = list.findIndex((f) => f.id === facilityId);
    if (idx === -1) {
      throw new ApiException(
        'NOT_FOUND',
        'Facility not found',
        HttpStatus.NOT_FOUND,
      );
    }

    // Active booking blocker: Cannot delete court with future active bookings
    this.assertNoUpcomingBookings(clubId, facilityId);

    list.splice(idx, 1);
    this.facilities.set(clubId, list);
    return { success: true };
  }

  private assertNoUpcomingBookings(clubId: string, facilityId: string) {
    const clubBookings = this.bookings.get(clubId) ?? [];
    const nowIso = new Date().toISOString();
    const conflicting = clubBookings.filter(
      (b) =>
        b.facilityId === facilityId &&
        b.endsAt > nowIso &&
        (b.status === 'confirmed' || b.status === 'pending_payment'),
    );

    if (conflicting.length > 0) {
      throw new ApiException(
        'HAS_UPCOMING_BOOKINGS',
        'Cannot deactivate facility with upcoming active bookings',
        HttpStatus.CONFLICT,
        { conflictingBookingIds: conflicting.map((c) => c.id) },
      );
    }
  }

  // Slot Templates CRUD
  getSlotTemplates(clubId: string) {
    return this.slotTemplates.get(clubId) ?? [];
  }

  setSlotTemplates(clubId: string, templates: SlotTemplateInput[]) {
    const saved = templates.map((t, idx) => ({
      ...t,
      id: t.id ?? `st_${Date.now()}_${idx}`,
      clubId,
    }));
    this.slotTemplates.set(clubId, saved);
    return saved;
  }

  // Price Rules CRUD with 422 UNPRICED_GAP validation (Spec §5.2 A08)
  getPriceRules(clubId: string) {
    return this.priceRules.get(clubId) ?? [];
  }

  setPriceRules(
    clubId: string,
    rules: PriceRuleInput[],
    operatingHours?: OperatingHoursInput,
  ) {
    // If operating hours not provided, infer from slot templates or default WRFC window
    const opHours: OperatingHoursInput = operatingHours ?? {
      openLocal: '06:00',
      closeLocal: '23:00',
      days: [0, 1, 2, 3, 4, 5, 6],
    };

    const validation = validatePriceRuleGaps(opHours, rules);
    if (!validation.valid) {
      throw new ApiException(
        'UNPRICED_GAP',
        'Unpriced hours detected in club operating window',
        HttpStatus.UNPROCESSABLE_ENTITY,
        { gaps: validation.gaps },
      );
    }

    const saved = rules.map((r, idx) => ({
      ...r,
      id: r.id ?? `pr_${Date.now()}_${idx}`,
      clubId,
    }));
    this.priceRules.set(clubId, saved);
    return saved;
  }

  // Booking Rules CRUD
  getBookingRules(clubId: string) {
    return this.bookingRules.get(clubId) ?? [];
  }

  setBookingRules(clubId: string, rules: BookingRuleInput[]) {
    const saved = rules.map((r, idx) => ({
      ...r,
      id: r.id ?? `br_${Date.now()}_${idx}`,
      clubId,
    }));
    this.bookingRules.set(clubId, saved);
    return saved;
  }

  // Cancellation Policies CRUD
  getCancellationPolicies(clubId: string) {
    return this.cancellationPolicies.get(clubId) ?? [];
  }

  setCancellationPolicies(clubId: string, policies: CancellationPolicyInput[]) {
    const saved = policies.map((p, idx) => ({
      ...p,
      id: p.id ?? `pol_${Date.now()}_${idx}`,
      clubId,
    }));
    this.cancellationPolicies.set(clubId, saved);
    return saved;
  }

  // Platform Allocations CRUD
  getPlatformAllocations(clubId: string) {
    return this.platformAllocations.get(clubId) ?? [];
  }

  createPlatformAllocation(clubId: string, input: PlatformAllocationInput) {
    const list = this.getPlatformAllocations(clubId);
    const newAlloc = {
      ...input,
      id:
        input.id ??
        `pa_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      clubId,
    };
    list.push(newAlloc);
    this.platformAllocations.set(clubId, list);
    return newAlloc;
  }

  deletePlatformAllocation(clubId: string, id: string) {
    const list = this.getPlatformAllocations(clubId);
    const idx = list.findIndex((a) => a.id === id);
    if (idx !== -1) {
      list.splice(idx, 1);
      this.platformAllocations.set(clubId, list);
    }
    return { success: true };
  }

  // Profile & Settings
  getProfile(clubId: string) {
    const profile = this.clubProfiles.get(clubId);
    if (!profile) {
      throw new ApiException(
        'NOT_FOUND',
        'Club profile not found',
        HttpStatus.NOT_FOUND,
      );
    }
    return profile;
  }

  updateProfile(clubId: string, updates: Partial<ClubProfileInput>) {
    const current = this.getProfile(clubId);
    const updated = { ...current, ...updates };
    this.clubProfiles.set(clubId, updated);
    return updated;
  }

  getSettings(clubId: string) {
    const settings = this.clubSettings.get(clubId);
    if (!settings) {
      throw new ApiException(
        'NOT_FOUND',
        'Club settings not found',
        HttpStatus.NOT_FOUND,
      );
    }
    return settings;
  }

  updateSettings(
    clubId: string,
    updates: Partial<
      typeof this.clubSettings extends Map<any, infer V> ? V : never
    >,
  ) {
    const current = this.getSettings(clubId);
    const updated = { ...current, ...updates };
    this.clubSettings.set(clubId, updated);
    return updated;
  }

  // Helper for test setup: inject booking
  addBooking(clubId: string, booking: BookingEntity) {
    const list = this.bookings.get(clubId) ?? [];
    list.push(booking);
    this.bookings.set(clubId, list);
  }
}
