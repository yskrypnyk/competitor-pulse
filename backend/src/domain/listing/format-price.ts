import { PricePeriod } from '../enums';
import type { PriceDetail } from '../value-objects/price-detail.value-object';

const SYMBOL_OF_CURRENCY: Readonly<Record<string, string>> = { USD: '$', EUR: '€', GBP: '£' };

const SHORT_PERIOD: Readonly<Record<PricePeriod, string>> = {
  [PricePeriod.MONTH]: '/mo',
  [PricePeriod.YEAR]: '/yr',
  [PricePeriod.SEAT_MONTH]: '/seat/mo',
  [PricePeriod.SEAT_YEAR]: '/seat/yr',
};

/** No decimals for a whole number, two decimals for all other amounts. No thousands separator. */
function formatAmount(amountCents: number): string {
  const whole = Math.trunc(amountCents / 100);
  const cents = amountCents % 100;
  return cents === 0 ? String(whole) : `${whole}.${String(cents).padStart(2, '0')}`;
}

/**
 * Gives the price text that a snapshot and a change list show (R4.8).
 * Thus two formats of one price give the same text.
 */
export function formatPrice(detail: PriceDetail): string {
  const { amountCents, currency, period } = detail;
  if (amountCents === 0) {
    return 'Free';
  }
  if (amountCents === null || currency === null || period === null) {
    return detail.originalText;
  }
  // A currency with no symbol uses its code and a space, for example `CHF 29/mo`.
  const prefix = SYMBOL_OF_CURRENCY[currency] ?? `${currency} `;
  return `${prefix}${formatAmount(amountCents)}${SHORT_PERIOD[period]}`;
}
