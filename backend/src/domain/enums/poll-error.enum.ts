/** The error of a `FAILED` snapshot (R3.2). */
export const PollError = {
  TIMEOUT: 'TIMEOUT',
  NETWORK: 'NETWORK',
  HTTP_ERROR: 'HTTP_ERROR',
  INVALID_BODY: 'INVALID_BODY',
} as const;

export type PollError = (typeof PollError)[keyof typeof PollError];
