/**
 * E2E Test Fixtures & WRFC Pilot Seed Constants
 * Spec: Spec §1.4, §7.4, §15.4
 */

export const FIXTURES = {
  wrfc: {
    id: "club_wrfc",
    name: "Wimbledon Racquets & Fitness Club",
    slug: "wrfc",
    postcode: "SW19 4HD",
    latitude: 51.4215,
    longitude: -0.2064,
    sport: "badminton",
    facilities: [
      { id: "fac_wrfc_court_1", number: 1, name: "Court 1" },
      { id: "fac_wrfc_court_2", number: 2, name: "Court 2" },
      { id: "fac_wrfc_court_3", number: 3, name: "Court 3" },
      { id: "fac_wrfc_court_4", number: 4, name: "Court 4" },
      { id: "fac_wrfc_court_5", number: 5, name: "Court 5" },
      { id: "fac_wrfc_court_6", number: 6, name: "Court 6" },
      { id: "fac_wrfc_court_7", number: 7, name: "Court 7" },
    ],
    tiers: [
      { id: "tier_full", name: "Full Member", advanceDays: 14, releaseTime: "11:00:00" },
      { id: "tier_offpeak", name: "Off-Peak Member", advanceDays: 14, releaseTime: "11:00:00" },
      { id: "tier_junior", name: "Junior Member", advanceDays: 7, releaseTime: "11:00:00" },
    ],
    pricing: {
      memberHourlyPence: 1000, // £10.00
      visitorHourlyPence: 2600, // £26.00
    },
    cancellation: {
      hoursBefore: 48,
      refundPercent: 100,
      graceMinutes: 15,
    },
  },
  dates: {
    dstSpringForward: "2027-03-28",
    dstAutumnFallback: "2027-10-31",
  },
  testUsers: {
    david: {
      id: "usr_david_smith",
      phone: "+447123456789",
      firstName: "David",
      lastName: "Smith",
      dob: "1998-05-15", // 28 years old
      sportLevel: 4, // Intermediate
    },
    underage: {
      id: "usr_underage",
      phone: "+447999111222",
      firstName: "Alex",
      lastName: "Young",
      dob: "2009-05-15", // 17 years old
    },
    alice: {
      id: "usr_alice",
      phone: "+447888111222",
      firstName: "Alice",
      lastName: "Johnson",
      dob: "1995-02-10",
      selfLevel: 3.0,
      history: [
        "attended",
        "attended",
        "attended",
        "attended",
        "attended",
        "attended",
        "attended",
        "attended",
        "attended",
        "attended",
        "attended",
        "attended",
        "attended", // 13 attended
        "late_drop",
        "late_drop",
        "late_drop",
        "late_drop", // 4 late drops
        "no_show",
        "no_show",
        "no_show", // 3 no shows
      ] as Array<"attended" | "late_drop" | "no_show">,
    },
  },
};
