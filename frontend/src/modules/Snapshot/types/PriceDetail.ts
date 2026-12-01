import type { PricePeriod } from '../enums/PricePeriod';

/** The typed form of a price (R4.3). */
export interface PriceDetail {
  readonly originalText: string;
  /** The amount multiplied by 100, or `null` if the price is not a parsed price. */
  readonly amountCents: number | null;
  readonly currency: string | null;
  readonly period: PricePeriod | null;
}
