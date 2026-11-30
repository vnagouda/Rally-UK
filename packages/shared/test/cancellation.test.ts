import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { evaluateCancellationRefund } from "../dist/index.js";

describe("packages/shared Tiered Cancellation Refunds (R-CAN-1..7)", () => {
  it("R-CAN-1: Cancellation 50h before start (>48h tier) grants 100% refund", () => {
    const startsAt = "2027-04-01T14:00:00.000Z";
    const cancelledAt = "2027-03-30T12:00:00.000Z"; // 50h before
    const bookedAt = "2027-03-25T10:00:00.000Z";

    const result = evaluateCancellationRefund({
      startsAt,
      cancelledAt,
      bookedAt,
      courtFeePence: 2600,
    });

    assert.equal(result.effectiveRefundPct, 100);
    assert.equal(result.bookerRefundPence, 2600);
    assert.equal(result.joinerRefundPence, 0);
    assert.equal(result.isGracePeriod, false);
  });

  it("R-CAN-1: Cancellation 20h before start (<48h tier) grants 0% refund", () => {
    const startsAt = "2027-04-01T14:00:00.000Z";
    const cancelledAt = "2027-03-31T18:00:00.000Z"; // 20h before
    const bookedAt = "2027-03-31T14:00:00.000Z"; // booked 4h ago

    const result = evaluateCancellationRefund({
      startsAt,
      cancelledAt,
      bookedAt,
      courtFeePence: 2600,
    });

    assert.equal(result.effectiveRefundPct, 0);
    assert.equal(result.bookerRefundPence, 0);
    assert.equal(result.isGracePeriod, false);
  });

  it("R-CAN-1: Exact 48h boundary provides 100% refund; 47h59m provides next tier", () => {
    const startsAt = "2027-04-01T12:00:00.000Z";
    const exact48h = "2027-03-30T12:00:00.000Z";
    const justUnder48h = "2027-03-30T12:00:01.000Z";
    const bookedAt = "2027-03-20T10:00:00.000Z";

    const at48 = evaluateCancellationRefund({
      startsAt,
      cancelledAt: exact48h,
      bookedAt,
      courtFeePence: 2600,
    });
    assert.equal(at48.effectiveRefundPct, 100);
    assert.equal(at48.bookerRefundPence, 2600);

    const under48 = evaluateCancellationRefund({
      startsAt,
      cancelledAt: justUnder48h,
      bookedAt,
      courtFeePence: 2600,
    });
    assert.equal(under48.effectiveRefundPct, 0);
    assert.equal(under48.bookerRefundPence, 0);
  });

  it("R-CAN-6: 15-minute grace period when start > 2h away gives 100% refund", () => {
    const startsAt = "2027-04-01T14:00:00.000Z";
    const bookedAt = "2027-03-31T17:50:00.000Z";
    const cancelledAt = "2027-03-31T18:00:00.000Z"; // 10m later (within 15m grace)

    const result = evaluateCancellationRefund({
      startsAt,
      cancelledAt,
      bookedAt,
      courtFeePence: 2600,
    });

    assert.equal(result.isGracePeriod, true);
    assert.equal(result.effectiveRefundPct, 100);
    assert.equal(result.bookerRefundPence, 2600);
  });

  it("R-CAN-6: Grace period rejected when booking start is within 2 hours", () => {
    const startsAt = "2027-04-01T14:00:00.000Z";
    const bookedAt = "2027-04-01T12:30:00.000Z";
    const cancelledAt = "2027-04-01T12:35:00.000Z"; // 5m later, but start is 1h25m away (<= 2h)

    const result = evaluateCancellationRefund({
      startsAt,
      cancelledAt,
      bookedAt,
      courtFeePence: 2600,
    });

    assert.equal(result.isGracePeriod, false);
    assert.equal(result.effectiveRefundPct, 0);
  });

  it("R-CAN-1 & R-CAN-3: Reimbursements already received are deducted from booker refund", () => {
    const startsAt = "2027-04-01T14:00:00.000Z";
    const cancelledAt = "2027-03-29T12:00:00.000Z"; // >48h
    const bookedAt = "2027-03-25T10:00:00.000Z";

    // £26.00 fee, 3 joiners paid £6.50 each (£19.50 reimbursed)
    const result = evaluateCancellationRefund({
      startsAt,
      cancelledAt,
      bookedAt,
      courtFeePence: 2600,
      reimbursementsAlreadyMadePence: 1950,
    });

    assert.equal(result.effectiveRefundPct, 100);
    assert.equal(result.bookerRefundPence, 650); // booker only paid £6.50 net
    assert.equal(result.joinerRefundPence, 1950); // joiners refunded 100%
  });

  it("R-PRICE-4 & R-CAN-1: Booker refund is clamped to 0 when reimbursements exceed court fee", () => {
    const startsAt = "2027-06-01T12:00:00.000Z";
    const cancelledAt = "2027-05-25T12:00:00.000Z"; // >48h tier (100%)
    const bookedAt = "2027-05-20T10:00:00.000Z";

    // Anomalous edge case: reimbursements (2500p) exceed court fee (2000p)
    const result = evaluateCancellationRefund({
      startsAt,
      cancelledAt,
      bookedAt,
      courtFeePence: 2000,
      reimbursementsAlreadyMadePence: 2500,
    });

    assert.equal(result.effectiveRefundPct, 100);
    // Invariant: financial refunds must NEVER be negative (R-PRICE-4)
    assert.equal(result.bookerRefundPence, 0);
    assert.equal(result.joinerRefundPence, 2500);
  });

  it("R-PRICE-4 & R-CAN-6: Grace period refund is clamped to 0 when reimbursements exceed court fee", () => {
    const startsAt = "2027-06-01T18:00:00.000Z";
    const bookedAt = "2027-06-01T10:00:00.000Z";
    const cancelledAt = "2027-06-01T10:10:00.000Z"; // 10m later (within 15m grace)

    const result = evaluateCancellationRefund({
      startsAt,
      cancelledAt,
      bookedAt,
      courtFeePence: 2000,
      reimbursementsAlreadyMadePence: 2500,
    });

    assert.equal(result.isGracePeriod, true);
    assert.equal(result.effectiveRefundPct, 100);
    assert.equal(result.bookerRefundPence, 0);
    assert.equal(result.joinerRefundPence, 2500);
  });
});
