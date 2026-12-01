import type { Knex } from 'knex';
import type { Listing } from '../../../../../domain/value-objects/listing.value-object';
import { toListingInsert } from '../../../mappers/listing.mapper';
import { TableName } from '../../knex.tables';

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
