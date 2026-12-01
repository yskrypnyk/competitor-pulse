import type { PollError, PollStatus, SummaryStatus } from '../enums';
import type { ChangeEntry } from './change-entry.value-object';
import type { PartialListing } from './partial-listing.value-object';

/** The values of a snapshot that the system stores at the end of a poll. */
export interface NewSnapshot {
  /** The internal identity of the competitor. */
  readonly competitorId: string;
  readonly fetchedAt: Date;
  readonly status: PollStatus;
  readonly error: PollError | null;
  /** The stored listing of an `OK` snapshot. `null` for all other statuses. */
  readonly listingId: string | null;
  /** The present fields of an `INCOMPLETE` snapshot. `null` for all other statuses. */
  readonly partialListing: PartialListing | null;
  readonly changed: boolean;
  readonly firstListing: boolean;
  readonly changes: readonly ChangeEntry[];
  readonly summary: string | null;
  readonly summaryStatus: SummaryStatus;
}
