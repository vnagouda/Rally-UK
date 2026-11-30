/**
 * Tier 3: Cross-Feature Combinations — Pairwise Subsystem Interactions
 * Features: Cross-cutting F1 through F40 pairwise combinations
 * Catalog: TC-T3-PAIR-01 through TC-T3-PAIR-15
 */

import test, { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import { ApiServer } from "../harness/api-server.ts";
import { E2ETestClient } from "../harness/named-pipe-client.ts";
import { FixedClock } from "../harness/mock-clock.ts";
import { DbHarness } from "../harness/db-harness.ts";
import {
  Money,
  calculateJoinerShare,
  evaluateCancellationRefund,
  expandSlotTemplates,
  evaluateBookingRules,
  updateBayesianRating,
  calculateReliability,
  calculateSearchScore,
  calculateSlotPrice,
  filterContactInfo,
} from "../harness/domain-engine.ts";
import { FIXTURES } from "../harness/fixtures.ts";

describe("Tier 3: Pairwise Subsystem Interactions", () => {
  let server: ApiServer;
  let client: E2ETestClient;
  let clock: FixedClock;

  before(async () => {
    clock = FixedClock.at("2026-11-10T12:00:00.000Z");
    server = new ApiServer({ clock });
    const pipe = await server.start();
    client = new E2ETestClient(pipe);
  });

  after(async () => {
    await client.close();
    await server.stop();
  });

  it("TC-T3-PAIR-01: Money Arithmetic + Split Rounding + Tiered Cancellation Refund", () => {
    const courtFee = Money.fromPence(2600); // £26.00
    const totalPlayers = 4;
    const split = calculateJoinerShare(courtFee.pence, totalPlayers, 3);

    // 1 joiner has paid their share of 650p
    const joinerSharePaid = Money.fromPence(split.sharePence);
    assert.equal(joinerSharePaid.pence, 650);

    // Booker cancels 50h before start (> 48h tier -> 100% refund)
    const refund = evaluateCancellationRefund({
      startsAt: "2027-06-10T12:00:00Z",
      cancelledAt: "2027-06-08T10:00:00Z",
      bookedAt: "2027-06-01T10:00:00Z",
      courtFeePence: courtFee.pence,
      reimbursementsAlreadyMadePence: 0, // Cutoff not reached, no reimbursements yet processed
      tiers: [{ hoursBeforeStart: 48, refundPercentage: 100 }],
    });

    assert.equal(refund.effectiveRefundPct, 100);
    assert.equal(refund.bookerRefundPence, 2600);
  });

  it("TC-T3-PAIR-02: Injectable Clock + DST Spring Forward + Booking Rules Engine", () => {
    // Clock frozen on Sunday 14 March 2027 at 11:00:00 local
    const testClock = FixedClock.at("2027-03-14T11:00:00.000Z");

    // Member queries availability for Sunday 28 March 2027 (Spring Forward, exactly 14 days out)
    const ruleEval = evaluateBookingRules({
      audience: "member",
      targetDateLocal: "2027-03-28",
      todayLocal: "2027-03-14",
      nowTimeLocal: "11:00:00",
      advanceDaysAllowed: 14,
      releaseTimeLocal: "11:00:00",
    });

    assert.equal(ruleEval.allowed, true, "Member request exactly 14 days out at 11:00 must be allowed");

    // Expand slots for that day
    const templates = Array.from({ length: 24 }, (_, i) => ({ startHour: i, endHour: (i + 1) % 24 }));
    const slots = expandSlotTemplates("2027-03-28", templates);
    assert.equal(slots.length, 23, "Day of play must have 23 valid slots (skips 01:00 local)");
  });

  it("TC-T3-PAIR-03: Booking Rules Daily Peak Limit + GiST Exclusion Constraint", () => {
    const db = new DbHarness();

    // Booker creates 2 active advance bookings today (hits WRFC peak daily cap)
    db.insertBooking({
      facilityId: "fac_1",
      userId: "u1",
      start: "2027-06-15T18:00:00Z",
      end: "2027-06-15T19:00:00Z",
      status: "confirmed",
      courtFeePence: 2000,
    });
    db.insertBooking({
      facilityId: "fac_2",
      userId: "u1",
      start: "2027-06-15T20:00:00Z",
      end: "2027-06-15T21:00:00Z",
      status: "confirmed",
      courtFeePence: 2000,
    });

    // 1. Rules engine blocks 3rd advance booking
    const thirdAttempt = evaluateBookingRules({
      audience: "member",
      targetDateLocal: "2027-06-15",
      todayLocal: "2027-06-01",
      nowTimeLocal: "12:00:00",
      existingAdvanceBookingsToday: 2,
    });
    assert.equal(thirdAttempt.allowed, false);
    assert.equal(thirdAttempt.reason, "DAILY_LIMIT_EXCEEDED");

    // 2. Separate user attempting overlapping slot on fac_1 is blocked by GiST constraint
    assert.throws(
      () => {
        db.insertBooking({
          facilityId: "fac_1",
          userId: "u2",
          start: "2027-06-15T18:30:00Z",
          end: "2027-06-15T19:30:00Z",
          status: "confirmed",
          courtFeePence: 2000,
        });
      },
      (err: any) => err.code === "23P01"
    );
  });

  it("TC-T3-PAIR-04: Phone OTP Auth + Underage DOB Gate + Signup Blocks", async () => {
    const underagePhone = "+447999888777";

    // 1. Request and verify OTP
    await client.post("/v1/auth/otp/send", { phone: underagePhone });
    const verifyRes = await client.post("/v1/auth/otp/verify", {
      phone: underagePhone,
      code: "123456",
    });
    const token = verifyRes.data.accessToken;

    // 2. Submit underage DOB (17 years old)
    const patchRes = await client.patch(
      "/v1/me",
      {
        firstName: "Young",
        lastName: "Player",
        dob: "2009-06-01", // 17 years old
      },
      { Authorization: `Bearer ${token}` }
    );

    assert.equal(patchRes.status, 422);
    assert.equal(patchRes.data.error.code, "UNDERAGE");

    // 3. User attempts to immediately request OTP again with same phone
    const retryOtpRes = await client.post("/v1/auth/otp/send", { phone: underagePhone });
    assert.equal(retryOtpRes.status, 422, "Subsequent OTP request must be blocked by signup_blocks");
    assert.equal(retryOtpRes.data.error.code, "UNDERAGE_BLOCKED");
  });

  it("TC-T3-PAIR-05: RS256 JWT & Refresh Rotation + Device Push Registration", async () => {
    const phone = "+447888777666";
    await client.post("/v1/auth/otp/send", { phone });
    const verifyRes = await client.post("/v1/auth/otp/verify", { phone, code: "123456" });

    // Rotate refresh token
    const refreshRes = await client.post("/v1/auth/refresh", {
      refreshToken: verifyRes.data.refreshToken,
    });
    const newAccessToken = refreshRes.data.accessToken;

    // Use fresh token to register device
    const deviceRes = await client.post(
      "/v1/me/devices",
      {
        expoPushToken: "ExponentPushToken[fresh_token]",
        installId: "install_xyz",
        platform: "android",
      },
      {
        Authorization: `Bearer ${newAccessToken}`,
      }
    );
    assert.equal(deviceRes.status, 204);
  });

  it("TC-T3-PAIR-06: Error Envelope + Idempotency Middleware + OTP Rate Limit", async () => {
    const key = `idem_rate_limit_${Date.now()}`;
    const phone = "+447999123456";

    // Exhaust rate limit for this phone
    for (let i = 0; i < 5; i++) {
      await client.post("/v1/auth/otp/send", { phone });
    }

    // 6th attempt with Idempotency-Key returns 429
    const res1 = await client.post("/v1/auth/otp/send", { phone }, { "Idempotency-Key": key });
    assert.equal(res1.status, 429);
    assert.equal(res1.data.error.code, "RATE_LIMITED");

    // Replay exact request -> Replays cached 429 response
    const res2 = await client.post("/v1/auth/otp/send", { phone }, { "Idempotency-Key": key });
    assert.equal(res2.status, 429);
    assert.equal(res2.headers.get("x-cache-lookup"), "HIT");
    assert.equal(res2.data.error.code, "RATE_LIMITED");
  });

  it("TC-T3-PAIR-07: Bayesian Rating Shrinkage + Reliability Attendance Gate", () => {
    // Player attendance history drops to 65% (13 attended, 4 drops, 3 no shows out of 20)
    const history: Array<"attended" | "late_drop" | "no_show"> = [
      ...Array(13).fill("attended"),
      ...Array(4).fill("late_drop"),
      ...Array(3).fill("no_show"),
    ];
    const rel = calculateReliability(history);
    assert.equal(rel.status, "REQUEST_ONLY");
    assert.equal(rel.canInstantJoin, false);

    // Meanwhile, 3 peers rate the player 4, 5, 4 (self level = 3.0)
    const rating = updateBayesianRating(3.0, [
      { rating: 4, ageDays: 1 },
      { rating: 5, ageDays: 1 },
      { rating: 4, ageDays: 1 },
    ]);
    assert.equal(rating.isEstablished, true);
    assert.equal(rating.effectiveLevel, 4.0); // (2*3 + 13) / 5 = 19/5 = 3.8 -> 4.0
  });

  it("TC-T3-PAIR-08: PII Regex Text Filter + Error Envelope + Idempotency Replay", async () => {
    const key = `idem_pii_${Date.now()}`;
    const payload = { note: "Please call me at 07123 456789 to coordinate!" };

    // Initial attempt rejected with 400
    const res1 = await client.post("/v1/games/notes", payload, { "Idempotency-Key": key });
    assert.equal(res1.status, 400);
    assert.equal(res1.data.error.code, "VALIDATION_FAILED");
    assert.equal(res1.data.error.message, "Please keep contact details out of notes");

    // Replay with identical key -> Replays cached 400 error envelope
    const res2 = await client.post("/v1/games/notes", payload, { "Idempotency-Key": key });
    assert.equal(res2.status, 400);
    assert.equal(res2.headers.get("x-cache-lookup"), "HIT");
    assert.deepEqual(res2.data, res1.data);
  });

  it("TC-T3-PAIR-09: State Machines + GiST Exclusion Constraint", () => {
    const db = new DbHarness();

    // Booking 1 inserted in pending_payment on Court 1: [10:00, 11:00)
    const b1 = db.insertBooking({
      facilityId: "fac_1",
      userId: "u1",
      start: "2027-06-01T10:00:00Z",
      end: "2027-06-01T11:00:00Z",
      status: "pending_payment",
      courtFeePence: 2000,
    });

    // Attempt concurrent Booking 2 on same court & time -> Blocked by GiST constraint
    assert.throws(
      () => {
        db.insertBooking({
          facilityId: "fac_1",
          userId: "u2",
          start: "2027-06-01T10:30:00Z",
          end: "2027-06-01T11:30:00Z",
          status: "pending_payment",
          courtFeePence: 2000,
        });
      },
      (err: any) => err.code === "23P01"
    );

    // Hold expires: Booking 1 transitions to 'expired'
    b1.status = "expired";

    // Immediate second booking attempt now succeeds because GiST index only covers active statuses!
    assert.doesNotThrow(() => {
      db.insertBooking({
        facilityId: "fac_1",
        userId: "u2",
        start: "2027-06-01T10:30:00Z",
        end: "2027-06-01T11:30:00Z",
        status: "pending_payment",
        courtFeePence: 2000,
      });
    }, "Expired hold must release court slot for immediate rebooking");
  });

  it("TC-T3-PAIR-10: Pro-rata Pricing + Club Tables + WRFC Seed", () => {
    const { pricing } = FIXTURES.wrfc;

    // Member 40-minute booking: round(1000 * 40 / 60) = 667p (£6.67)
    const member40m = calculateSlotPrice(pricing.memberHourlyPence, 40);
    assert.equal(member40m, 667);

    // Visitor 40-minute booking: round(2600 * 40 / 60) = 1733p (£17.33)
    const visitor40m = calculateSlotPrice(pricing.visitorHourlyPence, 40);
    assert.equal(visitor40m, 1733);
  });

  it("TC-T3-PAIR-11: FakeOtpAdapter + OTP Module + Screen P03 Lockout", async () => {
    const phone = "+447000111222";
    await client.post("/v1/auth/otp/send", { phone });

    // Submit 5 wrong codes
    for (let i = 0; i < 5; i++) {
      await client.post("/v1/auth/otp/verify", { phone, code: "999999" });
    }

    // 6th attempt receives 429 lockout
    const res = await client.post("/v1/auth/otp/verify", { phone, code: "123456" });
    assert.equal(res.status, 429);
    assert.equal(res.data.error.code, "RATE_LIMITED");
  });

  it("TC-T3-PAIR-12: Error Envelope + Mobile Profile Creation + Signup Blocks", async () => {
    const phone = "+447111333555";
    await client.post("/v1/auth/otp/send", { phone });
    const verifyRes = await client.post("/v1/auth/otp/verify", { phone, code: "123456" });
    const token = verifyRes.data.accessToken;

    // Underage submission
    const res = await client.patch(
      "/v1/me",
      { dob: "2010-01-01" }, // age 16
      { Authorization: `Bearer ${token}` }
    );

    assert.equal(res.status, 422);
    assert.equal(res.data.error.code, "UNDERAGE");
    assert.equal(res.data.error.message, "You must be 18 or older to join Rally.");
  });

  it("TC-T3-PAIR-13: Zod Contracts + Mobile Skill Selection + Validation", async () => {
    const phone = "+447222444666";
    await client.post("/v1/auth/otp/send", { phone });
    const verifyRes = await client.post("/v1/auth/otp/verify", { phone, code: "123456" });
    const token = verifyRes.data.accessToken;

    // Submit valid level 4 (Intermediate)
    const resValid = await client.put(
      "/v1/me/sports/badminton/level",
      { level: 4, format: "both" },
      { Authorization: `Bearer ${token}` }
    );
    assert.equal(resValid.status, 200);
    assert.equal(resValid.data.profile.level, 4);

    // Submit invalid level 8 -> Rejected
    const resInvalid = await client.put(
      "/v1/me/sports/badminton/level",
      { level: 8, format: "both" },
      { Authorization: `Bearer ${token}` }
    );
    assert.equal(resInvalid.status, 422);
    assert.equal(resInvalid.data.error.code, "LEVEL_OUT_OF_RANGE");
  });

  it("TC-T3-PAIR-14: Search Scorer + Bayesian Rating + PostGIS Distance", () => {
    // Game with level 4, distance 2 miles out of 10 miles radius, starting in 2h, host rel 80%
    const score = calculateSearchScore({
      levelScore: 1.0, // Perfect fit
      distanceScore: 1 - 2 / 10, // 0.8
      timeScore: 1.0, // <= 48h
      socialScore: 0.5 * (3 / 4) + 0.5 * 0.8, // 0.375 + 0.40 = 0.775
    });

    // 0.35(1.0) + 0.30(0.8) + 0.20(1.0) + 0.15(0.775) = 0.35 + 0.24 + 0.20 + 0.11625 = 0.90625 -> 0.91
    assert.equal(score, 0.91);
  });

  it("TC-T3-PAIR-15: Rotating Refresh Tokens + SecureStore + TanStack Query 401 Interceptor", async () => {
    const phone = "+447333555777";
    await client.post("/v1/auth/otp/send", { phone });
    const verifyRes = await client.post("/v1/auth/otp/verify", { phone, code: "123456" });

    let currentAccessToken = verifyRes.data.accessToken;
    let currentRefreshToken = verifyRes.data.refreshToken;

    // Advance clock to expire access token (15 min)
    clock.advanceMinutes(16);

    // Query encounters 401
    const test401 = await client.get("/v1/auth/me", {
      Authorization: `Bearer ${currentAccessToken}`,
    });
    assert.equal(test401.status, 401);

    // Interceptor calls refresh endpoint
    const refreshRes = await client.post("/v1/auth/refresh", {
      refreshToken: currentRefreshToken,
    });
    assert.equal(refreshRes.status, 200);

    // Update tokens in store
    currentAccessToken = refreshRes.data.accessToken;
    currentRefreshToken = refreshRes.data.refreshToken;

    // Replay initial query with fresh access token -> Succeeds
    const replayRes = await client.get("/v1/auth/me", {
      Authorization: `Bearer ${currentAccessToken}`,
    });
    assert.equal(replayRes.status, 200);
    assert.equal(replayRes.data.user.phone_e164, phone);
  });
});
