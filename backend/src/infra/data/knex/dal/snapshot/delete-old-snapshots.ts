import type { Knex } from 'knex';
import { TableName } from '../../knex.tables';

/**
 * Removes one group of snapshots whose `fetchedAt` is earlier than `before` (R7.2).
 * Gives the number of removed snapshots. The caller repeats it until the number is 0.
 * A group of a limited size keeps each statement short.
 */
export async function deleteOldSnapshots(
  services: { knex: Knex },
  params: { before: Date; groupSize: number },
): Promise<number> {
  const { knex } = services;
  return knex(TableName.SNAPSHOTS)
    .whereIn(
      'id',
      knex(TableName.SNAPSHOTS)
        .select('id')
        .where('fetched_at', '<', params.before)
        .limit(params.groupSize),
    )
    .delete();
}
