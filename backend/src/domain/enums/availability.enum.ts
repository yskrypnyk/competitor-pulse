/** The `from` and `to` values of an `availability` change list entry (R5.3). */
export const Availability = {
  LISTED: 'LISTED',
  NOT_LISTED: 'NOT_LISTED',
} as const;

export type Availability = (typeof Availability)[keyof typeof Availability];
