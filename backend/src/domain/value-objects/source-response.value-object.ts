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
    }
  | { readonly kind: typeof SourceResponseKind.TIMEOUT }
  | { readonly kind: typeof SourceResponseKind.NETWORK };
