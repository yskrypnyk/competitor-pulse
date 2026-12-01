import { retentionLimit } from './retention-limit';

describe('retentionLimit (R7.2, R11.9)', () => {
  it('is RETENTION_DAYS days before the current time', () => {
    expect(retentionLimit(new Date('2026-09-10T12:00:00.000Z'), 90)).toEqual(
      new Date('2026-06-12T12:00:00.000Z'),
    );
  });

  it('counts whole days of 24 hours, also over a change of month', () => {
    expect(retentionLimit(new Date('2026-03-01T00:30:00.000Z'), 1)).toEqual(
      new Date('2026-02-28T00:30:00.000Z'),
    );
  });
});
