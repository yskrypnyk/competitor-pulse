/**
 * The source of the current time for all code of the backend.
 * Code does not call `new Date()` or `Date.now()` directly.
 * Thus a test can replace the clock and move the time (plan section 3.6).
 */
export interface Clock {
  /** The current time. Each call gives a new `Date` object. */
  now(): Date;
}

/** Injection token for the `Clock`. */
export const CLOCK = Symbol('CLOCK');
