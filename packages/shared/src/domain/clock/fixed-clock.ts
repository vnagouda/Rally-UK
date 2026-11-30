import { Clock } from "./clock.js";

export class FixedClock extends Clock {
  private currentTime: number;

  constructor(initialTime: string | Date | number = "2027-03-28T10:00:00.000Z") {
    super();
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

  advanceBy(ms: number): void {
    this.advance(ms);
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

  setTime(time: string | Date | number): void {
    if (typeof time === "string") {
      this.currentTime = new Date(time).getTime();
    } else if (time instanceof Date) {
      this.currentTime = time.getTime();
    } else {
      this.currentTime = time;
    }
  }
}
