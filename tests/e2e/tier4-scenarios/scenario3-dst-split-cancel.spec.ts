/**
 * Tier 4: Real-World Scenarios — Scenario 3: Autumn DST Booking, Pro-Rata Split & Tiered Cancellation
 * Scenario ID: TC-T4-E2E-03
 * Spec Rules: R-TIME-2, R-HOLD-1, R-HOLD-2, R-PRICE-1, R-PRICE-3, R-SPLIT-3, R-CAN-1
 */

import test, { describe, it } from "node:test";
import assert from "node:assert/strict";
import { DbHarness } from "../harness/db-harness.ts";
import { FakePaymentsAdapter } from "../harness/fake-ports.ts";
import {
  expandSlotTemplates,
  calculateJoinerShare,
  evaluateCancellationRefund,
  Money,
} from "../harness/domain-engine.ts";
import { FIXTURES } from "../harness/fixtures.ts";

describe("Tier 4: Scenario 3 — Autumn DST Booking, Pro-Rata Split & Tiered Cancellation (TC-T4-E2E-03)", () => {
  it("Executes end-to-end Autumn clock change court booking, split share allocation, and early cancellation", async () => {
    const db = new DbHarness();
    const payments = new FakePaymentsAdapter();
    const wrfcSeed = db.seedWrfc();

    // 1. Slot Expansion across Autumn Fallback (31 Oct 2027)
    const templates = [{ startHour: 1, endHour: 2 }];
    const slots = expandSlotTemplates("2027-10-31", templates);
    assert.equal(slots.length, 2);
    const bstSlot = slots.find((s) => s.localLabel === "01:00 BST")!;
    const gmtSlot = slots.find((s) => s.localLabel === "01:00 GMT")!;
    assert.ok(bstSlot);
    assert.ok(gmtSlot);
    assert.equal(bstSlot.startUtc, "2027-10-31T00:00:00.000Z");
    assert.equal(gmtSlot.startUtc, "2027-10-31T01:00:00.000Z");

    // 2. Court Hold Acquisition on Court 1 for [01:00Z, 02:00Z)
    const court1 = wrfcSeed.club.facilities[0]!;
    const visitorPricePence = wrfcSeed.club.pricing.visitorHourlyPence; // 2600p

    const booking = db.insertBooking({
      facilityId: court1.id,
      userId: "usr_visitor_booker",
      start: gmtSlot.startUtc,
      end: gmtSlot.endUtc,
      status: "pending_payment",
      courtFeePence: visitorPricePence,
    });
    assert.ok(booking.id);
    assert.equal(booking.status, "pending_payment");

    // 3. Exclusion Validation: Competing booker attempts same court & slot
    assert.throws(
      () => {
        db.insertBooking({
          facilityId: court1.id,
          userId: "usr_competing_booker",
          start: gmtSlot.startUtc,
          end: gmtSlot.endUtc,
          status: "pending_payment",
          courtFeePence: visitorPricePence,
        });
      },
      (err: any) => err.code === "23P01",
      "GiST exclusion constraint must block concurrent overlapping reservation"
    );

    // 4. Payment & Game Confirmation
    const pi = await payments.createPaymentIntent({
      amountPence: visitorPricePence,
      currency: "GBP",
      clubAccountId: "acct_wrfc",
      metadata: { bookingId: booking.id },
      idempotencyKey: `pi:booking:${booking.id}`,
    });
    assert.equal(pi.status, "succeeded");
    assert.equal(pi.amountPence, 2600);

    // Booking transitions to confirmed
    booking.status = "confirmed";

    // 5. Split Share Calculation: 4 total players (3 joiners wanted)
    const split = calculateJoinerShare(booking.courtFeePence, 4, 3);
    assert.equal(split.sharePence, 650, "Joiner share = floor(2600 / 4) = 650p");
    assert.equal(split.bookerRemainderPence, 650, "Booker remainder = 650p");
    assert.equal(split.sharePence * 3 + split.bookerRemainderPence, 2600);

    // 6. Early Cancellation: 52 hours prior to start under WRFC 48h policy
    const startsAt = new Date(gmtSlot.startUtc).getTime();
    const cancelledAt = new Date(startsAt - 52 * 60 * 60 * 1000).toISOString();
    const bookedAt = new Date(startsAt - 7 * 24 * 60 * 60 * 1000).toISOString();

    const refund = evaluateCancellationRefund({
      startsAt: gmtSlot.startUtc,
      cancelledAt,
      bookedAt,
      courtFeePence: booking.courtFeePence,
      tiers: [{ hoursBeforeStart: 48, refundPercentage: 100 }],
    });

    // 7. Full Refund & State Transition
    assert.equal(refund.effectiveRefundPct, 100);
    assert.equal(refund.bookerRefundPence, 2600);

    const refundResult = await payments.refund({
      paymentIntentId: pi.id,
      amountPence: refund.bookerRefundPence,
      reason: "user_cancellation_policy",
      idempotencyKey: `refund:booking:${booking.id}`,
    });
    assert.equal(refundResult.status, "succeeded");
    assert.equal(refundResult.amountRefundedPence, 2600);

    booking.status = "cancelled_by_user";

    // Slot is now released: new booking on same slot succeeds!
    assert.doesNotThrow(() => {
      db.insertBooking({
        facilityId: court1.id,
        userId: "usr_new_player",
        start: gmtSlot.startUtc,
        end: gmtSlot.endUtc,
        status: "confirmed",
        courtFeePence: visitorPricePence,
      });
    }, "Cancelled booking releases court for new reservations");
  });
});
