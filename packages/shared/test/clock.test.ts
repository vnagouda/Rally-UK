import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { FixedClock, SystemClock, Clock } from "../dist/index.js";

describe("packages/shared Injectable Clock Provider (ADR-0010, R-TIME-1..4)", () => {
  it("R-TIME-1: Clock token is abstract and providable", () => {
    assert.ok(Clock);
    assert.equal(typeof Clock, "function");
  });

  it("R-TIME-4: FixedClock provides deterministic point-in-time", () => {
    const fixed = FixedClock.at("2027-03-28T10:00:00.000Z");
    assert.equal(fixed.toISOString(), "2027-03-28T10:00:00.000Z");
    assert.equal(fixed.nowIso(), "2027-03-28T10:00:00.000Z");
    assert.equal(fixed.now().toISOString(), "2027-03-28T10:00:00.000Z");
    assert.equal(fixed.timestamp(), new Date("2027-03-28T10:00:00.000Z").getTime());
  });

  it("R-TIME-4: FixedClock advance and advanceBy advance time correctly", () => {
    const clock = FixedClock.at("2027-03-28T10:00:00.000Z");
    clock.advance(5000);
    assert.equal(clock.toISOString(), "2027-03-28T10:00:05.000Z");

    clock.advanceBy(1000);
    assert.equal(clock.toISOString(), "2027-03-28T10:00:06.000Z");

    clock.advanceSeconds(54);
    assert.equal(clock.toISOString(), "2027-03-28T10:01:00.000Z");

    clock.advanceMinutes(59);
    assert.equal(clock.toISOString(), "2027-03-28T11:00:00.000Z");

    clock.advanceHours(2);
    assert.equal(clock.toISOString(), "2027-03-28T13:00:00.000Z");

    clock.advanceDays(1);
    assert.equal(clock.toISOString(), "2027-03-29T13:00:00.000Z");
  });

  it("R-TIME-4: FixedClock setTime updates instant", () => {
    const clock = FixedClock.at("2027-01-01T00:00:00.000Z");
    clock.setTime("2027-06-15T12:00:00.000Z");
    assert.equal(clock.toISOString(), "2027-06-15T12:00:00.000Z");

    clock.setTime(new Date("2027-09-01T08:30:00.000Z"));
    assert.equal(clock.toISOString(), "2027-09-01T08:30:00.000Z");
  });

  it("R-TIME-4: SystemClock returns current wall clock time", () => {
    const clock = new SystemClock();
    const before = Date.now();
    const ts = clock.timestamp();
    const after = Date.now();

    assert.ok(ts >= before);
    assert.ok(ts <= after);
    assert.ok(clock.now() instanceof Date);
    assert.equal(typeof clock.toISOString(), "string");
  });
});
