/** The operation name of an LLM call (R11.6). This build has one operation. */
export const LlmOperation = {
  CHANGE_SUMMARY: 'CHANGE_SUMMARY',
} as const;

export type LlmOperation = (typeof LlmOperation)[keyof typeof LlmOperation];
