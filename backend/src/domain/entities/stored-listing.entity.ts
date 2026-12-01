import type { Listing } from '../value-objects/listing.value-object';

/** One stored version of a listing. Snapshots with no change refer to the same one. */
export interface StoredListing {
  readonly id: string;
  readonly listing: Listing;
}
