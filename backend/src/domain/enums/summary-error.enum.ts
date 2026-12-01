/** The error of an LLM call, and of a `FAILED` summary (R6.12). */
export const SummaryError = {
  TIMEOUT: 'TIMEOUT',
  ERROR: 'ERROR',
  INVALID_RESPONSE: 'INVALID_RESPONSE',
} as const;

export type SummaryError = (typeof SummaryError)[keyof typeof SummaryError];
