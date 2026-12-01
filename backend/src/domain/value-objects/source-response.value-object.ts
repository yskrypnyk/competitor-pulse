import type { SourceResponseKind } from '../enums';

/**
 * The result of one HTTP request to the source, as a plain value.
 * The source client makes it. `classifyResponse` reads it.
 */
export type SourceResponse =
  | {
      readonly kind: typeof SourceResponseKind.ANSWER;
      /** The HTTP status. */
      readonly status: number;
      /** The full body text. */
      readonly body: string;
      /** The value of the `Retry-After` header, or `null` if the answer has none (R2.5, R2.6). */
      readonly retryAfter: string | null;
    }
  | { readonly kind: typeof SourceResponseKind.TIMEOUT }
  | { readonly kind: typeof SourceResponseKind.NETWORK };
