import type { Knex } from 'knex';
import type { Competitor } from '../../../../../domain/entities/competitor.entity';
import { toCompetitor } from '../../../mappers/competitor.mapper';
import { TableName } from '../../knex.tables';

/** Gives all competitors, in the order of their public ids, ascending (R8.1). */
export async function listCompetitors(services: { knex: Knex }): Promise<Competitor[]> {
  // The "C" collation gives the order of the character codes. Thus the order does not depend
  // on the locale of the database. The query builder has no collation option.
  const rows = await services
    .knex(TableName.COMPETITORS)
    .select()
    .orderByRaw('?? COLLATE "C" ASC', ['public_id']);
  return rows.map(toCompetitor);
}
