import { parsePrice } from './parse-price';
import { pricesEqual } from './prices-equal';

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
