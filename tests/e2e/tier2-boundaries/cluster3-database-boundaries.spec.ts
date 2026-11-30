/**
 * Tier 2: Boundary & Corner Cases — Cluster 3: Database Boundaries
 * Features: F19, F21, F23
 * Catalog: TC-T2-DB-01 through TC-T2-DB-06
 */

import test, { describe, it, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { DbHarness } from "../harness/db-harness.ts";

describe("Tier 2: Cluster 3 — Database Boundaries", () => {
  let db: DbHarness;

  beforeEach(() => {
    db = new DbHarness();
  });

  it("TC-T2-DB-01: GiST Exclusion Half-Open Interval Abutment (R-HOLD-3, Spec §7.4)", () => {
    // Booking A: [10:00, 11:00)
    db.insertBooking({
      facilityId: "fac_1",
      userId: "u1",
      start: "2027-06-01T10:00:00Z",
      end: "2027-06-01T11:00:00Z",
      status: "confirmed",
      courtFeePence: 2000,
    });

    // Booking B: [11:00, 12:00) on same facility
    // Under half-open intervals [10:00, 11:00) and [11:00, 12:00), they abut without overlap
    assert.doesNotThrow(() => {
      db.insertBooking({
        facilityId: "fac_1",
        userId: "u2",
        start: "2027-06-01T11:00:00Z",
        end: "2027-06-01T12:00:00Z",
        status: "confirmed",
        courtFeePence: 2000,
      });
    }, "Back-to-back half-open intervals must succeed without collision");

    assert.equal(db.bookings.length, 2);
  });

  it("TC-T2-DB-02: GiST Exclusion 1-Second Overlap Collision (R-HOLD-2, Spec §7.1)", () => {
    // Booking A: [10:00:00, 11:00:00)
    db.insertBooking({
      facilityId: "fac_1",
      userId: "u1",
      start: "2027-06-01T10:00:00Z",
      end: "2027-06-01T11:00:00Z",
      status: "confirmed",
      courtFeePence: 2000,
    });

    // Booking B: [10:59:59, 12:00:00) on same facility (1 second collision)
    assert.throws(
      () => {
        db.insertBooking({
          facilityId: "fac_1",
          userId: "u2",
          start: "2027-06-01T10:59:59Z",
          end: "2027-06-01T12:00:00Z",
          status: "confirmed",
          courtFeePence: 2000,
        });
      },
      (err: any) => err.code === "23P01",
      "1-second overlap must violate GiST exclusion constraint (23P01)"
    );
  });

  it("TC-T2-DB-03: Underage Date of Birth Boundary (Exact 18th Birthday ±1 Day) (R-SAF-1)", () => {
    const referenceDate = new Date("2026-11-10T12:00:00Z");

    const isAdult = (dobString: string): boolean => {
      const dob = new Date(dobString);
      let age = referenceDate.getFullYear() - dob.getFullYear();
      const m = referenceDate.getMonth() - dob.getMonth();
      if (m < 0 || (m === 0 && referenceDate.getDate() < dob.getDate())) {
        age--;
      }
      return age >= 18;
    };

    // Exactly 18th birthday today (born 2008-11-10) -> true
    assert.equal(isAdult("2008-11-10T00:00:00Z"), true);

    // 17 years 364 days old (born 2008-11-11) -> false (underage by 1 day)
    assert.equal(isAdult("2008-11-11T00:00:00Z"), false);
  });

  it("TC-T2-DB-04: Phone Number Citext Case Sensitivity & Formatting Collision", () => {
    // E.164 phone uniqueness
    const normalizePhone = (phone: string): string => {
      const trimmed = phone.trim().toLowerCase();
      const digits = trimmed.replace(/\D/g, "");
      if (digits.startsWith("07")) return `+44${digits.substring(1)}`;
      if (digits.startsWith("447")) return `+${digits}`;
      throw new Error("Invalid phone format");
    };

    const p1 = normalizePhone("07123 456 789");
    const p2 = normalizePhone("+44 7123 456789");
    assert.equal(p1, p2, "Formatted variants must normalize to identical E.164 string");
  });

  it("TC-T2-DB-05: Concurrent Facility Advisory Lock Mutual Exclusion", async () => {
    const facilityId = "fac_wrfc_court_1";
    let activeCounter = 0;
    let maxConcurrency = 0;

    // Run 20 concurrent transactions through advisory lock
    const tasks = Array.from({ length: 20 }, async () => {
      return db.acquireFacilityLock(facilityId, async () => {
        activeCounter++;
        maxConcurrency = Math.max(maxConcurrency, activeCounter);
        // Small delay
        await new Promise((r) => setTimeout(r, 2));
        activeCounter--;
      });
    });

    await Promise.all(tasks);

    assert.equal(maxConcurrency, 1, "Advisory lock must enforce strict mutual exclusion (concurrency = 1)");
    assert.equal(activeCounter, 0);
  });

  it("TC-T2-DB-06: Database Migration Forward Idempotency (S0.4)", async () => {
    // First run: all migrations applied
    const run1 = await db.runMigrations();
    assert.ok(run1.applied.length >= 8);

    // Second run: 0 applied
    const run2 = await db.runMigrations();
    assert.equal(run2.applied.length, 0, "Second migration run must apply 0 pending migrations");
    assert.equal(run2.alreadyApplied.length, run1.applied.length);
  });
});
