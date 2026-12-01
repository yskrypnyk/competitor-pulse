import type { SummaryItem } from '../value-objects/summary-item.value-object';
import { buildSummaryRequest } from './build-summary-request';

const ITEM: SummaryItem = {
  snapshotId: '358',
  competitorId: 'acme-crm',
  changes: [
    { field: 'tagline', from: 'Simple CRM for small teams', to: 'The CRM small teams love' },
    { field: 'price', from: '$39/mo', to: '$29/mo' },
  ],
};

describe('buildSummaryRequest for a batch size of 1 (R6.9 to R6.9b)', () => {
  it('starts the user text with the change list, one line for each entry (R6.9b)', () => {
    const { user } = buildSummaryRequest([ITEM], 1);

    expect(user.split('\n').slice(0, 2)).toEqual([
      'tagline: Simple CRM for small teams -> The CRM small teams love',
      'price: $39/mo -> $29/mo',
    ]);
  });

  it('puts the competitor id and the snapshot id after the change list (R6.9, R6.9b)', () => {
    const { user } = buildSummaryRequest([ITEM], 1);

    expect(user).toBe(
      [
        'tagline: Simple CRM for small teams -> The CRM small teams love',
        'price: $39/mo -> $29/mo',
        'Competitor: acme-crm',
        'Snapshot: 358',
      ].join('\n'),
    );
  });

  it('has the instructions in the system text only (R6.9a)', () => {
    const { system, user } = buildSummaryRequest([ITEM], 1);

    expect(system).toMatch(/summary/i);
    expect(system).toContain('600');
    expect(user).not.toContain(system);
    expect(user).not.toMatch(/summary|summarise|summarize|write|explain/i);
  });

  it('has the same system text for each snapshot', () => {
    const other: SummaryItem = {
      snapshotId: '9',
      competitorId: 'globex',
      changes: [{ field: 'title', from: 'Globex', to: 'Globex CRM' }],
    };

    expect(buildSummaryRequest([other], 1).system).toBe(buildSummaryRequest([ITEM], 1).system);
  });

  it('refuses a batch that does not have one snapshot', () => {
    expect(() => buildSummaryRequest([], 1)).toThrow(RangeError);
    expect(() => buildSummaryRequest([ITEM, ITEM], 1)).toThrow(RangeError);
  });

  it('refuses a batch size above 1, because this build has no batch format yet', () => {
    expect(() => buildSummaryRequest([ITEM], 2)).toThrow(RangeError);
  });
});
