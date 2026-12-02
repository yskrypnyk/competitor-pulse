import { SummaryStatus } from '../enums';

/** The state of a snapshot after a failed attempt (R6.20). */
export type NextAttempt =
  | { readonly summaryStatus: typeof SummaryStatus.PENDING; readonly retryAt: Date }
  | { readonly summaryStatus: typeof SummaryStatus.FAILED; readonly retryAt: null };

/**
 * Decides what follows the failed attempt number `attempt` of a snapshot (R6.20).
 * Before the maximum, the snapshot waits `2 × 2^(attempt-1)` seconds from `now`.
 * At the maximum, the summary is `FAILED`.
 */
export function nextAttempt(attempt: number, maxAttempts: number, now: Date): NextAttempt {
  if (attempt >= maxAttempts) {
    return { summaryStatus: SummaryStatus.FAILED, retryAt: null };
  }
  const waitSeconds = 2 * 2 ** (attempt - 1);
  return {
    summaryStatus: SummaryStatus.PENDING,
    retryAt: new Date(now.getTime() + waitSeconds * 1000),
  };
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** The UTC day of `time`: its start, and the start of the next day (R6.10). */
export function utcDay(time: Date): { readonly start: Date; readonly end: Date } {
  const start = Math.floor(time.getTime() / DAY_MS) * DAY_MS;
  return { start: new Date(start), end: new Date(start + DAY_MS) };
}
