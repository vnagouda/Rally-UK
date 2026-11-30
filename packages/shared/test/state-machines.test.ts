import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  assertTransition,
  canTransition,
  getNextStates,
  InvalidStateTransitionError,
  VALID_TRANSITIONS,
} from "../dist/index.js";

describe("packages/shared State Machines (Spec §7.3)", () => {
  it("Spec §7.3: Booking status valid lifecycle", () => {
    assert.doesNotThrow(() =>
      assertTransition("booking_status", "pending_payment", "confirmed")
    );
    assert.doesNotThrow(() =>
      assertTransition("booking_status", "confirmed", "completed")
    );
    assert.doesNotThrow(() =>
      assertTransition("booking_status", "confirmed", "cancelled_by_user")
    );
    assert.doesNotThrow(() =>
      assertTransition("booking_status", "confirmed", "cancelled_by_club")
    );
  });

  it("R-HOLD-6: Late webhook recovery allowed from expired to confirmed", () => {
    assert.doesNotThrow(() =>
      assertTransition("booking_status", "expired", "confirmed")
    );
    assert.equal(canTransition("booking_status", "expired", "confirmed"), true);
  });

  it("Spec §7.3: Invalid booking transition throws InvalidStateTransitionError", () => {
    assert.throws(
      () => assertTransition("booking_status", "completed", "confirmed"),
      InvalidStateTransitionError
    );
    assert.throws(
      () => assertTransition("booking_status", "cancelled_by_user", "confirmed"),
      InvalidStateTransitionError
    );
    assert.equal(canTransition("booking_status", "completed", "confirmed"), false);
  });

  it("Spec §7.3: Game status lifecycle transitions", () => {
    assert.doesNotThrow(() => assertTransition("game_status", "draft", "open"));
    assert.doesNotThrow(() => assertTransition("game_status", "open", "full"));
    assert.doesNotThrow(() => assertTransition("game_status", "full", "open"));
    assert.doesNotThrow(() => assertTransition("game_status", "open", "locked"));
    assert.doesNotThrow(() => assertTransition("game_status", "locked", "in_progress"));
    assert.doesNotThrow(() => assertTransition("game_status", "in_progress", "completed"));

    assert.throws(
      () => assertTransition("game_status", "completed", "open"),
      InvalidStateTransitionError
    );
  });

  it("Spec §7.3: Participant status lifecycle transitions", () => {
    assert.doesNotThrow(() =>
      assertTransition("participant_status", "requested", "approved_awaiting_payment")
    );
    assert.doesNotThrow(() =>
      assertTransition("participant_status", "approved_awaiting_payment", "pending_payment")
    );
    assert.doesNotThrow(() =>
      assertTransition("participant_status", "pending_payment", "confirmed")
    );
    assert.doesNotThrow(() =>
      assertTransition("participant_status", "confirmed", "attended")
    );
    assert.doesNotThrow(() =>
      assertTransition("participant_status", "confirmed", "no_show")
    );
    assert.throws(
      () => assertTransition("participant_status", "left", "confirmed"),
      InvalidStateTransitionError
    );
  });

  it("Spec §7.3: Split, payment, and waitlist lifecycle transitions", () => {
    assert.doesNotThrow(() => assertTransition("split_status", "pending", "paid"));
    assert.doesNotThrow(() =>
      assertTransition("split_status", "paid", "refunded_to_payer")
    );
    assert.doesNotThrow(() =>
      assertTransition("split_status", "paid", "reimbursed_to_booker")
    );

    assert.doesNotThrow(() =>
      assertTransition("payment_status", "requires_payment_method", "processing")
    );
    assert.doesNotThrow(() =>
      assertTransition("payment_status", "processing", "succeeded")
    );

    assert.doesNotThrow(() => assertTransition("waitlist_status", "waiting", "offered"));
    assert.doesNotThrow(() => assertTransition("waitlist_status", "offered", "accepted"));
  });

  it("Spec §7.3: Entity name aliases work interchangeably", () => {
    assert.doesNotThrow(() => assertTransition("booking", "pending_payment", "confirmed"));
    assert.doesNotThrow(() => assertTransition("game", "open", "full"));
    assert.doesNotThrow(() => assertTransition("participant", "pending_payment", "confirmed"));
    assert.doesNotThrow(() => assertTransition("split", "pending", "paid"));
    assert.doesNotThrow(() => assertTransition("payment", "processing", "succeeded"));
    assert.doesNotThrow(() => assertTransition("waitlist", "waiting", "offered"));

    assert.ok(getNextStates("booking", "pending_payment").includes("confirmed"));
  });

  it("Spec §7.3: Unknown entity throws Error", () => {
    assert.throws(() => assertTransition("unknown_entity", "a", "b"), /Unknown entity state machine/);
  });
});
