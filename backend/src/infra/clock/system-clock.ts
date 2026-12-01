import type { Clock } from '../../domain/interfaces/clock.interface';

/** The clock of the operating system. */
export class SystemClock implements Clock {
  now(): Date {
    return new Date();
  }
}
