/** The summary status of a snapshot (R6.1, R6.11, R6.4b, R6.20). */
export const SummaryStatus = {
  NOT_NEEDED: 'NOT_NEEDED',
  PENDING: 'PENDING',
  READY: 'READY',
  FAILED: 'FAILED',
  CAP_REACHED: 'CAP_REACHED',
  CAP_EXPIRED: 'CAP_EXPIRED',
} as const;

export type SummaryStatus = (typeof SummaryStatus)[keyof typeof SummaryStatus];
