/** The state of the summary of a snapshot (R6.1, R6.11, R6.20, R6.4b). */
export enum SummaryStatus {
  NOT_NEEDED = 'NOT_NEEDED',
  PENDING = 'PENDING',
  READY = 'READY',
  FAILED = 'FAILED',
  CAP_REACHED = 'CAP_REACHED',
  CAP_EXPIRED = 'CAP_EXPIRED',
}
