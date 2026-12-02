import type { Knex } from 'knex';
import { TableName } from '../knex.tables';
import type { LlmResult } from '../../../../domain/enums';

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

/** Removes the usage records whose `calledAt` is earlier than `before` (R11.9). */
export async function deleteOldLlmUsage(
  services: { knex: Knex },
  params: { before: Date },
): Promise<number> {
  return services.knex(TableName.LLM_USAGE).where('called_at', '<', params.before).delete();
}

/** Adds the result of an LLM call to its usage record (R11.6, R11.7). */
export async function finishLlmUsage(
  services: { knex: Knex },
  params: {
    id: string;
    result: LlmResult;
    durationMs: number;
    promptTokens: number | null;
    completionTokens: number | null;
  },
): Promise<void> {
  await services.knex(TableName.LLM_USAGE).where({ id: params.id }).update({
    result: params.result,
    duration_ms: params.durationMs,
    prompt_tokens: params.promptTokens,
    completion_tokens: params.completionTokens,
  });
}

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
