import type { PriceDetail } from './price-detail.value-object';

/**
 * The fields of an `INCOMPLETE` poll (R3.1).
 * A present field has its normalised value. A field that is not a present field is `null`.
 */
export interface PartialListing {
  readonly title: string | null;
  readonly tagline: string | null;
  readonly price: PriceDetail | null;
  readonly description: string | null;
}
