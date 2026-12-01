import type { SummaryItem } from '../value-objects/summary-item.value-object';
import { parseSummaryAnswer } from './parse-summary-answer';

const ITEM: SummaryItem = {
  snapshotId: '358',
  competitorId: 'acme-crm',
  changes: [{ field: 'price', from: '$39/mo', to: '$29/mo' }],
};

describe('parseSummaryAnswer for a batch size of 1 (R6.14, R6.18, R6.19)', () => {
  it('gives the answer text as the summary of the one snapshot (R6.14)', () => {
    expect(parseSummaryAnswer('Price dropped from $39/mo to $29/mo.', [ITEM], 1)).toEqual([
      { snapshotId: '358', ok: true, summary: 'Price dropped from $39/mo to $29/mo.' },
    ]);
  });

  it('removes whitespace at the start and the end (R6.18)', () => {
    expect(parseSummaryAnswer('  \n Price dropped. \t\n', [ITEM], 1)).toEqual([
      { snapshotId: '358', ok: true, summary: 'Price dropped.' },
    ]);
  });

  it.each([
    ['an empty text', ''],
    ['a text of whitespace only', ' \n\t '],
  ])('gives INVALID_RESPONSE for %s', (_name, text) => {
    expect(parseSummaryAnswer(text, [ITEM], 1)).toEqual([
      { snapshotId: '358', ok: false, error: 'INVALID_RESPONSE' },
    ]);
  });

  it('accepts 600 characters', () => {
    const text = 'a'.repeat(600);

    expect(parseSummaryAnswer(text, [ITEM], 1)).toEqual([
      { snapshotId: '358', ok: true, summary: text },
    ]);
  });

  it('gives INVALID_RESPONSE for 601 characters', () => {
    expect(parseSummaryAnswer('a'.repeat(601), [ITEM], 1)).toEqual([
      { snapshotId: '358', ok: false, error: 'INVALID_RESPONSE' },
    ]);
  });

  it('counts the characters after the whitespace at the ends is removed', () => {
    const text = `  ${'a'.repeat(600)}  `;

    expect(parseSummaryAnswer(text, [ITEM], 1)).toEqual([
      { snapshotId: '358', ok: true, summary: 'a'.repeat(600) },
    ]);
  });

  it('refuses a batch size above 1, because this build has no batch format yet', () => {
    expect(() => parseSummaryAnswer('Price dropped.', [ITEM], 2)).toThrow(RangeError);
  });
});
