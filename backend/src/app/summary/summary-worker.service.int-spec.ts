import { Logger } from '@nestjs/common';
import { createTestApp, TEST_START_TIME, type TestApp } from '../../../test/utils/app/test-app';
import { answer, failure, FakeLlmConnector } from '../../../test/utils/fakers/fake-llm-connector';
import { completion, FakeLlmServer, raw } from '../../../test/utils/fakers/fake-llm-server';
import { FakeSourceServer, listing } from '../../../test/utils/fakers/fake-source-server';
import { waitFor } from '../../../test/utils/wait-for';
import type { ChangeEntry } from '../../domain/value-objects/change-entry.value-object';
import { loadConfig } from '../../infra/config/config';
import type { SnapshotRow } from '../../infra/data/knex/knex.tables';
import { PollingScheduler } from '../polling/polling-scheduler.service';
import { SummaryWorker } from './summary-worker.service';

const PRICE_CHANGE: ChangeEntry[] = [{ field: 'price', from: '$39/mo', to: '$29/mo' }];
/** R6.3a: the maximum time between two passes. */
const PASS_WAIT_MS = 5000;

describe('SummaryWorker (R6.3 to R6.5, R6.10 to R6.13, R6.20 to R6.24)', () => {
  let app: TestApp;
  let llm: FakeLlmConnector;
  let worker: SummaryWorker;
  let errorLog: jest.SpyInstance;

  const startApp = async (
    env: Record<string, string> = {},
    options: { startBackgroundWork?: boolean; realConnector?: boolean } = {},
  ): Promise<void> => {
    llm = new FakeLlmConnector();
    app = await createTestApp(
      { LLM_MAX_ATTEMPTS: '3', LLM_DAILY_CAP: '100', ...env },
      {
        startBackgroundWork: options.startBackgroundWork ?? false,
        ...(options.realConnector === true ? {} : { llmConnector: llm }),
      },
    );
    worker = app.get(SummaryWorker);
  };

  beforeEach(async () => {
    errorLog = jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    await startApp();
  });

  afterEach(async () => {
    await app.close();
    jest.restoreAllMocks();
  });

  const at = (ms: number): Date => new Date(TEST_START_TIME.getTime() + ms);

  /** Stores a competitor. Gives its internal identity. */
  const track = async (publicId: string): Promise<string> => {
    const [row] = await app
      .knex('competitors')
      .insert({
        public_id: publicId,
        state: 'ACTIVE',
        created_at: TEST_START_TIME,
        // Not due during these tests, so a running scheduler leaves it alone.
        due_at: at(24 * 60 * 60 * 1000),
      })
      .returning('id');
    return row?.id ?? '';
  };

  /** Stores a snapshot. By default it is a changed snapshot that waits for its summary. */
  const store = async (
    competitorId: string,
    fetchedAtMs: number,
    values: Partial<
      Pick<
        SnapshotRow,
        'summary_status' | 'summary' | 'summary_attempts' | 'summary_retry_at' | 'changed'
      >
    > = {},
    changes: ChangeEntry[] = PRICE_CHANGE,
  ): Promise<string> => {
    const [row] = await app
      .knex('snapshots')
      .insert({
        competitor_id: competitorId,
        fetched_at: at(fetchedAtMs),
        status: 'OK',
        changed: true,
        first_listing: false,
        changes: JSON.stringify(changes),
        summary_status: 'PENDING',
        ...values,
      })
      .returning('id');
    return row?.id ?? '';
  };

  const snapshot = async (id: string): Promise<SnapshotRow | undefined> =>
    app.knex('snapshots').where({ id }).first();

  /** Stores usage records at `time`, as calls of other passes. */
  const storeUsage = async (count: number, time: Date): Promise<void> => {
    if (count === 0) {
      return;
    }
    await app.knex('llm_usage').insert(
      Array.from({ length: count }, () => ({
        called_at: time,
        operation: 'CHANGE_SUMMARY' as const,
        model: 'mock-llm',
        item_count: 1,
        result: 'OK' as const,
      })),
    );
  };

  describe('one pass', () => {
    it('writes the summary of a PENDING snapshot and sets READY (R6.19)', async () => {
      const competitorId = await track('acme-crm');
      const id = await store(competitorId, 0);
      llm.enqueue(answer('  Price dropped from $39/mo to $29/mo.  '));

      expect(await worker.runPass()).toBe(true);

      expect(await snapshot(id)).toMatchObject({
        status: 'OK',
        changed: true,
        changes: PRICE_CHANGE,
        summary_status: 'READY',
        summary: 'Price dropped from $39/mo to $29/mo.',
        summary_error: null,
        summary_attempts: 1,
        summary_retry_at: null,
      });
    });

    it('sends the change list, the competitor id and the snapshot id, with an item count of 1 (R6.9, R11.2a)', async () => {
      const competitorId = await track('acme-crm');
      const id = await store(competitorId, 0);

      await worker.runPass();

      expect(llm.calls).toHaveLength(1);
      expect(llm.calls[0]).toMatchObject({
        operation: 'CHANGE_SUMMARY',
        user: `price: $39/mo -> $29/mo\nCompetitor: acme-crm\nSnapshot: ${id}`,
        itemCount: 1,
      });
      expect(llm.calls[0]?.user).not.toContain(competitorId);
    });

    it('takes the earliest fetchedAt first (R6.6)', async () => {
      const competitorId = await track('acme-crm');
      const late = await store(competitorId, 2000);
      const early = await store(competitorId, 1000);

      await worker.runPass();

      expect(llm.calls[0]?.user).toContain(`Snapshot: ${early}`);
      expect((await snapshot(early))?.summary_status).toBe('READY');
      expect((await snapshot(late))?.summary_status).toBe('PENDING');
    });

    it('makes no call when no snapshot waits (R6.2)', async () => {
      const competitorId = await track('acme-crm');
      await store(competitorId, 0, { summary_status: 'NOT_NEEDED', changed: false }, []);
      await store(competitorId, 1, {
        summary_status: 'READY',
        summary: 'The listing is no longer available at the source.',
      });

      expect(await worker.runPass()).toBe(false);

      expect(llm.calls).toEqual([]);
    });
  });

  describe('failed attempts and retries (R6.13, R6.20, R6.21)', () => {
    it('sets a retry time of 2 seconds after the first failure, and keeps summaryError null', async () => {
      const competitorId = await track('acme-crm');
      const id = await store(competitorId, 0);
      llm.enqueue(failure('TIMEOUT'));

      await worker.runPass();

      expect(await snapshot(id)).toMatchObject({
        summary_status: 'PENDING',
        summary: null,
        summary_error: null,
        summary_attempts: 1,
        summary_retry_at: at(2000),
      });
    });

    it('does not take the snapshot before its retry time (R6.4)', async () => {
      const competitorId = await track('acme-crm');
      await store(competitorId, 0);
      llm.enqueue(failure('TIMEOUT'));
      await worker.runPass();

      await app.clock.advance(1999);
      expect(await worker.runPass()).toBe(false);
      expect(llm.calls).toHaveLength(1);

      await app.clock.advance(1);
      expect(await worker.runPass()).toBe(true);
      expect(llm.calls).toHaveLength(2);
    });

    it('gives FAILED with the error of the last attempt after three failures', async () => {
      const competitorId = await track('acme-crm');
      const id = await store(competitorId, 0);
      llm.enqueue(failure('ERROR'), failure('ERROR'), failure('TIMEOUT'));

      await worker.runPass();
      await app.clock.advance(2000);
      await worker.runPass();
      expect(await snapshot(id)).toMatchObject({
        summary_status: 'PENDING',
        summary_attempts: 2,
        summary_retry_at: at(2000 + 4000),
        summary_error: null,
      });

      await app.clock.advance(4000);
      await worker.runPass();

      expect(await snapshot(id)).toMatchObject({
        summary_status: 'FAILED',
        summary: null,
        summary_error: 'TIMEOUT',
        summary_attempts: 3,
        summary_retry_at: null,
        changes: PRICE_CHANGE,
      });
      await app.clock.advance(60_000);
      expect(await worker.runPass()).toBe(false);
      expect(llm.calls).toHaveLength(3);
    });

    it.each([
      ['an empty text', ' \n '],
      ['601 characters', 'a'.repeat(601)],
    ])(
      'counts an answer with %s as a failed attempt with INVALID_RESPONSE (R6.18)',
      async (_name, text) => {
        await startApp({ LLM_MAX_ATTEMPTS: '1' });
        const competitorId = await track('acme-crm');
        const id = await store(competitorId, 0);
        llm.enqueue(answer(text));

        await worker.runPass();

        expect(await snapshot(id)).toMatchObject({
          summary_status: 'FAILED',
          summary_error: 'INVALID_RESPONSE',
          summary_attempts: 1,
        });
      },
    );

    it('takes a ready snapshot before a later one also after a retry', async () => {
      const competitorId = await track('acme-crm');
      const first = await store(competitorId, 0);
      const second = await store(competitorId, 1000);
      llm.enqueue(failure('ERROR'));

      await worker.runPass();
      await worker.runPass();
      await app.clock.advance(2000);
      await worker.runPass();

      expect(llm.calls.map((call) => call.user.split('\n').at(-1))).toEqual([
        `Snapshot: ${first}`,
        `Snapshot: ${second}`,
        `Snapshot: ${first}`,
      ]);
    });
  });

  describe('the daily cap (R6.10, R6.11, R6.11a)', () => {
    it('makes no call at the cap and sets CAP_REACHED on each ready PENDING snapshot', async () => {
      await startApp({ LLM_DAILY_CAP: '2' });
      const competitorId = await track('acme-crm');
      const ready = await store(competitorId, 0);
      const waiting = await store(competitorId, 1000, {
        summary_attempts: 1,
        summary_retry_at: at(60_000),
      });
      await storeUsage(2, TEST_START_TIME);

      expect(await worker.runPass()).toBe(false);

      expect(llm.calls).toEqual([]);
      expect((await snapshot(ready))?.summary_status).toBe('CAP_REACHED');
      expect(await snapshot(waiting)).toMatchObject({
        summary_status: 'PENDING',
        summary_attempts: 1,
      });
    });

    it('makes the call below the cap', async () => {
      await startApp({ LLM_DAILY_CAP: '2' });
      const competitorId = await track('acme-crm');
      const id = await store(competitorId, 0);
      await storeUsage(1, TEST_START_TIME);

      expect(await worker.runPass()).toBe(true);

      expect((await snapshot(id))?.summary_status).toBe('READY');
    });

    it('makes no call with a cap of 0', async () => {
      await startApp({ LLM_DAILY_CAP: '0' });
      const competitorId = await track('acme-crm');
      const id = await store(competitorId, 0);

      await worker.runPass();

      expect(llm.calls).toEqual([]);
      expect((await snapshot(id))?.summary_status).toBe('CAP_REACHED');
    });

    it('counts a record with no result, of a call that did not end (R6.24)', async () => {
      await startApp({ LLM_DAILY_CAP: '1' });
      const competitorId = await track('acme-crm');
      await store(competitorId, 0);
      await app.knex('llm_usage').insert({
        called_at: TEST_START_TIME,
        operation: 'CHANGE_SUMMARY',
        model: 'mock-llm',
        item_count: 1,
      });

      expect(await worker.runPass()).toBe(false);
      expect(llm.calls).toEqual([]);
    });

    it('counts from 0 on the next UTC day (R6.3b)', async () => {
      await startApp({ LLM_DAILY_CAP: '1' });
      const competitorId = await track('acme-crm');
      await app.clock.advanceTo(new Date('2026-09-10T23:59:59.000Z'));
      await storeUsage(1, new Date('2026-09-10T00:00:00.000Z'));
      const before = await store(competitorId, 0);

      await worker.runPass();
      expect(llm.calls).toEqual([]);
      expect((await snapshot(before))?.summary_status).toBe('CAP_REACHED');

      await app.clock.advanceTo(new Date('2026-09-11T00:00:00.000Z'));
      const after = await store(competitorId, 12 * 60 * 60 * 1000);

      expect(await worker.runPass()).toBe(true);
      expect(llm.calls).toHaveLength(1);
      expect((await snapshot(after))?.summary_status).toBe('READY');
    });
  });

  describe('usage records of the real connector (R6.10, R11.6)', () => {
    let server: FakeLlmServer;

    beforeEach(async () => {
      await app.close();
      server = await FakeLlmServer.start();
      await startApp({ LLM_BASE_URL: server.baseUrl }, { realConnector: true });
    });

    afterEach(async () => {
      await server.close();
    });

    it('adds one usage record for each attempt, also for a failed one', async () => {
      const competitorId = await track('acme-crm');
      const id = await store(competitorId, 0);
      server.enqueue(raw(500, '{}'), raw(500, '{}'), raw(500, '{}'));

      await worker.runPass();
      await app.clock.advance(2000);
      await worker.runPass();
      await app.clock.advance(4000);
      await worker.runPass();

      expect(await app.knex('llm_usage').orderBy('id').pluck('result')).toEqual([
        'ERROR',
        'ERROR',
        'ERROR',
      ]);
      expect(await snapshot(id)).toMatchObject({
        summary_status: 'FAILED',
        summary_error: 'ERROR',
        summary_attempts: 3,
      });
    });

    it('counts the records of the calls of the day toward the cap', async () => {
      await app.close();
      await startApp({ LLM_BASE_URL: server.baseUrl, LLM_DAILY_CAP: '1' }, { realConnector: true });
      const competitorId = await track('acme-crm');
      const first = await store(competitorId, 0);
      const second = await store(competitorId, 1000);
      server.enqueue(completion('Price dropped.'));

      await worker.runPass();
      await worker.runPass();

      expect((await snapshot(first))?.summary_status).toBe('READY');
      expect((await snapshot(second))?.summary_status).toBe('CAP_REACHED');
      expect(server.requests).toHaveLength(1);
    });

    it('fails the attempt with ERROR when the usage record cannot be stored, and sends no request (R6.13a)', async () => {
      const competitorId = await track('acme-crm');
      const id = await store(competitorId, 0);
      // Each new usage record breaks this rule, so its insert fails. Old rows are not checked.
      await app.knex.raw(
        'ALTER TABLE llm_usage ADD CONSTRAINT llm_usage_refuse_insert CHECK (item_count < 0) NOT VALID',
      );

      expect(await worker.runPass()).toBe(true);

      expect(server.requests).toEqual([]);
      expect(await snapshot(id)).toMatchObject({
        summary_status: 'PENDING',
        summary_error: null,
        summary_attempts: 1,
        summary_retry_at: at(2000),
      });
      expect(errorLog).toHaveBeenCalledTimes(1);
    });
  });

  describe('failures of the summary work (R3.6)', () => {
    it('fails the attempt with ERROR when the connector throws, and keeps the changes (R6.13a, R3.6)', async () => {
      const competitorId = await track('acme-crm');
      const id = await store(competitorId, 0);
      llm.enqueue(new Error('the connector failed'));

      expect(await worker.runPass()).toBe(true);

      expect(await snapshot(id)).toMatchObject({
        status: 'OK',
        changed: true,
        changes: PRICE_CHANGE,
        summary_status: 'PENDING',
        summary_error: null,
        summary_attempts: 1,
        summary_retry_at: at(2000),
      });
      expect(errorLog).toHaveBeenCalledTimes(1);
    });

    it('gives FAILED with ERROR after LLM_MAX_ATTEMPTS calls that throw (R6.13a, R6.20)', async () => {
      const competitorId = await track('acme-crm');
      const id = await store(competitorId, 0);
      llm.enqueue(new Error('one'), new Error('two'), new Error('three'));

      await worker.runPass();
      await app.clock.advance(2000);
      await worker.runPass();
      expect(await snapshot(id)).toMatchObject({
        summary_status: 'PENDING',
        summary_attempts: 2,
        summary_retry_at: at(2000 + 4000),
      });
      await app.clock.advance(4000);
      await worker.runPass();

      expect(await snapshot(id)).toMatchObject({
        summary_status: 'FAILED',
        summary_error: 'ERROR',
        summary_attempts: 3,
        summary_retry_at: null,
        changes: PRICE_CHANGE,
      });
      await app.clock.advance(60_000);
      expect(await worker.runPass()).toBe(false);
      expect(llm.calls).toHaveLength(3);
    });

    it('continues the loop after calls that throw, and summarises the next snapshot (R6.13a)', async () => {
      const competitorId = await track('acme-crm');
      const broken = await store(competitorId, 0);
      llm.enqueue(new Error('one'), new Error('two'), new Error('three'));

      worker.start();
      await waitFor(
        async () => (await snapshot(broken))?.summary_attempts === 1,
        'the first failed attempt',
      );
      await waitFor(() => app.clock.pendingSleeps === 1, 'the wait of the worker');
      await app.clock.advance(5000);
      await waitFor(
        async () => (await snapshot(broken))?.summary_attempts === 2,
        'the second failed attempt',
      );
      await waitFor(() => app.clock.pendingSleeps === 1, 'the wait of the worker');
      await app.clock.advance(5000);
      await waitFor(
        async () => (await snapshot(broken))?.summary_status === 'FAILED',
        'the last failed attempt',
      );

      const next = await store(competitorId, 1000);
      await waitFor(() => app.clock.pendingSleeps === 1, 'the wait of the worker');
      await app.clock.advance(5000);
      await waitFor(
        async () => (await snapshot(next))?.summary_status === 'READY',
        'the summary of the next snapshot',
      );
      expect((await snapshot(broken))?.summary_error).toBe('ERROR');
      expect(llm.calls).toHaveLength(4);
    });

    it('ignores the summary of a snapshot that the user removed during the call (R1.20a)', async () => {
      const competitorId = await track('acme-crm');
      await store(competitorId, 0);
      const held = llm.hold();
      const pass = worker.runPass();
      await held.arrived;

      await app.knex('competitors').where({ id: competitorId }).delete();
      held.release(answer('Price dropped.'));

      await expect(pass).resolves.toBe(true);
      expect(await app.knex('snapshots').select()).toEqual([]);
    });

    it('ignores the result for a snapshot that the retention job removed during the call (R7.2)', async () => {
      const competitorId = await track('acme-crm');
      const id = await store(competitorId, 0);
      const held = llm.hold();
      const pass = worker.runPass();
      await held.arrived;

      await app.knex('snapshots').where({ id }).delete();
      held.release(failure('TIMEOUT'));

      await expect(pass).resolves.toBe(true);
      expect(await app.knex('snapshots').select()).toEqual([]);
      expect(await app.knex('competitors').where({ id: competitorId }).first()).toBeDefined();
    });
  });

  describe('a restart (R6.23, R6.24)', () => {
    it('lets a new worker continue the attempts and the retry time of a PENDING snapshot', async () => {
      const competitorId = await track('acme-crm');
      const id = await store(competitorId, 0);
      llm.enqueue(failure('TIMEOUT'));
      await worker.runPass();

      const restarted = new SummaryWorker(
        app.knex,
        app.clock,
        llm,
        loadConfig({ LLM_MAX_ATTEMPTS: '3', LLM_DAILY_CAP: '100' }),
        { startBackgroundWork: false },
      );
      expect(await restarted.runPass()).toBe(false);

      await app.clock.advance(2000);
      llm.enqueue(failure('ERROR'));
      await restarted.runPass();

      expect(await snapshot(id)).toMatchObject({
        summary_status: 'PENDING',
        summary_attempts: 2,
        summary_retry_at: at(2000 + 4000),
      });
    });

    it('keeps the attempt count when the worker stops during a call', async () => {
      const competitorId = await track('acme-crm');
      const id = await store(competitorId, 0);
      const held = llm.hold();
      worker.start();
      await held.arrived;

      await worker.stop();

      expect(await snapshot(id)).toMatchObject({
        summary_status: 'PENDING',
        summary_attempts: 0,
        summary_retry_at: null,
        summary_error: null,
      });
      expect(errorLog).not.toHaveBeenCalled();
    });
  });

  describe('the loop (R6.3a, R6.5)', () => {
    const loopWaits = (): Promise<void> =>
      waitFor(() => app.clock.pendingSleeps === 1, 'the wait of the worker');

    it('starts the next pass a maximum of 5 seconds after a pass with no call', async () => {
      worker.start();
      await loopWaits();
      const competitorId = await track('acme-crm');
      const id = await store(competitorId, 0);

      await app.clock.advance(PASS_WAIT_MS - 1);
      expect(llm.calls).toEqual([]);

      await app.clock.advance(1);
      await waitFor(
        async () => (await snapshot(id))?.summary_status === 'READY',
        'the summary of the snapshot',
      );
    });

    it('starts the next pass at once after a pass with a call', async () => {
      const competitorId = await track('acme-crm');
      const ids = [await store(competitorId, 0), await store(competitorId, 1000)];

      worker.start();
      await waitFor(async () => {
        const rows = await app.knex('snapshots').whereIn('id', ids).pluck('summary_status');
        return rows.every((status) => status === 'READY');
      }, 'two summaries with no move of the clock');

      expect(llm.calls).toHaveLength(2);
    });

    it('has a maximum of one call in progress (R6.5)', async () => {
      const competitorId = await track('acme-crm');
      const first = await store(competitorId, 0);
      const second = await store(competitorId, 1000);
      const held = llm.hold();
      worker.start();
      await held.arrived;

      await app.clock.advance(PASS_WAIT_MS * 3);
      expect(llm.calls).toHaveLength(1);

      held.release(answer('Price dropped.'));
      await waitFor(
        async () => (await snapshot(second))?.summary_status === 'READY',
        'the second summary',
      );
      expect((await snapshot(first))?.summary_status).toBe('READY');
      expect(llm.maxCallsInProgress).toBe(1);
    });

    it('continues after a pass that throws', async () => {
      const competitorId = await track('acme-crm');
      const id = await store(competitorId, 0);
      llm.enqueue(new Error('the connector failed'));

      worker.start();
      await waitFor(() => errorLog.mock.calls.length === 1, 'the error of the first pass');
      await loopWaits();
      await app.clock.advance(PASS_WAIT_MS);

      await waitFor(
        async () => (await snapshot(id))?.summary_status === 'READY',
        'the summary after the error',
      );
    });

    it('starts with the application when the background work is on', async () => {
      await app.close();
      await startApp({}, { startBackgroundWork: true });
      const competitorId = await track('acme-crm');
      const id = await store(competitorId, 0);

      await app.clock.advance(PASS_WAIT_MS);

      await waitFor(
        async () => (await snapshot(id))?.summary_status === 'READY',
        'the summary of the snapshot',
      );
    });

    it('stops cleanly, also two times and before a start', async () => {
      await worker.stop();
      worker.start();
      await loopWaits();

      await worker.stop();
      await worker.stop();

      expect(app.clock.pendingSleeps).toBe(0);
    });
  });

  describe('polling does not wait for summary work (R6.3)', () => {
    it('stores new snapshots while an LLM call is in progress', async () => {
      await app.close();
      const source = await FakeSourceServer.start();
      try {
        await startApp({ SOURCE_BASE_URL: source.url });
        source.setDefault(
          'globex',
          listing({ title: 'Globex', tagline: 'CRM', price: '$10/mo', description: 'Text.' }),
        );
        const competitorId = await track('acme-crm');
        await store(competitorId, 0);
        await app.knex('competitors').insert({
          public_id: 'globex',
          state: 'ACTIVE',
          created_at: TEST_START_TIME,
          due_at: TEST_START_TIME,
        });
        const held = llm.hold();
        worker.start();
        await held.arrived;

        app.get(PollingScheduler).start();
        await waitFor(
          async () =>
            (await app
              .knex('snapshots')
              .join('competitors', 'competitors.id', 'snapshots.competitor_id')
              .where({ public_id: 'globex' })
              .first()) !== undefined,
          'a snapshot of the poll',
        );

        expect(llm.calls).toHaveLength(1);
        held.release(answer('Price dropped.'));
      } finally {
        await app.get(PollingScheduler).stop();
        await worker.stop();
        await source.close();
      }
    });
  });
});
