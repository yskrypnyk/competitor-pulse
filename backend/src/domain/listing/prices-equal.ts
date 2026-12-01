import type { PriceDetail } from '../value-objects/price-detail.value-object';

/**
 * Compares two prices (R4.10).
 * Two typed prices are equal if their typed values are identical. Thus a different format of
 * the same price is not a change (R4.12). Two prices with no amount are equal if their texts
 * are equal without regard to uppercase and lowercase.
 */
export function pricesEqual(a: PriceDetail, b: PriceDetail): boolean {
  if (a.amountCents !== null && b.amountCents !== null) {
    return a.amountCents === b.amountCents && a.currency === b.currency && a.period === b.period;
  }
  if (a.amountCents === null && b.amountCents === null) {
    return a.originalText.toLowerCase() === b.originalText.toLowerCase();
  }
  return false;
}
