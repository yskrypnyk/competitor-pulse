import type { Knex } from 'knex';
import type { Competitor } from '../../../../../domain/entities/competitor.entity';
import { toCompetitor } from '../../../mappers/competitor.mapper';
import { TableName } from '../../knex.tables';

/** Reads a competitor by the id that the user sent. Gives `null` if the system does not track it. */
export async function findCompetitorByPublicId(
  services: { knex: Knex },
  params: { publicId: string },
): Promise<Competitor | null> {
  const row = await services
    .knex(TableName.COMPETITORS)
    .where({ public_id: params.publicId })
    .first();
  return row === undefined ? null : toCompetitor(row);
}
