import type { PricePeriod } from '../enums';

/**
 * The typed form of a price (R4.3).
 *
 * - Parsed price: `amountCents` is more than 0, and `currency` and `period` are set.
 * - Free price: `amountCents` is 0, and `currency` and `period` are `null` (R4.5).
 * - All other prices: the three values are `null` (R4.6).
 */
export interface PriceDetail {
  /** The price text after the normalisation of R4.2. */
  readonly originalText: string;
  /** The amount multiplied by 100. The maximum is 2,147,483,647 (R4.6a). */
  readonly amountCents: number | null;
  /** Three uppercase letters, for example `USD`. */
  readonly currency: string | null;
  readonly period: PricePeriod | null;
}
