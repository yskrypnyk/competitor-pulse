import type {
  ChangeField,
  PollError,
  PollStatus,
  SummaryStatus,
  PricePeriod,
  SourceResponseKind,
  SummaryError,
} from './enums';
import type { Competitor } from './entities';

/**
 * One entry of a change list.
 * A `price` entry has the texts of R4.8. An `availability` entry has `LISTED` and `NOT_LISTED`.
 * All other entries have the normalised texts.
 */
export interface ChangeEntry {
  readonly field: ChangeField;
  readonly from: string;
  readonly to: string;
}

/** A competitor with the values of the list view that depend on the time of the request. */
export interface CompetitorOverview {
  readonly competitor: Competitor;
  readonly changedInLast24h: boolean;
}

/** A listing with four present fields, after the normalisation of R4.2. */
export interface Listing {
  readonly title: string;
  readonly tagline: string;
  readonly price: PriceDetail;
  readonly description: string;
}

/** The values of a competitor that the system does not track yet. It has no internal identity. */
export interface NewCompetitor {
  readonly publicId: string;
  readonly createdAt: Date;
  readonly dueAt: Date;
}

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

/**
 * The fields of an `INCOMPLETE` poll.
 * A present field has its normalised value. A field that is not a present field is `null`.
 */
export interface PartialListing {
  readonly title: string | null;
  readonly tagline: string | null;
  readonly price: PriceDetail | null;
  readonly description: string | null;
}

/** A snapshot that is ready for summary work, with its attempt count. */
export interface PendingSummary extends SummaryItem {
  /** The number of attempts before this one. */
  readonly attempts: number;
}

/** What one poll found at the source. Each status has only the values that it can have. */
export type PollResult =
  | { readonly status: typeof PollStatus.OK; readonly listing: Listing }
  | { readonly status: typeof PollStatus.INCOMPLETE; readonly listing: PartialListing }
  | { readonly status: typeof PollStatus.NOT_LISTED }
  | { readonly status: typeof PollStatus.FAILED; readonly error: PollError };

/**
 * The typed form of a price.
 *
 * - Parsed price: `amountCents` is more than 0, and `currency` and `period` are set.
 * - Free price: `amountCents` is 0, and `currency` and `period` are `null`.
 * - All other prices: the three values are `null`.
 */
export interface PriceDetail {
  /** The price text after the normalisation of R4.2. */
  readonly originalText: string;
  /** The amount multiplied by 100. The maximum is 2,147,483,647. */
  readonly amountCents: number | null;
  /** Three uppercase letters, for example `USD`. */
  readonly currency: string | null;
  readonly period: PricePeriod | null;
}

/**
 * The result of one HTTP request to the source, as a plain value.
 * The source client makes it. `classifyResponse` reads it.
 */
export type SourceResponse =
  | {
      readonly kind: typeof SourceResponseKind.ANSWER;
      /** The HTTP status. */
      readonly status: number;
      /** The full body text. */
      readonly body: string;
      /** The value of the `Retry-After` header, or `null` if the answer has none. */
      readonly retryAfter: string | null;
    }
  | { readonly kind: typeof SourceResponseKind.TIMEOUT }
  | { readonly kind: typeof SourceResponseKind.NETWORK };

export interface SummaryItem {
  readonly snapshotId: string;
  /** The id that the user sent for the competitor, not its internal identity. */
  readonly competitorId: string;
  readonly changes: readonly ChangeEntry[];
}

/** The result of one attempt for one snapshot. */
export type SummaryResult =
  | { readonly ok: true; readonly summary: string }
  | { readonly ok: false; readonly error: SummaryError };

export interface SystemStatus {
  readonly scheduler: {
    /** The competitors that are due and have no poll in progress. */
    readonly dueCount: number;
    /** The current time minus the earliest due time of those competitors. 0 if none. */
    readonly lagSeconds: number;
  };
  readonly llm: {
    /** The LLM calls of the current UTC day. */
    readonly callsToday: number;
    readonly dailyCap: number;
  };
}
