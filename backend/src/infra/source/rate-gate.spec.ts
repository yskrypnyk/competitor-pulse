import { FakeClock } from '../../../test/utils/fakers/fake-clock';
import { loadConfig } from '../config/config';
import { RateGate } from './rate-gate';

const START = new Date('2026-09-10T12:00:00.000Z');

describe('RateGate (R2.4 to R2.6)', () => {
  let clock: FakeClock;
  const gateFor = (maxRps: string): RateGate =>
    new RateGate(clock, loadConfig({ SOURCE_MAX_RPS: maxRps }));
  const elapsed = (): number => clock.now().getTime() - START.getTime();

  /** Waits at the gate and takes a start time, as the scheduler loop does for one request. */
  const acquire = async (gate: RateGate, signal?: AbortSignal): Promise<boolean> => {
    for (;;) {
      if (!(await gate.waitUntilOpen(signal))) {
        return false;
      }
      if (gate.tryAcquire()) {
        return true;
      }
    }
  };

  /**
   * Starts `count` requests and records the clock time at which each one takes its start time.
   * It ends after the requests that need no wait have their start time.
   */
  const acquireTimes = async (gate: RateGate, count: number): Promise<number[]> => {
    const times: number[] = [];
    for (let i = 0; i < count; i += 1) {
      void acquire(gate).then(() => times.push(elapsed()));
    }
    await new Promise((resolve) => setImmediate(resolve));
    return times;
  };

  beforeEach(() => {
    clock = new FakeClock(START);
  });

  describe('waitUntilOpen and tryAcquire', () => {
    it('is open for the first request', async () => {
      const gate = gateFor('4');

      expect(await gate.waitUntilOpen()).toBe(true);
      expect(gate.tryAcquire()).toBe(true);
      expect(elapsed()).toBe(0);
    });

    it('does not take a start time in waitUntilOpen', async () => {
      const gate = gateFor('4');

      await gate.waitUntilOpen();
      await gate.waitUntilOpen();

      expect(gate.tryAcquire()).toBe(true);
      expect(elapsed()).toBe(0);
    });

    it('refuses tryAcquire, with no wait, before the next start time', async () => {
      const gate = gateFor('4');
      gate.tryAcquire();

      expect(gate.tryAcquire()).toBe(false);
      await clock.advance(249);
      expect(gate.tryAcquire()).toBe(false);
      await clock.advance(1);
      expect(gate.tryAcquire()).toBe(true);
    });

    it('refuses tryAcquire when a 429 came after waitUntilOpen', async () => {
      const gate = gateFor('4');
      await gate.waitUntilOpen();

      gate.onRateLimited('2');

      expect(gate.tryAcquire()).toBe(false);
      await clock.advance(2000);
      expect(gate.tryAcquire()).toBe(true);
    });

    it('keeps two request starts a minimum of 1 / SOURCE_MAX_RPS seconds apart', async () => {
      const gate = gateFor('4');
      const times = await acquireTimes(gate, 2);

      await clock.advance(249);
      expect(times).toEqual([0]);

      await clock.advance(1);
      expect(times).toEqual([0, 250]);
    });

    it('gives many requests one start time each', async () => {
      const gate = gateFor('4');
      const times = await acquireTimes(gate, 5);

      await clock.advance(5000);

      expect(times).toEqual([0, 250, 500, 750, 1000]);
    });

    it('accepts a rate that is not a whole number', async () => {
      const gate = gateFor('4.5');
      const times = await acquireTimes(gate, 2);

      await clock.advance(222);
      expect(times).toEqual([0]);

      await clock.advance(1);
      expect(times).toHaveLength(2);
    });

    it('does not let requests go faster after a time with no requests', async () => {
      const gate = gateFor('4');
      gate.tryAcquire();
      await clock.advance(60_000);

      const times = await acquireTimes(gate, 3);
      await clock.advance(1000);

      expect(times).toEqual([60_000, 60_250, 60_500]);
    });

    it('ends the wait with false when its signal aborts, and takes no start time', async () => {
      const gate = gateFor('1');
      gate.tryAcquire();
      const controller = new AbortController();
      const stopped = gate.waitUntilOpen(controller.signal);

      controller.abort();

      expect(await stopped).toBe(false);
      const times = await acquireTimes(gate, 1);
      await clock.advance(1000);
      expect(times).toEqual([1000]);
    });
  });

  describe('onRateLimited (R2.5)', () => {
    it('delays the next request for the Retry-After time', async () => {
      const gate = gateFor('4');
      gate.onRateLimited('2');
      const times = await acquireTimes(gate, 2);

      await clock.advance(1999);
      expect(times).toEqual([]);

      await clock.advance(1);
      expect(times).toEqual([2000]);

      await clock.advance(250);
      expect(times).toEqual([2000, 2250]);
    });

    it('delays a request that already waits', async () => {
      const gate = gateFor('4');
      gate.tryAcquire();
      const times = await acquireTimes(gate, 1);

      await clock.advance(100);
      gate.onRateLimited('2');
      await clock.advance(1999);
      expect(times).toEqual([]);

      await clock.advance(1);
      expect(times).toEqual([2100]);
    });

    it('does not make the wait shorter for a second, shorter 429', async () => {
      const gate = gateFor('4');
      gate.onRateLimited('5');
      await clock.advance(1000);
      gate.onRateLimited('1');
      const times = await acquireTimes(gate, 1);

      await clock.advance(3999);
      expect(times).toEqual([]);

      await clock.advance(1);
      expect(times).toEqual([5000]);
    });

    it('makes the wait longer for a second 429 that ends later', async () => {
      const gate = gateFor('4');
      gate.onRateLimited('2');
      await clock.advance(1000);
      gate.onRateLimited('3');
      const times = await acquireTimes(gate, 1);

      await clock.advance(10_000);

      expect(times).toEqual([4000]);
    });

    it('counts the wait from the time of the 429, not from the last start time', async () => {
      const gate = gateFor('4');
      gate.tryAcquire();
      await clock.advance(700);
      gate.onRateLimited('1');
      const times = await acquireTimes(gate, 1);

      await clock.advance(10_000);

      expect(times).toEqual([1700]);
    });

    it.each([
      ['a missing header', null],
      ['an empty header', ''],
      ['0', '0'],
      ['a negative number', '-3'],
      ['a word', 'later'],
    ])('waits 1 second for %s (R2.6)', async (_name, header) => {
      const gate = gateFor('4');
      gate.onRateLimited(header);
      const times = await acquireTimes(gate, 1);

      await clock.advance(999);
      expect(times).toEqual([]);

      await clock.advance(1);
      expect(times).toEqual([1000]);
    });
  });
});
