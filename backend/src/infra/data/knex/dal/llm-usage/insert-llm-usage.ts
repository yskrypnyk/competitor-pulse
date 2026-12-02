import type { Knex } from 'knex';
import { TableName } from '../../knex.tables';

/**
 * Stores the usage record of an LLM call before its request (R11.7). Gives its id.
 * `result` stays `null` until the call ends. The record counts for the day at once (R6.10).
 */
export async function insertLlmUsage(
  services: { knex: Knex },
  params: { calledAt: Date; model: string },
): Promise<string> {
  const [row] = await services
    .knex(TableName.LLM_USAGE)
    .insert({ called_at: params.calledAt, model: params.model })
    .returning('id');
  if (row === undefined) {
    throw new Error('The insert of a usage record returned no row');
  }
  return row.id;
}
