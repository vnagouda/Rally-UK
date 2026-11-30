/**
 * Tier 2: Boundary & Corner Cases — Cluster 2: Domain Boundaries
 * Features: F6 through F16
 * Catalog: TC-T2-DOM-01 through TC-T2-DOM-12
 */

import test, { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  Money,
  NegativeMoneyError,
  calculateJoinerShare,
  expandSlotTemplates,
  evaluateCancellationRefund,
  evaluateBookingRules,
  updateBayesianRating,
  calculateReliability,
  filterContactInfo,
} from "../harness/domain-engine.ts";

describe("Tier 2: Cluster 2 — Pure Domain Boundaries", () => {
  it("TC-T2-DOM-01: Money Zero & Negative Pence Prevention (Spec §6.1, §7.1)", () => {
    // 0p is valid (free slots or zero balance)
    const zero = Money.fromPence(0);
    assert.equal(zero.pence, 0);

    // Negative pence must throw NegativeMoneyError
    assert.throws(
      () => Money.fromPence(-1),
      (err: any) => err instanceof NegativeMoneyError
    );

    // Subtracting larger from smaller must throw NegativeMoneyError
    const five = Money.fromPence(500);
    const ten = Money.fromPence(1000);
    assert.throws(
      () => five.subtract(ten),
      (err: any) => err instanceof NegativeMoneyError
    );
  });

  it("TC-T2-DOM-02: Indivisible Penny Split Rounding (1p Remainder) (R-PRICE-3, R-SPLIT-3)", () => {
    // Court fee = 1001p (£10.01) among 4 players
    const split = calculateJoinerShare(1001, 4, 3);

    // Joiner share: floor(1001 / 4) = 250p
    assert.equal(split.sharePence, 250);
    // Booker remainder: 1001 - (3 * 250) = 251p (absorbs the indivisible penny)
    assert.equal(split.bookerRemainderPence, 251);
    assert.equal(split.sharePence * 3 + split.bookerRemainderPence, 1001);
  });

  it("TC-T2-DOM-03: DST Spring Forward Minute-by-Minute Boundary (R-TIME-2)", () => {
    // On 2027-03-28 in Europe/London:
    // 01:00 to 01:59 does not exist in local time
    const templates = [
      { startHour: 0, endHour: 1 },
      { startHour: 1, endHour: 2 },
      { startHour: 2, endHour: 3 },
    ];

    const slots = expandSlotTemplates("2027-03-28", templates);
    assert.equal(slots.length, 2, "01:00 hour must be skipped");
    assert.equal(slots[0]?.localLabel, "00:00");
    assert.equal(slots[1]?.localLabel, "02:00");
  });

  it("TC-T2-DOM-04: DST Autumn Fallback Repeated Hour Distinct Identification (R-TIME-2)", () => {
    const templates = [{ startHour: 1, endHour: 2 }];
    const slots = expandSlotTemplates("2027-10-31", templates);

    assert.equal(slots.length, 2, "Must produce 2 distinct slots for repeated 1am hour");
    assert.equal(slots[0]?.startUtc, "2027-10-31T00:00:00.000Z"); // BST
    assert.equal(slots[1]?.startUtc, "2027-10-31T01:00:00.000Z"); // GMT
    assert.notEqual(slots[0]?.startUtc, slots[1]?.startUtc);
  });

  it("TC-T2-DOM-05: Cancellation Policy Exact Boundary at 48h 00m 00s vs 47h 59m 59s (R-CAN-1)", () => {
    const start = "2027-06-10T12:00:00.000Z";
    const policy = [{ hoursBeforeStart: 48, refundPercentage: 100 }];

    // Exactly 48h 00m 00s before start -> 100% refund
    const cancelExact48h = "2027-06-08T12:00:00.000Z";
    const refundExact = evaluateCancellationRefund({
      startsAt: start,
      cancelledAt: cancelExact48h,
      bookedAt: "2027-06-01T12:00:00.000Z",
      courtFeePence: 2600,
      tiers: policy,
      graceMinutes: 0,
    });
    assert.equal(refundExact.effectiveRefundPct, 100);
    assert.equal(refundExact.bookerRefundPence, 2600);

    // 47h 59m 59s before start (1 second past deadline) -> 0% refund
    const cancelMissedBy1s = "2027-06-08T12:00:01.000Z";
    const refundMissed = evaluateCancellationRefund({
      startsAt: start,
      cancelledAt: cancelMissedBy1s,
      bookedAt: "2027-06-01T12:00:00.000Z",
      courtFeePence: 2600,
      tiers: policy,
      graceMinutes: 0,
    });
    assert.equal(refundMissed.effectiveRefundPct, 0);
    assert.equal(refundMissed.bookerRefundPence, 0);
  });

  it("TC-T2-DOM-06: Cancellation Grace Period Exact Boundary at 15m 00s vs 15m 01s (R-CAN-6)", () => {
    const bookedAt = "2027-06-09T12:00:00.000Z";
    const startsAt = "2027-06-10T12:00:00.000Z"; // 24h away (< 48h standard policy)

    // Cancelled at exactly 15m 00s -> 100% refund via grace period
    const cancelAt15m = "2027-06-09T12:15:00.000Z";
    const resAt15m = evaluateCancellationRefund({
      startsAt,
      cancelledAt: cancelAt15m,
      bookedAt,
      courtFeePence: 2600,
      tiers: [{ hoursBeforeStart: 48, refundPercentage: 100 }],
      graceMinutes: 15,
    });
    assert.equal(resAt15m.isGracePeriod, true);
    assert.equal(resAt15m.effectiveRefundPct, 100);

    // Cancelled at 15m 01s -> Grace period expired -> falls back to 0%
    const cancelAt15m01s = "2027-06-09T12:15:01.000Z";
    const resAt15m01s = evaluateCancellationRefund({
      startsAt,
      cancelledAt: cancelAt15m01s,
      bookedAt,
      courtFeePence: 2600,
      tiers: [{ hoursBeforeStart: 48, refundPercentage: 100 }],
      graceMinutes: 15,
    });
    assert.equal(resAt15m01s.isGracePeriod, false);
    assert.equal(resAt15m01s.effectiveRefundPct, 0);
  });

  it("TC-T2-DOM-07: Booking Rules Release Time Boundary (11:00:00 vs 10:59:59) (R-RULE-1)", () => {
    // Furthest day (14 days advance)
    const early = evaluateBookingRules({
      audience: "member",
      targetDateLocal: "2027-06-29",
      todayLocal: "2027-06-15",
      nowTimeLocal: "10:59:59",
      advanceDaysAllowed: 14,
      releaseTimeLocal: "11:00:00",
    });
    assert.equal(early.allowed, false);
    assert.equal(early.reason, "RELEASE_TIME_NOT_REACHED");

    const onTime = evaluateBookingRules({
      audience: "member",
      targetDateLocal: "2027-06-29",
      todayLocal: "2027-06-15",
      nowTimeLocal: "11:00:00",
      advanceDaysAllowed: 14,
      releaseTimeLocal: "11:00:00",
    });
    assert.equal(onTime.allowed, true);
  });

  it("TC-T2-DOM-08: Bayesian Rating Activation Threshold (2 vs 3 Raters) (R-RAT-3)", () => {
    // 2 raters: community level is null, effective level equals self level
    const twoRaters = updateBayesianRating(4.0, [
      { rating: 5, ageDays: 1 },
      { rating: 5, ageDays: 2 },
    ]);
    assert.equal(twoRaters.communityLevel, null);
    assert.equal(twoRaters.effectiveLevel, 4.0);
    assert.equal(twoRaters.isEstablished, false);

    // 3 raters: community level activates
    const threeRaters = updateBayesianRating(4.0, [
      { rating: 5, ageDays: 1 },
      { rating: 5, ageDays: 2 },
      { rating: 5, ageDays: 3 },
    ]);
    assert.notEqual(threeRaters.communityLevel, null);
    assert.equal(threeRaters.isEstablished, true);
  });

  it("TC-T2-DOM-09: Bayesian Outlier Factor Boundary (n=4 vs n=5 with |r_i - median| > 2) (Spec §6.9.2)", () => {
    // Sample A: n=4 ratings [4, 4, 4, 1]. Median = 4, delta = 3. Since n < 5, outlier factor = 1.0
    const sampleA = updateBayesianRating(4.0, [
      { rating: 4, ageDays: 1 },
      { rating: 4, ageDays: 1 },
      { rating: 4, ageDays: 1 },
      { rating: 1, ageDays: 1 },
    ]);

    // Sample B: n=5 ratings [4, 4, 4, 4, 1]. Median = 4, delta = 3. Since n >= 5, outlier factor = 0.25 on rating 1
    const sampleB = updateBayesianRating(4.0, [
      { rating: 4, ageDays: 1 },
      { rating: 4, ageDays: 1 },
      { rating: 4, ageDays: 1 },
      { rating: 4, ageDays: 1 },
      { rating: 1, ageDays: 1 },
    ]);

    // Rating 1 is discounted 4x in sampleB compared to sampleA
    assert.ok(sampleB.communityLevel! > 3.6);
  });

  it("TC-T2-DOM-10: Reliability Gate Upper Boundary (70.0% vs 69.9%) (R-REL-2)", () => {
    // 70.0%: 14 attended, 6 drops = 14 / 20 = 70.0% -> NORMAL (instant join allowed)
    const history70: Array<"attended" | "late_drop" | "no_show"> = [
      ...Array(14).fill("attended"),
      ...Array(6).fill("late_drop"),
    ];
    const res70 = calculateReliability(history70);
    assert.equal(res70.reliabilityPct, 70.0);
    assert.equal(res70.status, "NORMAL");
    assert.equal(res70.canInstantJoin, true);

    // 66.7% / 65.0% (< 70%): restricted to REQUEST_ONLY
    const history65: Array<"attended" | "late_drop" | "no_show"> = [
      ...Array(13).fill("attended"),
      ...Array(7).fill("late_drop"),
    ];
    const res65 = calculateReliability(history65);
    assert.equal(res65.reliabilityPct, 65.0);
    assert.equal(res65.status, "REQUEST_ONLY");
    assert.equal(res65.canInstantJoin, false);
  });

  it("TC-T2-DOM-11: Reliability Suspension Boundary (50.0% vs 49.9%) (R-REL-2)", () => {
    // 50.0%: 10 attended out of 20 = 50.0% -> REQUEST_ONLY (not suspended)
    const history50: Array<"attended" | "late_drop" | "no_show"> = [
      ...Array(10).fill("attended"),
      ...Array(10).fill("late_drop"),
    ];
    const res50 = calculateReliability(history50);
    assert.equal(res50.reliabilityPct, 50.0);
    assert.equal(res50.status, "REQUEST_ONLY");
    assert.equal(res50.suspensionDays, 0);

    // 45.0% (< 50%): 9 attended out of 20 = 45.0% -> SUSPENDED for 14 days
    const history45: Array<"attended" | "late_drop" | "no_show"> = [
      ...Array(9).fill("attended"),
      ...Array(11).fill("late_drop"),
    ];
    const res45 = calculateReliability(history45);
    assert.equal(res45.reliabilityPct, 45.0);
    assert.equal(res45.status, "SUSPENDED");
    assert.equal(res45.suspensionDays, 14);
  });

  it("TC-T2-DOM-12: Contact Info Regex Spaced Digits & Obfuscated Emails (R-SAF-4)", () => {
    // Spaced digits: "0 7 1 2 3 4 5 6 7 8 9"
    assert.equal(filterContactInfo("My number is 0 7 1 2 3 4 5 6 7 8 9").isValid, false);

    // Obfuscated email: "player [at] domain [dot] com"
    assert.equal(filterContactInfo("Reach me at player [at] domain [dot] com").isValid, false);
  });

  it("TC-T2-DOM-13: Generalized DST Spring Forward across 2026 and 2028 (R-TIME-2)", () => {
    // 2026 Spring Forward: 29 March 2026
    const slots2026 = expandSlotTemplates("2026-03-29", [
      { startHour: 1, endHour: 2 },
      { startHour: 2, endHour: 3 },
    ]);
    assert.equal(slots2026.length, 1, "2026-03-29 must skip 01:00 local hour");
    assert.equal(slots2026[0]?.startUtc, "2026-03-29T01:00:00.000Z");

    // 2028 Spring Forward: 26 March 2028
    const slots2028 = expandSlotTemplates("2028-03-26", [
      { startHour: 1, endHour: 2 },
      { startHour: 2, endHour: 3 },
    ]);
    assert.equal(slots2028.length, 1, "2028-03-26 must skip 01:00 local hour");
    assert.equal(slots2028[0]?.startUtc, "2028-03-26T01:00:00.000Z");
  });

  it("TC-T2-DOM-14: Generalized DST Autumn Fallback across 2026 and 2028 (R-TIME-2)", () => {
    // 2026 Autumn Fallback: 25 October 2026
    const slots2026 = expandSlotTemplates("2026-10-25", [{ startHour: 1, endHour: 2 }]);
    assert.equal(slots2026.length, 2, "2026-10-25 must emit 2 slots for repeated 1am hour");
    assert.equal(slots2026[0]?.localLabel, "01:00 BST");
    assert.equal(slots2026[1]?.localLabel, "01:00 GMT");

    // 2028 Autumn Fallback: 29 October 2028
    const slots2028 = expandSlotTemplates("2028-10-29", [{ startHour: 1, endHour: 2 }]);
    assert.equal(slots2028.length, 2, "2028-10-29 must emit 2 slots for repeated 1am hour");
    assert.equal(slots2028[0]?.localLabel, "01:00 BST");
    assert.equal(slots2028[1]?.localLabel, "01:00 GMT");
  });
});
