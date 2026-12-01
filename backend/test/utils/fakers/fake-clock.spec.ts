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

  it('moves forward by milliseconds', async () => {
    const clock = new FakeClock(START);

    await clock.advance(1500);
    await clock.advance(500);

    expect(clock.now()).toEqual(new Date('2026-09-10T12:00:02.000Z'));
  });

  it('moves forward to a time, for example the next UTC day', async () => {
    const clock = new FakeClock(START);

    await clock.advanceTo(new Date('2026-09-11T00:00:00.000Z'));

    expect(clock.now()).toEqual(new Date('2026-09-11T00:00:00.000Z'));
  });

  it('moves the time at once when no sleep waits', () => {
    const clock = new FakeClock(START);

    void clock.advance(1000);

    expect(clock.now()).toEqual(new Date('2026-09-10T12:00:01.000Z'));
  });

  it('refuses to move backward', async () => {
    const clock = new FakeClock(START);

    await expect(clock.advance(-1)).rejects.toThrow(RangeError);
    await expect(clock.advanceTo(new Date('2026-09-10T11:59:59.999Z'))).rejects.toThrow(RangeError);
    await expect(clock.advance(Number.NaN)).rejects.toThrow(RangeError);
    expect(clock.now()).toEqual(START);
  });

  describe('sleep', () => {
    it('ends only when the time moves to the wake time', async () => {
      const clock = new FakeClock(START);
      let awake = false;
      void clock.sleep(1000).then(() => {
        awake = true;
      });

      await clock.advance(999);
      expect(awake).toBe(false);
      expect(clock.pendingSleeps).toBe(1);

      await clock.advance(1);
      expect(awake).toBe(true);
      expect(clock.pendingSleeps).toBe(0);
    });

    it('ends sleeps in the order of their wake times, each at its wake time', async () => {
      const clock = new FakeClock(START);
      const wakes: [string, number][] = [];
      const record = (name: string) => (): void => {
        wakes.push([name, clock.now().getTime() - START.getTime()]);
      };
      void clock.sleep(300).then(record('late'));
      void clock.sleep(100).then(record('early'));
      void clock.sleep(200).then(record('middle'));

      await clock.advance(1000);

      expect(wakes).toEqual([
        ['early', 100],
        ['middle', 200],
        ['late', 300],
      ]);
      expect(clock.now().getTime() - START.getTime()).toBe(1000);
    });

    it('ends a sleep that starts during the move, if its wake time is in the move', async () => {
      const clock = new FakeClock(START);
      const ticks: number[] = [];
      const loop = async (): Promise<void> => {
        for (let i = 0; i < 3; i += 1) {
          await clock.sleep(500);
          ticks.push(clock.now().getTime() - START.getTime());
        }
      };
      const done = loop();

      await clock.advance(1200);
      expect(ticks).toEqual([500, 1000]);

      await clock.advance(300);
      await done;
      expect(ticks).toEqual([500, 1000, 1500]);
    });

    it('ends immediately for 0 milliseconds or less, with no move of the time', async () => {
      const clock = new FakeClock(START);

      await clock.sleep(0);
      await clock.sleep(-5);

      expect(clock.now()).toEqual(START);
      expect(clock.pendingSleeps).toBe(0);
    });

    it('ends at once when its signal aborts, with no move of the time', async () => {
      const clock = new FakeClock(START);
      const controller = new AbortController();
      const sleep = clock.sleep(60_000, controller.signal);

      controller.abort();
      await sleep;

      expect(clock.now()).toEqual(START);
      expect(clock.pendingSleeps).toBe(0);
    });

    it('ends at once for a signal that is aborted before the call', async () => {
      const clock = new FakeClock(START);

      await clock.sleep(60_000, AbortSignal.abort());

      expect(clock.pendingSleeps).toBe(0);
    });
  });
});
