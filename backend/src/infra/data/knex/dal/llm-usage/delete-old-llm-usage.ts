import type { Knex } from 'knex';
import { TableName } from '../../knex.tables';

/** Removes the usage records whose `calledAt` is earlier than `before` (R11.9). */
export async function deleteOldLlmUsage(
  services: { knex: Knex },
  params: { before: Date },
): Promise<number> {
  return services.knex(TableName.LLM_USAGE).where('called_at', '<', params.before).delete();
}
