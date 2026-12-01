import type { Knex } from 'knex';
import { TableName } from '../../knex.tables';

/**
 * Counts the usage records whose `calledAt` is from `from` to before `to` (R6.10).
 * A record of a call in progress, and of a call that a stop ended, also counts (R6.24).
 */
export async function countLlmCalls(
  services: { knex: Knex },
  params: { from: Date; to: Date },
): Promise<number> {
  const row = await services
    .knex(TableName.LLM_USAGE)
    .where('called_at', '>=', params.from)
    .where('called_at', '<', params.to)
    .count({ count: '*' })
    .first();
  return Number(row?.count ?? 0);
}
