import type { Clock } from '../../../src/domain/interfaces/clock.interface';

/** A clock for tests. The time moves only when the test moves it. */
export class FakeClock implements Clock {
  private current: number;

  constructor(start: Date) {
    this.current = start.getTime();
  }

  now(): Date {
    return new Date(this.current);
  }

  /** Moves the time forward by `ms` milliseconds. */
  advance(ms: number): void {
    if (!(ms >= 0)) {
      throw new RangeError(`The clock cannot move backward: ${ms}`);
    }
    this.current += ms;
  }

  /** Moves the time forward to `time`. */
  advanceTo(time: Date): void {
    this.advance(time.getTime() - this.current);
  }
}
