import type { Snapshot } from '../../../domain/entities/snapshot.entity';
import type { NewSnapshot } from '../../../domain/value-objects/new-snapshot.value-object';
import type { PartialListing } from '../../../domain/value-objects/partial-listing.value-object';
import { type SnapshotInsert, type SnapshotRow, toJsonb } from '../knex/knex.tables';
import { type ListingColumns, toListing } from './listing.mapper';

/**
 * A row of the `snapshots` table with the columns of its listing.
 * The listing columns are `null` if the snapshot refers to no listing.
 */
export type SnapshotWithListingRow = SnapshotRow & {
  [Column in keyof ListingColumns as `listing_${Column}`]: ListingColumns[Column] | null;
};

const NO_LISTING: PartialListing = { title: null, tagline: null, price: null, description: null };

/** The listing fields of a snapshot: from its listing, from its present fields, or none. */
function listingOf(row: SnapshotWithListingRow): PartialListing {
  if (
    row.listing_title !== null &&
    row.listing_tagline !== null &&
    row.listing_description !== null &&
    row.listing_price_original_text !== null
  ) {
    return toListing({
      title: row.listing_title,
      tagline: row.listing_tagline,
      description: row.listing_description,
      price_original_text: row.listing_price_original_text,
      price_amount_cents: row.listing_price_amount_cents,
      price_currency: row.listing_price_currency,
      price_period: row.listing_price_period,
    });
  }
  return row.partial_listing ?? NO_LISTING;
}

export function toSnapshot(row: SnapshotWithListingRow): Snapshot {
  return {
    id: row.id,
    fetchedAt: row.fetched_at,
    status: row.status,
    error: row.error,
    listing: listingOf(row),
    changed: row.changed,
    firstListing: row.first_listing,
    changes: row.changes,
    summary: row.summary,
    summaryStatus: row.summary_status,
    summaryError: row.summary_error,
  };
}

/** Makes the values for the insert of a snapshot. */
export function toSnapshotInsert(snapshot: NewSnapshot): SnapshotInsert {
  return {
    competitor_id: snapshot.competitorId,
    fetched_at: snapshot.fetchedAt,
    status: snapshot.status,
    error: snapshot.error,
    listing_id: snapshot.listingId,
    partial_listing: snapshot.partialListing === null ? null : toJsonb(snapshot.partialListing),
    changed: snapshot.changed,
    first_listing: snapshot.firstListing,
    changes: toJsonb(snapshot.changes),
    summary: snapshot.summary,
    summary_status: snapshot.summaryStatus,
  };
}
