import type { Snapshot } from './Snapshot';

/** The snapshots in the timeline view, newest first. */
export interface TimelineData {
  readonly snapshots: readonly Snapshot[];
  /** `false` when a request showed that the source has no snapshot older than the view. */
  readonly hasOlder: boolean;
}
