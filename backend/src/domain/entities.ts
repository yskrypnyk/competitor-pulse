import type { PollStatus, PollError, SummaryError, SummaryStatus } from './enums';
import type { ChangeEntry, PartialListing, Listing } from './value-objects';

/** A competitor that the user tracks. */
export interface Competitor {
  /**
   * The internal identity (R1.20). Polls and snapshots belong to it.
   * The system never uses the same value again, and it never leaves the backend.
   */
  readonly internalId: string;
  /** The id that the user sent, for example `acme-crm`. The API sends it as `id`. */
  readonly publicId: string;
  readonly createdAt: Date;
  /** The due time (R2.2). */
  readonly dueAt: Date;
  /** The stored listing that is the last listing. `null` is `none`. */
  readonly lastListingId: string | null;
  /** The listed flag. `null` is "not set". */
  readonly listed: boolean | null;
  /** `fetchedAt` of the newest snapshot. */
  readonly lastPolledAt: Date | null;
  /** `status` of the newest snapshot. */
  readonly lastStatus: PollStatus | null;
  /** `fetchedAt` of the newest snapshot with `changed: true`. */
  readonly lastChangedAt: Date | null;
}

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

/** One stored version of a listing. Snapshots with no change refer to the same one. */
export interface StoredListing {
  readonly id: string;
  readonly listing: Listing;
}
