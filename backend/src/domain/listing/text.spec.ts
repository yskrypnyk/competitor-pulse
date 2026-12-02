import { normaliseText, textsEqual } from './text';

describe('normaliseText (R4.2)', () => {
  describe('a present field', () => {
    it.each([
      ['a text with nothing to change', 'Acme CRM', 'Acme CRM'],
      ['&amp;', 'Leads &amp; deals', 'Leads & deals'],
      ['&nbsp; between words', 'Simple&nbsp;CRM', 'Simple CRM'],
      ['&nbsp; and a space', 'Simple&nbsp; CRM', 'Simple CRM'],
      ['&nbsp; at the ends', '&nbsp;Simple CRM&nbsp;', 'Simple CRM'],
      ['a no-break space character', 'Simple CRM', 'Simple CRM'],
      ['a numeric entity', 'Caf&#233; &#x26; bar', 'Café & bar'],
      ['&lt; and &gt; and &quot;', '&lt;b&gt; &quot;x&quot;', '<b> "x"'],
      ['two spaces', 'Simple  CRM', 'Simple CRM'],
      ['a line end', 'Simple\nCRM', 'Simple CRM'],
      ['a Windows line end and a tab', 'Simple\r\n\tCRM', 'Simple CRM'],
      ['spaces at the ends', '  Simple CRM  ', 'Simple CRM'],
      ['line ends at the ends', '\nSimple CRM\n', 'Simple CRM'],
      ['uppercase and lowercase letters stay (R4.11)', 'ACME crm', 'ACME crm'],
      ['an entity that does not exist stays', 'A &zzz; B', 'A &zzz; B'],
      ['an ampersand that is not an entity stays', 'R&D & more', 'R&D & more'],
      ['a price text', ' $29&nbsp;/&nbsp;mo ', '$29 / mo'],
    ])('%s', (_name, input, expected) => {
      expect(normaliseText(input)).toBe(expected);
    });

    it('decodes entities one time only', () => {
      expect(normaliseText('&amp;nbsp;')).toBe('&nbsp;');
      expect(normaliseText('a&amp;amp;b')).toBe('a&amp;b');
    });
  });

  describe('not a present field', () => {
    it.each([
      ['a number', 29],
      ['null', null],
      ['a missing value', undefined],
      ['true', true],
      ['an object', { text: 'Acme' }],
      ['a list', ['Acme']],
      ['an empty text', ''],
      ['a text of spaces only', '   '],
      ['a text of line ends and tabs only', '\n\t\r\n'],
      ['a text of &nbsp; only', '&nbsp;&nbsp;'],
      ['a text of no-break spaces only', '  '],
    ])('%s', (_name, input) => {
      expect(normaliseText(input)).toBeNull();
    });
  });
});

describe('textsEqual (R4.9, R4.12)', () => {
  it.each([
    ['the same text', 'Acme CRM', 'Acme CRM'],
    ['a difference in uppercase and lowercase only', 'Acme CRM', 'ACME crm'],
    ['letters that are not a to z', 'Café ÉTÉ', 'CAFÉ été'],
    ['two empty texts', '', ''],
  ])('equal: %s', (_name, a, b) => {
    expect(textsEqual(a, b)).toBe(true);
    expect(textsEqual(b, a)).toBe(true);
  });

  it.each([
    ['a different word', 'Simple CRM for small teams', 'Simple CRM for all teams'],
    ['one more character', 'Acme CRM', 'Acme CRM.'],
    ['a different accent', 'Cafe', 'Café'],
    ['a space in a different position', 'AcmeCRM', 'Acme CRM'],
  ])('not equal: %s', (_name, a, b) => {
    expect(textsEqual(a, b)).toBe(false);
    expect(textsEqual(b, a)).toBe(false);
  });
});
