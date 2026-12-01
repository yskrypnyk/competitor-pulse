import type { Knex } from 'knex';
import type { LlmOperation } from '../../../../../domain/enums';
import { TableName } from '../../knex.tables';

/**
 * Stores the usage record of an LLM call before its request (R11.7). Gives its id.
 * `result` stays `null` until the call ends. The record counts for the day at once (R6.10).
 */
export async function insertLlmUsage(
  services: { knex: Knex },
  params: { calledAt: Date; operation: LlmOperation; model: string; itemCount: number },
): Promise<string> {
  const [row] = await services
    .knex(TableName.LLM_USAGE)
    .insert({
      called_at: params.calledAt,
      operation: params.operation,
      model: params.model,
      item_count: params.itemCount,
    })
    .returning('id');
  if (row === undefined) {
    throw new Error('The insert of a usage record returned no row');
  }
  return row.id;
}
