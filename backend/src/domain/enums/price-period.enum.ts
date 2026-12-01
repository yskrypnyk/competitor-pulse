/** The billing period of a price (R4.3). */
export const PricePeriod = {
  MONTH: 'MONTH',
  YEAR: 'YEAR',
  SEAT_MONTH: 'SEAT_MONTH',
  SEAT_YEAR: 'SEAT_YEAR',
} as const;

export type PricePeriod = (typeof PricePeriod)[keyof typeof PricePeriod];
