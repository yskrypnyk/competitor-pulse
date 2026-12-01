import type { Knex } from 'knex';
import type { Competitor } from '../../../../../domain/entities/competitor.entity';
import { CompetitorState } from '../../../../../domain/enums';
import { toCompetitor } from '../../../mappers/competitor.mapper';
import { TableName } from '../../knex.tables';

/**
 * Gives the due competitor with the earliest due time (R2.2, R2.3), or `null` if none is due.
 * A competitor is due when its state is `ACTIVE` and its due time is not later than `now`.
 * `inProgress` has the internal identities that have a poll in progress (R2.10).
 */
export async function findNextDueCompetitor(
  services: { knex: Knex },
  params: { now: Date; inProgress: readonly string[] },
): Promise<Competitor | null> {
  const row = await services
    .knex(TableName.COMPETITORS)
    .where({ state: CompetitorState.ACTIVE })
    .where('due_at', '<=', params.now)
    .whereNotIn('id', [...params.inProgress])
    // The internal identity makes the order constant for two equal due times.
    .orderBy([{ column: 'due_at' }, { column: 'id' }])
    .first();
  return row === undefined ? null : toCompetitor(row);
}
