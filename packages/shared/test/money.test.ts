import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  Money,
  InvalidPenceError,
  NegativeMoneyError,
} from "../dist/index.js";

describe("packages/shared Money Arithmetic (R-PRICE-4)", () => {
  it("R-PRICE-4: Integer pence money creation succeeds", () => {
    const m = Money.fromPence(2500, "GBP");
    assert.equal(m.pence, 2500);
    assert.equal(m.currency, "GBP");
    assert.equal(m.format(), "£25.00");
    assert.equal(m.formatApi(), "GBP 25.00");
    assert.equal(m.isZero(), false);
  });

  it("R-PRICE-4: Zero money helper behaves correctly", () => {
    const zero = Money.zero();
    assert.equal(zero.pence, 0);
    assert.equal(zero.isZero(), true);
    assert.equal(zero.format(), "£0.00");
  });

  it("R-PRICE-4: Non-integer pence throws InvalidPenceError", () => {
    assert.throws(() => Money.fromPence(2500.5), InvalidPenceError);
    assert.throws(() => Money.fromPence(NaN as unknown as number), InvalidPenceError);
  });

  it("R-PRICE-4: Negative money throws NegativeMoneyError", () => {
    assert.throws(() => Money.fromPence(-100), NegativeMoneyError);
  });

  it("R-PRICE-4: Addition works and enforces identical currency", () => {
    const a = Money.fromPence(1000);
    const b = Money.fromPence(1500);
    const sum = a.add(b);
    assert.equal(sum.pence, 2500);
    assert.equal(sum.currency, "GBP");

    const eur = Money.fromPence(500, "EUR");
    assert.throws(() => a.add(eur), /Currency mismatch/);
  });

  it("R-PRICE-4: Subtraction works and prevents negative results", () => {
    const a = Money.fromPence(2500);
    const b = Money.fromPence(1000);
    const diff = a.subtract(b);
    assert.equal(diff.pence, 1500);

    assert.throws(() => b.subtract(a), NegativeMoneyError);
  });

  it("R-PRICE-4: Multiplication rounds to nearest integer pence", () => {
    const m = Money.fromPence(100);
    const multiplied = m.multiply(1.5);
    assert.equal(multiplied.pence, 150);

    const roundUp = Money.fromPence(100).multiply(0.335);
    assert.equal(roundUp.pence, 34);

    assert.throws(() => m.multiply(-1), NegativeMoneyError);
  });

  it("R-PRICE-4: Division rounds to nearest integer pence and rejects zero", () => {
    const m = Money.fromPence(100);
    const divided = m.divide(3);
    assert.equal(divided.pence, 33);

    assert.throws(() => m.divide(0), /Cannot divide money by zero/);
    assert.throws(() => m.divide(-2), NegativeMoneyError);
  });

  it("R-PRICE-4: Multi-way allocation distributes without losing pennies", () => {
    const m = Money.fromPence(100); // 100p split 3 ways (1:1:1)
    const shares = m.allocate([1, 1, 1]);
    assert.equal(shares.length, 3);
    assert.equal(shares[0]!.pence, 34);
    assert.equal(shares[1]!.pence, 33);
    assert.equal(shares[2]!.pence, 33);
    assert.equal(shares.reduce((acc, s) => acc + s.pence, 0), 100);
  });

  it("R-PRICE-4: Equality and serialization work as expected", () => {
    const a = Money.fromPence(2000, "GBP");
    const b = Money.fromPence(2000, "GBP");
    const c = Money.fromPence(2000, "EUR");
    assert.equal(a.equals(b), true);
    assert.equal(a.equals(c), false);
    assert.deepEqual(a.toJSON(), { pence: 2000, currency: "GBP" });
  });
});
