import { InvalidPenceError, NegativeMoneyError } from "./errors.js";

export class Money {
  readonly pence: number;
  readonly currency: string;

  private constructor(pence: number, currency = "GBP") {
    if (typeof pence !== "number" || !Number.isInteger(pence) || Number.isNaN(pence)) {
      throw new InvalidPenceError(`Pence must be an integer, got: ${pence}`);
    }
    if (pence < 0) {
      throw new NegativeMoneyError(`Money amount cannot be negative: ${pence}`);
    }
    this.pence = pence;
    this.currency = currency;
  }

  static fromPence(pence: number, currency = "GBP"): Money {
    return new Money(pence, currency);
  }

  static zero(currency = "GBP"): Money {
    return new Money(0, currency);
  }

  isZero(): boolean {
    return this.pence === 0;
  }

  add(other: Money): Money {
    if (this.currency !== other.currency) {
      throw new Error(`Currency mismatch: ${this.currency} vs ${other.currency}`);
    }
    return new Money(this.pence + other.pence, this.currency);
  }

  subtract(other: Money): Money {
    if (this.currency !== other.currency) {
      throw new Error(`Currency mismatch: ${this.currency} vs ${other.currency}`);
    }
    const diff = this.pence - other.pence;
    if (diff < 0) {
      throw new NegativeMoneyError(`Resulting money cannot be negative: ${diff}`);
    }
    return new Money(diff, this.currency);
  }

  multiply(scalar: number): Money {
    if (scalar < 0) {
      throw new NegativeMoneyError(`Multiplication scalar cannot be negative: ${scalar}`);
    }
    const result = Math.round(this.pence * scalar);
    return new Money(result, this.currency);
  }

  divide(divisor: number): Money {
    if (divisor === 0) {
      throw new Error("Cannot divide money by zero");
    }
    if (divisor < 0) {
      throw new NegativeMoneyError("Divisor cannot be negative");
    }
    const result = Math.round(this.pence / divisor);
    return new Money(result, this.currency);
  }

  allocate(ratios: number[]): Money[] {
    if (ratios.length === 0) {
      throw new Error("Cannot allocate money across empty ratios");
    }
    const totalWeight = ratios.reduce((sum, r) => sum + r, 0);
    if (totalWeight <= 0) {
      throw new Error("Total ratio weight must be greater than zero");
    }

    let remainder = this.pence;
    const results: Money[] = [];

    for (const ratio of ratios) {
      if (ratio < 0) {
        throw new Error("Ratio weights cannot be negative");
      }
      const share = Math.floor((this.pence * ratio) / totalWeight);
      results.push(new Money(share, this.currency));
      remainder -= share;
    }

    // Remainder distributed 1 penny at a time to first buckets
    for (let i = 0; i < remainder; i++) {
      results[i] = new Money(results[i]!.pence + 1, this.currency);
    }

    return results;
  }

  equals(other: Money): boolean {
    return this.pence === other.pence && this.currency === other.currency;
  }

  format(): string {
    const pounds = (this.pence / 100).toFixed(2);
    return `£${pounds}`;
  }

  formatApi(): string {
    const pounds = (this.pence / 100).toFixed(2);
    return `${this.currency} ${pounds}`;
  }

  toJSON(): { pence: number; currency: string } {
    return { pence: this.pence, currency: this.currency };
  }
}
