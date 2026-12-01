import { utcDay } from './utc-day';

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
