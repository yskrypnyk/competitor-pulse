import { schedulerLagSeconds } from './scheduler-lag';

const NOW = new Date('2026-09-10T12:00:00.000Z');
const before = (ms: number): Date => new Date(NOW.getTime() - ms);

describe('schedulerLagSeconds (R8.8)', () => {
  it('is 0 when no competitor is due', () => {
    expect(schedulerLagSeconds(NOW, null)).toBe(0);
  });

  it('is the current time minus the earliest due time, in seconds', () => {
    expect(schedulerLagSeconds(NOW, before(40_000))).toBe(40);
  });

  it('is 0 for a due time that is the current time', () => {
    expect(schedulerLagSeconds(NOW, NOW)).toBe(0);
  });

  it('gives whole seconds and drops the part of a second', () => {
    expect(schedulerLagSeconds(NOW, before(40_999))).toBe(40);
  });
});
