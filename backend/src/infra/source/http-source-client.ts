import { Inject, Injectable } from '@nestjs/common';
import { SourceResponseKind } from '../../domain/enums';
import { APP_CONFIG, type AppConfig } from '../../domain/interfaces/app-config.interface';
import type { SourceResponse } from '../../domain/value-objects';

/** The source over HTTP, at `SOURCE_BASE_URL`. */
@Injectable()
export class HttpSourceClient {
  private readonly baseUrl: string;
  private readonly timeoutMs: number;

  constructor(@Inject(APP_CONFIG) config: AppConfig) {
    this.baseUrl = config.sourceBaseUrl.replace(/\/+$/, '');
    this.timeoutMs = config.sourceTimeoutMs;
  }

  /**
   * Sends one `GET /listings/:id` request and gives its result as a plain value.
   * It does not throw: a timeout and a failed connection are results.
   * When `signal` aborts, the request stops and the result is a failed connection.
   */
  async fetchListing(publicId: string, signal?: AbortSignal): Promise<SourceResponse> {
    // R2.8: the timeout is for the complete answer, so it also stops a body that does not end.
    const timeout = AbortSignal.timeout(this.timeoutMs);
    const signals = signal === undefined ? timeout : AbortSignal.any([timeout, signal]);
    try {
      const response = await fetch(`${this.baseUrl}/listings/${encodeURIComponent(publicId)}`, {
        signal: signals,
        // A redirect is not a listing. Its status becomes an `HTTP_ERROR` (R3.2).
        redirect: 'manual',
        headers: { accept: 'application/json' },
      });
      const body = await response.text();
      return {
        kind: SourceResponseKind.ANSWER,
        status: response.status,
        body,
        retryAfter: response.headers.get('retry-after'),
      };
    } catch {
      // `fetch` rejects for the timeout, for a stop by the caller and for each connection failure.
      return timeout.aborted && signal?.aborted !== true
        ? { kind: SourceResponseKind.TIMEOUT }
        : { kind: SourceResponseKind.NETWORK };
    }
  }
}
