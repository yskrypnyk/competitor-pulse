import type { Knex } from 'knex';
import { TableName } from '../../knex.tables';

/**
 * Removes a competitor. Its listings and its snapshots go with the row (`ON DELETE CASCADE`).
 * Gives `false` if no competitor has this public id.
 */
export async function removeCompetitor(
  services: { knex: Knex },
  params: { publicId: string },
): Promise<boolean> {
  const removed = await services
    .knex(TableName.COMPETITORS)
    .where({ public_id: params.publicId })
    .delete();
  return removed > 0;
}
