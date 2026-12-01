import { Logger } from '@nestjs/common';
import { createTestApp, TEST_START_TIME, type TestApp } from '../../../test/utils/app/test-app';
import {
  FakeSourceServer,
  hang,
  listing,
  rateLimited,
} from '../../../test/utils/fakers/fake-source-server';
import { waitFor } from '../../../test/utils/wait-for';
import type { CompetitorRow, SnapshotRow } from '../../infra/data/knex/knex.tables';
import { PollService } from './poll.service';
import { PollingScheduler } from './polling-scheduler.service';

const INTERVAL_MS = 60_000;
/** `SOURCE_MAX_RPS` is 4 in these tests. */
const GATE_MS = 250;
/** The wait of the loop when no competitor is due. */
const IDLE_MS = 500;

const LISTING = listing({
  title: 'Acme CRM',
  tagline: 'Simple CRM for small teams',
  price: '$39/mo',
  description: 'Track leads and deals in one place.',
});

describe('PollingScheduler', () => {
  let app: TestApp;
  let source: FakeSourceServer;
  let scheduler: PollingScheduler;
  let errorLog: jest.SpyInstance;

  const startApp = async (
    env: Record<string, string> = {},
    startBackgroundWork = false,
  ): Promise<void> => {
    app = await createTestApp(
      {
        SOURCE_BASE_URL: source.url,
        SOURCE_MAX_RPS: '4',
        POLL_INTERVAL_SECONDS: String(INTERVAL_MS / 1000),
        ...env,
      },
      { startBackgroundWork },
    );
    scheduler = app.get(PollingScheduler);
  };

  beforeEach(async () => {
    errorLog = jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    // The fake source takes the start time of each request from the clock of the application.
    source = await FakeSourceServer.start({ now: () => app.clock.now() });
    await startApp();
  });

  afterEach(async () => {
    await app.close();
    await source.close();
    jest.restoreAllMocks();
  });

  const elapsed = (time: Date): number => time.getTime() - TEST_START_TIME.getTime();
  const at = (ms: number): Date => new Date(TEST_START_TIME.getTime() + ms);

  /** Stores a competitor whose due time is `dueInMs` after the start time of the test. */
  const track = async (
    publicId: string,
    dueInMs = 0,
    state: 'ACTIVE' | 'PAUSED' = 'ACTIVE',
  ): Promise<string> => {
    const [row] = await app
      .knex('competitors')
      .insert({ public_id: publicId, state, created_at: TEST_START_TIME, due_at: at(dueInMs) })
      .returning('id');
    return row?.id ?? '';
  };

  /** Ends when the loop waits on the clock: for the rate gate, or because no competitor is due. */
  const loopWaits = (): Promise<void> =>
    waitFor(() => app.clock.pendingSleeps === 1, 'the wait of the loop');
  const requestCount = (count: number): Promise<void> =>
    waitFor(() => source.requests.length >= count, `${count} requests at the source`);
  const noPollInProgress = (): Promise<void> =>
    waitFor(() => scheduler.pollsInProgress === 0, 'the end of all polls');
  const snapshotsOf = async (publicId: string): Promise<SnapshotRow[]> =>
    app
      .knex('snapshots')
      .join('competitors', 'competitors.id', 'snapshots.competitor_id')
      .where({ public_id: publicId })
      .orderBy('snapshots.id')
      .select<SnapshotRow[]>('snapshots.*');
  const snapshotCount = (publicId: string, count: number): Promise<void> =>
    waitFor(
      async () => (await snapshotsOf(publicId)).length >= count,
      `${count} snapshots of ${publicId}`,
    );
  const competitor = async (publicId: string): Promise<CompetitorRow | undefined> =>
    app.knex('competitors').where({ public_id: publicId }).first();
  /** Moves the clock and waits until the loop waits again. */
  const advance = async (ms: number): Promise<void> => {
    await app.clock.advance(ms);
    await loopWaits();
  };
  const requestLog = (): [string, number][] =>
    source.requests.map((request) => [request.id, elapsed(request.startedAt)]);

  describe('a due competitor (R2.1, R2.2, R3.3)', () => {
    it('gets a poll, a snapshot and a new due time', async () => {
      source.setDefault('acme-crm', LISTING);
      await track('acme-crm');

      scheduler.start();
      await snapshotCount('acme-crm', 1);

      expect(requestLog()).toEqual([['acme-crm', 0]]);
      expect(await snapshotsOf('acme-crm')).toMatchObject([
        { status: 'OK', fetched_at: at(0), first_listing: true },
      ]);
      expect(await competitor('acme-crm')).toMatchObject({
        due_at: at(INTERVAL_MS),
        last_status: 'OK',
        listed: true,
      });
    });

    it('gets its next poll when the interval has passed, and not before', async () => {
      source.setDefault('acme-crm', LISTING);
      await track('acme-crm');
      scheduler.start();
      await snapshotCount('acme-crm', 1);
      await loopWaits();

      await advance(INTERVAL_MS - 1);
      expect(source.requests).toHaveLength(1);

      await app.clock.advance(IDLE_MS);
      await snapshotCount('acme-crm', 2);
      expect(source.requests).toHaveLength(2);
    });

    it('uses the start time of the request for fetchedAt and for the due time', async () => {
      const held = source.hold('acme-crm');
      await track('acme-crm');
      scheduler.start();
      await held.arrived;
      await loopWaits();

      await app.clock.advance(5000);
      held.release(LISTING);
      await snapshotCount('acme-crm', 1);

      expect(await snapshotsOf('acme-crm')).toMatchObject([{ fetched_at: at(0) }]);
      expect((await competitor('acme-crm'))?.due_at).toEqual(at(INTERVAL_MS));
    });

    it('starts with the application when the background work is on', async () => {
      await app.close();
      source.setDefault('acme-crm', LISTING);
      await startApp({}, true);
      await track('acme-crm');

      await app.clock.advance(IDLE_MS);
      await snapshotCount('acme-crm', 1);

      expect(source.requests).toHaveLength(1);
    });
  });

  describe('competitors that are not due (R2.2)', () => {
    it('gives no poll to a competitor whose due time is later', async () => {
      await track('acme-crm', 10_000);
      scheduler.start();
      await loopWaits();

      await advance(9_999);
      expect(source.requests).toEqual([]);

      await app.clock.advance(IDLE_MS);
      await requestCount(1);
    });

    it('gives no poll to a PAUSED competitor', async () => {
      await track('paused-crm', 0, 'PAUSED');
      await track('acme-crm', 0);
      scheduler.start();
      await snapshotCount('acme-crm', 1);
      await loopWaits();

      await advance(IDLE_MS);
      await advance(IDLE_MS);

      expect(requestLog()).toEqual([['acme-crm', 0]]);
    });
  });

  describe('the order and the rate (R2.3, R2.4, R2.12)', () => {
    it('polls due competitors in the order of their due times, one each 1 / SOURCE_MAX_RPS', async () => {
      await track('late', -1000);
      await track('earliest', -3000);
      await track('middle', -2000);

      scheduler.start();
      await requestCount(1);
      await loopWaits();
      await advance(GATE_MS - 1);
      expect(source.requests).toHaveLength(1);
      await app.clock.advance(1);
      await requestCount(2);
      await loopWaits();
      await app.clock.advance(GATE_MS);
      await requestCount(3);

      expect(requestLog()).toEqual([
        ['earliest', 0],
        ['middle', GATE_MS],
        ['late', 2 * GATE_MS],
      ]);
    });

    it('gives a late competitor one poll, not one for each interval that passed (R2.12a)', async () => {
      source.setDefault('acme-crm', LISTING);
      await track('acme-crm', -10 * INTERVAL_MS);

      scheduler.start();
      await snapshotCount('acme-crm', 1);
      await loopWaits();
      await advance(GATE_MS);
      await advance(IDLE_MS);
      await advance(INTERVAL_MS - GATE_MS - IDLE_MS - 1);

      expect(source.requests).toHaveLength(1);
      expect((await competitor('acme-crm'))?.due_at).toEqual(at(INTERVAL_MS));
    });
  });

  describe('requests in progress (R2.9, R2.10)', () => {
    it('does not wait for a slow request before the next poll', async () => {
      const held = source.hold('slow-crm');
      source.setDefault('acme-crm', LISTING);
      await track('slow-crm', -1000);
      await track('acme-crm', 0);

      scheduler.start();
      await held.arrived;
      await loopWaits();
      await app.clock.advance(GATE_MS);
      await snapshotCount('acme-crm', 1);

      expect(await snapshotsOf('slow-crm')).toEqual([]);
      expect(scheduler.pollsInProgress).toBe(1);

      held.release(LISTING);
      await snapshotCount('slow-crm', 1);
      await noPollInProgress();
    });

    it('has a maximum of one poll in progress for a competitor', async () => {
      const held = source.hold('acme-crm');
      await track('acme-crm');
      scheduler.start();
      await held.arrived;
      await loopWaits();

      for (let i = 0; i < 5; i += 1) {
        await advance(IDLE_MS);
      }

      expect(source.requestsFor('acme-crm')).toHaveLength(1);
      expect(scheduler.pollsInProgress).toBe(1);

      held.release(LISTING);
      await snapshotCount('acme-crm', 1);
      await noPollInProgress();
    });

    it('stores nothing for a competitor that the user removed during the poll (R1.20a)', async () => {
      const held = source.hold('acme-crm');
      const id = await track('acme-crm');
      scheduler.start();
      await held.arrived;

      await app.knex('competitors').where({ id }).delete();
      held.release(LISTING);
      await noPollInProgress();

      expect(await app.knex('snapshots').select()).toEqual([]);
      expect(errorLog).not.toHaveBeenCalled();
    });

    it('stores a FAILED snapshot with TIMEOUT for a request with no answer (R2.8)', async () => {
      await app.close();
      await startApp({ SOURCE_TIMEOUT_MS: '100' });
      source.enqueue('acme-crm', hang());
      await track('acme-crm');

      scheduler.start();
      await snapshotCount('acme-crm', 1);

      expect(await snapshotsOf('acme-crm')).toMatchObject([{ status: 'FAILED', error: 'TIMEOUT' }]);
      expect((await competitor('acme-crm'))?.due_at).toEqual(at(INTERVAL_MS));
    });
  });

  describe('a 429 answer (R2.5 to R2.7)', () => {
    it('makes no snapshot and does not change the due time', async () => {
      source.enqueue('acme-crm', rateLimited('2'));
      await track('acme-crm');

      scheduler.start();
      await requestCount(1);
      await noPollInProgress();
      await loopWaits();

      expect(await app.knex('snapshots').select()).toEqual([]);
      expect(await competitor('acme-crm')).toMatchObject({
        due_at: at(0),
        last_polled_at: null,
        last_status: null,
      });
    });

    it('polls the competitor again after the Retry-After time, and not before', async () => {
      source.enqueue('acme-crm', rateLimited('2'), LISTING);
      await track('acme-crm');
      scheduler.start();
      await requestCount(1);
      await noPollInProgress();
      await loopWaits();

      await advance(1999);
      expect(source.requests).toHaveLength(1);

      await app.clock.advance(1);
      await snapshotCount('acme-crm', 1);

      expect(requestLog()).toEqual([
        ['acme-crm', 0],
        ['acme-crm', 2000],
      ]);
      expect(await snapshotsOf('acme-crm')).toMatchObject([{ status: 'OK', fetched_at: at(2000) }]);
      expect((await competitor('acme-crm'))?.due_at).toEqual(at(2000 + INTERVAL_MS));
    });

    it('delays the requests of all competitors', async () => {
      source.enqueue('first-crm', rateLimited('2'));
      await track('first-crm', -1000);
      await track('second-crm', 0);
      scheduler.start();
      await requestCount(1);
      await noPollInProgress();
      await loopWaits();

      await advance(1999);
      expect(source.requests).toHaveLength(1);

      await app.clock.advance(1);
      await requestCount(2);
      await loopWaits();
      await app.clock.advance(GATE_MS);
      await requestCount(3);

      // R2.3: after the wait, the competitor with the earliest due time is first again.
      expect(requestLog()).toEqual([
        ['first-crm', 0],
        ['first-crm', 2000],
        ['second-crm', 2000 + GATE_MS],
      ]);
    });

    it('waits 1 second when the answer has no Retry-After header (R2.6)', async () => {
      source.enqueue('acme-crm', rateLimited(null));
      await track('acme-crm');
      scheduler.start();
      await requestCount(1);
      await noPollInProgress();
      await loopWaits();

      await advance(999);
      expect(source.requests).toHaveLength(1);

      await app.clock.advance(1);
      await requestCount(2);
    });

    it('repeats with no limit while the source answers 429 (R2.7)', async () => {
      source.setDefault('acme-crm', rateLimited('1'));
      await track('acme-crm');
      scheduler.start();

      for (let count = 1; count <= 4; count += 1) {
        await requestCount(count);
        await noPollInProgress();
        await loopWaits();
        await app.clock.advance(1000);
      }

      expect(await app.knex('snapshots').select()).toEqual([]);
      expect((await competitor('acme-crm'))?.due_at).toEqual(at(0));
    });

    it('gives each competitor its poll when each second request gets a 429', async () => {
      // A source that permits one request each second answers 429 to the request that comes
      // 250 ms after an accepted one. No competitor can stay in that position.
      const ids = ['a-crm', 'b-crm', 'c-crm'];
      for (const [index, id] of ids.entries()) {
        await track(id, index - 10);
      }
      let accepted = false;
      const answerNext = (): void => {
        for (const id of ids) {
          source.setDefault(id, accepted ? rateLimited('1') : LISTING);
        }
      };
      answerNext();

      scheduler.start();
      for (let count = 1; count <= 5; count += 1) {
        await requestCount(count);
        accepted = !accepted;
        answerNext();
        await noPollInProgress();
        await loopWaits();
        await app.clock.advance(accepted ? GATE_MS : 1000);
      }

      // The competitor that got the 429 is first after the wait, so its next request is accepted.
      expect(source.requests.map((request) => request.id)).toEqual([
        'a-crm',
        'b-crm',
        'b-crm',
        'c-crm',
        'c-crm',
      ]);
      await snapshotCount('c-crm', 1);
      const polled = await app
        .knex('competitors')
        .whereNotNull('last_polled_at')
        .pluck('public_id');
      expect(polled.sort()).toEqual(ids);
    });

    // Plan section 3.2: the query for the next competitor is before `acquire`, and nothing is
    // between `acquire` and the request. This test fails if `acquire` is before the query.
    it('delays the next request also when it arrives during the query for the next competitor', async () => {
      const held = source.hold('first-crm');
      await track('first-crm', 0);
      scheduler.start();
      await held.arrived;
      // The loop waits at the gate for the time between two request starts.
      await loopWaits();

      // A lock on the table holds the next query of the loop. The transaction of the lock
      // also adds a second competitor, so that the query has a due competitor to give.
      const lock = await app.knex.transaction();
      try {
        await lock.raw('LOCK TABLE competitors IN ACCESS EXCLUSIVE MODE');
        await lock('competitors').insert({
          public_id: 'second-crm',
          state: 'ACTIVE',
          created_at: TEST_START_TIME,
          due_at: at(1),
        });
        await app.clock.advance(GATE_MS);
        await waitFor(async () => {
          const waiting = await lock('pg_locks')
            .where({ granted: false, locktype: 'relation' })
            .count({ count: '*' })
            .first();
          return Number(waiting?.count) === 1;
        }, 'the query of the loop at the lock');

        // The request in progress gets its 429 while the loop is in the query.
        held.release(rateLimited('2'));
        await noPollInProgress();
        await lock.commit();
      } catch (error) {
        await lock.rollback();
        throw error;
      }

      // The query returns the second competitor now. The loop does not send its request,
      // because the gate closed during the query. It waits for the 2 seconds of the 429.
      await loopWaits();
      expect(source.requests).toHaveLength(1);
      await advance(1999);
      expect(source.requests).toHaveLength(1);

      // After the wait, the competitor with the earliest due time is first.
      await app.clock.advance(1);
      await requestCount(2);
      expect(requestLog()[1]).toEqual(['first-crm', GATE_MS + 2000]);
    });
  });

  describe('an error that R3.2 does not name (R2.12b)', () => {
    it('does not stop the loop, frees the competitor and moves its due time forward', async () => {
      source.setDefault('broken-crm', LISTING);
      source.setDefault('acme-crm', LISTING);
      jest
        .spyOn(app.get(PollService), 'record')
        .mockRejectedValueOnce(new Error('the database is not available'));
      await track('broken-crm', -1000);
      await track('acme-crm', 0);

      scheduler.start();
      await requestCount(1);
      await noPollInProgress();
      await loopWaits();
      await app.clock.advance(GATE_MS);
      await snapshotCount('acme-crm', 1);

      expect(errorLog).toHaveBeenCalledTimes(1);
      expect(await snapshotsOf('broken-crm')).toEqual([]);
      expect((await competitor('broken-crm'))?.due_at).toEqual(at(INTERVAL_MS));

      // The competitor gets its next poll at the new due time.
      await loopWaits();
      await advance(INTERVAL_MS);
      await app.clock.advance(IDLE_MS);
      await snapshotCount('broken-crm', 1);
    });
  });

  describe('stop', () => {
    it('ends the wait of the loop and the requests in progress, and stores nothing for them', async () => {
      source.enqueue('acme-crm', hang());
      await track('acme-crm');
      scheduler.start();
      await requestCount(1);
      await loopWaits();

      await scheduler.stop();

      expect(app.clock.pendingSleeps).toBe(0);
      expect(scheduler.pollsInProgress).toBe(0);
      expect(await app.knex('snapshots').select()).toEqual([]);
      expect((await competitor('acme-crm'))?.due_at).toEqual(at(0));
      expect(errorLog).not.toHaveBeenCalled();
    });

    it('can be called two times, and before a start', async () => {
      await scheduler.stop();
      scheduler.start();
      await loopWaits();

      await scheduler.stop();
      await scheduler.stop();

      expect(app.clock.pendingSleeps).toBe(0);
    });
  });
});
