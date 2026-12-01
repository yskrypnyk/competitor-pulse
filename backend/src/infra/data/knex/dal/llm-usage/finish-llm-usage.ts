import type { Knex } from 'knex';
import type { LlmResult } from '../../../../../domain/enums';
import { TableName } from '../../knex.tables';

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
