import { parseSummaryAnswer } from './parse-summary-answer';

describe('parseSummaryAnswer (R6.14, R6.18, R6.19)', () => {
  it('gives the answer text as the summary of the snapshot (R6.14)', () => {
    expect(parseSummaryAnswer('Price dropped from $39/mo to $29/mo.')).toEqual({
      ok: true,
      summary: 'Price dropped from $39/mo to $29/mo.',
    });
  });

  it('removes whitespace at the start and the end (R6.18)', () => {
    expect(parseSummaryAnswer('  \n Price dropped. \t\n')).toEqual({
      ok: true,
      summary: 'Price dropped.',
    });
  });

  it.each([
    ['an empty text', ''],
    ['a text of whitespace only', ' \n\t '],
  ])('gives INVALID_RESPONSE for %s', (_name, text) => {
    expect(parseSummaryAnswer(text)).toEqual({ ok: false, error: 'INVALID_RESPONSE' });
  });

  it('accepts 600 characters', () => {
    const text = 'a'.repeat(600);

    expect(parseSummaryAnswer(text)).toEqual({ ok: true, summary: text });
  });

  it('gives INVALID_RESPONSE for 601 characters', () => {
    expect(parseSummaryAnswer('a'.repeat(601))).toEqual({ ok: false, error: 'INVALID_RESPONSE' });
  });

  it('counts the characters after the whitespace at the ends is removed', () => {
    const text = `  ${'a'.repeat(600)}  `;

    expect(parseSummaryAnswer(text)).toEqual({ ok: true, summary: 'a'.repeat(600) });
  });
});
