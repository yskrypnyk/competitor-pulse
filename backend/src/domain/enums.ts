/** Each enum has the same values as a `CHECK` constraint in the database migration. */

export const Availability = {
  LISTED: 'LISTED',
  NOT_LISTED: 'NOT_LISTED',
} as const;

export type Availability = (typeof Availability)[keyof typeof Availability];

/** The values are the field names in the API. */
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
  INVALID_INPUT: 'INVALID_INPUT',
  NOT_FOUND: 'NOT_FOUND',
  CONFLICT: 'CONFLICT',
} as const;

export type ErrorKind = (typeof ErrorKind)[keyof typeof ErrorKind];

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

export const SourceResponseKind = {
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
