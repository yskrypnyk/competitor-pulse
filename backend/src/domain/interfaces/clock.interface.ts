/**
 * The source of the current time, and of each wait, for all code of the backend.
 * Code does not call `new Date()`, `Date.now()` or `setTimeout` directly.
 * Thus a test can replace the clock and move the time (plan section 3.6).
 */
export interface Clock {
  /** The current time. Each call gives a new `Date` object. */
  now(): Date;

  /**
   * Ends after `ms` milliseconds on this clock, or at once if `ms` is not more than 0.
   * It also ends at once when `signal` aborts, so that a loop can stop during a wait.
   * It does not reject. The caller examines the time, or the signal, after the wait.
   */
  sleep(ms: number, signal?: AbortSignal): Promise<void>;
}

/** Injection token for the `Clock`. */
export const CLOCK = Symbol('CLOCK');
