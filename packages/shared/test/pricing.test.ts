import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  calculateSlotPrice,
  calculateJoinerShare,
  calculateParticipantTotal,
} from "../dist/index.js";

describe("packages/shared Pro-Rata Pricing & Split Model A (R-PRICE-1..4, R-SPLIT-1..5)", () => {
  it("R-PRICE-1: Pro-rata pricing calculates correctly for standard durations", () => {
    // £26.00 / hr -> 40m, 60m, 80m, 90m
    assert.equal(calculateSlotPrice(2600, 60), 2600);
    assert.equal(calculateSlotPrice(2600, 40), 1733); // 2600 * 40 / 60 = 1733.33 -> 1733
    assert.equal(calculateSlotPrice(2600, 80), 3467); // 2600 * 80 / 60 = 3466.66 -> 3467
    assert.equal(calculateSlotPrice(2600, 90), 3900);
  });

  it("R-PRICE-1: Invalid price calculation arguments throw Error", () => {
    assert.throws(() => calculateSlotPrice(-100, 60));
    assert.throws(() => calculateSlotPrice(2600, 0));
    assert.throws(() => calculateSlotPrice(2600, -30));
  });

  it("R-PRICE-3 & R-SPLIT-3: Split Model A floor rounding and booker remainder absorption", () => {
    // Even split: £26.00 across 4 players -> 650p each, booker remainder 650p
    const resEven = calculateJoinerShare(2600, 4, 3);
    assert.equal(resEven.sharePence, 650);
    assert.equal(resEven.bookerRemainderPence, 650);
    assert.equal(resEven.totalReimbursedPence, 1950);
    assert.equal(resEven.totalReimbursedPence + resEven.bookerRemainderPence, 2600);

    // Uneven split: £25.01 across 4 players -> 625p each, booker remainder 626p
    const resUneven = calculateJoinerShare(2501, 4, 3);
    assert.equal(resUneven.sharePence, 625);
    assert.equal(resUneven.bookerRemainderPence, 626);
    assert.equal(resUneven.totalReimbursedPence, 1875);
    assert.equal(resUneven.totalReimbursedPence + resUneven.bookerRemainderPence, 2501);
  });

  it("R-SPLIT-1: 2-player singles split calculation", () => {
    const resSingles = calculateJoinerShare(2000, 2);
    assert.equal(resSingles.sharePence, 1000);
    assert.equal(resSingles.bookerRemainderPence, 1000);
    assert.equal(resSingles.totalReimbursedPence, 1000);
  });

  it("R-SPLIT-4: Partial joiners wanted preserves booker net calculation", () => {
    // 4 player game, host wants 2 joiners (host covers 2 spots)
    const resPartial = calculateJoinerShare(2400, 4, 2);
    assert.equal(resPartial.sharePence, 600);
    assert.equal(resPartial.totalReimbursedPence, 1200);
    assert.equal(resPartial.bookerRemainderPence, 1200);
  });

  it("R-PRICE-2: Participant total calculates correctly for member vs non-member guest", () => {
    const share = 650;
    const guestFee = 350;
    assert.equal(calculateParticipantTotal(share, true, guestFee), 650);
    assert.equal(calculateParticipantTotal(share, false, guestFee), 1000);
  });
});
