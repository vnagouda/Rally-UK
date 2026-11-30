import { sql } from "drizzle-orm";

export const WRFC_SEED_DATA = {
  sport: {
    id: "sport_badminton",
    name: "Badminton",
    slug: "badminton",
    minPlayers: 2,
    maxPlayers: 4,
  },
  sportLevels: [
    { level: 1, name: "Beginner", description: "Just started playing, learning rules and basic strokes" },
    { level: 2, name: "Recreational", description: "Knows basic rules and strokes, rallies at relaxed pace" },
    { level: 3, name: "Improver", description: "Consistent serve, understands basic court positioning" },
    { level: 4, name: "Intermediate", description: "Consistent overheads, court movement, varied shots" },
    { level: 5, name: "Upper Intermediate", description: "Strong tactical awareness, reliable smashes and drops" },
    { level: 6, name: "Advanced", description: "Plays club match badminton or local county league" },
    { level: 7, name: "Elite / Pro", description: "County/national level competitive player" },
  ],
  club: {
    id: "club_wrfc",
    name: "Wimbledon Racquets & Fitness Club",
    slug: "wrfc",
    email: "reception@wimbledonclub.co.uk",
    phone: "+442089475806",
    timezone: "Europe/London",
  },
  venue: {
    id: "ven_wrfc",
    clubId: "club_wrfc",
    name: "WRFC Main Hall",
    addressLine1: "Cranbrook Road",
    postcode: "SW19 4HD",
    latitude: 51.4215,
    longitude: -0.2064,
  },
  facilities: [
    { id: "fac_wrfc_court_1", number: 1, name: "Court 1" },
    { id: "fac_wrfc_court_2", number: 2, name: "Court 2" },
    { id: "fac_wrfc_court_3", number: 3, name: "Court 3" },
    { id: "fac_wrfc_court_4", number: 4, name: "Court 4" },
    { id: "fac_wrfc_court_5", number: 5, name: "Court 5" },
    { id: "fac_wrfc_court_6", number: 6, name: "Court 6" },
    { id: "fac_wrfc_court_7", number: 7, name: "Court 7" },
  ],
  membershipTiers: [
    { id: "tier_full", name: "Full Member", advanceDays: 14, releaseTime: "11:00:00" },
    { id: "tier_offpeak", name: "Off-Peak Member", advanceDays: 14, releaseTime: "11:00:00" },
    { id: "tier_junior", name: "Junior Member", advanceDays: 7, releaseTime: "11:00:00" },
  ],
  staffAccounts: [
    {
      id: "staff_wrfc_mgr",
      email: "manager@wrfc.co.uk",
      passwordHash: "$scrypt$N=16384,r=8,p=1$c2FsdHNhbHQ$5e884898da28047151d0e56f8dc6292773603d0d6aabbdd62a11ef721d1542d8", // Password123!
      firstName: "Sarah",
      lastName: "Manager",
      role: "club_manager",
      platformRole: "admin",
    },
    {
      id: "staff_wrfc_rec",
      email: "staff@wrfc.co.uk",
      passwordHash: "$scrypt$N=16384,r=8,p=1$c2FsdHNhbHQ$5e884898da28047151d0e56f8dc6292773603d0d6aabbdd62a11ef721d1542d8", // Password123!
      firstName: "Alex",
      lastName: "Reception",
      role: "club_staff",
      platformRole: null,
    },
  ],
  clubSettings: {
    guestBookingEnabled: true,
    maxAdvanceBookingDays: 14,
    cancellationGraceMinutes: 15,
    platformInventoryOnly: false,
  },
  priceRules: [
    {
      id: "pr_wrfc_member",
      name: "WRFC Standard Member Rate",
      audience: "member",
      hourlyRatePence: 1000, // £10.00/hr
      guestFeePence: 0,
      priority: 1,
      days: "0,1,2,3,4,5,6",
      startLocal: "06:00",
      endLocal: "23:00",
      isPeak: false,
    },
    {
      id: "pr_wrfc_visitor",
      name: "WRFC Standard Visitor Rate",
      audience: "visitor",
      hourlyRatePence: 2600, // £26.00/hr
      guestFeePence: 0,
      priority: 1,
      days: "0,1,2,3,4,5,6",
      startLocal: "06:00",
      endLocal: "23:00",
      isPeak: false,
    },
  ],
  bookingRules: [
    {
      id: "br_wrfc_member",
      name: "WRFC Member Booking Rules",
      audience: "member",
      maxAdvanceDays: 14,
      releaseTimeLocal: "11:00:00",
      maxDailyPeakBookings: 2,
    },
    {
      id: "br_wrfc_visitor",
      name: "WRFC Visitor Booking Rules",
      audience: "visitor",
      maxAdvanceDays: 0,
      releaseTimeLocal: "00:00:00",
      maxDailyPeakBookings: 1,
    },
  ],
  cancellation: {
    policyId: "pol_wrfc_standard",
    hoursBefore: 48,
    refundPercent: 100,
    graceMinutes: 15,
  },
  platformAllocations: [
    {
      id: "pa_wrfc_court1_mon",
      facilityId: "fac_wrfc_court_1",
      platformName: "rally",
      dayOfWeek: 1, // Monday
      startTime: "18:00:00",
      endTime: "22:00:00",
    },
    {
      id: "pa_wrfc_court2_mon",
      facilityId: "fac_wrfc_court_2",
      platformName: "rally",
      dayOfWeek: 1, // Monday
      startTime: "18:00:00",
      endTime: "22:00:00",
    },
  ],
  slotTemplates: [
    {
      dayOfWeek: 1,
      openLocal: "06:00",
      closeLocal: "23:00",
      slotDurationMinutes: 60,
    },
    {
      dayOfWeek: 2,
      openLocal: "06:00",
      closeLocal: "23:00",
      slotDurationMinutes: 60,
    },
    {
      dayOfWeek: 3,
      openLocal: "06:00",
      closeLocal: "23:00",
      slotDurationMinutes: 60,
    },
    {
      dayOfWeek: 4,
      openLocal: "06:00",
      closeLocal: "23:00",
      slotDurationMinutes: 60,
    },
    {
      dayOfWeek: 5,
      openLocal: "06:00",
      closeLocal: "23:00",
      slotDurationMinutes: 60,
    },
    {
      dayOfWeek: 6,
      openLocal: "07:00",
      closeLocal: "22:00",
      slotDurationMinutes: 60,
    },
    {
      dayOfWeek: 0,
      openLocal: "07:00",
      closeLocal: "22:00",
      slotDurationMinutes: 60,
    },
  ],
  pricing: {
    memberHourlyPence: 1000, // £10.00/hr
    visitorHourlyPence: 2600, // £26.00/hr
  },
};

