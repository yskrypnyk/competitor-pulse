import type { PriceDetail } from './price-detail.value-object';

/** A listing with four present fields, after the normalisation of R4.2. */
export interface Listing {
  readonly title: string;
  readonly tagline: string;
  readonly price: PriceDetail;
  readonly description: string;
}
