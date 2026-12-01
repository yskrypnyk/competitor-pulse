import type { SummaryItem } from './summary-item.value-object';

/** A snapshot that is ready for summary work (R6.4), with its attempt count (R6.20). */
export interface PendingSummary extends SummaryItem {
  /** The number of attempts before this one. */
  readonly attempts: number;
}
