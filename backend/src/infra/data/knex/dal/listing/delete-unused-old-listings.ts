import type { Knex } from 'knex';
import { TableName } from '../../knex.tables';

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
