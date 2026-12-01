import { SummaryError } from './summary-error.enum';

/** The result of an LLM call in its usage record (R11.6): `OK`, or the error from R6.12. */
export const LlmResult = {
  OK: 'OK',
  ...SummaryError,
} as const;

export type LlmResult = (typeof LlmResult)[keyof typeof LlmResult];
