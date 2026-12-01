import type { Knex } from 'knex';
import { TableName } from '../../knex.tables';

/**
 * Sets the copies of the list view to `null` when they are earlier than `before`
 * (plan section 3.5, step 2). Thus the list view agrees with the snapshots that stay (R8.1).
 * `last_polled_at` and `last_status` go together. `last_changed_at` is apart from them.
 * The last listing and the listed flag do not change (R7.3).
 */
export async function clearOldCompetitorCopies(
  services: { knex: Knex },
  params: { before: Date },
): Promise<void> {
  await services
    .knex(TableName.COMPETITORS)
    .where('last_polled_at', '<', params.before)
    .update({ last_polled_at: null, last_status: null });
  await services
    .knex(TableName.COMPETITORS)
    .where('last_changed_at', '<', params.before)
    .update({ last_changed_at: null });
}
