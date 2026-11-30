import { Clock } from "./clock.js";

export class SystemClock extends Clock {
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
