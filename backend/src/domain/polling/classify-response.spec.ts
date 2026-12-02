import type { Listing, PollResult, PriceDetail, SourceResponse } from '../value-objects';
import { classifyResponse, retryAfterMs } from './classify-response';

const answer = (status: number, body: string): SourceResponse => ({
  kind: 'ANSWER',
  status,
  body,
  retryAfter: null,
});
const json = (status: number, value: unknown): SourceResponse =>
  answer(status, JSON.stringify(value));

const FULL = {
  title: 'Acme CRM',
  tagline: 'Simple CRM for small teams',
  price: 'USD 29 per month',
  description: 'Track leads and deals in one place.',
};

const PRICE: PriceDetail = {
  originalText: 'USD 29 per month',
  amountCents: 2900,
  currency: 'USD',
  period: 'MONTH',
};

const LISTING: Listing = {
  title: 'Acme CRM',
  tagline: 'Simple CRM for small teams',
  price: PRICE,
  description: 'Track leads and deals in one place.',
};

const OK_RESULT: PollResult = { status: 'OK', listing: LISTING };

describe('classifyResponse (R3.1, R3.2, R4.1)', () => {
  describe('OK: status 200, a JSON object, four present fields', () => {
    it('gives the four normalised fields and the price detail', () => {
      expect(classifyResponse(json(200, FULL))).toEqual(OK_RESULT);
    });

    it('ignores extra fields (R4.1)', () => {
      const body = { ...FULL, id: 'acme-crm', updatedAt: '2026-09-10', rating: 4.5, tags: ['crm'] };

      expect(classifyResponse(json(200, body))).toEqual(OK_RESULT);
    });

    it('ignores the order of the fields (R4.1)', () => {
      const body = {
        description: FULL.description,
        price: FULL.price,
        extra: true,
        tagline: FULL.tagline,
        title: FULL.title,
      };

      expect(classifyResponse(json(200, body))).toEqual(OK_RESULT);
    });

    it('normalises each field (R4.2) and keeps uppercase and lowercase letters (R4.11)', () => {
      const body = {
        title: '  ACME&nbsp;CRM ',
        tagline: 'Leads &amp;\n deals',
        price: ' $29&nbsp;/&nbsp;mo ',
        description: 'Track  leads.\r\n',
      };

      expect(classifyResponse(json(200, body))).toEqual({
        status: 'OK',
        listing: {
          title: 'ACME CRM',
          tagline: 'Leads & deals',
          price: { originalText: '$29 / mo', amountCents: 2900, currency: 'USD', period: 'MONTH' },
          description: 'Track leads.',
        },
      });
    });

    it('accepts a price that is not a parsed price (R4.6)', () => {
      expect(classifyResponse(json(200, { ...FULL, price: 'Contact us' }))).toEqual({
        status: 'OK',
        listing: {
          ...LISTING,
          price: { originalText: 'Contact us', amountCents: null, currency: null, period: null },
        },
      });
    });

    it('accepts whitespace around the JSON text', () => {
      expect(classifyResponse(answer(200, `\n ${JSON.stringify(FULL)} \n`))).toEqual(OK_RESULT);
    });
  });

  describe('INCOMPLETE: status 200, a JSON object, one or more fields that are not present', () => {
    const withTitle = (title: unknown): unknown => ({ ...FULL, title });
    const withoutTitle = (): unknown => ({
      tagline: FULL.tagline,
      price: FULL.price,
      description: FULL.description,
    });
    const titleMissing: PollResult = {
      status: 'INCOMPLETE',
      listing: { ...LISTING, title: null },
    };

    it.each([
      ['missing', withoutTitle()],
      ['an empty text', withTitle('')],
      ['a text of spaces only', withTitle('   ')],
      ['a text of &nbsp; only', withTitle('&nbsp;')],
      ['null', withTitle(null)],
      ['a number', withTitle(42)],
      ['true', withTitle(true)],
      ['an object', withTitle({ text: 'Acme CRM' })],
      ['a list', withTitle(['Acme CRM'])],
    ])('one field is %s: the other fields keep their values', (_name, body) => {
      expect(classifyResponse(json(200, body))).toEqual(titleMissing);
    });

    it.each(['title', 'tagline', 'description'] as const)('%s is null', (field) => {
      expect(classifyResponse(json(200, { ...FULL, [field]: null }))).toEqual({
        status: 'INCOMPLETE',
        listing: { ...LISTING, [field]: null },
      });
    });

    it('price is a number: the price is null, with no price detail', () => {
      expect(classifyResponse(json(200, { ...FULL, price: 29 }))).toEqual({
        status: 'INCOMPLETE',
        listing: { ...LISTING, price: null },
      });
    });

    it('two fields are not present', () => {
      expect(classifyResponse(json(200, { ...FULL, tagline: '', price: null }))).toEqual({
        status: 'INCOMPLETE',
        listing: { ...LISTING, tagline: null, price: null },
      });
    });

    it('an object with none of the four fields', () => {
      const allNull = { title: null, tagline: null, price: null, description: null };

      expect(classifyResponse(json(200, {}))).toEqual({ status: 'INCOMPLETE', listing: allNull });
      expect(classifyResponse(json(200, { error: 'no data' }))).toEqual({
        status: 'INCOMPLETE',
        listing: allNull,
      });
    });
  });

  describe('NOT_LISTED: status 404', () => {
    it.each([
      ['a JSON body', JSON.stringify({ error: 'not found' })],
      ['an empty body', ''],
      ['an HTML body', '<html><body>Not Found</body></html>'],
      ['a body that is a full listing', JSON.stringify(FULL)],
    ])('with %s', (_name, body) => {
      expect(classifyResponse(answer(404, body))).toEqual({ status: 'NOT_LISTED' });
    });
  });

  describe('FAILED (R3.2)', () => {
    it.each<[string, SourceResponse, string]>([
      ['a timeout', { kind: 'TIMEOUT' }, 'TIMEOUT'],
      ['a closed connection', { kind: 'NETWORK' }, 'NETWORK'],
      ['500 with JSON', json(500, { error: 'internal' }), 'HTTP_ERROR'],
      ['500 with a full listing', json(500, FULL), 'HTTP_ERROR'],
      ['502 with HTML', answer(502, '<html><body>Bad Gateway</body></html>'), 'HTTP_ERROR'],
      ['503 with an empty body', answer(503, ''), 'HTTP_ERROR'],
      ['201 with a full listing', json(201, FULL), 'HTTP_ERROR'],
      ['204', answer(204, ''), 'HTTP_ERROR'],
      ['301', answer(301, ''), 'HTTP_ERROR'],
      ['400', json(400, { error: 'bad request' }), 'HTTP_ERROR'],
      ['403', answer(403, 'Forbidden'), 'HTTP_ERROR'],
      ['200 with a body that is not JSON', answer(200, '<html>OK</html>'), 'INVALID_BODY'],
      ['200 with JSON that stops early', answer(200, '{"title": "Acme CRM", "tag'), 'INVALID_BODY'],
      ['200 with an empty body', answer(200, ''), 'INVALID_BODY'],
      ['200 with a JSON list', json(200, [FULL]), 'INVALID_BODY'],
      ['200 with an empty JSON list', json(200, []), 'INVALID_BODY'],
      ['200 with JSON null', answer(200, 'null'), 'INVALID_BODY'],
      ['200 with a JSON text', json(200, 'Acme CRM'), 'INVALID_BODY'],
      ['200 with a JSON number', answer(200, '42'), 'INVALID_BODY'],
      ['200 with JSON true', answer(200, 'true'), 'INVALID_BODY'],
    ])('%s gives %3$s', (_name, response, error) => {
      expect(classifyResponse(response)).toEqual({ status: 'FAILED', error });
    });
  });

  it('refuses status 429, because a 429 answer is not a poll (R2.7)', () => {
    expect(() => classifyResponse(answer(429, ''))).toThrow(RangeError);
  });
});

describe('retryAfterMs (R2.5, R2.6)', () => {
  it.each([
    ['2', 2000],
    ['1', 1000],
    ['30', 30_000],
    ['1.5', 1500],
    ['0.25', 250],
    [' 3 ', 3000],
  ])('a positive number %p gives that number of seconds', (header, expected) => {
    expect(retryAfterMs(header)).toBe(expected);
  });

  it.each([
    ['a missing header', null],
    ['an empty text', ''],
    ['0', '0'],
    ['a negative number', '-5'],
    ['a word', 'soon'],
    ['a number with a unit', '2s'],
    ['a date', 'Thu, 10 Sep 2026 12:00:02 GMT'],
    ['Infinity', 'Infinity'],
    ['NaN', 'NaN'],
    ['a hexadecimal number', '0x10'],
  ])('%s gives 1 second', (_name, header) => {
    expect(retryAfterMs(header)).toBe(1000);
  });
});
