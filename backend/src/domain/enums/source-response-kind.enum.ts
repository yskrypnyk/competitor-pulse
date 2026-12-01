/** How one HTTP request to the source ended. */
export const SourceResponseKind = {
  /** The source sent a complete answer. */
  ANSWER: 'ANSWER',
  /** No complete answer in `SOURCE_TIMEOUT_MS` (R2.8). */
  TIMEOUT: 'TIMEOUT',
  /** The connection failed or closed before the answer was complete. */
  NETWORK: 'NETWORK',
} as const;

export type SourceResponseKind = (typeof SourceResponseKind)[keyof typeof SourceResponseKind];
