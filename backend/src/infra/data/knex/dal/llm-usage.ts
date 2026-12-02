import type { Knex } from 'knex';
import { TableName } from '../knex.tables';

/** A record of a call in progress, and of a call that a stop ended, also counts (R6.24). */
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

export async function deleteOldLlmUsage(
  services: { knex: Knex },
  params: { before: Date },
): Promise<number> {
  return services.knex(TableName.LLM_USAGE).where('called_at', '<', params.before).delete();
}

/**
 * Stores the usage record of an LLM call before its request (R11.7).
 * The record counts for the day at once.
 */
export async function insertLlmUsage(
  services: { knex: Knex },
  params: { calledAt: Date; model: string },
): Promise<void> {
  await services
    .knex(TableName.LLM_USAGE)
    .insert({ called_at: params.calledAt, model: params.model });
}
