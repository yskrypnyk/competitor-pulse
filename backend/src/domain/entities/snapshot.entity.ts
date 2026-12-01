import type { PollError, PollStatus, SummaryError, SummaryStatus } from '../enums';
import type { ChangeEntry } from '../value-objects/change-entry.value-object';
import type { PartialListing } from '../value-objects/partial-listing.value-object';

/** The stored result of one poll. */
export interface Snapshot {
  readonly id: string;
  /** The start time of the request (R3.3). */
  readonly fetchedAt: Date;
  readonly status: PollStatus;
  readonly error: PollError | null;
  /**
   * The listing fields (R3.1). An `OK` snapshot has the four fields of its stored listing.
   * An `INCOMPLETE` snapshot has its present fields. All other snapshots have four `null` values.
   */
  readonly listing: PartialListing;
  readonly changed: boolean;
  readonly firstListing: boolean;
  readonly changes: readonly ChangeEntry[];
  readonly summary: string | null;
  readonly summaryStatus: SummaryStatus;
  readonly summaryError: SummaryError | null;
}
