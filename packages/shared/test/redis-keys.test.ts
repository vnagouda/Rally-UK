import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  holdKey,
  slotUnitKey,
  userHoldsKey,
  gameSpotsKey,
  gameSpotUserKey,
  paymentIntentKey,
  splitReimbursementKey,
  splitRefundKey,
  REDIS_KEYS,
} from "../dist/index.js";

describe("Redis Key Helpers (Spec §6.2, §9.4, G-08, R-HOLD-1, R-HOLD-4, R-JOIN-3, R-PAY-3)", () => {
  it("R-HOLD-1: holdKey formats hold:{facilityId}:{startIso}:{endIso}", () => {
    const key = holdKey("court-1", "2027-05-01T10:00:00.000Z", "2027-05-01T11:00:00.000Z");
    assert.equal(key, "hold:court-1:2027-05-01T10:00:00.000Z:2027-05-01T11:00:00.000Z");
  });

  it("R-HOLD-1: slotUnitKey formats slotunit:{facilityId}:{unitStartIso}", () => {
    const key = slotUnitKey("court-1", "2027-05-01T10:00:00.000Z");
    assert.equal(key, "slotunit:court-1:2027-05-01T10:00:00.000Z");
  });

  it("R-HOLD-4: userHoldsKey formats userholds:{userId}", () => {
    const key = userHoldsKey("user-uuid-1");
    assert.equal(key, "userholds:user-uuid-1");
  });

  it("G-08: gameSpotsKey formats gamespots:{gameId}", () => {
    const key = gameSpotsKey("game-uuid-1");
    assert.equal(key, "gamespots:game-uuid-1");
  });

  it("G-08: gameSpotUserKey formats gamespot:{gameId}:{userId}", () => {
    const key = gameSpotUserKey("game-uuid-1", "user-uuid-1");
    assert.equal(key, "gamespot:game-uuid-1:user-uuid-1");
  });

  it("R-PAY-3: paymentIntentKey formats pi:booking:{bookingId}", () => {
    const key = paymentIntentKey("booking-uuid-1");
    assert.equal(key, "pi:booking:booking-uuid-1");
  });

  it("R-PAY-3: splitReimbursementKey formats reimb:split:{splitId}", () => {
    const key = splitReimbursementKey("split-uuid-1");
    assert.equal(key, "reimb:split:split-uuid-1");
  });

  it("R-PAY-3: splitRefundKey formats refund:split:{splitId}", () => {
    const key = splitRefundKey("split-uuid-1");
    assert.equal(key, "refund:split:split-uuid-1");
  });

  it("REDIS_KEYS namespace exports all helper functions", () => {
    assert.equal(typeof REDIS_KEYS.holdKey, "function");
    assert.equal(typeof REDIS_KEYS.slotUnitKey, "function");
    assert.equal(typeof REDIS_KEYS.userHoldsKey, "function");
    assert.equal(typeof REDIS_KEYS.gameSpotsKey, "function");
    assert.equal(typeof REDIS_KEYS.gameSpotUserKey, "function");
    assert.equal(typeof REDIS_KEYS.paymentIntentKey, "function");
    assert.equal(typeof REDIS_KEYS.splitReimbursementKey, "function");
    assert.equal(typeof REDIS_KEYS.splitRefundKey, "function");
  });
});
