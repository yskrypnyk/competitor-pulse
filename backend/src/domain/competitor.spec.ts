import { validateCompetitorId, changedInLast24Hours } from './competitor';

describe('validateCompetitorId (R1.2 to R1.4)', () => {
  describe('valid', () => {
    it.each([
      ['a usual id', 'acme-crm', 'acme-crm'],
      ['one character', 'a', 'a'],
      ['a digit as the first character', '9lives', '9lives'],
      ['a point, an underscore and a hyphen', 'acme.crm_v2-eu', 'acme.crm_v2-eu'],
      ['64 characters', 'a'.repeat(64), 'a'.repeat(64)],
      ['spaces at the ends', '  acme-crm  ', 'acme-crm'],
      ['a tab and a line end at the ends', '\tacme-crm\n', 'acme-crm'],
      ['a no-break space at the ends', ' acme-crm ', 'acme-crm'],
      ['64 characters with whitespace at the ends', ` ${'a'.repeat(64)} `, 'a'.repeat(64)],
    ])('%s', (_name, input, id) => {
      expect(validateCompetitorId(input)).toEqual({ valid: true, id });
    });
  });

  describe('not valid', () => {
    it.each([
      ['an uppercase letter', 'Acme-crm'],
      ['an uppercase letter that is not the first character', 'acme-CRM'],
      ['an empty text', ''],
      ['a text of whitespace only', '   '],
      ['65 characters', 'a'.repeat(65)],
      ['a first character that is a hyphen', '-acme'],
      ['a first character that is a point', '.acme'],
      ['a first character that is an underscore', '_acme'],
      ['a space in the id', 'acme crm'],
      ['a slash', 'acme/crm'],
      ['a letter that is not a to z', 'acmé'],
      ['a line end in the id', 'acme\ncrm'],
      ['a second line after a valid id', 'acme-crm\n\nx'],
      ['a number', 42],
      ['null', null],
      ['a missing value', undefined],
      ['a list', ['acme-crm']],
      ['an object', { id: 'acme-crm' }],
      ['true', true],
    ])('%s', (_name, input) => {
      expect(validateCompetitorId(input)).toEqual({ valid: false });
    });
  });
});

const NOW = new Date('2026-09-10T12:00:00.000Z');
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const before = (ms: number): Date => new Date(NOW.getTime() - ms);

describe('changedInLast24Hours (R8.2)', () => {
  it.each([
    ['no change', null, false],
    ['a change at the time of the request', before(0), true],
    ['a change 1 minute before', before(MINUTE), true],
    ['a change 23 hours 59 minutes before', before(24 * HOUR - MINUTE), true],
    ['a change 1 millisecond less than 24 hours before', before(24 * HOUR - 1), true],
    ['a change 24 hours before', before(24 * HOUR), false],
    ['a change 24 hours 1 minute before', before(24 * HOUR + MINUTE), false],
    ['a change 90 days before', before(90 * 24 * HOUR), false],
  ])('%s', (_name, lastChangedAt, expected) => {
    expect(changedInLast24Hours(lastChangedAt, NOW)).toBe(expected);
  });
});
