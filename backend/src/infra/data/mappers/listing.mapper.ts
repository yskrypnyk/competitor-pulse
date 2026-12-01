import type { StoredListing } from '../../../domain/entities/stored-listing.entity';
import type { Listing } from '../../../domain/value-objects/listing.value-object';
import type { ListingInsert, ListingRow } from '../knex/knex.tables';

/** The listing columns of a row of the `listings` table. */
export type ListingColumns = Pick<
  ListingRow,
  | 'title'
  | 'tagline'
  | 'description'
  | 'price_original_text'
  | 'price_amount_cents'
  | 'price_currency'
  | 'price_period'
>;

/** Makes the listing from the listing columns. */
export function toListing(row: ListingColumns): Listing {
  return {
    title: row.title,
    tagline: row.tagline,
    price: {
      originalText: row.price_original_text,
      amountCents: row.price_amount_cents,
      currency: row.price_currency,
      period: row.price_period,
    },
    description: row.description,
  };
}

export function toStoredListing(row: ListingRow): StoredListing {
  return { id: row.id, listing: toListing(row) };
}

/** Makes the values for the insert of a listing of one competitor. */
export function toListingInsert(params: {
  competitorId: string;
  listing: Listing;
  createdAt: Date;
}): ListingInsert {
  const { listing } = params;
  return {
    competitor_id: params.competitorId,
    title: listing.title,
    tagline: listing.tagline,
    description: listing.description,
    price_original_text: listing.price.originalText,
    price_amount_cents: listing.price.amountCents,
    price_currency: listing.price.currency,
    price_period: listing.price.period,
    created_at: params.createdAt,
  };
}
