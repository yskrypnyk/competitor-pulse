import type { PriceDetail } from '../value-objects';
import { parsePrice, pricesEqual } from './parse-price';

type Parts = Omit<PriceDetail, 'originalText'>;

const parsed = (amountCents: number, currency: string, period: PriceDetail['period']): Parts => ({
  amountCents,
  currency,
  period,
});
const FREE: Parts = { amountCents: 0, currency: null, period: null };
const NOT_PARSED: Parts = { amountCents: null, currency: null, period: null };

describe('parsePrice (R4.3 to R4.7)', () => {
  it('keeps the text as originalText, with its uppercase and lowercase letters (R4.11)', () => {
    expect(parsePrice('usd 29 PER Month').originalText).toBe('usd 29 PER Month');
    expect(parsePrice('FREE').originalText).toBe('FREE');
    expect(parsePrice('Contact us').originalText).toBe('Contact us');
  });

  describe('parsed prices (R4.4)', () => {
    it.each<[string, string, Parts]>([
      // The four formats of one price give the same detail.
      ['one price, format 1', '$29/mo', parsed(2900, 'USD', 'MONTH')],
      ['one price, format 2', '$29.00 / month', parsed(2900, 'USD', 'MONTH')],
      ['one price, format 3', 'USD 29 per month', parsed(2900, 'USD', 'MONTH')],
      ['one price, format 4', 'usd29.0/month', parsed(2900, 'USD', 'MONTH')],

      // The four periods, each with its three forms.
      ['MONTH: /mo', '$5/mo', parsed(500, 'USD', 'MONTH')],
      ['MONTH: / month', '$5 / month', parsed(500, 'USD', 'MONTH')],
      ['MONTH: per month', '$5 per month', parsed(500, 'USD', 'MONTH')],
      ['YEAR: /yr', '$5/yr', parsed(500, 'USD', 'YEAR')],
      ['YEAR: / year', '$5 / year', parsed(500, 'USD', 'YEAR')],
      ['YEAR: per year', '$5 per year', parsed(500, 'USD', 'YEAR')],
      ['SEAT_MONTH: /seat/mo', '$5/seat/mo', parsed(500, 'USD', 'SEAT_MONTH')],
      ['SEAT_MONTH: / seat / month', '$5 / seat / month', parsed(500, 'USD', 'SEAT_MONTH')],
      ['SEAT_MONTH: per seat per month', '$5 per seat per month', parsed(500, 'USD', 'SEAT_MONTH')],
      ['SEAT_YEAR: /seat/yr', '$5/seat/yr', parsed(500, 'USD', 'SEAT_YEAR')],
      ['SEAT_YEAR: / seat / year', '$5 / seat / year', parsed(500, 'USD', 'SEAT_YEAR')],
      ['SEAT_YEAR: per seat per year', '$5 per seat per year', parsed(500, 'USD', 'SEAT_YEAR')],

      // Spaces between the parts are optional.
      ['no space before "per"', '$5per month', parsed(500, 'USD', 'MONTH')],
      ['a space after the symbol', '$ 5/mo', parsed(500, 'USD', 'MONTH')],
      ['no space after a slash', '$5 /month', parsed(500, 'USD', 'MONTH')],
      ['a space after a slash, short form', '$5 / mo', parsed(500, 'USD', 'MONTH')],

      // Currencies.
      ['€', '€19.50/yr', parsed(1950, 'EUR', 'YEAR')],
      ['£', '£8/seat/mo', parsed(800, 'GBP', 'SEAT_MONTH')],
      ['a three-letter code', 'CHF 29/mo', parsed(2900, 'CHF', 'MONTH')],
      ['a three-letter code in lowercase', 'eur 29/mo', parsed(2900, 'EUR', 'MONTH')],
      ['a code and a symbol give the same currency', 'GBP 8/mo', parsed(800, 'GBP', 'MONTH')],

      // Amounts.
      ['a thousands separator', '$1,299.50/mo', parsed(129950, 'USD', 'MONTH')],
      ['two thousands separators', '$1,234,567/yr', parsed(123456700, 'USD', 'YEAR')],
      ['one decimal', '$19.5/mo', parsed(1950, 'USD', 'MONTH')],
      ['two decimals', '$19.50/mo', parsed(1950, 'USD', 'MONTH')],
      ['two decimals with a zero first', '$19.05/mo', parsed(1905, 'USD', 'MONTH')],
      ['less than 1', '$0.99/mo', parsed(99, 'USD', 'MONTH')],
      ['a zero before the amount', '$029/mo', parsed(2900, 'USD', 'MONTH')],
      // These amounts are not exact as floating-point numbers (R4.7).
      [
        'an amount that floating-point arithmetic gets wrong',
        '$1.15/mo',
        parsed(115, 'USD', 'MONTH'),
      ],
      ['a second such amount', '$4.35/mo', parsed(435, 'USD', 'MONTH')],
      ['a third such amount', '$8.2/mo', parsed(820, 'USD', 'MONTH')],
      ['uppercase letters in the period', '$29 PER MONTH', parsed(2900, 'USD', 'MONTH')],
    ])('%s: %s', (_name, text, parts) => {
      expect(parsePrice(text)).toEqual({ originalText: text, ...parts });
    });
  });

  describe('free prices (R4.5)', () => {
    it.each([
      'Free',
      'FREE',
      'free',
      'Free forever',
      'FREE FOREVER',
      '$0/mo',
      '$0',
      '$0.00',
      'USD 0.00 per month',
      '€0/seat/yr',
      '$0.0 / year',
      '$000/mo',
    ])('%s', (text) => {
      expect(parsePrice(text)).toEqual({ originalText: text, ...FREE });
    });
  });

  describe('prices that are not parsed (R4.6)', () => {
    it.each([
      ['other words before a price', 'Free trial, then $29/mo'],
      ['a word before the currency', 'From $29/mo'],
      ['a word after the period', '$29/mo billed yearly'],
      ['a period that is not one of the four', '$29/week'],
      ['no period', '$29'],
      ['no currency', '29/mo'],
      ['the amount before the currency', '29 USD/mo'],
      ['the currency after the period', '29/mo USD'],
      ['no currency and an amount of 0', '0/mo'],
      ['an amount of 0 with a period that is not one of the four', '$0/week'],
      ['no amount', '$/mo'],
      ['words only', 'Contact us'],
      ['a text that starts with "free"', 'Free plan'],
      ['three decimals', '$29.999/mo'],
      ['a decimal point with no decimals', '$29./mo'],
      ['a decimal point with no digits before it', '$.50/mo'],
      ['a comma as the decimal sign', '$29,50/mo'],
      ['a comma that is not a thousands separator', '$1,29/mo'],
      ['a comma at the end of the digits', '$1,/mo'],
      ['a negative amount', '$-29/mo'],
      ['a range', '$29-$49/mo'],
      ['a currency of two letters', 'US 29/mo'],
      ['a currency of four letters', 'USDT 29/mo'],
      ['two symbols', '$$29/mo'],
      ['"per" with no space before the period word', '$29 permonth'],
      ['the short period word after "per"', '$29 per mo'],
      ['an empty text', ''],
    ])('%s: %s', (_name, text) => {
      expect(parsePrice(text)).toEqual({ originalText: text, ...NOT_PARSED });
    });
  });

  describe('the maximum amount (R4.6a)', () => {
    it('parses 21474836.47, which is 2,147,483,647 cents', () => {
      expect(parsePrice('$21474836.47/mo')).toEqual({
        originalText: '$21474836.47/mo',
        ...parsed(2147483647, 'USD', 'MONTH'),
      });
      expect(parsePrice('$21,474,836.47/mo').amountCents).toBe(2147483647);
    });

    it.each([
      '$21474836.48/mo',
      '$21,474,836.48/mo',
      '$21474837/mo',
      '$99999999999999999999999999999999/mo',
    ])('does not parse %s, and does not fail', (text) => {
      expect(parsePrice(text)).toEqual({ originalText: text, ...NOT_PARSED });
    });
  });
});

