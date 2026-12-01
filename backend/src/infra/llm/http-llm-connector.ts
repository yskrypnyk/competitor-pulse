import { Inject, Injectable, Logger } from '@nestjs/common';
import type { Knex } from 'knex';
import { z } from 'zod';
import { LlmResult, SummaryError } from '../../domain/enums';
import { APP_CONFIG, type AppConfig } from '../../domain/interfaces/app-config.interface';
import { CLOCK, type Clock } from '../../domain/interfaces/clock.interface';
import type {
  LlmAnswer,
  LlmConnector,
  LlmRequest,
} from '../../domain/interfaces/llm-connector.interface';
import { finishLlmUsage } from '../data/knex/dal/llm-usage/finish-llm-usage';
import { insertLlmUsage } from '../data/knex/dal/llm-usage/insert-llm-usage';
import { KNEX } from '../data/knex/knex.constants';

/** The parts of an OpenAI Chat Completions answer that the connector reads (R11.4). */
const completionSchema = z.object({
  choices: z.array(z.object({ message: z.object({ content: z.unknown() }) })).min(1),
  usage: z
    .object({
      prompt_tokens: z.number().int().nonnegative().nullish(),
      completion_tokens: z.number().int().nonnegative().nullish(),
    })
    .nullish(),
});

const HTTP_OK = 200;

const NO_TOKENS = { promptTokens: null, completionTokens: null } as const;

interface CallResult {
  readonly answer: LlmAnswer;
  readonly promptTokens: number | null;
  readonly completionTokens: number | null;
}

/** Reads the body of a `200` answer (R6.12). */
function readCompletion(body: string): CallResult {
  let json: unknown;
  try {
    json = JSON.parse(body);
  } catch {
    json = null;
  }
  const parsed = completionSchema.safeParse(json);
  if (!parsed.success) {
    return {
      answer: { ok: false, error: SummaryError.INVALID_RESPONSE },
      promptTokens: null,
      completionTokens: null,
    };
  }
  const content = parsed.data.choices[0]?.message.content;
  const promptTokens = parsed.data.usage?.prompt_tokens ?? null;
  const completionTokens = parsed.data.usage?.completion_tokens ?? null;
  if (typeof content !== 'string' || content.length === 0) {
    return {
      answer: { ok: false, error: SummaryError.INVALID_RESPONSE },
      promptTokens,
      completionTokens,
    };
  }
  return { answer: { ok: true, text: content }, promptTokens, completionTokens };
}

/**
 * The LLM connector (R11). It uses the OpenAI Chat Completions format (R11.4).
 * It is the only code that reads `LLM_BASE_URL`, `LLM_API_KEY` and `LLM_MODEL` (R11.3, R11.5).
 */
@Injectable()
export class HttpLlmConnector implements LlmConnector {
  private readonly logger = new Logger(HttpLlmConnector.name);
  private readonly url: string;
  private readonly apiKey: string;
  private readonly model: string;
  private readonly timeoutMs: number;

  constructor(
    @Inject(APP_CONFIG) config: AppConfig,
    @Inject(CLOCK) private readonly clock: Clock,
    @Inject(KNEX) private readonly knex: Knex,
  ) {
    this.url = `${config.llmBaseUrl.replace(/\/+$/, '')}/chat/completions`;
    this.apiKey = config.llmApiKey;
    this.model = config.llmModel;
    this.timeoutMs = config.llmTimeoutMs;
  }

  async complete(request: LlmRequest, signal?: AbortSignal): Promise<LlmAnswer> {
    const calledAt = this.clock.now();
    // R11.7: the record is stored before the request. If the store fails, no request goes out.
    const usageId = await insertLlmUsage(
      { knex: this.knex },
      {
        calledAt,
        operation: request.operation,
        model: this.model,
        itemCount: request.itemCount,
      },
    );

    const result = await this.send(request, signal);
    if (signal?.aborted === true) {
      // R6.24: the call did not end. The record keeps `result` `null` and still counts.
      return result.answer;
    }

    try {
      await finishLlmUsage(
        { knex: this.knex },
        {
          id: usageId,
          result: result.answer.ok ? LlmResult.OK : result.answer.error,
          durationMs: this.clock.now().getTime() - calledAt.getTime(),
          promptTokens: result.promptTokens,
          completionTokens: result.completionTokens,
        },
      );
    } catch (error) {
      // The answer is still valid. The record keeps `result` `null` and still counts.
      this.logger.error('The result of an LLM call was not stored in its usage record', error);
    }
    return result.answer;
  }

  private async send(request: LlmRequest, signal?: AbortSignal): Promise<CallResult> {
    const timeout = AbortSignal.timeout(this.timeoutMs);
    const signals = signal === undefined ? timeout : AbortSignal.any([timeout, signal]);
    try {
      const response = await fetch(this.url, {
        method: 'POST',
        signal: signals,
        redirect: 'manual',
        headers: {
          'content-type': 'application/json',
          accept: 'application/json',
          authorization: `Bearer ${this.apiKey}`,
        },
        body: JSON.stringify({
          model: this.model,
          messages: [
            { role: 'system', content: request.system },
            { role: 'user', content: request.user },
          ],
        }),
      });
      // The timeout is for the complete answer, so it also stops a body that does not end.
      const body = await response.text();
      if (response.status !== HTTP_OK) {
        return { answer: { ok: false, error: SummaryError.ERROR }, ...NO_TOKENS };
      }
      return readCompletion(body);
    } catch {
      const error =
        timeout.aborted && signal?.aborted !== true ? SummaryError.TIMEOUT : SummaryError.ERROR;
      return { answer: { ok: false, error }, ...NO_TOKENS };
    }
  }
}
