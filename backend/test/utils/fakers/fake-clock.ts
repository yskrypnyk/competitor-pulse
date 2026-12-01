import type { Clock } from '../../../src/domain/interfaces/clock.interface';

interface Sleeper {
  readonly wakeAt: number;
  readonly wake: () => void;
}

/** Lets the code that a sleep released run, up to its next wait. */
function letCodeRun(): Promise<void> {
  return new Promise((resolve) => {
    setImmediate(resolve);
  });
}

/**
 * A clock for tests. The time moves only when the test moves it.
 * A `sleep` ends when the test moves the time to its wake time or later.
 */
export class FakeClock implements Clock {
  private current: number;
  private sleepers: Sleeper[] = [];

  constructor(start: Date) {
    this.current = start.getTime();
  }

  now(): Date {
    return new Date(this.current);
  }

  sleep(ms: number, signal?: AbortSignal): Promise<void> {
    if (!(ms > 0) || signal?.aborted === true) {
      return Promise.resolve();
    }
    return new Promise((resolve) => {
      const sleeper: Sleeper = {
        // A `Date` has whole milliseconds, so a wait of 0.2 ms ends at the next millisecond.
        wakeAt: this.current + Math.ceil(ms),
        wake: () => {
          signal?.removeEventListener('abort', abort);
          resolve();
        },
      };
      const abort = (): void => {
        this.sleepers = this.sleepers.filter((other) => other !== sleeper);
        resolve();
      };
      this.sleepers.push(sleeper);
      signal?.addEventListener('abort', abort, { once: true });
    });
  }

  /** The number of `sleep` calls that have not ended. */
  get pendingSleeps(): number {
    return this.sleepers.length;
  }

  /**
   * Moves the time forward by `ms` milliseconds.
   * Sleeps end in the order of their wake times. At the end of each sleep, the time is its wake
   * time, and the code that waited runs before the time moves again. Thus a loop that sleeps
   * again sees the correct time, and its next sleep can end in the same move.
   *
   * Code that waits for a database or a network answer after its sleep can still be in progress
   * when this method ends. A test then waits for the result of that code.
   */
  async advance(ms: number): Promise<void> {
    if (!(ms >= 0)) {
      throw new RangeError(`The clock cannot move backward: ${ms}`);
    }
    const target = this.current + ms;
    for (;;) {
      const next = this.nextSleeper(target);
      if (next === undefined) {
        break;
      }
      this.sleepers = this.sleepers.filter((sleeper) => sleeper !== next);
      this.current = next.wakeAt;
      next.wake();
      await letCodeRun();
    }
    this.current = target;
  }

  /** Moves the time forward to `time`. */
  async advanceTo(time: Date): Promise<void> {
    await this.advance(time.getTime() - this.current);
  }

  /** The sleeper with the earliest wake time that is not later than `target`. */
  private nextSleeper(target: number): Sleeper | undefined {
    let next: Sleeper | undefined;
    for (const sleeper of this.sleepers) {
      if (sleeper.wakeAt <= target && (next === undefined || sleeper.wakeAt < next.wakeAt)) {
        next = sleeper;
      }
    }
    return next;
  }
}
