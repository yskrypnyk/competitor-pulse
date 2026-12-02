import { PricePeriod } from '../enums';
import type { PriceDetail } from '../value-objects';

/** R4.6a: the largest amount that the database column holds. */
const MAX_AMOUNT_CENTS = 2_147_483_647n;

/** R4.5, condition 1. */
const FREE_TEXTS: readonly string[] = ['free', 'free forever'];

const CURRENCY_OF_SYMBOL: Readonly<Record<string, string>> = { $: 'USD', '€': 'EUR', '£': 'GBP' };

/**
 * The full price text in lowercase (R4.4): currency, amount, period, in this order.
 * Spaces between the parts are optional. The period is optional here, because a free price
 * can have none (R4.5).
 *
 * - Currency: one of the three symbols, or three letters.
 * - Amount: digits, or groups of three digits after a comma, then a point and one or two decimals.
 * - Period: a slash form (`/mo`, `/ month`, `/seat/yr`) or a word form (`per seat per year`).
 */
const PRICE_PATTERN = new RegExp(
  [
    '^',
    '(?<currency>[$€£]|[a-z]{3})',
    ' ?',
    '(?<whole>\\d{1,3}(?:,\\d{3})+|\\d+)',
    '(?:\\.(?<decimals>\\d{1,2}))?',
    ' ?',
    '(?:',
    '/ ?(?<slashSeat>seat ?/ ?)?(?<slashUnit>mo|month|yr|year)',
    '|',
    'per (?<wordSeat>seat per )?(?<wordUnit>month|year)',
    ')?',
    '$',
  ].join(''),
);

const NOT_PARSED = { amountCents: null, currency: null, period: null } as const;
const FREE = { amountCents: 0, currency: null, period: null } as const;

function periodOf(unit: string, forEachSeat: boolean): PricePeriod {
  if (unit === 'mo' || unit === 'month') {
    return forEachSeat ? PricePeriod.SEAT_MONTH : PricePeriod.MONTH;
  }
  return forEachSeat ? PricePeriod.SEAT_YEAR : PricePeriod.YEAR;
}

/**
 * Gives the price detail of a normalised price text (R4.3 to R4.7).
 * A text that is not a parsed price and not a free price gives three `null` values.
 * This function does not throw: a price never causes a poll to fail (R4.6a).
 */
export function parsePrice(originalText: string): PriceDetail {
  // The lowercase copy is for the comparison only. The detail keeps the text of the source (R4.11).
  const text = originalText.toLowerCase();
  if (FREE_TEXTS.includes(text)) {
    return { originalText, ...FREE };
  }

  const groups = PRICE_PATTERN.exec(text)?.groups;
  const currencyText = groups?.currency;
  const whole = groups?.whole;
  if (currencyText === undefined || whole === undefined) {
    return { originalText, ...NOT_PARSED };
  }

  // R4.7: the cents come from the digits. `19.5` gives the digits `1950`. No floating-point number.
  const amountCents = BigInt(whole.replaceAll(',', '') + (groups?.decimals ?? '').padEnd(2, '0'));
  if (amountCents === 0n) {
    // R4.5, condition 2: a currency and an amount of 0, with or without a period.
    return { originalText, ...FREE };
  }

  const unit = groups?.slashUnit ?? groups?.wordUnit;
  if (unit === undefined || amountCents > MAX_AMOUNT_CENTS) {
    return { originalText, ...NOT_PARSED };
  }

  const forEachSeat = groups?.slashSeat !== undefined || groups?.wordSeat !== undefined;
  return {
    originalText,
    amountCents: Number(amountCents),
    currency: CURRENCY_OF_SYMBOL[currencyText] ?? currencyText.toUpperCase(),
    period: periodOf(unit, forEachSeat),
  };
}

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
