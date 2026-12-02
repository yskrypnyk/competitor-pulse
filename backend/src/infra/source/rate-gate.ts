import { Inject, Injectable } from '@nestjs/common';
import { retryAfterMs } from '../../domain/polling/classify-response';
import { APP_CONFIG, type AppConfig } from '../../domain/interfaces/app-config.interface';
import { CLOCK, type Clock } from '../../domain/interfaces/clock.interface';

/**
 * Limits the starts of the requests to the source, for all competitors together (R2.4).
 * It holds one value: the earliest time of the next request start.
 * This is correct for one backend process only.
 */
@Injectable()
export class RateGate {
  /** The minimum time between two request starts, in milliseconds. */
  private readonly intervalMs: number;
  /** The earliest time of the next request start, in milliseconds since the epoch. */
  private nextStartAt = 0;

  constructor(
    @Inject(CLOCK) private readonly clock: Clock,
    @Inject(APP_CONFIG) config: AppConfig,
  ) {
    this.intervalMs = 1000 / config.sourceMaxRps;
  }

  /**
   * Waits until a request can start. It takes no start time.
   * Gives `false` if `signal` aborts during the wait.
   */
  async waitUntilOpen(signal?: AbortSignal): Promise<boolean> {
    for (;;) {
      if (signal?.aborted === true) {
        return false;
      }
      const now = this.clock.now().getTime();
      if (now >= this.nextStartAt) {
        return true;
      }
      // A 429 can move the time during this wait, so the loop compares again after it.
      await this.clock.sleep(this.nextStartAt - now, signal);
    }
  }

  /**
   * Takes a start time if a request can start now. It does not wait.
   * The caller sends its request immediately after this call returns `true`.
   * The comparison and the move of the time are in one call with no `await`. Thus two callers
   * cannot take the same start time, and a 429 cannot come between them.
   */
  tryAcquire(): boolean {
    const now = this.clock.now().getTime();
    if (now < this.nextStartAt) {
      return false;
    }
    this.nextStartAt = now + this.intervalMs;
    return true;
  }

  /**
   * The source answered `429`: no request starts for the `Retry-After` time (R2.5, R2.6).
   * `retryAfter` is the header value, or `null` if the answer has none.
   * The time only moves forward, so a later, shorter 429 does not make a wait shorter.
   */
  onRateLimited(retryAfter: string | null): void {
    const blockedUntil = this.clock.now().getTime() + retryAfterMs(retryAfter);
    this.nextStartAt = Math.max(this.nextStartAt, blockedUntil);
  }
}
