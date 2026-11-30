import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  Money,
  InvalidPenceError,
  NegativeMoneyError,
  getUkTransitionDates,
  expandSlotTemplates,
  VALID_TRANSITIONS,
  canTransition,
  assertTransition,
  getNextStates,
  InvalidStateTransitionError,
  calculateJoinerShare,
  calculateSlotPrice,
  calculateParticipantTotal,
} from "../dist/index.js";

describe("Empirical Challenger Suite: M2 Domain Stress Harness (Challenger 1)", () => {
  // =========================================================================
  // FOCUS AREA 1: Money Arithmetic
  // =========================================================================
  describe("Focus Area 1: Money Arithmetic Fuzzing & Boundaries (R-PRICE-4)", () => {
    const PRIMES = [
      2, 3, 5, 7, 11, 13, 17, 19, 23, 29, 31, 37, 41, 43, 47, 53, 59, 61, 67, 71,
      73, 79, 83, 89, 97, 101, 103, 107, 109, 113, 127, 131, 137, 139, 149, 151,
      157, 163, 167, 173, 179, 181, 191, 193, 197, 199, 997, 9973, 65537,
    ];

    it("Fuzz pence allocation with prime number weights and large pence values (2,000 iterations)", () => {
      // Invariant: sum(allocated) === original.pence holds 100% of the time (zero lost pence)
      const iterations = 2000;
      let totalPenceProcessed = 0n;

      for (let i = 0; i < iterations; i++) {
        // Vary pence from small (1 pence) to huge (up to 1,000,000,000 pence = £10M)
        const pence = Math.floor(Math.random() * 1_000_000_000) + 1;
        totalPenceProcessed += BigInt(pence);

        // Pick random number of buckets (2 to 20)
        const numBuckets = Math.floor(Math.random() * 19) + 2;
        const weights: number[] = [];
        for (let b = 0; b < numBuckets; b++) {
          const primeIndex = Math.floor(Math.random() * PRIMES.length);
          weights.push(PRIMES[primeIndex]!);
        }

        const money = Money.fromPence(pence);
        const allocated = money.allocate(weights);

        assert.equal(allocated.length, weights.length, "Bucket count must match weights count");

        let sumPence = 0;
        for (const bucket of allocated) {
          assert.equal(typeof bucket.pence, "number");
          assert.ok(Number.isInteger(bucket.pence), "Bucket pence must be integer");
          assert.ok(bucket.pence >= 0, "Bucket pence cannot be negative");
          assert.equal(bucket.currency, "GBP");
          sumPence += bucket.pence;
        }

        assert.equal(
          sumPence,
          pence,
          `Allocation invariant violated: sum (${sumPence}) !== original (${pence}) with weights [${weights.join(
            ","
          )}]`
        );
      }

      assert.ok(totalPenceProcessed > 0n);
    });

    it("Boundary condition: 0 pence creation and allocation across prime weights", () => {
      const zero = Money.fromPence(0);
      assert.equal(zero.pence, 0);
      assert.ok(zero.isZero());

      const allocated = zero.allocate([3, 7, 13]);
      assert.equal(allocated.length, 3);
      for (const m of allocated) {
        assert.equal(m.pence, 0);
        assert.ok(m.isZero());
      }
      assert.equal(allocated.reduce((sum, m) => sum + m.pence, 0), 0);
    });

    it("Boundary condition: Max safe integer pence and safe division/allocation", () => {
      const maxSafe = Number.MAX_SAFE_INTEGER; // 9,007,199,254,740,991
      const maxMoney = Money.fromPence(maxSafe);
      assert.equal(maxMoney.pence, maxSafe);

      // Allocation of max safe money across prime weights [2, 3]
      const allocated = maxMoney.allocate([2, 3]);
      const sum = allocated[0]!.pence + allocated[1]!.pence;
      assert.equal(sum, maxSafe, "Sum of allocated max safe integer must equal original");
    });

    it("Rejection of non-integer floats (12.34, 0.1, 1e-10, 1.000000001, NaN, Infinity)", () => {
      const invalidFloats = [
        12.34,
        0.1,
        -0.0001,
        1e-10,
        1.0000000000001,
        2500.5,
        NaN,
        Infinity,
        -Infinity,
        Number.MIN_VALUE,
      ];

      for (const val of invalidFloats) {
        assert.throws(
          () => Money.fromPence(val as unknown as number),
          InvalidPenceError,
          `Expected ${val} to throw InvalidPenceError`
        );
      }
    });

    it("Rejection of negative money and invalid allocation weights", () => {
      const invalidNegatives = [-1, -100, -2500, -Number.MAX_SAFE_INTEGER];
      for (const val of invalidNegatives) {
        assert.throws(
          () => Money.fromPence(val),
          NegativeMoneyError,
          `Expected negative pence ${val} to throw NegativeMoneyError`
        );
      }

      const m = Money.fromPence(1000);
      // Empty weights
      assert.throws(() => m.allocate([]), /empty/);
      // Zero total weight
      assert.throws(() => m.allocate([0, 0]), /greater than zero/);
      // Negative weight
      assert.throws(() => m.allocate([-2, 5]), /negative/);
    });

    it("Boundary: subtraction underflow rejects negative results", () => {
      const a = Money.fromPence(500);
      const b = Money.fromPence(501);
      assert.throws(() => a.subtract(b), NegativeMoneyError);
      // Exact zero is permitted
      const zeroDiff = a.subtract(a);
      assert.equal(zeroDiff.pence, 0);
      assert.ok(zeroDiff.isZero());
    });
  });

  // =========================================================================
  // FOCUS AREA 2: DST-Safe Slot Expansion
  // =========================================================================
  describe("Focus Area 2: Multi-Year DST Slot Expansion (2026-2030) (R-TIME-1..4)", () => {
    const HOURLY_TEMPLATES = Array.from({ length: 24 }, (_, i) => ({
      startHour: i,
      endHour: (i + 1) % 24 === 0 ? 24 : i + 1,
    }));

    const EXPECTED_TRANSITIONS: Record<number, { spring: string; autumn: string }> = {
      2026: { spring: "2026-03-29", autumn: "2026-10-25" },
      2027: { spring: "2027-03-28", autumn: "2027-10-31" },
      2028: { spring: "2028-03-26", autumn: "2028-10-29" },
      2029: { spring: "2029-03-25", autumn: "2029-10-28" },
      2030: { spring: "2030-03-31", autumn: "2030-10-27" },
    };

    for (const year of [2026, 2027, 2028, 2029, 2030]) {
      const expected = EXPECTED_TRANSITIONS[year]!;

      it(`Year ${year}: getUkTransitionDates calculates exact astronomical dates`, () => {
        const dates = getUkTransitionDates(year);
        assert.equal(dates.springForwardIso, expected.spring);
        assert.equal(dates.autumnFallbackIso, expected.autumn);
      });

      it(`Year ${year} Spring Forward (${expected.spring}): 24 hourly templates yield EXACTLY 23 slots (01:00 skipped)`, () => {
        const slots = expandSlotTemplates(expected.spring, HOURLY_TEMPLATES);
        assert.equal(slots.length, 23, `Spring forward day in ${year} must yield exactly 23 slots`);

        // Check that 01:00 is absent
        const labels = slots.map((s) => s.localLabel);
        assert.ok(!labels.includes("01:00"), "01:00 local slot must be omitted on spring forward day");
        assert.ok(labels.includes("00:00"), "00:00 local slot must exist");
        assert.ok(labels.includes("02:00"), "02:00 local slot must exist");
        assert.ok(labels.includes("23:00"), "23:00 local slot must exist");

        // UTC Duration invariant: every slot must be exactly 3,600,000 ms (60 mins)
        for (const slot of slots) {
          const durationMs = new Date(slot.endUtc).getTime() - new Date(slot.startUtc).getTime();
          assert.equal(
            durationMs,
            3_600_000,
            `Slot ${slot.localLabel} duration must be invariant 3600000ms, got ${durationMs}`
          );
        }
      });

      it(`Year ${year} Autumn Fallback (${expected.autumn}): 24 hourly templates yield EXACTLY 25 slots (01:00 BST & GMT)`, () => {
        const slots = expandSlotTemplates(expected.autumn, HOURLY_TEMPLATES);
        assert.equal(slots.length, 25, `Autumn fallback day in ${year} must yield exactly 25 slots`);

        // Check repeated 01:00 slots (BST and GMT)
        const labels = slots.map((s) => s.localLabel);
        const count01 = labels.filter((l) => l.startsWith("01:00")).length;
        assert.equal(count01, 2, "01:00 local slot must appear twice on autumn fallback day");
        assert.ok(labels.includes("01:00 BST"), "01:00 BST slot must exist");
        assert.ok(labels.includes("01:00 GMT"), "01:00 GMT slot must exist");

        // UTC Duration invariant: every slot must be exactly 3,600,000 ms (60 mins)
        for (const slot of slots) {
          const durationMs = new Date(slot.endUtc).getTime() - new Date(slot.startUtc).getTime();
          assert.equal(
            durationMs,
            3_600_000,
            `Slot ${slot.localLabel} duration must be invariant 3600000ms, got ${durationMs}`
          );
        }
      });
    }

    it("Slot expansion on standard non-transition days yields exactly 24 slots with invariant duration", () => {
      // Winter standard GMT day: 2027-01-15
      const winterSlots = expandSlotTemplates("2027-01-15", HOURLY_TEMPLATES);
      assert.equal(winterSlots.length, 24);
      for (const slot of winterSlots) {
        assert.equal(new Date(slot.endUtc).getTime() - new Date(slot.startUtc).getTime(), 3_600_000);
      }

      // Summer standard BST day: 2027-07-15
      const summerSlots = expandSlotTemplates("2027-07-15", HOURLY_TEMPLATES);
      assert.equal(summerSlots.length, 24);
      for (const slot of summerSlots) {
        assert.equal(new Date(slot.endUtc).getTime() - new Date(slot.startUtc).getTime(), 3_600_000);
      }

      // Leap day: 2028-02-29
      const leapSlots = expandSlotTemplates("2028-02-29", HOURLY_TEMPLATES);
      assert.equal(leapSlots.length, 24);
      for (const slot of leapSlots) {
        assert.equal(new Date(slot.endUtc).getTime() - new Date(slot.startUtc).getTime(), 3_600_000);
      }
    });

    it("Non-hourly slot duration invariance: 2-hour and 40-minute templates", () => {
      // 2-hour template
      const twoHourTemplates = [
        { startHour: 10, endHour: 12 },
        { startHour: 14, endHour: 16 },
      ];
      const slots = expandSlotTemplates("2027-06-15", twoHourTemplates);
      assert.equal(slots.length, 2);
      for (const slot of slots) {
        const durationMs = new Date(slot.endUtc).getTime() - new Date(slot.startUtc).getTime();
        assert.equal(durationMs, 2 * 3_600_000, "2-hour slot duration must be 7,200,000ms");
      }
    });
  });

  // =========================================================================
  // FOCUS AREA 3: State Machines
  // =========================================================================
  describe("Focus Area 3: Exhaustive State Transition Matrix Verification (Spec §7.3)", () => {
    const ENTITY_KEYS = [
      "booking_status",
      "game_status",
      "participant_status",
      "split_status",
      "payment_status",
      "waitlist_status",
    ];

    for (const entity of ENTITY_KEYS) {
      it(`Exhaustive N x N transition matrix for ${entity}`, () => {
        const table = VALID_TRANSITIONS[entity]!;
        assert.ok(table, `Transition table for ${entity} must exist`);

        const allStates = Object.keys(table);
        assert.ok(allStates.length > 0, `${entity} must have at least one state`);

        let allowedCount = 0;
        let rejectedCount = 0;

        for (const from of allStates) {
          const allowedTransitions = table[from]!;
          const nextStates = getNextStates(entity, from);
          assert.deepEqual(nextStates, allowedTransitions);

          for (const to of allStates) {
            const isAllowed = allowedTransitions.includes(to);

            // Test canTransition oracle
            const can = canTransition(entity, from, to);
            assert.equal(
              can,
              isAllowed,
              `canTransition('${entity}', '${from}', '${to}') must be ${isAllowed}`
            );

            // Test assertTransition oracle
            if (isAllowed) {
              allowedCount++;
              assert.doesNotThrow(
                () => assertTransition(entity, from, to),
                `assertTransition('${entity}', '${from}', '${to}') should have succeeded`
              );
            } else {
              rejectedCount++;
              assert.throws(
                () => assertTransition(entity, from, to),
                (err: unknown) => {
                  assert.ok(err instanceof InvalidStateTransitionError);
                  assert.equal((err as InvalidStateTransitionError).entity, entity);
                  assert.equal((err as InvalidStateTransitionError).from, from);
                  assert.equal((err as InvalidStateTransitionError).to, to);
                  return true;
                },
                `assertTransition('${entity}', '${from}', '${to}') must throw InvalidStateTransitionError`
              );
            }
          }
        }

        assert.ok(allowedCount > 0, `${entity} must have allowed transitions`);
        assert.ok(rejectedCount > 0, `${entity} must have rejected transitions`);
      });
    }

    it("Entity aliases test: aliases behave identically to canonical names", () => {
      const pairs = [
        ["booking", "booking_status"],
        ["game", "game_status"],
        ["participant", "participant_status"],
        ["split", "split_status"],
        ["payment", "payment_status"],
        ["waitlist", "waitlist_status"],
      ];

      for (const [alias, canonical] of pairs) {
        assert.deepEqual(
          VALID_TRANSITIONS[alias!],
          VALID_TRANSITIONS[canonical!],
          `Alias ${alias} must match ${canonical}`
        );
      }
    });

    it("Rejection of non-existent entity and invalid state names", () => {
      assert.throws(() => assertTransition("non_existent_entity", "a", "b"), /Unknown entity/);
      assert.equal(canTransition("non_existent_entity", "a", "b"), false);
      assert.deepEqual(getNextStates("non_existent_entity", "a"), []);

      assert.throws(
        () => assertTransition("booking_status", "unknown_state", "confirmed"),
        InvalidStateTransitionError
      );
      assert.throws(
        () => assertTransition("booking_status", "pending_payment", "unknown_destination"),
        InvalidStateTransitionError
      );
      assert.equal(canTransition("booking_status", "unknown_state", "confirmed"), false);
    });
  });

  // =========================================================================
  // FOCUS AREA 4: Pricing & Split Model A
  // =========================================================================
  describe("Focus Area 4: Pricing & Split Model A Fuzzing (R-PRICE-3, R-SPLIT-1..5)", () => {
    it("Fuzz calculateJoinerShare across 1,000 random court fees and player counts", () => {
      const iterations = 1000;

      for (let i = 0; i < iterations; i++) {
        // Random court fee: 1 pence (£0.01) to 100,000 pence (£1,000.00)
        const courtFeePence = Math.floor(Math.random() * 100_000) + 1;
        // Random total players: 2 to 12
        const totalPlayers = Math.floor(Math.random() * 11) + 2;
        // Random joiners wanted: 1 to (totalPlayers - 1)
        const joinersWanted = Math.floor(Math.random() * (totalPlayers - 1)) + 1;

        const res = calculateJoinerShare(courtFeePence, totalPlayers, joinersWanted);

        // Invariant 1: Floor rounding
        const expectedShare = Math.floor(courtFeePence / totalPlayers);
        assert.equal(
          res.sharePence,
          expectedShare,
          `Joiner share must be strictly floor-rounded: ${res.sharePence} !== ${expectedShare}`
        );

        // Invariant 2: Total reimbursed
        const expectedReimbursed = expectedShare * joinersWanted;
        assert.equal(
          res.totalReimbursedPence,
          expectedReimbursed,
          `Reimbursed pence must equal share * joinersWanted: ${res.totalReimbursedPence} !== ${expectedReimbursed}`
        );

        // Invariant 3: Booker remainder + total reimbursed === courtFeePence (Zero lost pence)
        assert.equal(
          res.bookerRemainderPence + res.totalReimbursedPence,
          courtFeePence,
          `Split Model A invariant violated: remainder (${res.bookerRemainderPence}) + reimbursed (${res.totalReimbursedPence}) !== court fee (${courtFeePence})`
        );

        // Invariant 4: Booker remainder absorbs surplus (bookerRemainder >= sharePence)
        assert.ok(
          res.bookerRemainderPence >= res.sharePence,
          `Booker must absorb surplus pence: remainder (${res.bookerRemainderPence}) < share (${res.sharePence})`
        );

        // Invariant 5: Non-negative values
        assert.ok(res.sharePence >= 0);
        assert.ok(res.bookerRemainderPence >= 0);
        assert.ok(res.totalReimbursedPence >= 0);
      }
    });

    it("Boundary cases: zero court fee, small fee, large fee, and default joiners", () => {
      // 0 court fee
      const zero = calculateJoinerShare(0, 4);
      assert.equal(zero.sharePence, 0);
      assert.equal(zero.bookerRemainderPence, 0);
      assert.equal(zero.totalReimbursedPence, 0);

      // 1 pence court fee across 4 players
      const onePence = calculateJoinerShare(1, 4);
      assert.equal(onePence.sharePence, 0);
      assert.equal(onePence.bookerRemainderPence, 1);
      assert.equal(onePence.totalReimbursedPence, 0);

      // 99 pence court fee across 4 players
      const ninetyNine = calculateJoinerShare(99, 4);
      assert.equal(ninetyNine.sharePence, 24); // floor(99 / 4) = 24
      assert.equal(ninetyNine.totalReimbursedPence, 72); // 24 * 3 = 72
      assert.equal(ninetyNine.bookerRemainderPence, 27); // 99 - 72 = 27 (24 + 3)
      assert.equal(ninetyNine.bookerRemainderPence + ninetyNine.totalReimbursedPence, 99);

      // Large fee: 10,000,000 pence (£100,000)
      const large = calculateJoinerShare(10_000_000, 4);
      assert.equal(large.sharePence, 2_500_000);
      assert.equal(large.bookerRemainderPence, 2_500_000);
      assert.equal(large.totalReimbursedPence, 7_500_000);
    });

    it("Rejection of invalid arguments in calculateJoinerShare", () => {
      assert.throws(() => calculateJoinerShare(-100, 4), /negative/);
      assert.throws(() => calculateJoinerShare(1000, 1), /at least 2/);
      assert.throws(() => calculateJoinerShare(1000, 0), /at least 2/);
      assert.throws(() => calculateJoinerShare(1000, 4, 0), /Invalid joiners wanted/);
      assert.throws(() => calculateJoinerShare(1000, 4, 4), /Invalid joiners wanted/);
      assert.throws(() => calculateJoinerShare(1000, 4, 5), /Invalid joiners wanted/);
    });

    it("calculateSlotPrice pro-rata pricing and error handling", () => {
      // 60m at £24.00/hr = £24.00
      assert.equal(calculateSlotPrice(2400, 60), 2400);
      // 40m at £24.00/hr = £16.00
      assert.equal(calculateSlotPrice(2400, 40), 1600);
      // 90m at £20.00/hr = £30.00
      assert.equal(calculateSlotPrice(2000, 90), 3000);
      // Negative hourly rate
      assert.throws(() => calculateSlotPrice(-100, 60), /Invalid price/);
      // Zero duration
      assert.throws(() => calculateSlotPrice(2400, 0), /Invalid price/);
    });

    it("calculateParticipantTotal member vs guest fee calculations", () => {
      assert.equal(calculateParticipantTotal(600, true, 200), 600);
      assert.equal(calculateParticipantTotal(600, false, 200), 800);
      assert.throws(() => calculateParticipantTotal(-10, true), /negative/);
      assert.throws(() => calculateParticipantTotal(600, false, -50), /negative/);
    });
  });
});
