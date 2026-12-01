import { textsEqual } from './texts-equal';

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
