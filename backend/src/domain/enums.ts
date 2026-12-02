/**
 * The enum-like values of the specification.
 * Each one is an object of UPPER_SNAKE_CASE names and a type of its values.
 * Each one has the same values as a `CHECK` constraint in the database migration.
 */

/** The `from` and `to` values of an `availability` change list entry. */
export const Availability = {
  LISTED: 'LISTED',
  NOT_LISTED: 'NOT_LISTED',
} as const;

export type Availability = (typeof Availability)[keyof typeof Availability];

/** The `field` of a change list entry. The values are the names in the API. */
export const ChangeField = {
  TITLE: 'title',
  TAGLINE: 'tagline',
  PRICE: 'price',
  DESCRIPTION: 'description',
  AVAILABILITY: 'availability',
} as const;

export type ChangeField = (typeof ChangeField)[keyof typeof ChangeField];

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

/** The error of an LLM call, and of a `FAILED` summary. */
export const SummaryError = {
  TIMEOUT: 'TIMEOUT',
  ERROR: 'ERROR',
  INVALID_RESPONSE: 'INVALID_RESPONSE',
} as const;

export type SummaryError = (typeof SummaryError)[keyof typeof SummaryError];

export const PollError = {
  TIMEOUT: 'TIMEOUT',
  NETWORK: 'NETWORK',
  HTTP_ERROR: 'HTTP_ERROR',
  INVALID_BODY: 'INVALID_BODY',
} as const;

export type PollError = (typeof PollError)[keyof typeof PollError];

export const PollStatus = {
  OK: 'OK',
  INCOMPLETE: 'INCOMPLETE',
  NOT_LISTED: 'NOT_LISTED',
  FAILED: 'FAILED',
} as const;

export type PollStatus = (typeof PollStatus)[keyof typeof PollStatus];

export const PricePeriod = {
  MONTH: 'MONTH',
  YEAR: 'YEAR',
  SEAT_MONTH: 'SEAT_MONTH',
  SEAT_YEAR: 'SEAT_YEAR',
} as const;

export type PricePeriod = (typeof PricePeriod)[keyof typeof PricePeriod];

/** How one HTTP request to the source ended. */
export const SourceResponseKind = {
  /** The source sent a complete answer. */
  ANSWER: 'ANSWER',
  /** No complete answer in `SOURCE_TIMEOUT_MS`. */
  TIMEOUT: 'TIMEOUT',
  /** The connection failed or closed before the answer was complete. */
  NETWORK: 'NETWORK',
} as const;

export type SourceResponseKind = (typeof SourceResponseKind)[keyof typeof SourceResponseKind];

export const SummaryStatus = {
  NOT_NEEDED: 'NOT_NEEDED',
  PENDING: 'PENDING',
  READY: 'READY',
  FAILED: 'FAILED',
  CAP_REACHED: 'CAP_REACHED',
} as const;

export type SummaryStatus = (typeof SummaryStatus)[keyof typeof SummaryStatus];
