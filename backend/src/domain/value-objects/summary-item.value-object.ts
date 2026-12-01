import type { ChangeEntry } from './change-entry.value-object';

/** One snapshot in a batch of summary work (R6.9). */
export interface SummaryItem {
  readonly snapshotId: string;
  /** The id that the user sent for the competitor, not its internal identity. */
  readonly competitorId: string;
  readonly changes: readonly ChangeEntry[];
}
