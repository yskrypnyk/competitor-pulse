/** The error of a `FAILED` snapshot (R3.2). */
export enum PollError {
  TIMEOUT = 'TIMEOUT',
  NETWORK = 'NETWORK',
  HTTP_ERROR = 'HTTP_ERROR',
  INVALID_BODY = 'INVALID_BODY',
}
