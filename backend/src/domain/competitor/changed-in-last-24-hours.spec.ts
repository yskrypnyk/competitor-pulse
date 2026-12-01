import { changedInLast24Hours } from './changed-in-last-24-hours';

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
