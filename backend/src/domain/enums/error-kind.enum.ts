/** Why the service refuses a request. The API gives each kind one HTTP status. */
export const ErrorKind = {
  /** A value of the request is not valid. */
  INVALID_INPUT: 'INVALID_INPUT',
  /** The request names a thing that the system does not have. */
  NOT_FOUND: 'NOT_FOUND',
  /** The request is not possible with the stored data. */
  CONFLICT: 'CONFLICT',
} as const;

export type ErrorKind = (typeof ErrorKind)[keyof typeof ErrorKind];
