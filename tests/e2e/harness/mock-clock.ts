/**
 * Clock Provider Interface & Test Doubles
 * Spec: ADR-0010, AGENTS.md §4 (R-TIME-1..4)
 */

export abstract class Clock {
  abstract now(): Date;
  abstract toISOString(): string;
  abstract timestamp(): number;
}

export class FixedClock implements Clock {
  private currentTime: number;

  constructor(initialTime: string | Date | number = "2027-03-28T10:00:00.000Z") {
    if (typeof initialTime === "string") {
      this.currentTime = new Date(initialTime).getTime();
    } else if (initialTime instanceof Date) {
      this.currentTime = initialTime.getTime();
    } else {
      this.currentTime = initialTime;
    }
  }

  static at(isoString: string): FixedClock {
    return new FixedClock(isoString);
  }

  now(): Date {
    return new Date(this.currentTime);
  }

  toISOString(): string {
    return new Date(this.currentTime).toISOString();
  }

  timestamp(): number {
    return this.currentTime;
  }

  advance(ms: number): void {
    this.currentTime += ms;
  }

  advanceSeconds(seconds: number): void {
    this.advance(seconds * 1000);
  }

  advanceMinutes(minutes: number): void {
    this.advance(minutes * 60 * 1000);
  }

  advanceHours(hours: number): void {
    this.advance(hours * 60 * 60 * 1000);
  }

  advanceDays(days: number): void {
    this.advance(days * 24 * 60 * 60 * 1000);
  }

  setTime(isoString: string | Date | number): void {
    if (typeof isoString === "string") {
      this.currentTime = new Date(isoString).getTime();
    } else if (isoString instanceof Date) {
      this.currentTime = isoString.getTime();
    } else {
      this.currentTime = isoString;
    }
  }
}

export class SystemClock implements Clock {
  now(): Date {
    return new Date();
  }

  toISOString(): string {
    return new Date().toISOString();
  }

  timestamp(): number {
    return Date.now();
  }
}
