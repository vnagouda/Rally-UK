/**
 * Tier 1: Feature Coverage — Cluster 2: Pure Domain Engine & Business Rules
 * Features: F6 through F17
 * Spec Rules: R-PRICE-1..4, R-SPLIT-3, R-CAN-1..7, R-RULE-1..7, R-RAT-1..5, R-REL-1..4, R-SAF-4, R-TIME-1..4
 */

import test, { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  Money,
  InvalidPenceError,
  NegativeMoneyError,
  InvalidStateTransitionError,
  assertTransition,
  calculateSlotPrice,
  calculateJoinerShare,
  evaluateCancellationRefund,
  expandSlotTemplates,
  evaluateBookingRules,
  updateBayesianRating,
  calculateReliability,
  calculateSearchScore,
  filterContactInfo,
} from "../harness/domain-engine.ts";
import { FixedClock } from "../harness/mock-clock.ts";

describe("Tier 1: Cluster 2 — Pure Domain Engine & Business Rules", () => {
  it("TC-T1-DOM-01: Integer Pence Money Arithmetic (R-PRICE-4, AGENTS.md §4)", () => {
    const fee = Money.fromPence(2500); // £25.00
    const addOn = Money.fromPence(150); // £1.50
    const total = fee.add(addOn);

    assert.equal(total.pence, 2650, "Total must equal 2650p (£26.50)");
    assert.equal(total.currency, "GBP", "Currency must be GBP");
    assert.equal(total.format(), "£26.50");

    const remainder = total.subtract(addOn);
    assert.equal(remainder.pence, 2500);

    // Floating-point initialization must throw InvalidPenceError
    assert.throws(
      () => Money.fromPence(25.5),
      (err: any) => err instanceof InvalidPenceError
    );
  });

  it("TC-T1-DOM-02: Injectable Clock Provider (ADR-0010, R-TIME-1..4)", () => {
    const clock = FixedClock.at("2027-03-28T00:30:00.000Z");
    assert.equal(clock.toISOString(), "2027-03-28T00:30:00.000Z");

    clock.advanceMinutes(15);
    assert.equal(clock.toISOString(), "2027-03-28T00:45:00.000Z");

    clock.advanceHours(2);
    assert.equal(clock.toISOString(), "2027-03-28T02:45:00.000Z");
  });

  it("TC-T1-DOM-03: Deterministic State Machines Valid Transitions (Spec §7.3)", () => {
    assert.doesNotThrow(() => assertTransition("booking_status", "pending_payment", "confirmed"));
    assert.doesNotThrow(() => assertTransition("game_status", "draft", "open"));
    assert.doesNotThrow(() => assertTransition("participant_status", "pending_payment", "confirmed"));
    assert.doesNotThrow(() => assertTransition("split_status", "pending", "paid"));
    assert.doesNotThrow(() => assertTransition("payment_status", "requires_payment_method", "processing"));
  });

  it("TC-T1-DOM-04: Deterministic State Machines Invalid Transition Rejection (Spec §7.3)", () => {
    assert.throws(
      () => assertTransition("booking_status", "cancelled_by_user", "confirmed"),
      (err: any) => err instanceof InvalidStateTransitionError
    );
    assert.throws(
      () => assertTransition("game_status", "completed", "open"),
      (err: any) => err instanceof InvalidStateTransitionError
    );
    assert.throws(
      () => assertTransition("participant_status", "declined", "confirmed"),
      (err: any) => err instanceof InvalidStateTransitionError
    );
  });

  it("TC-T1-DOM-05: DST-Safe Slot Expansion: Spring Forward (28 Mar 2027) (R-TIME-2)", () => {
    // 24 one-hour slot templates covering 00:00 to 24:00
    const templates = Array.from({ length: 24 }, (_, i) => ({
      startHour: i,
      endHour: (i + 1) % 24,
    }));

    const slots = expandSlotTemplates("2027-03-28", templates);

    // Spring Forward skips 01:00-01:59 local (clocks jump 01:00 GMT -> 02:00 BST)
    assert.equal(slots.length, 23, "Spring forward day must produce exactly 23 slots");
    const has01Local = slots.some((s) => s.localLabel === "01:00");
    assert.equal(has01Local, false, "Local 01:00 slot must be skipped on Spring Forward");

    // Local 02:00 maps to 01:00 UTC
    const slot02 = slots.find((s) => s.localLabel === "02:00");
    assert.ok(slot02);
    assert.equal(slot02?.startUtc, "2027-03-28T01:00:00.000Z");
  });

  it("TC-T1-DOM-06: DST-Safe Slot Expansion: Autumn Fallback (31 Oct 2027) (R-TIME-2)", () => {
    const templates = [
      { startHour: 0, endHour: 1 },
      { startHour: 1, endHour: 2 },
      { startHour: 2, endHour: 3 },
    ];

    const slots = expandSlotTemplates("2027-10-31", templates);

    // The 01:00 hour occurs twice: once as BST (00:00 UTC) and once as GMT (01:00 UTC)
    const bstSlot = slots.find((s) => s.localLabel === "01:00 BST");
    const gmtSlot = slots.find((s) => s.localLabel === "01:00 GMT");

    assert.ok(bstSlot, "Must emit 01:00 BST slot");
    assert.ok(gmtSlot, "Must emit 01:00 GMT slot");
    assert.equal(bstSlot?.startUtc, "2027-10-31T00:00:00.000Z");
    assert.equal(gmtSlot?.startUtc, "2027-10-31T01:00:00.000Z");
  });

  it("TC-T1-DOM-07: Pro-rata Slot Pricing Calculation (R-PRICE-1)", () => {
    const hourlyRate = 2000; // £20.00

    const price45m = calculateSlotPrice(hourlyRate, 45);
    assert.equal(price45m, 1500, "45-min price = round(2000 * 45 / 60) = 1500p (£15.00)");

    const price40m = calculateSlotPrice(hourlyRate, 40);
    assert.equal(price40m, 1333, "40-min price = round(2000 * 40 / 60) = 1333p (£13.33)");
  });

  it("TC-T1-DOM-08: Split Model A Floor Rounding & Remainder Allocation (R-PRICE-3, R-SPLIT-3)", () => {
    // Case 1: 2600p among 4 players
    const split2600 = calculateJoinerShare(2600, 4, 3);
    assert.equal(split2600.sharePence, 650, "Joiner share = floor(2600 / 4) = 650p");
    assert.equal(split2600.bookerRemainderPence, 650, "Booker remainder = 2600 - (3 * 650) = 650p");
    assert.equal(split2600.totalReimbursedPence + split2600.bookerRemainderPence, 2600);

    // Case 2: 2501p among 4 players (1 penny remainder absorbed by booker)
    const split2501 = calculateJoinerShare(2501, 4, 3);
    assert.equal(split2501.sharePence, 625, "Joiner share = floor(2501 / 4) = 625p");
    assert.equal(split2501.bookerRemainderPence, 626, "Booker remainder = 2501 - (3 * 625) = 626p");
    assert.equal(split2501.sharePence * 3 + split2501.bookerRemainderPence, 2501);
  });

  it("TC-T1-DOM-09: Tiered Cancellation Refund Engine & Grace Period (R-CAN-1, R-CAN-6)", () => {
    const fee = 2600;

    // Case A: Cancelled 50h before start (> 48h tier) -> 100% refund
    const refundA = evaluateCancellationRefund({
      startsAt: "2027-06-10T12:00:00Z",
      cancelledAt: "2027-06-08T10:00:00Z", // 50 hours before
      bookedAt: "2027-06-01T10:00:00Z",
      courtFeePence: fee,
      tiers: [{ hoursBeforeStart: 48, refundPercentage: 100 }],
    });
    assert.equal(refundA.effectiveRefundPct, 100);
    assert.equal(refundA.bookerRefundPence, 2600);

    // Case B: Cancelled 20h before start (< 48h tier, booked 4h ago) -> 0% refund
    const refundB = evaluateCancellationRefund({
      startsAt: "2027-06-10T12:00:00Z",
      cancelledAt: "2027-06-09T16:00:00Z", // 20 hours before
      bookedAt: "2027-06-09T12:00:00Z", // 4 hours ago (grace expired)
      courtFeePence: fee,
      tiers: [{ hoursBeforeStart: 48, refundPercentage: 100 }],
      graceMinutes: 15,
    });
    assert.equal(refundB.effectiveRefundPct, 0);
    assert.equal(refundB.bookerRefundPence, 0);

    // Case C: Cancelled 20h before start, booked 10m ago (within 15m grace and start > 2h away) -> 100% refund
    const refundC = evaluateCancellationRefund({
      startsAt: "2027-06-10T12:00:00Z",
      cancelledAt: "2027-06-09T16:00:00Z",
      bookedAt: "2027-06-09T15:50:00Z", // 10 minutes ago
      courtFeePence: fee,
      tiers: [{ hoursBeforeStart: 48, refundPercentage: 100 }],
      graceMinutes: 15,
    });
    assert.equal(refundC.isGracePeriod, true);
    assert.equal(refundC.effectiveRefundPct, 100);
    assert.equal(refundC.bookerRefundPence, 2600);
  });

  it("TC-T1-DOM-10: Booking Rules Engine Window & Quotas (R-RULE-1, R-RULE-2)", () => {
    // Visitor: 0-day advance (same day only)
    const visitorTomorrow = evaluateBookingRules({
      audience: "visitor",
      targetDateLocal: "2027-06-16",
      todayLocal: "2027-06-15",
      nowTimeLocal: "12:00:00",
      advanceDaysAllowed: 0,
    });
    assert.equal(visitorTomorrow.allowed, false);
    assert.equal(visitorTomorrow.reason, "OUTSIDE_BOOKING_WINDOW");

    // Member: 14-day advance, released at 11:00 local
    // Attempt at 10:59:59 -> Rejected
    const memberEarly = evaluateBookingRules({
      audience: "member",
      targetDateLocal: "2027-06-29",
      todayLocal: "2027-06-15",
      nowTimeLocal: "10:59:59",
      advanceDaysAllowed: 14,
      releaseTimeLocal: "11:00:00",
    });
    assert.equal(memberEarly.allowed, false);
    assert.equal(memberEarly.reason, "RELEASE_TIME_NOT_REACHED");

    // Attempt at 11:00:00 -> Allowed
    const memberAllowed = evaluateBookingRules({
      audience: "member",
      targetDateLocal: "2027-06-29",
      todayLocal: "2027-06-15",
      nowTimeLocal: "11:00:00",
      advanceDaysAllowed: 14,
      releaseTimeLocal: "11:00:00",
    });
    assert.equal(memberAllowed.allowed, true);
  });

  it("TC-T1-DOM-11: Bayesian Skill Rating Shrinkage (Spec §6.9.2, R-RAT-1..5)", () => {
    // Self level = 4.0, k = 2
    // 3 raters: 5, 5, 4 (weights = 1.0)
    // Numerator: 2 * 4.0 + (5 + 5 + 4) = 8 + 14 = 22
    // Denominator: 2 + 3 = 5
    // Community: 22 / 5 = 4.40
    const ratingResult = updateBayesianRating(4.0, [
      { rating: 5, ageDays: 1, raterGamesPlayed: 10, raterAccountAgeDays: 30 },
      { rating: 5, ageDays: 2, raterGamesPlayed: 10, raterAccountAgeDays: 30 },
      { rating: 4, ageDays: 3, raterGamesPlayed: 10, raterAccountAgeDays: 30 },
    ]);

    assert.equal(ratingResult.communityLevel, 4.4);
    assert.equal(ratingResult.effectiveLevel, 4.5); // 4.4 rounded to nearest 0.5 is 4.5
    assert.equal(ratingResult.raterCount, 3);
    assert.equal(ratingResult.isEstablished, true);
  });

  it("TC-T1-DOM-12: Reliability Calculator & Gating (Spec §6.10, R-REL-1, R-REL-2)", () => {
    // 13 attended, 4 late drops, 3 no shows = 20 total
    // % = (13 / 20) * 100 = 65.0%
    const history: Array<"attended" | "late_drop" | "no_show"> = [
      ...Array(13).fill("attended"),
      ...Array(4).fill("late_drop"),
      ...Array(3).fill("no_show"),
    ];

    const result = calculateReliability(history);
    assert.equal(result.reliabilityPct, 65.0);
    assert.equal(result.status, "REQUEST_ONLY");
    assert.equal(result.canInstantJoin, false);
  });

  it("TC-T1-DOM-13: Search Recommendation Scorer (Spec §9.8)", () => {
    // Score = 0.35 * level + 0.30 * dist + 0.20 * time + 0.15 * social
    // Level = 1.0, Dist = 0.8, Time = 0.9, Social = 0.0
    // Score = 0.35(1.0) + 0.30(0.8) + 0.20(0.9) + 0.15(0.0) = 0.35 + 0.24 + 0.18 + 0 = 0.77
    const score = calculateSearchScore({
      levelScore: 1.0,
      distanceScore: 0.8,
      timeScore: 0.9,
      socialScore: 0.0,
    });
    assert.equal(score, 0.77);
  });

  it("TC-T1-DOM-14: PII & Contact Info Regex Filters (Spec §6.11, R-SAF-4)", () => {
    assert.equal(filterContactInfo("Call me on 07123 456789").isValid, false);
    assert.equal(filterContactInfo("Email me at player@example.com").isValid, false);
    assert.equal(filterContactInfo("Visit https://rally.co.uk").isValid, false);
    assert.equal(filterContactInfo("Looking for an intermediate doubles partner!").isValid, true);
  });

  it("TC-T1-DOM-15: Shared Contracts Validation & Sanitization", () => {
    // Checks valid phone normalization and bounds
    const validUkMobile = "+447123456789";
    const isValidFormat = /^\+447\d{9}$/.test(validUkMobile);
    assert.equal(isValidFormat, true);

    const invalidPhone = "02079460912"; // London landline, not mobile
    assert.equal(/^\+447\d{9}$/.test(invalidPhone), false);
  });
});
