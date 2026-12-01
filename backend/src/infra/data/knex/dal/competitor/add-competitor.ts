import type { Knex } from 'knex';
import type { Competitor } from '../../../../../domain/entities/competitor.entity';
import type { NewCompetitor } from '../../../../../domain/value-objects/new-competitor.value-object';
import { toCompetitor, toCompetitorInsert } from '../../../mappers/competitor.mapper';
import { TableName } from '../../knex.tables';

/**
 * Stores a new competitor. The database makes its internal identity.
 * Gives `null`, and stores nothing, if a competitor with this public id exists (R1.5).
 */
export async function addCompetitor(
  services: { knex: Knex },
  params: { competitor: NewCompetitor },
): Promise<Competitor | null> {
  // The unique constraint of `public_id` decides, not a read before the write. Thus one of
  // two inserts at the same time stores a row, and the other gets no row.
  const [row] = await services
    .knex(TableName.COMPETITORS)
    .insert(toCompetitorInsert(params.competitor))
    .onConflict('public_id')
    .ignore()
    .returning('*');
  return row === undefined ? null : toCompetitor(row);
}
