import type { LlmOperation, SummaryError } from '../enums';

/** The input of one LLM call (R11.2). */
export interface LlmRequest {
  readonly operation: LlmOperation;
  /** The instructions for the LLM (R6.9a). */
  readonly system: string;
  /** The data of the call (R6.9). */
  readonly user: string;
  /** The number of snapshots in the batch (R11.2a). The usage record stores it (R11.6). */
  readonly itemCount: number;
}

/** The result of one LLM call: the answer text, or one error of R6.12. */
export type LlmAnswer =
  | { readonly ok: true; readonly text: string }
  | { readonly ok: false; readonly error: SummaryError };

/**
 * The one way to the LLM (R11.1, R11.2). It does not know about batches (R11.2a).
 * Each call stores one usage record (R11.6, R11.7).
 */
export interface LlmConnector {
  /**
   * Makes one LLM call. It does not throw for a failed call: a timeout, a failed connection
   * and an answer that is not usable are results.
   * When `signal` aborts, the call stops and the usage record keeps `result` `null` (R6.24).
   */
  complete(request: LlmRequest, signal?: AbortSignal): Promise<LlmAnswer>;
}

/** Injection token for the `LlmConnector`. */
export const LLM_CONNECTOR = Symbol('LLM_CONNECTOR');
