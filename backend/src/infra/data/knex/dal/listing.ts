import type { Knex } from 'knex';
import { TableName } from '../knex.tables';
import type { StoredListing } from '../../../../domain/entities';
import { toStoredListing, toListingInsert } from '../../mappers/listing.mapper';
import type { Listing } from '../../../../domain/value-objects';

/**
 * Removes one group of listings that are earlier than `before`, that no snapshot uses, and
 * that are not the last listing of a competitor (plan section 3.5, step 3, R7.3).
 * Gives the number of removed listings. The caller repeats it until the number is 0.
 */
export async function deleteUnusedOldListings(
  services: { knex: Knex },
  params: { before: Date; groupSize: number },
): Promise<number> {
  const { knex } = services;
  const unused = knex(TableName.LISTINGS)
    .select('listings.id')
    .where('listings.created_at', '<', params.before)
    .whereNotExists(
      knex(TableName.SNAPSHOTS)
        .select('snapshots.id')
        .where('snapshots.listing_id', knex.ref('listings.id')),
    )
    .whereNotExists(
      knex(TableName.COMPETITORS)
        .select('competitors.id')
        .where('competitors.last_listing_id', knex.ref('listings.id')),
    )
    .limit(params.groupSize);
  return knex(TableName.LISTINGS).whereIn('id', unused).delete();
}

/** Reads a stored listing. Gives `null` if no listing has this id. */
export async function getListing(
  services: { knex: Knex },
  params: { id: string },
): Promise<StoredListing | null> {
  const row = await services.knex(TableName.LISTINGS).where({ id: params.id }).first();
  return row === undefined ? null : toStoredListing(row);
}

/** Stores a new version of the listing of a competitor. Gives its id. */
export async function insertListing(
  services: { knex: Knex },
  params: { competitorId: string; listing: Listing; createdAt: Date },
): Promise<string> {
  const [row] = await services
    .knex(TableName.LISTINGS)
    .insert(toListingInsert(params))
    .returning('id');
  if (row === undefined) {
    throw new Error('The insert of a listing returned no row');
  }
  return row.id;
}
