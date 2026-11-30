/**
 * Clock Provider Interface
 * Spec: ADR-0010, AGENTS.md §4 (R-TIME-1..4)
 */

export abstract class Clock {
  abstract now(): Date;
  abstract toISOString(): string;
  abstract timestamp(): number;

  nowIso(): string {
    return this.toISOString();
  }

  nowUtc(): Date {
    return new Date(this.now().getTime());
  }
}
