import type { Knex } from 'knex';
import { CompetitorState } from '../../../../../domain/enums';
import { TableName } from '../../knex.tables';

/** `count` is text from the `pg` driver. `earliest` is `null` when no row matches. */
interface DueSummaryRow {
  count: string | number;
  earliest: Date | null;
}

/**
 * Counts the due competitors that have no poll in progress, and gives the earliest due time
 * of those competitors (R8.8). A competitor is due when its state is `ACTIVE` and its due time
 * is not later than `now` (R2.2). `earliestDueAt` is `null` if the count is 0.
 */
export async function countDueCompetitors(
  services: { knex: Knex },
  params: { now: Date; inProgress: readonly string[] },
): Promise<{ count: number; earliestDueAt: Date | null }> {
  const row = await services
    .knex(TableName.COMPETITORS)
    .where({ state: CompetitorState.ACTIVE })
    .where('due_at', '<=', params.now)
    .whereNotIn('id', [...params.inProgress])
    .count({ count: '*' })
    .min({ earliest: 'due_at' })
    .first<DueSummaryRow | undefined>();
  return { count: Number(row?.count ?? 0), earliestDueAt: row?.earliest ?? null };
}