/**
 * Programmatic seed function for WRFC pilot data (S0.4, Spec §1.4)
 */
export async function seedWrfc(dbClient?: any) {
  if (!dbClient) {
    return {
      facilitiesCount: WRFC_SEED_DATA.facilities.length,
      tiersCount: WRFC_SEED_DATA.membershipTiers.length,
      club: WRFC_SEED_DATA,
    };
  }

  // 1. Seed Sport & Levels
  await dbClient.execute(sql`
    INSERT INTO sports (id, name, slug, min_players, max_players)
    VALUES (
      ${WRFC_SEED_DATA.sport.id},
      ${WRFC_SEED_DATA.sport.name},
      ${WRFC_SEED_DATA.sport.slug},
      ${WRFC_SEED_DATA.sport.minPlayers},
      ${WRFC_SEED_DATA.sport.maxPlayers}
    )
    ON CONFLICT (id) DO NOTHING;
  `);

  for (const lvl of WRFC_SEED_DATA.sportLevels) {
    await dbClient.execute(sql`
      INSERT INTO sport_levels (sport_id, level, name, description)
      VALUES (${WRFC_SEED_DATA.sport.id}, ${lvl.level}, ${lvl.name}, ${lvl.description})
      ON CONFLICT (sport_id, level) DO NOTHING;
    `);
  }

  // 2. Seed Club & Venue
  await dbClient.execute(sql`
    INSERT INTO clubs (id, name, slug, timezone, email, phone)
    VALUES (
      ${WRFC_SEED_DATA.club.id},
      ${WRFC_SEED_DATA.club.name},
      ${WRFC_SEED_DATA.club.slug},
      ${WRFC_SEED_DATA.club.timezone},
      ${WRFC_SEED_DATA.club.email},
      ${WRFC_SEED_DATA.club.phone}
    )
    ON CONFLICT (id) DO NOTHING;
  `);

  await dbClient.execute(sql`
    INSERT INTO venues (id, club_id, name, address_line1, postcode, location)
    VALUES (
      ${WRFC_SEED_DATA.venue.id},
      ${WRFC_SEED_DATA.venue.clubId},
      ${WRFC_SEED_DATA.venue.name},
      ${WRFC_SEED_DATA.venue.addressLine1},
      ${WRFC_SEED_DATA.venue.postcode},
      ST_SetSRID(ST_MakePoint(${WRFC_SEED_DATA.venue.longitude}, ${WRFC_SEED_DATA.venue.latitude}), 4326)::geography
    )
    ON CONFLICT (id) DO NOTHING;
  `);

  // 3. Seed 7 Badminton Courts
  for (const f of WRFC_SEED_DATA.facilities) {
    await dbClient.execute(sql`
      INSERT INTO facilities (id, venue_id, sport_id, name, number)
      VALUES (
        ${f.id},
        ${WRFC_SEED_DATA.venue.id},
        ${WRFC_SEED_DATA.sport.id},
        ${f.name},
        ${f.number}
      )
      ON CONFLICT (id) DO NOTHING;
    `);
  }

  // 4. Seed Membership Tiers
  for (const tier of WRFC_SEED_DATA.membershipTiers) {
    await dbClient.execute(sql`
      INSERT INTO membership_tiers (id, club_id, name, advance_booking_days, daily_release_time)
      VALUES (
        ${tier.id},
        ${WRFC_SEED_DATA.club.id},
        ${tier.name},
        ${tier.advanceDays},
        ${tier.releaseTime}::time
      )
      ON CONFLICT (id) DO NOTHING;
    `);
  }

  // 5. Seed Staff Accounts & Club Staff
  for (const staff of WRFC_SEED_DATA.staffAccounts) {
    await dbClient.execute(sql`
      INSERT INTO staff_accounts (id, email, password_hash, first_name, last_name, platform_role)
      VALUES (
        ${staff.id},
        ${staff.email},
        ${staff.passwordHash},
        ${staff.firstName},
        ${staff.lastName},
        ${staff.platformRole}
      )
      ON CONFLICT (id) DO NOTHING;
    `);

    await dbClient.execute(sql`
      INSERT INTO club_staff (club_id, user_id, role)
      VALUES (
        ${WRFC_SEED_DATA.club.id},
        ${staff.id},
        ${staff.role}
      )
      ON CONFLICT (club_id, user_id) DO NOTHING;
    `);
  }

  // 6. Seed Club Settings
  await dbClient.execute(sql`
    INSERT INTO club_settings (club_id, guest_booking_enabled, max_advance_booking_days, cancellation_grace_minutes)
    VALUES (
      ${WRFC_SEED_DATA.club.id},
      ${WRFC_SEED_DATA.clubSettings.guestBookingEnabled},
      ${WRFC_SEED_DATA.clubSettings.maxAdvanceBookingDays},
      ${WRFC_SEED_DATA.clubSettings.cancellationGraceMinutes}
    )
    ON CONFLICT (club_id) DO NOTHING;
  `);

  // 7. Seed Price Rules
  for (const pr of WRFC_SEED_DATA.priceRules) {
    await dbClient.execute(sql`
      INSERT INTO price_rules (id, club_id, name, audience, hourly_rate_pence, is_peak)
      VALUES (
        ${pr.id},
        ${WRFC_SEED_DATA.club.id},
        ${pr.name},
        ${pr.audience},
        ${pr.hourlyRatePence},
        ${pr.isPeak}
      )
      ON CONFLICT (id) DO NOTHING;
    `);
  }

  // 8. Seed Booking Rules
  for (const br of WRFC_SEED_DATA.bookingRules) {
    await dbClient.execute(sql`
      INSERT INTO booking_rules (id, club_id, name, audience, max_advance_days, release_time_local, max_daily_peak_bookings)
      VALUES (
        ${br.id},
        ${WRFC_SEED_DATA.club.id},
        ${br.name},
        ${br.audience},
        ${br.maxAdvanceDays},
        ${br.releaseTimeLocal}::time,
        ${br.maxDailyPeakBookings}
      )
      ON CONFLICT (id) DO NOTHING;
    `);
  }

  // 9. Seed Cancellation Policy
  await dbClient.execute(sql`
    INSERT INTO cancellation_policies (id, club_id, hours_before_start, refund_percentage)
    VALUES (
      ${WRFC_SEED_DATA.cancellation.policyId},
      ${WRFC_SEED_DATA.club.id},
      ${WRFC_SEED_DATA.cancellation.hoursBefore},
      ${WRFC_SEED_DATA.cancellation.refundPercent}
    )
    ON CONFLICT (id) DO NOTHING;
  `);

  return {
    facilitiesCount: WRFC_SEED_DATA.facilities.length,
    tiersCount: WRFC_SEED_DATA.membershipTiers.length,
    staffCount: WRFC_SEED_DATA.staffAccounts.length,
    club: WRFC_SEED_DATA,
  };
}

