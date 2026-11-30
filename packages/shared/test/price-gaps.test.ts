import test, { describe, it } from "node:test";
import assert from "node:assert/strict";
import { validatePriceRuleGaps } from "../dist/index.js";

describe("Price Rule Gap Detector (Spec §5.2 A08, R-PRICE-1)", () => {
  const operatingHours = {
    openLocal: "06:00",
    closeLocal: "23:00",
    days: [1, 2, 3, 4, 5],
  };

  it("validates full contiguous coverage as valid", () => {
    const rules = [
      {
        days: [1, 2, 3, 4, 5],
        startLocal: "06:00",
        endLocal: "23:00",
        hourlyRatePence: 1000,
      },
    ];

    const result = validatePriceRuleGaps(operatingHours, rules);
    assert.equal(result.valid, true);
    assert.equal(result.gaps.length, 0);
  });

  it("detects opening gap when rules start after club opens", () => {
    const rules = [
      {
        days: [1, 2, 3, 4, 5],
        startLocal: "08:00",
        endLocal: "23:00",
        hourlyRatePence: 1000,
      },
    ];

    const result = validatePriceRuleGaps(operatingHours, rules);
    assert.equal(result.valid, false);
    assert.equal(result.gaps.length, 5);
    assert.deepEqual(result.gaps[0], { day: 1, startLocal: "06:00", endLocal: "08:00" });
  });

  it("detects mid-day gap between two separate price rules", () => {
    const rules = [
      {
        days: [1],
        startLocal: "06:00",
        endLocal: "12:00",
        hourlyRatePence: 1000,
      },
      {
        days: [1],
        startLocal: "14:00",
        endLocal: "23:00",
        hourlyRatePence: 1500,
      },
    ];

    const result = validatePriceRuleGaps({ openLocal: "06:00", closeLocal: "23:00", days: [1] }, rules);
    assert.equal(result.valid, false);
    assert.equal(result.gaps.length, 1);
    assert.deepEqual(result.gaps[0], { day: 1, startLocal: "12:00", endLocal: "14:00" });
  });

  it("detects closing gap when rules end before club closes", () => {
    const rules = [
      {
        days: "1",
        startLocal: "06:00",
        endLocal: "21:00",
        hourlyRatePence: 1000,
      },
    ];

    const result = validatePriceRuleGaps({ openLocal: "06:00", closeLocal: "23:00", days: [1] }, rules);
    assert.equal(result.valid, false);
    assert.equal(result.gaps.length, 1);
    assert.deepEqual(result.gaps[0], { day: 1, startLocal: "21:00", endLocal: "23:00" });
  });

  it("handles overlapping rules and considers coverage valid", () => {
    const rules = [
      {
        days: "1,2",
        startLocal: "06:00",
        endLocal: "16:00",
        hourlyRatePence: 1000,
      },
      {
        days: "1,2",
        startLocal: "14:00",
        endLocal: "23:00",
        hourlyRatePence: 1500,
      },
    ];

    const result = validatePriceRuleGaps({ openLocal: "06:00", closeLocal: "23:00", days: [1, 2] }, rules);
    assert.equal(result.valid, true);
    assert.equal(result.gaps.length, 0);
  });
});
