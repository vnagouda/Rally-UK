import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  containsContactInfo,
  filterContactInfo,
  sanitizeContactInfo,
  PHONE_REGEX,
  URL_REGEX,
  EMAIL_REGEX,
  isOver18,
  evaluateCancellationRefund,
  evaluateBookingRules,
  updateBayesianRating,
  rankSearchResults,
} from "../dist/index.js";

describe("Adversarial Challenger R2 Deep Verification Suite", () => {
  // =========================================================================
  // Mission Requirement 1: PII Regex Evasion Stress Tests
  // =========================================================================
  describe("Mission Req 1: PII Regex Evasion Verification", () => {
    const mandatedBlockedPatterns = [
      { text: "07123-456-789", desc: "Hyphen-delimited mobile" },
      { text: "07123.456.789", desc: "Dot-delimited mobile" },
      { text: "0-7-1-2-3-4-5-6-7-8-9", desc: "Hyphen-separated digits" },
      { text: "0.7.1.2.3.4.5.6.7.8.9", desc: "Dot-separated digits" },
      { text: "0207 123 4567", desc: "London landline 0207 space format" },
      { text: "0208 123 4567", desc: "London landline 0208 space format" },
      { text: "(020) 7123 4567", desc: "London landline paren format" },
      { text: "bit.ly/badminton-game", desc: "Naked bit.ly short link" },
      { text: "t.me/rally", desc: "Naked t.me short link" },
      { text: "wa.me/447123456789", desc: "Naked wa.me short link with number" },
    ];

    for (const item of mandatedBlockedPatterns) {
      it(`Blocks mandated evasion pattern: "${item.text}" (${item.desc})`, () => {
        assert.equal(
          containsContactInfo(item.text),
          true,
          `Failed to detect contact info in: ${item.text}`
        );
        const filter = filterContactInfo(item.text);
        assert.equal(filter.isValid, false);
        assert.equal(filter.reason, "CONTAINS_CONTACT_INFO");
      });
    }

    const additionalAdversarialPatterns = [
      { text: "(0207) 123 4567", desc: "Paren 0207 landline" },
      { text: "(0208) 123-4567", desc: "Paren 0208 with hyphen" },
      { text: "0207-123-4567", desc: "Hyphenated London landline" },
      { text: "0208.123.4567", desc: "Dotted London landline" },
      { text: "+44 20 7123 4567", desc: "International London landline" },
      { text: "+44-7123-456-789", desc: "International hyphenated mobile" },
      { text: "+44.7123.456.789", desc: "International dotted mobile" },
      { text: "07123 456-789", desc: "Mixed space-hyphen mobile" },
      { text: "07123-456 789", desc: "Mixed hyphen-space mobile" },
      { text: "tinyurl.com/rally-court", desc: "Tinyurl short link" },
      { text: "https://t.me/joinchat_badminton", desc: "HTTPS t.me link" },
      { text: "https://wa.me/447123456789", desc: "HTTPS wa.me link" },
      { text: "player [at] court [dot] co [dot] uk", desc: "Multi-dot obfuscated email" },
      { text: "my.email (at) wrfc (dot) com", desc: "Paren dot obfuscated email" },
    ];

    for (const item of additionalAdversarialPatterns) {
      it(`Blocks additional adversarial pattern: "${item.text}" (${item.desc})`, () => {
        assert.equal(
          containsContactInfo(item.text),
          true,
          `Failed to detect contact info in: ${item.text}`
        );
        const filter = filterContactInfo(item.text);
        assert.equal(filter.isValid, false);
        assert.equal(filter.reason, "CONTAINS_CONTACT_INFO");
      });
    }

    it("Multi-match sanitization: 'Call 07123456789 or 07987654321' redacts both numbers with zero leakage", () => {
      const input = "Call 07123456789 or 07987654321";
      const sanitized = sanitizeContactInfo(input);

      assert.equal(sanitized, "Call [contact info redacted] or [contact info redacted]");
      assert.ok(!sanitized.includes("07123456789"));
      assert.ok(!sanitized.includes("07987654321"));
      const matchCount = (sanitized.match(/\[contact info redacted\]/g) || []).length;
      assert.equal(matchCount, 2);
    });

    it("Multi-match sanitization: 'Visit wa.me/447123456789 or call 07123-456-789' redacts both with zero mangling", () => {
      const input = "Visit wa.me/447123456789 or call 07123-456-789";
      const sanitized = sanitizeContactInfo(input);

      assert.equal(sanitized, "Visit [contact info redacted] or call [contact info redacted]");
      assert.ok(!sanitized.includes("wa.me"));
      assert.ok(!sanitized.includes("447123456789"));
      assert.ok(!sanitized.includes("07123-456-789"));
      const matchCount = (sanitized.match(/\[contact info redacted\]/g) || []).length;
      assert.equal(matchCount, 2);
    });

    it("Multi-match sanitization: triples and mixed types in single pass", () => {
      const input = "Contact booker@example.com or visit bit.ly/rally-123 or dial 0207 123 4567";
      const sanitized = sanitizeContactInfo(input);

      assert.equal(
        sanitized,
        "Contact [contact info redacted] or visit [contact info redacted] or dial [contact info redacted]"
      );
      assert.ok(!sanitized.includes("booker@example.com"));
      assert.ok(!sanitized.includes("bit.ly/rally-123"));
      assert.ok(!sanitized.includes("0207 123 4567"));
      const matchCount = (sanitized.match(/\[contact info redacted\]/g) || []).length;
      assert.equal(matchCount, 3);
    });

    const legitimateBadmintonTexts = [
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

    for (let i = 0; i < legitimateBadmintonTexts.length; i++) {
      const text = legitimateBadmintonTexts[i]!;
      it(`False-positive immunity #${i + 1}: "${text}"`, () => {
        assert.equal(containsContactInfo(text), false);
        const filter = filterContactInfo(text);
        assert.equal(filter.isValid, true);
        assert.equal(filter.reason, undefined);
        assert.equal(sanitizeContactInfo(text), text);
      });
    }

    const additionalLegitimateTexts = [
      "Court fee is £12.00 split 4 ways = £3.00",
      "Game code #49281 on court 2",
      "Yonex Nanoflare 800 Pro strung at 27 lbs with BG80",
      "Victor Aeroplan shuttles speed 77",
      "Matches start at 10:00 and finish at 12:00 on Sunday",
    ];

    for (const text of additionalLegitimateTexts) {
      it(`Extended false-positive immunity: "${text}"`, () => {
        assert.equal(containsContactInfo(text), false);
        assert.equal(filterContactInfo(text).isValid, true);
      });
    }

    it("Regex statelessness: repeated calls do not toggle true/false due to lastIndex mutation", () => {
      const phone = "07123 456 789";
      for (let i = 0; i < 50; i++) {
        assert.equal(containsContactInfo(phone), true);
        assert.equal(PHONE_REGEX.test(phone), true);
      }
      const legitimate = "Court 4 at 7pm score 21-19";
      for (let i = 0; i < 50; i++) {
        assert.equal(containsContactInfo(legitimate), false);
      }
    });
  });

  // =========================================================================
  // Mission Requirement 2: Timezone-Safe Age Verification Stress Tests
  // =========================================================================
  describe("Mission Req 2: Timezone-Safe Age Verification", () => {
    it("Exact 18-year-old boundary: permitted; 17-year-364-day-old: rejected", () => {
      const refDate = new Date(Date.UTC(2026, 10, 11)); // 2026-11-11 UTC

      // Exactly 18 years old today
      assert.equal(isOver18("2008-11-11", refDate), true);

      // 18 years and 1 day old (yesterday)
      assert.equal(isOver18("2008-11-10", refDate), true);

      // 17 years and 364 days old (tomorrow) -> MUST REJECT
      assert.equal(isOver18("2008-11-12", refDate), false);

      // 17 years old
      assert.equal(isOver18("2009-11-11", refDate), false);
    });

    it("Evaluates accurately across simulated timezone offsets (negative UTC and positive UTC)", () => {
      // Simulate client running at various hours of reference day
      // 2026-11-11T00:00:00Z (start of day)
      const startOfDay = new Date("2026-11-11T00:00:00.000Z");
      assert.equal(isOver18("2008-11-11", startOfDay), true);
      assert.equal(isOver18("2008-11-12", startOfDay), false);

      // 2026-11-11T23:59:59.999Z (end of day)
      const endOfDay = new Date("2026-11-11T23:59:59.999Z");
      assert.equal(isOver18("2008-11-11", endOfDay), true);
      assert.equal(isOver18("2008-11-12", endOfDay), false);

      // America/New_York (UTC-5): At UTC midnight 2026-11-11T00:00:00Z, NY local is 2026-11-10 19:00:00
      // In the old buggy implementation, new Date("2008-11-11").getDate() returned 10 in NY.
      // With calendar component parsing, "2008-11-11" always represents Year=2008, Month=10, Day=11.
      const bornExactly18 = "2008-11-11";
      const born17Years364Days = "2008-11-12";

      // Test with Date object constructed at UTC midnight
      const dobUtc = new Date(Date.UTC(2008, 10, 11, 0, 0, 0));
      assert.equal(isOver18(dobUtc, startOfDay), true);

      // Test with Date object constructed near end of UTC day
      const dobUtcLate = new Date(Date.UTC(2008, 10, 11, 23, 59, 59));
      assert.equal(isOver18(dobUtcLate, startOfDay), true);

      // Tomorrow's birthdate Date object
      const dobTomorrowUtc = new Date(Date.UTC(2008, 10, 12, 0, 0, 0));
      assert.equal(isOver18(dobTomorrowUtc, startOfDay), false);
    });

    it("Leap year birthday edge case: born on 2008-02-29 (leap year)", () => {
      // 18th birthday in non-leap year 2026
      // On 2026-02-28: not yet 18 (month 1, day 28 < day 29)
      const feb28 = new Date(Date.UTC(2026, 1, 28));
      assert.equal(isOver18("2008-02-29", feb28), false);

      // On 2026-03-01: month 2 > month 1 -> 18 years old!
      const mar01 = new Date(Date.UTC(2026, 2, 1));
      assert.equal(isOver18("2008-02-29", mar01), true);
    });

    it("Rejects non-existent calendar dates", () => {
      const ref = new Date("2026-11-11T12:00:00.000Z");
      // Feb 30th does not exist
      assert.equal(isOver18("2008-02-30", ref), false);
      // Feb 29th in non-leap year does not exist
      assert.equal(isOver18("2007-02-29", ref), false);
      // April 31st does not exist
      assert.equal(isOver18("2008-04-31", ref), false);
      // Month 13
      assert.equal(isOver18("2008-13-01", ref), false);
      // Malformed strings
      assert.equal(isOver18("abc", ref), false);
      assert.equal(isOver18("", ref), false);
      assert.equal(isOver18(new Date(NaN), ref), false);
    });
  });

  // =========================================================================
  // Verification of other remediated areas
  // =========================================================================
  describe("Other Remediations Invariant Checks", () => {
    it("R-PRICE-4: Cancellation refund bookerRefundPence never negative when reimbursements > courtFee", () => {
      const res = evaluateCancellationRefund({
        courtFeePence: 2000,
        reimbursementsAlreadyMadePence: 2500, // Surplus reimbursements
        startsAt: "2027-06-01T12:00:00.000Z",
        cancelledAt: "2027-05-25T12:00:00.000Z",
        bookedAt: "2027-05-20T10:00:00.000Z",
      });

      assert.equal(res.bookerRefundPence, 0);
      assert.ok(res.bookerRefundPence >= 0);
    });

    it("R-RULE-3: First-hour peak quota restricted strictly to [releaseTime, releaseTime + 60m]", () => {
      // 11:30:00 (within 60m of release at 11:00:00) with 1 peak booking -> REJECTED
      const resWithin = evaluateBookingRules({
        targetDateLocal: "2026-11-25",
        releaseTimeLocal: "11:00:00",
        todayLocal: "2026-11-11",
        nowTimeLocal: "11:30:00",
        advanceDaysAllowed: 14,
        isPeak: true,
        firstHourPeakBookingsCount: 1,
      });
      assert.equal(resWithin.allowed, false);
      assert.equal(resWithin.reason, "FIRST_HOUR_PEAK_LIMIT_EXCEEDED");

      // 12:00:01 (after 60m of release at 11:00:00) with 1 peak booking -> ALLOWED
      const resAfter = evaluateBookingRules({
        targetDateLocal: "2026-11-25",
        releaseTimeLocal: "11:00:00",
        todayLocal: "2026-11-11",
        nowTimeLocal: "12:00:01",
        advanceDaysAllowed: 14,
        isPeak: true,
        firstHourPeakBookingsCount: 1,
      });
      assert.equal(resAfter.allowed, true);
    });

    it("R-RAT-4 & R-RAT-5: Held ratings are completely excluded from Bayesian sample size and median", () => {
      const selfLevel = 3.0;

      // 4 active ratings at 3.0, and 1 held rating at 7.0
      // If held rating is properly excluded: n = 4 < 5, median = 3.0, communityRaw = (2*3 + 4*3) / 6 = 3.0
      // If held rating leaked into sample: n = 5, triggering outlier logic
      const res = updateBayesianRating(selfLevel, [
        { rating: 3.0 },
        { rating: 3.0 },
        { rating: 3.0 },
        { rating: 3.0 },
        { rating: 7.0, isHeld: true },
      ]);

      assert.equal(res.raterCount, 4);
      assert.equal(res.communityLevel, 3.0);
    });

    it("Spec §9.8: rankSearchResults strictly excludes games outside skill range", () => {
      const games = [
        {
          id: "g1",
          startUtc: "2026-11-11T18:00:00Z",
          minLevel: 1.5,
          maxLevel: 2.5,
          distanceMiles: 2.0,
          radiusMiles: 10.0,
          spotsAvailable: 2,
          totalCapacity: 4,
          hostAttendancePct: 100,
        },
        {
          id: "g2",
          startUtc: "2026-11-11T18:00:00Z",
          minLevel: 4.0, // Outside skill level 2.0
          maxLevel: 5.5,
          distanceMiles: 2.0,
          radiusMiles: 10.0,
          spotsAvailable: 2,
          totalCapacity: 4,
          hostAttendancePct: 100,
        },
      ];

      const results = rankSearchResults(
        games,
        { effectiveLevel: 2.0, fitsLevelOnly: true },
        "2026-11-11T12:00:00Z"
      );

      // g2 must be completely excluded from the result list!
      assert.equal(results.length, 1);
      assert.equal(results[0]?.id, "g1");
    });
  });
});
