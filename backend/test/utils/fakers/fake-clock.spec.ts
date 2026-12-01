import { FakeClock } from './fake-clock';

const START = new Date('2026-09-10T12:00:00.000Z');

describe('FakeClock', () => {
  it('starts at the given time and does not move by itself', async () => {
    const clock = new FakeClock(START);

    await new Promise((resolve) => setTimeout(resolve, 5));

    expect(clock.now()).toEqual(START);
  });

  it('gives a copy, so a caller cannot change the time of the clock', () => {
    const clock = new FakeClock(START);

    clock.now().setUTCFullYear(2000);

    expect(clock.now()).toEqual(START);
  });

  it('does not use the Date object of the caller', () => {
    const start = new Date(START);
    const clock = new FakeClock(start);

    start.setUTCFullYear(2000);

    expect(clock.now()).toEqual(START);
  });

  it('moves forward by milliseconds', () => {
    const clock = new FakeClock(START);

    clock.advance(1500);
    clock.advance(500);

    expect(clock.now()).toEqual(new Date('2026-09-10T12:00:02.000Z'));
  });

  it('moves forward to a time, for example the next UTC day', () => {
    const clock = new FakeClock(START);

    clock.advanceTo(new Date('2026-09-11T00:00:00.000Z'));

    expect(clock.now()).toEqual(new Date('2026-09-11T00:00:00.000Z'));
  });

  it('refuses to move backward', () => {
    const clock = new FakeClock(START);

    expect(() => {
      clock.advance(-1);
    }).toThrow(RangeError);
    expect(() => {
      clock.advanceTo(new Date('2026-09-10T11:59:59.999Z'));
    }).toThrow(RangeError);
    expect(() => {
      clock.advance(Number.NaN);
    }).toThrow(RangeError);
    expect(clock.now()).toEqual(START);
  });
});
