import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  expandSlotTemplates,
  getUkTransitionDates,
} from "../dist/index.js";

describe("packages/shared DST-Safe Slot Expansion (R-TIME-1..4)", () => {
  it("R-TIME-1: getUkTransitionDates calculates correct spring and autumn dates for 2027", () => {
    const dates2027 = getUkTransitionDates(2027);
    assert.equal(dates2027.springForwardIso, "2027-03-28");
    assert.equal(dates2027.autumnFallbackIso, "2027-10-31");
  });

  it("R-TIME-2: Spring Forward skips missing 01:00 hour (23-hour day)", () => {
    // 24 one-hour slot templates covering 00:00 through 23:00
    const templates = Array.from({ length: 24 }, (_, i) => ({
      startHour: i,
      endHour: (i + 1) % 24,
    }));

    const slots = expandSlotTemplates("2027-03-28", templates);
    assert.equal(slots.length, 23);

    // Verify 01:00 is omitted
    const has01 = slots.some((s) => s.localLabel.startsWith("01:00"));
    assert.equal(has01, false);

    // Verify 00:00 maps to 00:00Z and 02:00 maps to 01:00Z (BST begins)
    const slot00 = slots.find((s) => s.localLabel === "00:00");
    assert.ok(slot00);
    assert.equal(slot00.startUtc, "2027-03-28T00:00:00.000Z");

    const slot02 = slots.find((s) => s.localLabel === "02:00");
    assert.ok(slot02);
    assert.equal(slot02.startUtc, "2027-03-28T01:00:00.000Z");
  });

  it("R-TIME-2: Autumn Fallback emits both BST and GMT instances for 01:00 (25-hour day)", () => {
    const templates = Array.from({ length: 24 }, (_, i) => ({
      startHour: i,
      endHour: (i + 1) % 24,
    }));

    const slots = expandSlotTemplates("2027-10-31", templates);
    assert.equal(slots.length, 25);

    // Two 01:00 slots: 01:00 BST (00:00Z) and 01:00 GMT (01:00Z)
    const slots01 = slots.filter((s) => s.localLabel.startsWith("01:00"));
    assert.equal(slots01.length, 2);

    const bst01 = slots01.find((s) => s.localLabel.includes("BST"));
    const gmt01 = slots01.find((s) => s.localLabel.includes("GMT"));

    assert.ok(bst01);
    assert.ok(gmt01);
    assert.equal(bst01.startUtc, "2027-10-31T00:00:00.000Z");
    assert.equal(gmt01.startUtc, "2027-10-31T01:00:00.000Z");
  });

  it("R-TIME-3: Real UTC duration is always preserved regardless of clock shift", () => {
    const templates = [{ startHour: 1, endHour: 2 }];
    const springSlots = expandSlotTemplates("2027-03-28", templates);
    assert.equal(springSlots.length, 0); // 01:00 does not exist

    const autumnSlots = expandSlotTemplates("2027-10-31", templates);
    assert.equal(autumnSlots.length, 2);

    for (const slot of autumnSlots) {
      const startMs = new Date(slot.startUtc).getTime();
      const endMs = new Date(slot.endUtc).getTime();
      assert.equal(endMs - startMs, 3600000); // exactly 60 minutes
    }
  });
});
