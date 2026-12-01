import { SystemClock } from './system-clock';

describe('SystemClock', () => {
  const clock = new SystemClock();

  it('gives the current time of the system', () => {
    const before = Date.now();
    const now = clock.now();
    const after = Date.now();

    expect(now).toBeInstanceOf(Date);
    expect(now.getTime()).toBeGreaterThanOrEqual(before);
    expect(now.getTime()).toBeLessThanOrEqual(after);
  });

  it('gives a new Date object on each call', () => {
    expect(clock.now()).not.toBe(clock.now());
  });

  describe('sleep', () => {
    beforeEach(() => {
      jest.useFakeTimers();
    });

    afterEach(() => {
      jest.useRealTimers();
    });

    it('ends after the given time', async () => {
      let awake = false;
      const sleep = clock.sleep(1000).then(() => {
        awake = true;
      });

      await jest.advanceTimersByTimeAsync(999);
      expect(awake).toBe(false);

      await jest.advanceTimersByTimeAsync(1);
      await sleep;
      expect(awake).toBe(true);
    });

    it('ends at once when its signal aborts, and leaves no timer', async () => {
      const controller = new AbortController();
      const sleep = clock.sleep(60_000, controller.signal);

      controller.abort();
      await sleep;

      expect(jest.getTimerCount()).toBe(0);
    });

    it('ends at once for a signal that is aborted before the call', async () => {
      await clock.sleep(60_000, AbortSignal.abort());

      expect(jest.getTimerCount()).toBe(0);
    });
  });
});
