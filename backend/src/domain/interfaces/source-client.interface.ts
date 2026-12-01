import type { SourceResponse } from '../value-objects/source-response.value-object';

/** The connection to the source (R2.13). */
export interface SourceClient {
  /**
   * Sends one `GET /listings/:id` request and gives its result as a plain value.
   * It does not throw: a timeout and a failed connection are results (R3.2).
   * When `signal` aborts, the request stops and the result is a failed connection.
   */
  fetchListing(publicId: string, signal?: AbortSignal): Promise<SourceResponse>;
}

/** Injection token for the `SourceClient`. */
export const SOURCE_CLIENT = Symbol('SOURCE_CLIENT');
