import { Inject, Injectable } from '@nestjs/common';
import type { Knex } from 'knex';
import { z } from 'zod';
import { SummaryError } from '../../domain/enums';
import { APP_CONFIG, type AppConfig } from '../../domain/interfaces/app-config.interface';
import { CLOCK, type Clock } from '../../domain/interfaces/clock.interface';
import type {
  LlmAnswer,
  LlmConnector,
  LlmRequest,
} from '../../domain/interfaces/llm-connector.interface';
import { insertLlmUsage } from '../data/knex/dal/llm-usage';
import { KNEX } from '../data/knex/knex.constants';

/** The parts of an OpenAI Chat Completions answer that the connector reads. */
const completionSchema = z.object({
  choices: z.array(z.object({ message: z.object({ content: z.unknown() }) })).min(1),
});

const HTTP_OK = 200;

/** Reads the body of a `200` answer. */
function readCompletion(body: string): LlmAnswer {
  let json: unknown;
  try {
    json = JSON.parse(body);
  } catch {
    json = null;
  }
  const content = completionSchema.safeParse(json).data?.choices[0]?.message.content;
  if (typeof content !== 'string' || content.length === 0) {
    return { ok: false, error: SummaryError.INVALID_RESPONSE };
  }
  return { ok: true, text: content };
}

/**
 * The LLM connector. It uses the OpenAI Chat Completions format.
 * It is the only code that reads `LLM_BASE_URL`, `LLM_API_KEY` and `LLM_MODEL`.
 */
@Injectable()
export class HttpLlmConnector implements LlmConnector {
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
    // R11.7: the record is stored before the request, so a call that does not end still counts
    // (R6.24). If the store fails, no request goes out.
    await insertLlmUsage({ knex: this.knex }, { calledAt: this.clock.now(), model: this.model });
    return this.send(request, signal);
  }

  private async send(request: LlmRequest, signal?: AbortSignal): Promise<LlmAnswer> {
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
        return { ok: false, error: SummaryError.ERROR };
      }
      return readCompletion(body);
    } catch {
      const error =
        timeout.aborted && signal?.aborted !== true ? SummaryError.TIMEOUT : SummaryError.ERROR;
      return { ok: false, error };
    }
  }
}
