/** The status of a snapshot (R3.1). */
export const PollStatus = {
  OK: 'OK',
  INCOMPLETE: 'INCOMPLETE',
  NOT_LISTED: 'NOT_LISTED',
  FAILED: 'FAILED',
} as const;

export type PollStatus = (typeof PollStatus)[keyof typeof PollStatus];
