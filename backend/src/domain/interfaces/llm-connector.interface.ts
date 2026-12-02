import type { SummaryError } from '../enums';

export interface LlmRequest {
  readonly system: string;
  readonly user: string;
}

/** The result of one LLM call: the answer text, or one error of R6.12. */
export type LlmAnswer =
  | { readonly ok: true; readonly text: string }
  | { readonly ok: false; readonly error: SummaryError };

/**
 * The one way to the LLM. It does not know about summaries.
 * Each call stores one usage record.
 */
export interface LlmConnector {
  /**
   * Makes one LLM call. It does not throw for a failed call: a timeout, a failed connection
   * and an answer that is not usable are results.
   * When `signal` aborts, the call stops. Its usage record stays and counts (R6.24).
   */
  complete(request: LlmRequest, signal?: AbortSignal): Promise<LlmAnswer>;
}

/** Injection token for the `LlmConnector`. */
export const LLM_CONNECTOR = Symbol('LLM_CONNECTOR');
