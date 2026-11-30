import { Injectable } from '@nestjs/common';
import { SystemClock, FixedClock, Clock } from '@sportsapp/shared';

export const CLOCK_SERVICE = 'CLOCK_SERVICE';

export { SystemClock, FixedClock, Clock };

@Injectable()
export class ClockService extends Clock {
  private innerClock: Clock = new SystemClock();

  setClock(clock: Clock) {
    this.innerClock = clock;
  }

  now(): Date {
    return this.innerClock.now();
  }

  toISOString(): string {
    return this.innerClock.toISOString();
  }

  timestamp(): number {
    return this.innerClock.timestamp();
  }
}
