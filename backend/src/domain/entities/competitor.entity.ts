import type { CompetitorState, PollStatus } from '../enums';

/** A competitor that the user tracks. */
export interface Competitor {
  /**
   * The internal identity (R1.20). Polls and snapshots belong to it.
   * The system never uses the same value again, and it never leaves the backend.
   */
  readonly internalId: string;
  /** The id that the user sent, for example `acme-crm`. The API sends it as `id`. */
  readonly publicId: string;
  readonly state: CompetitorState;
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
