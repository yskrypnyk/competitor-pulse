import type { Knex } from 'knex';
import type { Competitor } from '../../../../../domain/entities/competitor.entity';
import { toCompetitor } from '../../../mappers/competitor.mapper';
import { TableName } from '../../knex.tables';

/**
 * Reads a competitor by its internal identity and locks its row (`FOR UPDATE`).
 * `services.knex` is a transaction. The lock stays until that transaction ends, so two
 * transactions for one competitor run one after the other.
 * Gives `null` if the system removed the competitor (R1.20a).
 */
export async function lockCompetitor(
  services: { knex: Knex },
  params: { internalId: string },
): Promise<Competitor | null> {
  const row = await services
    .knex(TableName.COMPETITORS)
    .where({ id: params.internalId })
    .forUpdate()
    .first();
  return row === undefined ? null : toCompetitor(row);
}
