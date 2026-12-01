import type { PriceDetail } from '../value-objects/price-detail.value-object';
import { formatPrice } from './format-price';
import { parsePrice } from './parse-price';

const detail = (
  amountCents: number | null,
  currency: string | null,
  period: PriceDetail['period'],
  originalText = 'the original text',
): PriceDetail => ({ originalText, amountCents, currency, period });

describe('formatPrice (R4.8)', () => {
  describe('parsed prices', () => {
    it.each<[string, PriceDetail]>([
      ['$29/mo', detail(2900, 'USD', 'MONTH')],
      ['€19.50/yr', detail(1950, 'EUR', 'YEAR')],
      ['£8/seat/mo', detail(800, 'GBP', 'SEAT_MONTH')],
      ['$90/seat/yr', detail(9000, 'USD', 'SEAT_YEAR')],
      ['CHF 29/mo', detail(2900, 'CHF', 'MONTH')],
      ['CHF 29.90/seat/yr', detail(2990, 'CHF', 'SEAT_YEAR')],
      ['$19.05/mo', detail(1905, 'USD', 'MONTH')],
      ['$0.99/mo', detail(99, 'USD', 'MONTH')],
      ['$0.05/mo', detail(5, 'USD', 'MONTH')],
      ['$1299.50/mo', detail(129950, 'USD', 'MONTH')],
      ['$21474836.47/mo', detail(2147483647, 'USD', 'MONTH')],
    ])('%s', (expected, value) => {
      expect(formatPrice(value)).toBe(expected);
    });

    it('does not use the original text', () => {
      expect(formatPrice(parsePrice('USD 29.00 per month'))).toBe('$29/mo');
      expect(formatPrice(parsePrice('eur 19.5 / year'))).toBe('€19.50/yr');
      expect(formatPrice(parsePrice('gbp 8 per seat per month'))).toBe('£8/seat/mo');
    });
  });

  describe('free prices', () => {
    it.each(['Free', 'FREE', 'free forever', '$0/mo', 'USD 0.00 per month', '$0'])(
      '%s gives Free',
      (text) => {
        expect(formatPrice(parsePrice(text))).toBe('Free');
      },
    );
  });

  describe('all other prices', () => {
    it.each(['Contact us', 'From $29/mo', '$29/week', '$29', 'Free trial, then $29/mo'])(
      '%s gives the original text',
      (text) => {
        expect(formatPrice(parsePrice(text))).toBe(text);
      },
    );

    it('gives the original text for an amount that has no currency or no period', () => {
      expect(formatPrice(detail(2900, null, 'MONTH', '29/mo'))).toBe('29/mo');
      expect(formatPrice(detail(2900, 'USD', null, '$29'))).toBe('$29');
    });
  });
});
