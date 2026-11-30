import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { evaluateBookingRules } from "../dist/index.js";

describe("packages/shared Booking Rules Engine (R-RULE-1..7)", () => {
  it("R-RULE-1: Visitor booking advance window (0 days) rejects tomorrow booking", () => {
    const result = evaluateBookingRules({
      audience: "visitor",
      targetDateLocal: "2027-04-02",
      todayLocal: "2027-04-01",
      nowTimeLocal: "10:00:00",
      advanceDaysAllowed: 0,
    });

    assert.equal(result.allowed, false);
    assert.equal(result.reason, "OUTSIDE_BOOKING_WINDOW");
  });

  it("R-RULE-1: Member advance booking beyond window (15 days) rejected", () => {
    const result = evaluateBookingRules({
      audience: "member",
      targetDateLocal: "2027-04-16",
      todayLocal: "2027-04-01",
      nowTimeLocal: "12:00:00",
      advanceDaysAllowed: 14,
    });

    assert.equal(result.allowed, false);
    assert.equal(result.reason, "OUTSIDE_BOOKING_WINDOW");
  });

  it("R-RULE-1: Member 14-day advance booking at 10:59:59 rejected before 11:00:00 release boundary", () => {
    const result = evaluateBookingRules({
      audience: "member",
      targetDateLocal: "2027-04-15", // exactly 14 days out
      todayLocal: "2027-04-01",
      nowTimeLocal: "10:59:59",
      advanceDaysAllowed: 14,
      releaseTimeLocal: "11:00:00",
    });

    assert.equal(result.allowed, false);
    assert.equal(result.reason, "RELEASE_TIME_NOT_REACHED");
  });

  it("R-RULE-1: Member 14-day advance booking at 11:00:00 allowed", () => {
    const result = evaluateBookingRules({
      audience: "member",
      targetDateLocal: "2027-04-15",
      todayLocal: "2027-04-01",
      nowTimeLocal: "11:00:00",
      advanceDaysAllowed: 14,
      releaseTimeLocal: "11:00:00",
    });

    assert.equal(result.allowed, true);
  });

  it("R-RULE-2: Daily booking cap of max 2 advance bookings enforced", () => {
    const result = evaluateBookingRules({
      audience: "member",
      targetDateLocal: "2027-04-05",
      todayLocal: "2027-04-01",
      nowTimeLocal: "14:00:00",
      advanceDaysAllowed: 14,
      existingAdvanceBookingsToday: 2,
    });

    assert.equal(result.allowed, false);
    assert.equal(result.reason, "DAILY_LIMIT_EXCEEDED");
  });

  it("R-RULE-3: First-hour peak booking quota (max 1 peak in first 60m of release)", () => {
    const result = evaluateBookingRules({
      audience: "member",
      targetDateLocal: "2027-04-15", // release day
      todayLocal: "2027-04-01",
      nowTimeLocal: "11:15:00",
      advanceDaysAllowed: 14,
      isPeak: true,
      firstHourPeakBookingsCount: 1,
    });

    assert.equal(result.allowed, false);
    assert.equal(result.reason, "FIRST_HOUR_PEAK_LIMIT_EXCEEDED");
  });

  it("R-RULE-3: First-hour peak quota window boundary testing (within 60m rejected, after 60m allowed)", () => {
    // Within window at exact 60m (12:00:00) -> rejected
    const at60m = evaluateBookingRules({
      audience: "member",
      targetDateLocal: "2027-04-15",
      todayLocal: "2027-04-01",
      nowTimeLocal: "12:00:00",
      advanceDaysAllowed: 14,
      isPeak: true,
      firstHourPeakBookingsCount: 1,
    });
    assert.equal(at60m.allowed, false);
    assert.equal(at60m.reason, "FIRST_HOUR_PEAK_LIMIT_EXCEEDED");

    // Outside window at 12:00:01 -> allowed
    const after60m = evaluateBookingRules({
      audience: "member",
      targetDateLocal: "2027-04-15",
      todayLocal: "2027-04-01",
      nowTimeLocal: "12:00:01",
      advanceDaysAllowed: 14,
      isPeak: true,
      firstHourPeakBookingsCount: 1,
      existingAdvanceBookingsToday: 1,
    });
    assert.equal(after60m.allowed, true);

    // Later in the day at 15:00:00 -> allowed
    const afternoon = evaluateBookingRules({
      audience: "member",
      targetDateLocal: "2027-04-15",
      todayLocal: "2027-04-01",
      nowTimeLocal: "15:00:00",
      advanceDaysAllowed: 14,
      isPeak: true,
      firstHourPeakBookingsCount: 1,
      existingAdvanceBookingsToday: 1,
    });
    assert.equal(afternoon.allowed, true);
  });

  it("R-RULE-1: Booking on past date is rejected", () => {
    const result = evaluateBookingRules({
      audience: "member",
      targetDateLocal: "2027-03-31",
      todayLocal: "2027-04-01",
      nowTimeLocal: "10:00:00",
    });

    assert.equal(result.allowed, false);
    assert.equal(result.reason, "DATE_IN_PAST");
  });
});
