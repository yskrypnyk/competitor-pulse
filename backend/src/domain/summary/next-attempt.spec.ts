import { nextAttempt, utcDay } from './next-attempt';

const NOW = new Date('2026-09-10T12:00:00.000Z');
const after = (seconds: number): Date => new Date(NOW.getTime() + seconds * 1000);

describe('nextAttempt (R6.20)', () => {
  it.each([
    [1, 2],
    [2, 4],
  ])('after failed attempt %i of 3, the snapshot waits %i seconds', (attempt, seconds) => {
    expect(nextAttempt(attempt, 3, NOW)).toEqual({
      summaryStatus: 'PENDING',
      retryAt: after(seconds),
    });
  });

  it('gives FAILED after failed attempt 3 of 3', () => {
    expect(nextAttempt(3, 3, NOW)).toEqual({ summaryStatus: 'FAILED', retryAt: null });
  });

  it('doubles the wait for each attempt: 2 × 2^(n-1) seconds', () => {
    expect(nextAttempt(5, 10, NOW)).toEqual({ summaryStatus: 'PENDING', retryAt: after(32) });
  });

  it('gives FAILED after the first failed attempt when the maximum is 1', () => {
    expect(nextAttempt(1, 1, NOW)).toEqual({ summaryStatus: 'FAILED', retryAt: null });
  });
});

describe('utcDay (R6.10, R6.3b)', () => {
  it('gives the start of the UTC day and the start of the next one', () => {
    expect(utcDay(new Date('2026-09-10T12:34:56.789Z'))).toEqual({
      start: new Date('2026-09-10T00:00:00.000Z'),
      end: new Date('2026-09-11T00:00:00.000Z'),
    });
  });

  it('puts 23:59:59.999 in the old day and 00:00:00.000 in the new day', () => {
    expect(utcDay(new Date('2026-09-10T23:59:59.999Z')).start).toEqual(
      new Date('2026-09-10T00:00:00.000Z'),
    );
    expect(utcDay(new Date('2026-09-11T00:00:00.000Z')).start).toEqual(
      new Date('2026-09-11T00:00:00.000Z'),
    );
  });

  it('crosses the end of a month and of a year', () => {
    expect(utcDay(new Date('2026-12-31T18:00:00.000Z'))).toEqual({
      start: new Date('2026-12-31T00:00:00.000Z'),
      end: new Date('2027-01-01T00:00:00.000Z'),
    });
  });
});