const equal = (a: string, b: string): boolean => pricesEqual(parsePrice(a), parsePrice(b));

describe('pricesEqual (R4.10, R4.12)', () => {
  describe('equal', () => {
    it.each([
      ['two formats of one price', '$29/mo', 'USD 29 per month'],
      ['a third format of that price', '$29.00 / month', 'usd29/mo'],
      ['two formats of a price for each seat', '£8/seat/mo', 'GBP 8.00 per seat per month'],
      ['the same parsed text', '$29/mo', '$29/mo'],
      ['two free prices: a word and an amount of 0', 'Free', '$0/mo'],
      ['two free prices: two words', 'Free forever', 'FREE'],
      ['two free prices: two currencies', '$0/mo', '€0/yr'],
      ['two prices that are not parsed, with the same text', 'Contact us', 'Contact us'],
      ['two prices that are not parsed, uppercase and lowercase only', 'Contact us', 'CONTACT US'],
    ])('%s: %s and %s', (_name, a, b) => {
      expect(equal(a, b)).toBe(true);
      expect(equal(b, a)).toBe(true);
    });
  });

  describe('not equal', () => {
    it.each([
      ['a different amount', '$29/mo', '$39/mo'],
      ['a difference of one cent', '$29/mo', '$29.01/mo'],
      ['a different currency', '$29/mo', '€29/mo'],
      ['a different period', '$29/mo', '$29/yr'],
      ['a price for each seat and a price that is not', '$29/mo', '$29/seat/mo'],
      ['a parsed price and a price that is not parsed', '$29/mo', 'From $29/mo'],
      ['a parsed price and a free price', '$29/mo', 'Free'],
      ['a free price and a price that is not parsed', 'Free', 'Free plan'],
      ['two prices that are not parsed, with different texts', 'Contact us', 'Contact sales'],
      [
        'two prices that are not parsed, with the same amount',
        'From $29/mo',
        '$29/mo billed yearly',
      ],
    ])('%s: %s and %s', (_name, a, b) => {
      expect(equal(a, b)).toBe(false);
      expect(equal(b, a)).toBe(false);
    });
  });

  it('compares the typed values, not the original texts', () => {
    const a = { originalText: 'a', amountCents: 2900, currency: 'USD', period: 'MONTH' } as const;
    const b = { originalText: 'b', amountCents: 2900, currency: 'USD', period: 'MONTH' } as const;

    expect(pricesEqual(a, b)).toBe(true);
  });
});
