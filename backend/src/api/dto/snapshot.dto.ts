import type { Snapshot } from '../../domain/entities/snapshot.entity';
import type {
  ChangeField,
  PollError,
  PollStatus,
  PricePeriod,
  SummaryError,
  SummaryStatus,
} from '../../domain/enums';
import { formatPrice } from '../../domain/listing/format-price';

/** The `Snapshot` object of the API (R8). All times are ISO 8601 in UTC. */
export interface SnapshotResponse {
  /** A string, because the stored id can be larger than a JavaScript number. */
  readonly id: string;
  readonly fetchedAt: string;
  readonly status: PollStatus;
  readonly error: PollError | null;
  readonly title: string | null;
  readonly tagline: string | null;
  /** The price text of R4.8. */
  readonly price: string | null;
  /** `null` if `price` is `null`. */
  readonly priceDetail: {
    readonly originalText: string;
    readonly amountCents: number | null;
    readonly currency: string | null;
    readonly period: PricePeriod | null;
  } | null;
  readonly description: string | null;
  readonly changed: boolean;
  readonly firstListing: boolean;
  readonly changes: readonly {
    readonly field: ChangeField;
    readonly from: string;
    readonly to: string;
  }[];
  readonly summary: string | null;
  readonly summaryStatus: SummaryStatus;
  readonly summaryError: SummaryError | null;
}

export function toSnapshotResponse(snapshot: Snapshot): SnapshotResponse {
  const { listing } = snapshot;
  return {
    id: snapshot.id,
    fetchedAt: snapshot.fetchedAt.toISOString(),
    status: snapshot.status,
    error: snapshot.error,
    title: listing.title,
    tagline: listing.tagline,
    price: listing.price === null ? null : formatPrice(listing.price),
    priceDetail:
      listing.price === null
        ? null
        : {
            originalText: listing.price.originalText,
            amountCents: listing.price.amountCents,
            currency: listing.price.currency,
            period: listing.price.period,
          },
    description: listing.description,
    changed: snapshot.changed,
    firstListing: snapshot.firstListing,
    changes: snapshot.changes.map((change) => ({
      field: change.field,
      from: change.from,
      to: change.to,
    })),
    summary: snapshot.summary,
    summaryStatus: snapshot.summaryStatus,
    summaryError: snapshot.summaryError,
  };
}
