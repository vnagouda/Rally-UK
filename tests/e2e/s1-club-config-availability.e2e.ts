/**
 * Milestone 1 (Slice S1.1) E2E Test Suite:
 * Staff Auth, Tenancy Guard, Club Config CRUD, Geo & Availability Engine
 *
 * Spec: Spec §5.2, §6.4 (R-RULE-1..4), §6.5 (R-PRICE-1), §6.8 (R-CAN-1),
 *       §6.12 (R-TIME-1..4), §8.3, §8.4, §9.2, §9.3 (BOLA protection)
 */

import test, { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import { ApiServer } from "./harness/api-server.ts";
import { E2ETestClient } from "./harness/named-pipe-client.ts";

describe("Milestone 1 (Slice S1.1): Staff Auth, Tenancy Guard, Club Config CRUD & Availability Engine", () => {
  let server: ApiServer;
  let client: E2ETestClient;
  let pipeName: string;

  let wrfcManagerToken: string;
  let wrfcStaffToken: string;
  let otherClubToken: string;
  let playerToken: string;

  before(async () => {
    server = new ApiServer();
    pipeName = await server.start();
    client = new E2ETestClient(pipeName);

    // Player token for RBAC rejection tests
    playerToken = server.issueAccessToken("usr_player_1", "player", "player");
  });

  after(async () => {
    await client.close();
    await server.stop();
  });

  // ===========================================================================
  // 1. Staff Authentication & RS256 JWT Verification (Spec §9.2)
  // ===========================================================================
  describe("1. Staff Authentication & RS256 JWT Issuance", () => {
    it("TC-S1-AUTH-01: Manager login with valid TOTP succeeds and returns 12h RS256 club token", async () => {
      const validTotp = server.generateTotp("JBSWY3DPEHPK3PXP");
      const res = await client.post("/v1/club/auth/login", {
        email: "manager@wrfc.co.uk",
        password: "Password123!",
        totpCode: validTotp,
      });

      assert.equal(res.status, 200);
      assert.ok(res.data.accessToken, "Must issue RS256 access token");
      assert.equal(res.data.expiresIn, 43200, "Token expiry must be 12 hours (43200s)");
      assert.equal(res.data.staffAccount.role, "club_manager");
      assert.equal(res.data.staffAccount.clubId, "club_wrfc");

      wrfcManagerToken = res.data.accessToken;

      // Verify JWT claims
      const verified = server.verifyAccessToken(wrfcManagerToken);
      assert.equal(verified.valid, true);
      assert.equal(verified.payload.aud, "club", "Audience must be 'club'");
      assert.equal(verified.payload.clubId, "club_wrfc");
      assert.equal(verified.payload.role, "club_manager");
      assert.equal(verified.payload.exp - verified.payload.iat, 43200);
    });

    it("TC-S1-AUTH-01b: Manager login with missing TOTP returns 401 INVALID_CREDENTIALS", async () => {
      const res = await client.post("/v1/club/auth/login", {
        email: "manager@wrfc.co.uk",
        password: "Password123!",
      });

      assert.equal(res.status, 401);
      assert.equal(res.data.error.code, "INVALID_CREDENTIALS");
    });

    it("TC-S1-AUTH-01c: Manager login with invalid TOTP returns 401 INVALID_CREDENTIALS", async () => {
      const res = await client.post("/v1/club/auth/login", {
        email: "manager@wrfc.co.uk",
        password: "Password123!",
        totpCode: "000000",
      });

      assert.equal(res.status, 401);
      assert.equal(res.data.error.code, "INVALID_CREDENTIALS");
    });

    it("TC-S1-AUTH-02: Staff receptionist login succeeds without TOTP with club_staff role", async () => {
      const res = await client.post("/v1/club/auth/login", {
        email: "staff@wrfc.co.uk",
        password: "Password123!",
      });

      assert.equal(res.status, 200);
      assert.equal(res.data.staffAccount.role, "club_staff");
      assert.equal(res.data.staffAccount.clubId, "club_wrfc");
      wrfcStaffToken = res.data.accessToken;
    });

    it("TC-S1-AUTH-03: Invalid credentials returns 401 INVALID_CREDENTIALS", async () => {
      const res = await client.post("/v1/club/auth/login", {
        email: "manager@wrfc.co.uk",
        password: "WrongPassword!",
      });

      assert.equal(res.status, 401);
      assert.equal(res.data.error.code, "INVALID_CREDENTIALS");
    });

    it("TC-S1-AUTH-04: Other club manager logs in with valid TOTP for cross-tenant testing", async () => {
      const validTotp = server.generateTotp("JBSWY3DPEHPK3PXP");
      const res = await client.post("/v1/club/auth/login", {
        email: "manager@otherclub.co.uk",
        password: "Password123!",
        totpCode: validTotp,
      });

      assert.equal(res.status, 200);
      assert.equal(res.data.staffAccount.clubId, "club_other");
      otherClubToken = res.data.accessToken;
    });
  });

  // ===========================================================================
  // 2. Tenancy Isolation & ClubRoleGuard BOLA Defense (Spec §9.3, AGENTS.md §4)
  // ===========================================================================
  describe("2. Tenancy Isolation & ClubRoleGuard", () => {
    it("TC-S1-TENANT-01: Cross-tenant access returns HTTP 404 NOT_FOUND (prevent BOLA enumeration)", async () => {
      // Staff belonging to club_other tries to access club_wrfc facilities
      const res = await client.get("/v1/club/club_wrfc/facilities", {
        Authorization: `Bearer ${otherClubToken}`,
      });

      assert.equal(res.status, 404, "Cross-tenant access MUST return 404 (never 403)");
      assert.equal(res.data.error.code, "NOT_FOUND");
    });

    it("TC-S1-TENANT-01b: Token missing clubId passed to /v1/club/:clubId/... returns HTTP 404 NOT_FOUND", async () => {
      // Unscoped club token without clubId claim
      const unscopedToken = server.issueAccessToken("usr_unscoped", "club_manager", "club");
      const res = await client.get("/v1/club/club_wrfc/facilities", {
        Authorization: `Bearer ${unscopedToken}`,
      });

      assert.equal(res.status, 404, "Unscoped club token must return 404 on club endpoints");
      assert.equal(res.data.error.code, "NOT_FOUND");
    });

    it("TC-S1-TENANT-02: Player token is rejected with HTTP 403 FORBIDDEN on club endpoints", async () => {
      const res = await client.get("/v1/club/club_wrfc/facilities", {
        Authorization: `Bearer ${playerToken}`,
      });

      assert.equal(res.status, 403, "Player audience token must be rejected with 403");
      assert.equal(res.data.error.code, "FORBIDDEN");
    });

    it("TC-S1-TENANT-03: Missing authorization header returns 401 UNAUTHENTICATED", async () => {
      const res = await client.get("/v1/club/club_wrfc/facilities");

      assert.equal(res.status, 401);
      assert.equal(res.data.error.code, "UNAUTHENTICATED");
    });
  });

  // ===========================================================================
  // 3. Club Config CRUD & Validation Rules (Spec §5.2, §6.5, §8.4)
  // ===========================================================================
  describe("3. Club Config CRUD Endpoints", () => {
    it("TC-S1-CONF-01: Facilities list returns seeded 7 courts for WRFC", async () => {
      const res = await client.get("/v1/club/club_wrfc/facilities", {
        Authorization: `Bearer ${wrfcManagerToken}`,
      });

      assert.equal(res.status, 200);
      assert.ok(Array.isArray(res.data));
      assert.equal(res.data.length, 7, "WRFC pilot has 7 courts");
    });

    it("TC-S1-CONF-02: Create and update new facility", async () => {
      const createRes = await client.post(
        "/v1/club/club_wrfc/facilities",
        {
          name: "Court 8",
          number: 8,
          sportId: "sport_badminton",
          isActive: true,
        },
        { Authorization: `Bearer ${wrfcManagerToken}` }
      );

      assert.equal(createRes.status, 201);
      assert.equal(createRes.data.name, "Court 8");
      const facId = createRes.data.id;

      // Update name
      const patchRes = await client.patch(
        `/v1/club/club_wrfc/facilities/${facId}`,
        { name: "Court 8 (Renovated)" },
        { Authorization: `Bearer ${wrfcManagerToken}` }
      );
      assert.equal(patchRes.status, 200);
      assert.equal(patchRes.data.name, "Court 8 (Renovated)");

      // Clean up Court 8
      const delRes = await client.delete(`/v1/club/club_wrfc/facilities/${facId}`, {
        Authorization: `Bearer ${wrfcManagerToken}`,
      });
      assert.equal(delRes.status, 200);
    });

    it("TC-S1-CONF-03: Deactivating facility with upcoming active bookings is blocked (409 HAS_UPCOMING_BOOKINGS)", async () => {
      // Inject upcoming booking on Court 1
      server.bookings.set("club_wrfc", [
        {
          id: "bk_test_upcoming",
          clubId: "club_wrfc",
          facilityId: "fac_wrfc_court_1",
          userId: "usr_booker_1",
          startsAt: "2026-11-20T18:00:00Z",
          endsAt: "2026-11-20T19:00:00Z",
          status: "confirmed",
        },
      ]);

      // Attempt to deactivate Court 1
      const patchRes = await client.patch(
        "/v1/club/club_wrfc/facilities/fac_wrfc_court_1",
        { isActive: false },
        { Authorization: `Bearer ${wrfcManagerToken}` }
      );

      assert.equal(patchRes.status, 409, "Must block deactivation with 409");
      assert.equal(patchRes.data.error.code, "HAS_UPCOMING_BOOKINGS");

      // Attempt to delete Court 1
      const delRes = await client.delete("/v1/club/club_wrfc/facilities/fac_wrfc_court_1", {
        Authorization: `Bearer ${wrfcManagerToken}`,
      });
      assert.equal(delRes.status, 409);
      assert.equal(delRes.data.error.code, "HAS_UPCOMING_BOOKINGS");

      // Clear the booking
      server.bookings.set("club_wrfc", []);
    });

    it("TC-S1-CONF-04: Price rules with unpriced gap fails with HTTP 422 UNPRICED_GAP", async () => {
      // Incomplete price rules leaving 12:00 to 23:00 unpriced
      const res = await client.put(
        "/v1/club/club_wrfc/price-rules",
        {
          operatingHours: { openLocal: "06:00", closeLocal: "23:00", days: [1, 2, 3, 4, 5] },
          rules: [
            {
              audience: "member",
              days: [1, 2, 3, 4, 5],
              startLocal: "06:00",
              endLocal: "12:00",
              hourlyRatePence: 1000,
            },
          ],
        },
        { Authorization: `Bearer ${wrfcManagerToken}` }
      );

      assert.equal(res.status, 422);
      assert.equal(res.data.error.code, "UNPRICED_GAP");
      assert.ok(res.data.error.details.gaps.length > 0);
    });

    it("TC-S1-CONF-05: Price rules covering complete operating window succeeds", async () => {
      const res = await client.put(
        "/v1/club/club_wrfc/price-rules",
        {
          operatingHours: { openLocal: "06:00", closeLocal: "23:00", days: [0, 1, 2, 3, 4, 5, 6] },
          rules: [
            {
              audience: "member",
              days: [0, 1, 2, 3, 4, 5, 6],
              startLocal: "06:00",
              endLocal: "23:00",
              hourlyRatePence: 1000,
            },
            {
              audience: "visitor",
              days: [0, 1, 2, 3, 4, 5, 6],
              startLocal: "06:00",
              endLocal: "23:00",
              hourlyRatePence: 2600,
            },
          ],
        },
        { Authorization: `Bearer ${wrfcManagerToken}` }
      );

      assert.equal(res.status, 200);
    });

    it("TC-S1-CONF-06: Booking rules and cancellation policy CRUD", async () => {
      // Update booking rules
      const brRes = await client.put(
        "/v1/club/club_wrfc/booking-rules",
        [
          {
            name: "Member Advance Window",
            audience: "member",
            maxAdvanceDays: 14,
            releaseTimeLocal: "11:00:00",
            maxDailyPeakBookings: 2,
          },
        ],
        { Authorization: `Bearer ${wrfcManagerToken}` }
      );
      assert.equal(brRes.status, 200);

      // Update cancellation policies
      const cpRes = await client.put(
        "/v1/club/club_wrfc/cancellation-policies",
        [
          { hoursBeforeStart: 48, refundPercentage: 100, graceMinutes: 15 },
          { hoursBeforeStart: 24, refundPercentage: 50, graceMinutes: 15 },
        ],
        { Authorization: `Bearer ${wrfcManagerToken}` }
      );
      assert.equal(cpRes.status, 200);
      assert.equal(cpRes.data.length, 2);
    });

    it("TC-S1-CONF-07: Platform allocations and profile update", async () => {
      const paRes = await client.post(
        "/v1/club/club_wrfc/platform-allocations",
        {
          facilityId: "fac_wrfc_court_3",
          platformName: "rally",
          dayOfWeek: 2,
          startTime: "19:00:00",
          endTime: "21:00:00",
        },
        { Authorization: `Bearer ${wrfcManagerToken}` }
      );
      assert.equal(paRes.status, 201);
      const paId = paRes.data.id;

      // Delete allocation
      const delPa = await client.delete(`/v1/club/club_wrfc/platform-allocations/${paId}`, {
        Authorization: `Bearer ${wrfcManagerToken}`,
      });
      assert.equal(delPa.status, 200);

      // Profile PATCH
      const profRes = await client.patch(
        "/v1/club/club_wrfc/profile",
        { description: "Updated Wimbledon Badminton Club Description" },
        { Authorization: `Bearer ${wrfcManagerToken}` }
      );
      assert.equal(profRes.status, 200);
      assert.equal(profRes.data.description, "Updated Wimbledon Badminton Club Description");
    });
  });

  // ===========================================================================
  // 4. Discovery & Availability Engine (Spec §8.3, §6.12, R-TIME-1..4)
  // ===========================================================================
  describe("4. Player Discovery & Availability Engine", () => {
    it("TC-S1-AVAIL-01: Postcode geocoding proxy resolves SW19 4HD", async () => {
      const res = await client.get("/v1/geo/postcode/SW19 4HD");
      assert.equal(res.status, 200);
      assert.equal(res.data.postcode, "SW19 4HD");
      assert.equal(res.data.latitude, 51.4215);
      assert.equal(res.data.longitude, -0.2064);
      assert.equal(res.data.outcode, "SW19");
    });

    it("TC-S1-AVAIL-02: Venue radius search returns WRFC within 5 miles with slot chips", async () => {
      const res = await client.get("/v1/venues?lat=51.4215&lng=-0.2064&radius=5");
      assert.equal(res.status, 200);
      assert.ok(res.data.venues.length > 0);
      const wrfc = res.data.venues.find((v: any) => v.id === "ven_wrfc");
      assert.ok(wrfc, "Must return WRFC venue");
      assert.equal(wrfc.distanceMiles, 0);
      assert.equal(wrfc.fromPricePence, 1000);
      assert.ok(Array.isArray(wrfc.nextSlots));
    });

    it("TC-S1-AVAIL-03: Venue detail returns courts and price matrix", async () => {
      const res = await client.get("/v1/venues/ven_wrfc");
      assert.equal(res.status, 200);
      assert.equal(res.data.name, "WRFC Main Hall");
      assert.equal(res.data.facilities.length, 7);
      assert.equal(res.data.priceMatrix.memberHourlyPence, 1000);
      assert.equal(res.data.priceMatrix.visitorHourlyPence, 2600);
    });

    it("TC-S1-AVAIL-04: Availability engine returns hourly slots with correct visitor pricing", async () => {
      const res = await client.get("/v1/venues/ven_wrfc/availability?date=2026-11-16&duration=60&audience=visitor");
      assert.equal(res.status, 200);
      assert.ok(Array.isArray(res.data));
      assert.ok(res.data.length > 0);

      // Verify slot price is 2600 pence for visitor
      assert.equal(res.data[0].pricePence, 2600);
      assert.equal(res.data[0].available, true);
    });

    it("TC-S1-AVAIL-05: Booked slots are marked available: false", async () => {
      // Inject confirmed booking on Court 2 at 18:00
      server.bookings.set("club_wrfc", [
        {
          id: "bk_c2_1800",
          clubId: "club_wrfc",
          facilityId: "fac_wrfc_court_2",
          userId: "usr_test_b",
          startsAt: "2026-11-16T18:00:00.000Z",
          endsAt: "2026-11-16T19:00:00.000Z",
          status: "confirmed",
        },
      ]);

      const res = await client.get("/v1/venues/ven_wrfc/availability?date=2026-11-16&duration=60&audience=visitor");
      assert.equal(res.status, 200);

      const court2_1800 = res.data.find(
        (s: any) => s.facilityId === "fac_wrfc_court_2" && s.localLabel.startsWith("18:00")
      );
      assert.ok(court2_1800);
      assert.equal(court2_1800.available, false, "Booked slot must be marked available: false");

      const court1_1800 = res.data.find(
        (s: any) => s.facilityId === "fac_wrfc_court_1" && s.localLabel.startsWith("18:00")
      );
      assert.ok(court1_1800);
      assert.equal(court1_1800.available, true, "Unbooked court at same time must remain available");

      // Reset bookings
      server.bookings.set("club_wrfc", []);
    });

    it("TC-S1-AVAIL-06: DST Spring Forward (28 Mar 2027) skips missing 01:00 hour", async () => {
      const res = await client.get("/v1/venues/ven_wrfc/availability?date=2027-03-28&duration=60");
      assert.equal(res.status, 200);

      // Verify no slot contains 01:00 (clock jumped 01:00 -> 02:00)
      const slot0100 = res.data.find((s: any) => s.localLabel.startsWith("01:00"));
      assert.equal(slot0100, undefined, "Spring forward missing hour 01:00 must be skipped");
    });

    it("TC-S1-AVAIL-07: Platform inventory only filter restricts slots to allocations", async () => {
      // Toggle platformInventoryOnly to true
      server.clubSettings.set("club_wrfc", {
        guestBookingEnabled: true,
        maxAdvanceBookingDays: 14,
        cancellationGraceMinutes: 15,
        platformInventoryOnly: true,
      });

      // Query Monday 2026-11-16 (dayOfWeek: 1)
      const res = await client.get("/v1/venues/ven_wrfc/availability?date=2026-11-16&duration=60");
      assert.equal(res.status, 200);

      // All returned slots must fall within Court 1 or Court 2 between 18:00 and 22:00
      for (const slot of res.data) {
        assert.ok(
          slot.facilityId === "fac_wrfc_court_1" || slot.facilityId === "fac_wrfc_court_2",
          "Only allocated courts 1 and 2 must appear"
        );
        const hour = parseInt(slot.localLabel.split(":")[0], 10);
        assert.ok(hour >= 18 && hour < 22, `Slot hour ${hour} must fall within 18:00-22:00 allocation`);
      }

      // Reset setting
      server.clubSettings.set("club_wrfc", {
        guestBookingEnabled: true,
        maxAdvanceBookingDays: 14,
        cancellationGraceMinutes: 15,
        platformInventoryOnly: false,
      });
    });
  });
});
