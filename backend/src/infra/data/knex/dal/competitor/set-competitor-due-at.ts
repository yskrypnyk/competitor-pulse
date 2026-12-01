import type { Knex } from 'knex';
import { TableName } from '../../knex.tables';

/** Sets the due time of a competitor. It changes nothing if the system removed the competitor. */
export async function setCompetitorDueAt(
  services: { knex: Knex },
  params: { internalId: string; dueAt: Date },
): Promise<void> {
  await services
    .knex(TableName.COMPETITORS)
    .where({ id: params.internalId })
    .update({ due_at: params.dueAt });
}
