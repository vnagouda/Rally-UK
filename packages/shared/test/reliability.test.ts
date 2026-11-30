import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { calculateReliability } from "../dist/index.js";
import type { AttendanceOutcome } from "../src/domain/reliability/index.js";

describe("packages/shared Reliability Calculator & Gating (Spec §6.10, R-REL-1..4)", () => {
  it("R-REL-1: Fewer than 3 games returns NEW status with 100% reliability", () => {
    const res0 = calculateReliability([]);
    assert.equal(res0.reliabilityPct, 100);
    assert.equal(res0.status, "NEW");
    assert.equal(res0.suspensionDays, 0);
    assert.equal(res0.canInstantJoin, true);

    const res2 = calculateReliability(["attended", "late_drop"]);
    assert.equal(res2.reliabilityPct, 100);
    assert.equal(res2.status, "NEW");
    assert.equal(res2.canInstantJoin, true);
  });

  it("R-REL-1: 20-game sliding window calculates attendance percentage", () => {
    // 13 attended, 4 late drops, 3 no shows -> 13/20 = 65.0%
    const history: AttendanceOutcome[] = [
      ...Array(13).fill("attended" as const),
      ...Array(4).fill("late_drop" as const),
      ...Array(3).fill("no_show" as const),
    ];

    const res = calculateReliability(history);
    assert.equal(res.reliabilityPct, 65.0);
    assert.equal(res.status, "REQUEST_ONLY");
    assert.equal(res.canInstantJoin, false);
  });

  it("R-REL-2: Normal status at 70% threshold (14/20 attended)", () => {
    const history: AttendanceOutcome[] = [
      ...Array(14).fill("attended" as const),
      ...Array(6).fill("late_drop" as const),
    ];

    const res = calculateReliability(history);
    assert.equal(res.reliabilityPct, 70.0);
    assert.equal(res.status, "NORMAL");
    assert.equal(res.suspensionDays, 0);
    assert.equal(res.canInstantJoin, true);
  });

  it("R-REL-2: Request-only status just below 70% threshold (13/20 attended = 65%)", () => {
    const history: AttendanceOutcome[] = [
      ...Array(13).fill("attended" as const),
      ...Array(7).fill("late_drop" as const),
    ];

    const res = calculateReliability(history);
    assert.equal(res.reliabilityPct, 65.0);
    assert.equal(res.status, "REQUEST_ONLY");
    assert.equal(res.canInstantJoin, false);
  });

  it("R-REL-2: 50% threshold boundary (10/20 attended = 50.0% is REQUEST_ONLY; 9/20 = 45.0% is SUSPENDED 14 days)", () => {
    const history50: AttendanceOutcome[] = [
      ...Array(10).fill("attended" as const),
      ...Array(10).fill("late_drop" as const),
    ];
    const res50 = calculateReliability(history50);
    assert.equal(res50.reliabilityPct, 50.0);
    assert.equal(res50.status, "REQUEST_ONLY");
    assert.equal(res50.suspensionDays, 0);

    const history45: AttendanceOutcome[] = [
      ...Array(9).fill("attended" as const),
      ...Array(11).fill("late_drop" as const),
    ];
    const res45 = calculateReliability(history45);
    assert.equal(res45.reliabilityPct, 45.0);
    assert.equal(res45.status, "SUSPENDED");
    assert.equal(res45.suspensionDays, 14);
    assert.equal(res45.canInstantJoin, false);
  });

  it("R-REL-2: 2 recent no-shows in 30 days triggers 7-day suspension", () => {
    const history: AttendanceOutcome[] = [
      ...Array(18).fill("attended" as const),
      "no_show",
      "no_show",
    ];

    const res = calculateReliability(history, 2);
    assert.equal(res.reliabilityPct, 90.0);
    assert.equal(res.status, "SUSPENDED");
    assert.equal(res.suspensionDays, 7);
    assert.equal(res.canInstantJoin, false);
  });
});
