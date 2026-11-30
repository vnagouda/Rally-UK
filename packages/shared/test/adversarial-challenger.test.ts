import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  evaluateCancellationRefund,
  evaluateBookingRules,
  calculateReliability,
  updateBayesianRating,
  updateBayesianRatingFromMatch,
  containsContactInfo,
  filterContactInfo,
  sanitizeContactInfo,
  RequestOtpSchema,
  VerifyOtpSchema,
  UpdateProfileSchema,
  UpdateSportLevelSchema,
  CreateGameSchema,
  isOver18,
} from "../dist/index.js";

describe("Adversarial Challenger Suite: Shared Domain Engine & Contracts", () => {
  // =========================================================================
  // Area 1: Cancellation Engine Exact Millisecond & Tier Boundaries
  // =========================================================================
  describe("Area 1: Cancellation Engine Boundaries", () => {
    it("Exact 48h 00m 00s 000ms boundary grants 100% refund", () => {
      const startsAt = "2027-06-01T12:00:00.000Z";
      const exact48h = "2027-05-30T12:00:00.000Z";
      const bookedAt = "2027-05-20T10:00:00.000Z";

      const res = evaluateCancellationRefund({
        startsAt,
        cancelledAt: exact48h,
        bookedAt,
        courtFeePence: 2400,
      });

      assert.equal(res.effectiveRefundPct, 100);
      assert.equal(res.bookerRefundPence, 2400);
      assert.equal(res.isGracePeriod, false);
    });

    it("47h 59m 59s 999ms boundary (1ms below 48h) drops to 0% with default tiers", () => {
      const startsAt = "2027-06-01T12:00:00.000Z";
      const oneMsUnder48h = "2027-05-30T12:00:00.001Z"; // 47.9999997h before start
      const bookedAt = "2027-05-20T10:00:00.000Z";

      const res = evaluateCancellationRefund({
        startsAt,
        cancelledAt: oneMsUnder48h,
        bookedAt,
        courtFeePence: 2400,
      });

      assert.equal(res.effectiveRefundPct, 0);
      assert.equal(res.bookerRefundPence, 0);
      assert.equal(res.isGracePeriod, false);
    });

    it("Multi-tier policy: exact 24h 00m 00s gives 50%, 23h 59m 59s 999ms drops to 0%", () => {
      const startsAt = "2027-06-01T12:00:00.000Z";
      const exact24h = "2027-05-31T12:00:00.000Z";
      const oneMsUnder24h = "2027-05-31T12:00:00.001Z";
      const bookedAt = "2027-05-20T10:00:00.000Z";
      const tiers = [
        { hoursBeforeStart: 48, refundPercentage: 100 },
        { hoursBeforeStart: 24, refundPercentage: 50 },
      ];

      const resAt24 = evaluateCancellationRefund({
        startsAt,
        cancelledAt: exact24h,
        bookedAt,
        courtFeePence: 2400,
        tiers,
      });
      assert.equal(resAt24.effectiveRefundPct, 50);
      assert.equal(resAt24.bookerRefundPence, 1200);

      const resUnder24 = evaluateCancellationRefund({
        startsAt,
        cancelledAt: oneMsUnder24h,
        bookedAt,
        courtFeePence: 2400,
        tiers,
      });
      assert.equal(resUnder24.effectiveRefundPct, 0);
      assert.equal(resUnder24.bookerRefundPence, 0);
    });

    it("Grace period: exactly 15m 00s 000ms after booking yields 100% refund", () => {
      const bookedAt = "2027-06-01T10:00:00.000Z";
      const exact15m = "2027-06-01T10:15:00.000Z";
      const startsAt = "2027-06-01T18:00:00.000Z"; // 7h45m away (> 2h)

      const res = evaluateCancellationRefund({
        startsAt,
        cancelledAt: exact15m,
        bookedAt,
        courtFeePence: 3000,
      });

      assert.equal(res.isGracePeriod, true);
      assert.equal(res.effectiveRefundPct, 100);
      assert.equal(res.bookerRefundPence, 3000);
    });

    it("Grace period: 15m 00s 001ms after booking exceeds grace window (0% refund)", () => {
      const bookedAt = "2027-06-01T10:00:00.000Z";
      const oneMsOverGrace = "2027-06-01T10:15:00.001Z";
      const startsAt = "2027-06-01T18:00:00.000Z"; // <48h away

      const res = evaluateCancellationRefund({
        startsAt,
        cancelledAt: oneMsOverGrace,
        bookedAt,
        courtFeePence: 3000,
      });

      assert.equal(res.isGracePeriod, false);
      assert.equal(res.effectiveRefundPct, 0);
      assert.equal(res.bookerRefundPence, 0);
    });

    it("Grace period lockout: startsAt <= 2h away prevents grace refund even within 15m", () => {
      const bookedAt = "2027-06-01T10:00:00.000Z";
      const cancelledAt = "2027-06-01T10:05:00.000Z"; // 5m after booking

      // Exact 2h boundary: startsAt is 2h away from cancellation
      const startsAtExact2h = "2027-06-01T12:05:00.000Z";
      const resExact2h = evaluateCancellationRefund({
        startsAt: startsAtExact2h,
        cancelledAt,
        bookedAt,
        courtFeePence: 2000,
      });
      // R-CAN-6 requires startsAt - cancelledAt > 2 hours strictly
      assert.equal(resExact2h.isGracePeriod, false);
      assert.equal(resExact2h.effectiveRefundPct, 0);

      // Just over 2h (2h 00m 00s 001ms): grace period activates
      const startsAtJustOver2h = "2027-06-01T12:05:00.001Z";
      const resJustOver2h = evaluateCancellationRefund({
        startsAt: startsAtJustOver2h,
        cancelledAt,
        bookedAt,
        courtFeePence: 2000,
      });
      assert.equal(resJustOver2h.isGracePeriod, true);
      assert.equal(resJustOver2h.effectiveRefundPct, 100);
      assert.equal(resJustOver2h.bookerRefundPence, 2000);
    });

    it("Court fees vs guest add-ons: joiner reimbursements are deducted from booker net", () => {
      const startsAt = "2027-06-01T12:00:00.000Z";
      const cancelledAt = "2027-05-25T12:00:00.000Z"; // >48h
      const bookedAt = "2027-05-20T10:00:00.000Z";

      const res = evaluateCancellationRefund({
        startsAt,
        cancelledAt,
        bookedAt,
        courtFeePence: 2800,
        reimbursementsAlreadyMadePence: 2100, // 3 joiners reimbursed £7 each
      });

      assert.equal(res.effectiveRefundPct, 100);
      assert.equal(res.bookerRefundPence, 700); // 2800 - 2100 = 700
      assert.equal(res.joinerRefundPence, 2100);
    });

    it("R-PRICE-4: Booker refund is clamped to 0 if reimbursements exceed courtFee", () => {
      const startsAt = "2027-06-01T12:00:00.000Z";
      const cancelledAt = "2027-05-25T12:00:00.000Z";
      const bookedAt = "2027-05-20T10:00:00.000Z";

      const res = evaluateCancellationRefund({
        startsAt,
        cancelledAt,
        bookedAt,
        courtFeePence: 2000,
        reimbursementsAlreadyMadePence: 2500, // Anomalous reimbursements > fee
      });

      // Invariant: financial refunds must NEVER be negative (R-PRICE-4)
      assert.equal(res.bookerRefundPence, 0);
      assert.equal(res.joinerRefundPence, 2500);
    });

    it("R-PRICE-4 / R-CAN-1: Fuzz evaluateCancellationRefund across 500 combinations where reimbursements > courtFee", () => {
      // Invariant: bookerRefundPence >= 0 holds 100% of the time (never negative)
      const iterations = 500;
      for (let i = 0; i < iterations; i++) {
        const courtFeePence = Math.floor(Math.random() * 50000); // 0 to £500
        const excess = Math.floor(Math.random() * 50000) + 1; // 1p to £500 excess
        const reimbursementsAlreadyMadePence = courtFeePence + excess;

        // Scenario A: >48h before start (100% tier)
        const resA = evaluateCancellationRefund({
          startsAt: "2027-06-01T12:00:00.000Z",
          cancelledAt: "2027-05-25T12:00:00.000Z",
          bookedAt: "2027-05-20T10:00:00.000Z",
          courtFeePence,
          reimbursementsAlreadyMadePence,
        });
        assert.equal(resA.bookerRefundPence, 0, `Iteration ${i} (Scenario A): booker refund must be 0`);
        assert.ok(resA.bookerRefundPence >= 0, `Iteration ${i} (Scenario A): booker refund must be non-negative`);
        assert.equal(resA.joinerRefundPence, reimbursementsAlreadyMadePence);

        // Scenario B: Grace period (<15m after booking, >2h before start)
        const resB = evaluateCancellationRefund({
          startsAt: "2027-06-01T18:00:00.000Z",
          cancelledAt: "2027-06-01T10:05:00.000Z",
          bookedAt: "2027-06-01T10:00:00.000Z",
          courtFeePence,
          reimbursementsAlreadyMadePence,
        });
        assert.equal(resB.bookerRefundPence, 0, `Iteration ${i} (Scenario B): booker refund must be 0`);
        assert.ok(resB.bookerRefundPence >= 0, `Iteration ${i} (Scenario B): booker refund must be non-negative`);

        // Scenario C: Multi-tier 50%
        const resC = evaluateCancellationRefund({
          startsAt: "2027-06-01T12:00:00.000Z",
          cancelledAt: "2027-05-31T12:00:00.000Z", // 24h before
          bookedAt: "2027-05-20T10:00:00.000Z",
          courtFeePence,
          reimbursementsAlreadyMadePence,
          tiers: [
            { hoursBeforeStart: 48, refundPercentage: 100 },
            { hoursBeforeStart: 24, refundPercentage: 50 },
          ],
        });
        assert.equal(resC.bookerRefundPence, 0, `Iteration ${i} (Scenario C): booker refund must be 0`);
        assert.ok(resC.bookerRefundPence >= 0, `Iteration ${i} (Scenario C): booker refund must be non-negative`);

        // Scenario D: 0% tier (<24h before start)
        const resD = evaluateCancellationRefund({
          startsAt: "2027-06-01T12:00:00.000Z",
          cancelledAt: "2027-06-01T11:00:00.000Z", // 1h before
          bookedAt: "2027-05-20T10:00:00.000Z",
          courtFeePence,
          reimbursementsAlreadyMadePence,
        });
        assert.equal(resD.bookerRefundPence, 0, `Iteration ${i} (Scenario D): booker refund must be 0`);
        assert.ok(resD.bookerRefundPence >= 0, `Iteration ${i} (Scenario D): booker refund must be non-negative`);
      }
    });
  });

  // =========================================================================
  // Area 2: Booking Rules Boundaries
  // =========================================================================
  describe("Area 2: Booking Rules Boundaries", () => {
    it("Release time exact boundary: 10:59:59 rejected vs 11:00:00 allowed", () => {
      const memberParams = {
        audience: "member" as const,
        targetDateLocal: "2026-11-25",
        todayLocal: "2026-11-11",
        advanceDaysAllowed: 14,
        releaseTimeLocal: "11:00:00",
      };

      const res105959 = evaluateBookingRules({
        ...memberParams,
        nowTimeLocal: "10:59:59",
      });
      assert.equal(res105959.allowed, false);
      assert.equal(res105959.reason, "RELEASE_TIME_NOT_REACHED");

      const res110000 = evaluateBookingRules({
        ...memberParams,
        nowTimeLocal: "11:00:00",
      });
      assert.equal(res110000.allowed, true);

      const res110001 = evaluateBookingRules({
        ...memberParams,
        nowTimeLocal: "11:00:01",
      });
      assert.equal(res110001.allowed, true);
    });

    it("Past dates and beyond 14 days are rejected", () => {
      const pastRes = evaluateBookingRules({
        audience: "member",
        targetDateLocal: "2026-11-10",
        todayLocal: "2026-11-11",
        nowTimeLocal: "12:00:00",
      });
      assert.equal(pastRes.allowed, false);
      assert.equal(pastRes.reason, "DATE_IN_PAST");

      const futureRes = evaluateBookingRules({
        audience: "member",
        targetDateLocal: "2026-11-26", // 15 days ahead
        todayLocal: "2026-11-11",
        nowTimeLocal: "12:00:00",
      });
      assert.equal(futureRes.allowed, false);
      assert.equal(futureRes.reason, "OUTSIDE_BOOKING_WINDOW");
    });

    it("Daily booking quota: 2 active bookings caps further advance bookings, but same-day is exempt", () => {
      // 5 days in advance, 2 active bookings
      const capAdvanceRes = evaluateBookingRules({
        audience: "member",
        targetDateLocal: "2026-11-16",
        todayLocal: "2026-11-11",
        nowTimeLocal: "12:00:00",
        existingAdvanceBookingsToday: 2,
      });
      assert.equal(capAdvanceRes.allowed, false);
      assert.equal(capAdvanceRes.reason, "DAILY_LIMIT_EXCEEDED");

      // Same-day booking (diffDays = 0): cap does not apply (R-RULE-2/4)
      const sameDayRes = evaluateBookingRules({
        audience: "member",
        targetDateLocal: "2026-11-11",
        todayLocal: "2026-11-11",
        nowTimeLocal: "12:00:00",
        existingAdvanceBookingsToday: 2,
      });
      assert.equal(sameDayRes.allowed, true);
    });

    it("Visitor audience: advance window is 0 days (today only)", () => {
      const visitorToday = evaluateBookingRules({
        audience: "visitor",
        targetDateLocal: "2026-11-11",
        todayLocal: "2026-11-11",
        nowTimeLocal: "14:00:00",
      });
      assert.equal(visitorToday.allowed, true);

      const visitorTomorrow = evaluateBookingRules({
        audience: "visitor",
        targetDateLocal: "2026-11-12",
        todayLocal: "2026-11-11",
        nowTimeLocal: "14:00:00",
      });
      assert.equal(visitorTomorrow.allowed, false);
      assert.equal(visitorTomorrow.reason, "OUTSIDE_BOOKING_WINDOW");
    });

    it("First-hour peak booking quota (R-RULE-3): rejects when quota already reached", () => {
      const resAllowed = evaluateBookingRules({
        audience: "member",
        targetDateLocal: "2026-11-25",
        todayLocal: "2026-11-11",
        nowTimeLocal: "11:15:00",
        advanceDaysAllowed: 14,
        isPeak: true,
        firstHourPeakBookingsCount: 0,
      });
      assert.equal(resAllowed.allowed, true);

      const resRejected = evaluateBookingRules({
        audience: "member",
        targetDateLocal: "2026-11-25",
        todayLocal: "2026-11-11",
        nowTimeLocal: "11:15:00",
        advanceDaysAllowed: 14,
        isPeak: true,
        firstHourPeakBookingsCount: 1,
      });
      assert.equal(resRejected.allowed, false);
      assert.equal(resRejected.reason, "FIRST_HOUR_PEAK_LIMIT_EXCEEDED");
    });

    it("R-RULE-3: Peak quota 60m window exact second boundaries (11:00:00, 11:59:59, 12:00:00, 12:00:01)", () => {
      const baseParams = {
        audience: "member" as const,
        targetDateLocal: "2026-11-25",
        todayLocal: "2026-11-11",
        advanceDaysAllowed: 14,
        releaseTimeLocal: "11:00:00",
        isPeak: true,
        firstHourPeakBookingsCount: 1, // Already has 1 peak booking
      };

      // Exact release time 11:00:00 (within window) -> BLOCKED
      const at110000 = evaluateBookingRules({
        ...baseParams,
        nowTimeLocal: "11:00:00",
      });
      assert.equal(at110000.allowed, false);
      assert.equal(at110000.reason, "FIRST_HOUR_PEAK_LIMIT_EXCEEDED");

      // 1 second before end of window 11:59:59 (within window) -> BLOCKED
      const at115959 = evaluateBookingRules({
        ...baseParams,
        nowTimeLocal: "11:59:59",
      });
      assert.equal(at115959.allowed, false);
      assert.equal(at115959.reason, "FIRST_HOUR_PEAK_LIMIT_EXCEEDED");

      // Exact end of 60m window 12:00:00 (inclusive window end) -> BLOCKED
      const at120000 = evaluateBookingRules({
        ...baseParams,
        nowTimeLocal: "12:00:00",
      });
      assert.equal(at120000.allowed, false);
      assert.equal(at120000.reason, "FIRST_HOUR_PEAK_LIMIT_EXCEEDED");

      // 1 second after window 12:00:01 (window passed) -> ALLOWED!
      const at120001 = evaluateBookingRules({
        ...baseParams,
        nowTimeLocal: "12:00:01",
      });
      assert.equal(at120001.allowed, true);
      assert.equal(at120001.reason, undefined);

      // Later same day, e.g. 15:30:00 (window passed) -> ALLOWED!
      const at153000 = evaluateBookingRules({
        ...baseParams,
        nowTimeLocal: "15:30:00",
      });
      assert.equal(at153000.allowed, true);
    });
  });

  // =========================================================================
  // Area 3: Reliability Gating Thresholds
  // =========================================================================
  describe("Area 3: Reliability Gating Thresholds", () => {
    it("20-game sliding window boundary: exactly 70.0% (14/20) is NORMAL vs 65.0% (13/20) is REQUEST_ONLY", () => {
      const history70 = [
        ...Array(14).fill("attended"),
        ...Array(6).fill("late_drop"),
      ] as const;
      const res70 = calculateReliability([...history70]);
      assert.equal(res70.reliabilityPct, 70.0);
      assert.equal(res70.status, "NORMAL");
      assert.equal(res70.suspensionDays, 0);
      assert.equal(res70.canInstantJoin, true);

      const history65 = [
        ...Array(13).fill("attended"),
        ...Array(7).fill("late_drop"),
      ] as const;
      const res65 = calculateReliability([...history65]);
      assert.equal(res65.reliabilityPct, 65.0);
      assert.equal(res65.status, "REQUEST_ONLY");
      assert.equal(res65.suspensionDays, 0);
      assert.equal(res65.canInstantJoin, false);
    });

    it("20-game sliding window boundary: exactly 50.0% (10/20) is REQUEST_ONLY (0d) vs 45.0% (9/20) is SUSPENDED (14d)", () => {
      const history50 = [
        ...Array(10).fill("attended"),
        ...Array(10).fill("no_show"),
      ] as const;
      const res50 = calculateReliability([...history50]);
      assert.equal(res50.reliabilityPct, 50.0);
      assert.equal(res50.status, "REQUEST_ONLY");
      assert.equal(res50.suspensionDays, 0);
      assert.equal(res50.canInstantJoin, false);

      const history45 = [
        ...Array(9).fill("attended"),
        ...Array(11).fill("no_show"),
      ] as const;
      const res45 = calculateReliability([...history45]);
      assert.equal(res45.reliabilityPct, 45.0);
      assert.equal(res45.status, "SUSPENDED");
      assert.equal(res45.suspensionDays, 14);
      assert.equal(res45.canInstantJoin, false);
    });

    it("Recent no-show trigger: 2 no-shows in 30 days triggers SUSPENDED (7 days) even at 100% attendance", () => {
      const history100 = Array(20).fill("attended") as "attended"[];
      const res = calculateReliability(history100, 2);
      assert.equal(res.reliabilityPct, 100.0);
      assert.equal(res.status, "SUSPENDED");
      assert.equal(res.suspensionDays, 7);
      assert.equal(res.canInstantJoin, false);
    });

    it("Severity precedence: < 50% attendance (14 days suspension) takes precedence over 2 no-shows (7 days)", () => {
      const history40 = [
        ...Array(8).fill("attended"),
        ...Array(12).fill("no_show"),
      ] as const;
      const res = calculateReliability([...history40], 2);
      assert.equal(res.status, "SUSPENDED");
      assert.equal(res.suspensionDays, 14); // 14d, not 7d
    });

    it("New player (< 3 games committed) defaults to NEW with 100% reliability and 0d suspension", () => {
      const res0 = calculateReliability([]);
      assert.equal(res0.status, "NEW");
      assert.equal(res0.reliabilityPct, 100);

      const res2 = calculateReliability(["no_show", "no_show"]);
      assert.equal(res2.status, "NEW");
      assert.equal(res2.reliabilityPct, 100);
      assert.equal(res2.canInstantJoin, true);
    });
  });

  // =========================================================================
  // Area 4: Bayesian Rating Shrinkage
  // =========================================================================
  describe("Area 4: Bayesian Rating Shrinkage", () => {
    it("0, 1, 2 raters -> communityLevel null, effectiveLevel = selfLevel. Exactly 3 raters -> communityLevel active", () => {
      const selfLevel = 3.5;

      // 0 raters
      const r0 = updateBayesianRating(selfLevel, []);
      assert.equal(r0.communityLevel, null);
      assert.equal(r0.effectiveLevel, selfLevel);
      assert.equal(r0.isEstablished, false);

      // 1 rater
      const r1 = updateBayesianRating(selfLevel, [{ rating: 4.5 }]);
      assert.equal(r1.communityLevel, null);
      assert.equal(r1.effectiveLevel, selfLevel);
      assert.equal(r1.isEstablished, false);

      // 2 raters
      const r2 = updateBayesianRating(selfLevel, [{ rating: 4.5 }, { rating: 4.0 }]);
      assert.equal(r2.communityLevel, null);
      assert.equal(r2.effectiveLevel, selfLevel);
      assert.equal(r2.isEstablished, false);

      // 3 raters: communityLevel is activated!
      const r3 = updateBayesianRating(selfLevel, [
        { rating: 4.5 },
        { rating: 4.0 },
        { rating: 4.5 },
      ]);
      assert.notEqual(r3.communityLevel, null);
      assert.equal(r3.isEstablished, true);
      assert.equal(typeof r3.effectiveLevel, "number");
    });

    it("Outlier clamping: n=4 has no dampening (weight 1.0) vs n=5 dampens outlier to 0.25", () => {
      const selfLevel = 3.0;

      // At n=4: ratings [3.0, 3.0, 3.0, 7.0]. Median = 3.0. |7.0 - 3.0| = 4.0 > 2.
      // But n=4 < 5, so outlier dampening is NOT applied.
      const resN4 = updateBayesianRating(selfLevel, [
        { rating: 3.0 },
        { rating: 3.0 },
        { rating: 3.0 },
        { rating: 7.0 },
      ]);
      // Expected communityRaw = (2*3.0 + (3 + 3 + 3 + 7)) / (2 + 4) = 22 / 6 = 3.67
      assert.equal(resN4.communityLevel, 3.67);

      // At n=5: ratings [3.0, 3.0, 3.0, 3.0, 7.0]. Median = 3.0.
      // n=5 >= 5, so outlier 7.0 gets wOutlier = 0.25!
      // Expected communityRaw = (2*3.0 + (3*1 + 3*1 + 3*1 + 3*1 + 7*0.25)) / (2 + 4.25)
      // = (6.0 + 13.75) / 6.25 = 19.75 / 6.25 = 3.16
      const resN5 = updateBayesianRating(selfLevel, [
        { rating: 3.0 },
        { rating: 3.0 },
        { rating: 3.0 },
        { rating: 3.0 },
        { rating: 7.0 },
      ]);
      assert.equal(resN5.communityLevel, 3.16);
    });

    it("Suspended and held raters do not count towards the 3-rater activation threshold", () => {
      const selfLevel = 4.0;
      // 3 raters, but 1 is suspended -> active count is 2 -> not established
      const resSuspended = updateBayesianRating(selfLevel, [
        { rating: 4.0 },
        { rating: 4.5 },
        { rating: 4.0, isSuspended: true },
      ]);
      assert.equal(resSuspended.communityLevel, null);
      assert.equal(resSuspended.isEstablished, false);

      // 3 raters, but 1 is held -> active count is 2 -> not established
      const resHeld = updateBayesianRating(selfLevel, [
        { rating: 4.0 },
        { rating: 4.5 },
        { rating: 4.0, isHeld: true },
      ]);
      assert.equal(resHeld.communityLevel, null);
      assert.equal(resHeld.isEstablished, false);
    });

    it("R-RAT-4 / R-RAT-5: Held ratings isolation — held ratings NEVER trigger outlier dampening when unheld count < 5", () => {
      const selfLevel = 3.0;

      // Unheld set with n=4: [3.0, 3.0, 3.0, 7.0]
      // Median = 3.0, |7.0 - 3.0| = 4.0 > 2.
      // Because unheld count = 4 (< 5), outlier dampening must NOT be applied to 7.0.
      // Expected communityRaw = (2*3.0 + 3 + 3 + 3 + 7) / (2 + 4) = 22 / 6 = 3.67.
      const unheldRatings = [
        { rating: 3.0 },
        { rating: 3.0 },
        { rating: 3.0 },
        { rating: 7.0 },
      ];

      // Test with 0 held ratings (baseline)
      const res0Held = updateBayesianRating(selfLevel, unheldRatings);
      assert.equal(res0Held.communityLevel, 3.67);
      assert.equal(res0Held.raterCount, 4);

      // Test with 1 held rating (total ratings in array = 5 >= 5)
      // If held ratings were not isolated prior to outlier threshold check, n would be 5 and dampening would trigger!
      const res1Held = updateBayesianRating(selfLevel, [
        ...unheldRatings,
        { rating: 1.0, isHeld: true },
      ]);
      assert.equal(
        res1Held.communityLevel,
        3.67,
        "1 held rating must NOT cause outlier dampening on unheld ratings (communityLevel must stay 3.67)"
      );
      assert.equal(res1Held.raterCount, 4);

      // Test with 5 held ratings with diverse extreme values (total ratings in array = 9)
      const res5Held = updateBayesianRating(selfLevel, [
        ...unheldRatings,
        { rating: 1.0, isHeld: true },
        { rating: 2.0, isHeld: true },
        { rating: 7.0, isHeld: true },
        { rating: 7.0, isHeld: true },
        { rating: 5.0, isHeld: true },
      ]);
      assert.equal(
        res5Held.communityLevel,
        3.67,
        "5 held ratings must NOT cause outlier dampening or shift communityLevel"
      );
      assert.equal(res5Held.raterCount, 4);

      // Test with 10 held ratings (total ratings in array = 14)
      const held10 = Array.from({ length: 10 }, (_, i) => ({
        rating: (i % 7) + 1,
        isHeld: true,
      }));
      const res10Held = updateBayesianRating(selfLevel, [
        ...unheldRatings,
        ...held10,
      ]);
      assert.equal(
        res10Held.communityLevel,
        3.67,
        "10 held ratings must NOT cause outlier dampening or shift communityLevel"
      );
      assert.equal(res10Held.raterCount, 4);

      // Now verify contrast: When unheld count is genuinely 5 (e.g. [3.0, 3.0, 3.0, 3.0, 7.0]),
      // outlier dampening IS triggered (communityLevel becomes 3.16),
      // and adding held ratings still does NOT alter this result!
      const unheld5 = [
        { rating: 3.0 },
        { rating: 3.0 },
        { rating: 3.0 },
        { rating: 3.0 },
        { rating: 7.0 },
      ];
      const resUnheld5 = updateBayesianRating(selfLevel, unheld5);
      assert.equal(resUnheld5.communityLevel, 3.16);
      assert.equal(resUnheld5.raterCount, 5);

      const resUnheld5PlusHeld = updateBayesianRating(selfLevel, [
        ...unheld5,
        ...held10,
      ]);
      assert.equal(resUnheld5PlusHeld.communityLevel, 3.16);
      assert.equal(resUnheld5PlusHeld.raterCount, 5);
    });

    it("Untrusted raters and anti-clique downweighting dampen peer rating updates", () => {
      const selfLevel = 3.0;

      // Baseline: 3 normal trusted raters at 5.0
      const resNormal = updateBayesianRating(selfLevel, [
        { rating: 5.0, raterGamesPlayed: 10, raterAccountAgeDays: 30 },
        { rating: 5.0, raterGamesPlayed: 10, raterAccountAgeDays: 30 },
        { rating: 5.0, raterGamesPlayed: 10, raterAccountAgeDays: 30 },
      ]);

      // Untrusted raters (<3 games played or <14 days account age) have weight 0.5
      const resUntrusted = updateBayesianRating(selfLevel, [
        { rating: 5.0, raterGamesPlayed: 1, raterAccountAgeDays: 5 },
        { rating: 5.0, raterGamesPlayed: 1, raterAccountAgeDays: 5 },
        { rating: 5.0, raterGamesPlayed: 1, raterAccountAgeDays: 5 },
      ]);

      // Untrusted shrinks less towards 5.0 (stays closer to selfLevel 3.0)
      assert.ok(resUntrusted.communityLevel! < resNormal.communityLevel!);
    });
  });

  // =========================================================================
  // Area 5: PII Evasion Stress Testing & False Positive Immunity
  // =========================================================================
  describe("Area 5: PII Evasion Stress Testing", () => {
    const blockedPiiSamples = [
      // Spaced phone numbers
      "0 7 1 2 3 4 5 6 7 8 9",
      "+44 7 1 2 3 4 5 6 7 8 9",
      "0 7 9 0 0 1 2 3 4 5 6",
      // Standard UK formats
      "07123456789",
      "07123 456789",
      "07123 456 789",
      "+447123456789",
      "+44 7123 456 789",
      "(07123) 456789",
      "020 7123 4567",
      // Obfuscated email addresses
      "alice@example.com",
      "name [at] domain [dot] com",
      "user(at)site(dot)co(dot)uk",
      "contact [AT] rallybadminton [DOT] com",
      // Embedded URLs
      "https://rally.app",
      "http://example.co.uk/join",
      "wrfc.co.uk",
      "meet.google.com/abc",
      // Stealth context embedding
      "Hi let's play court 2. WhatsApp me on 07987 654 321 to confirm",
      "Email me at booker[at]test[dot]org for court splits",
    ];

    for (const sample of blockedPiiSamples) {
      it(`Detects and blocks known PII: "${sample}"`, () => {
        assert.equal(
          containsContactInfo(sample),
          true,
          `Failed to detect PII in: ${sample}`
        );
        const filterRes = filterContactInfo(sample);
        assert.equal(filterRes.isValid, false);
        assert.equal(filterRes.reason, "CONTAINS_CONTACT_INFO");
      });
    }

    // =======================================================================
    // EMPIRICALLY CONFIRMED EVASION VULNERABILITIES IN CURRENT REGEX
    // =======================================================================
    const confirmedEvasions = [
      { text: "07123-456-789", reason: "Hyphen-delimited UK mobile" },
      { text: "07123.456.789", reason: "Dot-delimited UK mobile" },
      { text: "0-7-1-2-3-4-5-6-7-8-9", reason: "Hyphen-separated digits" },
      { text: "0.7.1.2.3.4.5.6.7.8.9", reason: "Dot-separated digits" },
      { text: "0207 123 4567", reason: "London landline standard 4-digit prefix" },
      { text: "0208 123 4567", reason: "London landline standard 4-digit prefix" },
      { text: "bit.ly/badminton-game", reason: "Short URL without subdomain" },
    ];

    for (const evasion of confirmedEvasions) {
      it(`R-SAF-4: Detects evasive contact pattern "${evasion.text}" (${evasion.reason})`, () => {
        const detected = containsContactInfo(evasion.text);
        assert.equal(
          detected,
          true,
          `Expected ${evasion.text} to be blocked by updated regex`
        );
        const filterRes = filterContactInfo(evasion.text);
        assert.equal(filterRes.isValid, false);
        assert.equal(filterRes.reason, "CONTAINS_CONTACT_INFO");
      });
    }

    const legitimateBadmintonSamples = [
      "Looking for court 4 at 7pm",
      "Score was 21-19, 18-21",
      "Played 3 sets: 21-15, 19-21, 22-20",
      "Need 2 players for doubles on court 5 at 18:30",
      "WRFC court 3 booked from 19:00 to 20:20",
      "I have Yonex AS-30 feather shuttles, court fee is £6.50 each",
      "Good match today, let's rematch next Tuesday at 8pm",
      "Level 3.5 or 4.0 preferred. Intermediate doubles.",
      "Bring non-marking shoes and cash for court fees if needed",
      "WRFC hall overrun by 10 minutes",
    ];

    for (const sample of legitimateBadmintonSamples) {
      it(`Permits legitimate badminton conversation without false positive: "${sample}"`, () => {
        assert.equal(
          containsContactInfo(sample),
          false,
          `Falsely blocked legitimate text: ${sample}`
        );
        const filterRes = filterContactInfo(sample);
        assert.equal(filterRes.isValid, true);
      });
    }

    it("sanitizeContactInfo successfully replaces phone and email patterns", () => {
      const text = "Call 07123 456 789 or email test@example.com for booking";
      const sanitized = sanitizeContactInfo(text);
      assert.ok(!sanitized.includes("07123 456 789"));
      assert.ok(!sanitized.includes("test@example.com"));
      assert.ok(sanitized.includes("[contact info redacted]"));
    });
  });

  // =========================================================================
  // Area 6: Zod Contracts Fuzzing & Schema Invariants
  // =========================================================================
  describe("Area 6: Zod Contracts Fuzzing", () => {
    it("RequestOtpSchema accepts and normalizes valid UK mobiles; rejects invalid numbers", () => {
      // Valid cases
      const valid1 = RequestOtpSchema.parse({ phone: "07123456789" });
      assert.equal(valid1.phone, "+447123456789");

      const valid2 = RequestOtpSchema.parse({ phone: "07123 456 789" });
      assert.equal(valid2.phone, "+447123456789");

      const valid3 = RequestOtpSchema.parse({ phone: "+44 7123 456 789" });
      assert.equal(valid3.phone, "+447123456789");

      const valid4 = RequestOtpSchema.parse({ phone: "+447123456789" });
      assert.equal(valid4.phone, "+447123456789");

      // Malformed cases
      assert.throws(() => RequestOtpSchema.parse({ phone: "12345" }));
      assert.throws(() => RequestOtpSchema.parse({ phone: "+15551234567" })); // US
      assert.throws(() => RequestOtpSchema.parse({ phone: "08001234567" })); // Non-mobile
      assert.throws(() => RequestOtpSchema.parse({ phone: "0712345678" })); // 10 digits
      assert.throws(() => RequestOtpSchema.parse({ phone: "071234567890" })); // 12 digits
      assert.throws(() => RequestOtpSchema.parse({ phone: "07abc123456" })); // Alphanumeric
      assert.throws(() => RequestOtpSchema.parse({ phone: "'; DROP TABLE users; --" }));
    });

    it("VerifyOtpSchema validates 6-digit OTP code strictly", () => {
      assert.doesNotThrow(() =>
        VerifyOtpSchema.parse({ phone: "07123456789", code: "123456" })
      );

      assert.throws(() =>
        VerifyOtpSchema.parse({ phone: "07123456789", code: "12345" }) // 5 digits
      );
      assert.throws(() =>
        VerifyOtpSchema.parse({ phone: "07123456789", code: "1234567" }) // 7 digits
      );
      assert.throws(() =>
        VerifyOtpSchema.parse({ phone: "07123456789", code: "12345a" }) // non-digit
      );
    });

    it("UpdateProfileSchema & isOver18 enforce strict 18+ gate", () => {
      const today = new Date("2026-11-11");

      // Exactly 18 years old: born 2008-11-11
      assert.equal(isOver18("2008-11-11", today), true);

      // 18 years and 1 day old: born 2008-11-10
      assert.equal(isOver18("2008-11-10", today), true);

      // 17 years and 364 days old: born 2008-11-12
      assert.equal(isOver18("2008-11-12", today), false);

      // 16 years old: born 2010-05-01
      assert.equal(isOver18("2010-05-01", today), false);

      // Malformed date
      assert.equal(isOver18("invalid-date", today), false);
    });

    it("UpdateSportLevelSchema accepts integers 1..7 and rejects floats or out-of-bounds", () => {
      for (let level = 1; level <= 7; level++) {
        assert.doesNotThrow(() => UpdateSportLevelSchema.parse({ level }));
      }

      assert.throws(() => UpdateSportLevelSchema.parse({ level: 0 }));
      assert.throws(() => UpdateSportLevelSchema.parse({ level: 8 }));
      assert.throws(() => UpdateSportLevelSchema.parse({ level: -1 }));
      assert.throws(() => UpdateSportLevelSchema.parse({ level: 4.5 })); // Float rejected
    });

    it("CreateGameSchema enforces levelMin <= levelMax and format-specific playersWanted limits", () => {
      const validGame = {
        bookingId: "bkg_123",
        format: "doubles" as const,
        playersWanted: 3,
        levelMin: 3.0,
        levelMax: 5.0,
        note: "Looking for friendly doubles game at WRFC",
      };

      assert.doesNotThrow(() => CreateGameSchema.parse(validGame));

      // levelMin > levelMax
      assert.throws(() =>
        CreateGameSchema.parse({
          ...validGame,
          levelMin: 5.0,
          levelMax: 4.0,
        })
      );

      // singles with playersWanted > 1
      assert.throws(() =>
        CreateGameSchema.parse({
          ...validGame,
          format: "singles",
          playersWanted: 2,
        })
      );

      // note with PII
      assert.throws(() =>
        CreateGameSchema.parse({
          ...validGame,
          note: "Call me on 07123456789 to confirm",
        })
      );
    });
  });
});
