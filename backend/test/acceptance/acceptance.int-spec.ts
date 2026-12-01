import { Logger } from '@nestjs/common';
import request from 'supertest';
import { PollingScheduler } from '../../src/app/polling/polling-scheduler.service';
import { createTestApp, TEST_START_TIME, type TestApp } from '../utils/app/test-app';
import { answer, failure, FakeLlmConnector } from '../utils/fakers/fake-llm-connector';
import {
  FakeSourceServer,
  listing,
  notFound,
  rateLimited,
} from '../utils/fakers/fake-source-server';
import { waitFor } from '../utils/wait-for';

/**
 * The acceptance tests of R10.8. Each test goes from the add request to the timeline answer,
 * through the HTTP API only, with the real scheduler, summary worker, retention job and database.
 * The source is the fake source server and the LLM is the fake connector (R10.7, R11.10).
 * The fixtures are in this file. No test reads the `listings.json` of the provided source.
 *
 * The fake clock moves in small steps. Before each step, the test waits until the system is
 * quiet: the three loops sleep and no poll is in progress. Thus each result is exact.
 */

const POLL_INTERVAL_MS = 10_000;
/** The step of the fake clock. It is the idle wait of the scheduler. */
const STEP_MS = 500;
/** The scheduler loop, the summary worker and the retention job each have one sleep. */
const LOOPS = 3;

const ACME = {
  title: 'Acme CRM',
  tagline: 'Simple CRM for small teams',
  price: '$39/mo',
  description: 'Track leads &amp; deals in one place.',
};

interface ApiSnapshot {
  readonly fetchedAt: string;
  readonly status: string;
  readonly error: string | null;
  readonly title: string | null;
  readonly price: string | null;
  readonly priceDetail: {
    readonly originalText: string;
    readonly amountCents: number | null;
    readonly currency: string | null;
    readonly period: string | null;
  } | null;
  readonly description: string | null;
  readonly changed: boolean;
  readonly firstListing: boolean;
  readonly changes: readonly { field: string; from: string; to: string }[];
  readonly summary: string | null;
  readonly summaryStatus: string;
  readonly summaryError: string | null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Reads a timeline answer. The fields are checked by the assertions of each test. */
function isSnapshotList(value: unknown): value is ApiSnapshot[] {
  return Array.isArray(value) && value.every((item) => isRecord(item) && 'fetchedAt' in item);
}

describe('Acceptance tests (R10.8)', () => {
  let app: TestApp;
  let source: FakeSourceServer;
  let llm: FakeLlmConnector;

  const start = async (env: Record<string, string> = {}): Promise<void> => {
    llm = new FakeLlmConnector();
    source = await FakeSourceServer.start({ now: () => app.clock.now() });
    app = await createTestApp(
      {
        SOURCE_BASE_URL: source.url,
        SOURCE_MAX_RPS: '4',
        POLL_INTERVAL_SECONDS: String(POLL_INTERVAL_MS / 1000),
        LLM_MAX_ATTEMPTS: '3',
        ...env,
      },
      { startBackgroundWork: true, llmConnector: llm },
    );
  };

  beforeEach(() => {
    jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
  });

  afterEach(async () => {
    await app.close();
    await source.close();
    jest.restoreAllMocks();
  });

  const elapsed = (iso: string): number => new Date(iso).getTime() - TEST_START_TIME.getTime();

  /** Waits until the three loops sleep and no poll is in progress. */
  const settle = (): Promise<void> =>
    waitFor(
      () => app.clock.pendingSleeps === LOOPS && app.get(PollingScheduler).pollsInProgress === 0,
      'a quiet system',
    );

  /** Moves the clock in steps until `condition` is true. Fails after `maxMs` of clock time. */
  const advanceUntil = async (
    condition: () => Promise<boolean>,
    description: string,
    maxMs = 10 * POLL_INTERVAL_MS,
  ): Promise<void> => {
    const deadline = app.clock.now().getTime() + maxMs;
    for (;;) {
      await settle();
      if (await condition()) {
        return;
      }
      if (app.clock.now().getTime() >= deadline) {
        throw new Error(`The clock moved ${maxMs} ms and ${description} did not happen`);
      }
      await app.clock.advance(STEP_MS);
    }
  };

  /** Moves the clock by `ms` in steps, with a quiet system after each step. */
  const advance = async (ms: number): Promise<void> => {
    for (let moved = 0; moved < ms; moved += STEP_MS) {
      await settle();
      await app.clock.advance(Math.min(STEP_MS, ms - moved));
    }
    await settle();
  };

  const add = async (id: string): Promise<void> => {
    await request(app.server).post('/api/competitors').send({ id }).expect(201, { id });
  };

  const timeline = async (id: string): Promise<ApiSnapshot[]> => {
    const response = await request(app.server).get(`/api/competitors/${id}/snapshots`).expect(200);
    const body: unknown = response.body;
    if (!isSnapshotList(body)) {
      throw new Error('The timeline answer is not a list of snapshots');
    }
    return body;
  };

  /** Moves the clock until the timeline of `id` has `count` snapshots or more. */
  const snapshotsOf = async (id: string, count: number): Promise<ApiSnapshot[]> => {
    await advanceUntil(
      async () => (await timeline(id)).length >= count,
      `${count} snapshots of ${id}`,
    );
    return timeline(id);
  };

  /**
   * Moves the clock until the newest snapshot with `changed: true` of `id` has a final summary
   * state, and gives that snapshot. Later polls with no change can come during the wait.
   */
  const summaryOfLastChange = async (id: string): Promise<ApiSnapshot> => {
    const lastChange = async (): Promise<ApiSnapshot | undefined> =>
      (await timeline(id)).find((snapshot) => snapshot.changed);
    await advanceUntil(async () => {
      const change = await lastChange();
      return change !== undefined && change.summaryStatus !== 'PENDING';
    }, `a final summary state of the last change of ${id}`);
    const change = await lastChange();
    if (change === undefined) {
      throw new Error(`${id} has no change`);
    }
    return change;
  };

  it('1. a price decrease', async () => {
    await start();
    source.setDefault('acme-crm', listing(ACME));
    await add('acme-crm');
    await snapshotsOf('acme-crm', 1);

    // The same price in a different format, and noise fields: not a change.
    source.setDefault(
      'acme-crm',
      listing({ ...ACME, price: 'USD 39 per month', title: 'ACME CRM', seen: 42 }),
    );
    await snapshotsOf('acme-crm', 2);
    source.setDefault('acme-crm', listing({ ...ACME, price: 'USD 29.00 per month' }));
    llm.enqueue(answer('Price dropped from $39/mo to $29/mo.'));
    await snapshotsOf('acme-crm', 3);
    await summaryOfLastChange('acme-crm');

    const [decrease, same, first] = await timeline('acme-crm');
    expect(first).toMatchObject({
      status: 'OK',
      title: 'Acme CRM',
      price: '$39/mo',
      description: 'Track leads & deals in one place.',
      changed: false,
      firstListing: true,
      summaryStatus: 'NOT_NEEDED',
    });
    expect(same).toMatchObject({
      title: 'Acme CRM',
      price: '$39/mo',
      priceDetail: { originalText: '$39/mo' },
      changed: false,
      changes: [],
      summaryStatus: 'NOT_NEEDED',
    });
    expect(decrease).toMatchObject({
      status: 'OK',
      price: '$29/mo',
      priceDetail: {
        originalText: 'USD 29.00 per month',
        amountCents: 2900,
        currency: 'USD',
        period: 'MONTH',
      },
      changed: true,
      firstListing: false,
      changes: [{ field: 'price', from: '$39/mo', to: '$29/mo' }],
      summary: 'Price dropped from $39/mo to $29/mo.',
      summaryStatus: 'READY',
      summaryError: null,
    });
    const competitors = await request(app.server).get('/api/competitors').expect(200);
    expect(competitors.body).toEqual([
      expect.objectContaining({ id: 'acme-crm', lastStatus: 'OK', changedInLast24h: true }),
    ]);
  });

  it('2. a listing that goes to NOT_LISTED and comes back', async () => {
    await start();
    source.setDefault('acme-crm', listing(ACME));
    await add('acme-crm');
    await snapshotsOf('acme-crm', 1);

    source.setDefault('acme-crm', notFound());
    await snapshotsOf('acme-crm', 3);
    source.setDefault('acme-crm', listing(ACME));
    await snapshotsOf('acme-crm', 4);

    const [back, stillGone, gone, first] = await timeline('acme-crm');
    expect(first).toMatchObject({ status: 'OK', firstListing: true, changed: false });
    expect(gone).toMatchObject({
      status: 'NOT_LISTED',
      title: null,
      price: null,
      priceDetail: null,
      changed: true,
      changes: [{ field: 'availability', from: 'LISTED', to: 'NOT_LISTED' }],
      summary: 'The listing is no longer available at the source.',
      summaryStatus: 'READY',
    });
    expect(stillGone).toMatchObject({
      status: 'NOT_LISTED',
      changed: false,
      changes: [],
      summaryStatus: 'NOT_NEEDED',
    });
    expect(back).toMatchObject({
      status: 'OK',
      title: 'Acme CRM',
      price: '$39/mo',
      changed: true,
      firstListing: false,
      changes: [{ field: 'availability', from: 'NOT_LISTED', to: 'LISTED' }],
      summary: 'The listing is available at the source again.',
      summaryStatus: 'READY',
    });
    // R6.2: the two availability changes need no LLM call.
    expect(llm.calls).toEqual([]);
  });

  it('3. a free price', async () => {
    await start();
    source.setDefault('acme-crm', listing(ACME));
    await add('acme-crm');
    await snapshotsOf('acme-crm', 1);

    source.setDefault('acme-crm', listing({ ...ACME, price: 'Free forever' }));
    llm.enqueue(answer('The product is now free.'));
    await snapshotsOf('acme-crm', 2);
    await summaryOfLastChange('acme-crm');
    // Another format of a free price is the same price.
    source.setDefault('acme-crm', listing({ ...ACME, price: '$0/mo' }));
    await snapshotsOf('acme-crm', 3);

    const [sameFree, free] = await timeline('acme-crm');
    expect(free).toMatchObject({
      price: 'Free',
      priceDetail: {
        originalText: 'Free forever',
        amountCents: 0,
        currency: null,
        period: null,
      },
      changed: true,
      changes: [{ field: 'price', from: '$39/mo', to: 'Free' }],
      summary: 'The product is now free.',
      summaryStatus: 'READY',
    });
    expect(sameFree).toMatchObject({
      price: 'Free',
      priceDetail: { originalText: 'Free forever', amountCents: 0 },
      changed: false,
      summaryStatus: 'NOT_NEEDED',
    });
  });

  it('4. a price for each seat', async () => {
    await start();
    source.setDefault('acme-crm', listing({ ...ACME, price: '$12/seat/mo' }));
    await add('acme-crm');
    await snapshotsOf('acme-crm', 1);

    source.setDefault('acme-crm', listing({ ...ACME, price: 'USD 12 per seat per month' }));
    await snapshotsOf('acme-crm', 2);
    source.setDefault('acme-crm', listing({ ...ACME, price: '$15 / seat / month' }));
    llm.enqueue(answer('The price for each seat went up to $15/seat/mo.'));
    await snapshotsOf('acme-crm', 3);
    await summaryOfLastChange('acme-crm');

    const [increase, same, first] = await timeline('acme-crm');
    expect(first).toMatchObject({
      price: '$12/seat/mo',
      priceDetail: { amountCents: 1200, currency: 'USD', period: 'SEAT_MONTH' },
    });
    expect(same).toMatchObject({ price: '$12/seat/mo', changed: false });
    expect(increase).toMatchObject({
      price: '$15/seat/mo',
      priceDetail: {
        originalText: '$15 / seat / month',
        amountCents: 1500,
        currency: 'USD',
        period: 'SEAT_MONTH',
      },
      changed: true,
      changes: [{ field: 'price', from: '$12/seat/mo', to: '$15/seat/mo' }],
      summary: 'The price for each seat went up to $15/seat/mo.',
      summaryStatus: 'READY',
    });
  });

  it('5. a 429 from the source', async () => {
    await start();
    source.enqueue('acme-crm', rateLimited('2'));
    source.setDefault('acme-crm', listing(ACME));
    source.setDefault('globex', listing({ ...ACME, title: 'Globex' }));
    await add('acme-crm');
    // The second competitor is due 1 ms later, so the order of the two is fixed (R2.3).
    await app.clock.advance(1);
    await add('globex');

    await advanceUntil(() => Promise.resolve(source.requests.length >= 1), 'the first request');
    const firstRequestAt = source.requests[0]?.startedAt.getTime() ?? 0;
    // The 429 makes no snapshot, and the 2 seconds of Retry-After delay all competitors.
    await advance(1500);
    expect(await timeline('acme-crm')).toEqual([]);
    expect(await timeline('globex')).toEqual([]);

    const [acme] = await snapshotsOf('acme-crm', 1);
    const [globex] = await snapshotsOf('globex', 1);
    const start429 = firstRequestAt - TEST_START_TIME.getTime();
    expect(acme).toMatchObject({ status: 'OK', firstListing: true });
    expect(elapsed(acme?.fetchedAt ?? '')).toBe(start429 + 2000);
    // The second request waits for the 429 and for the gate. The clock moves in steps, so the
    // request starts at the first step after that time.
    const globexAt = elapsed(globex?.fetchedAt ?? '');
    expect(globexAt).toBeGreaterThanOrEqual(start429 + 2000 + 250);
    expect(globexAt).toBeLessThanOrEqual(start429 + 2000 + 250 + STEP_MS);

    // Polling continues at the poll interval.
    const later = await snapshotsOf('acme-crm', 2);
    expect(elapsed(later[0]?.fetchedAt ?? '')).toBe(start429 + 2000 + POLL_INTERVAL_MS);
    expect(await snapshotsOf('globex', 2)).toHaveLength(2);
  });

  it('6. an LLM timeout, and a daily count at the cap', async () => {
    await start({ LLM_DAILY_CAP: '3' });
    source.setDefault('acme-crm', listing(ACME));
    await add('acme-crm');
    await snapshotsOf('acme-crm', 1);

    // Three attempts end with a timeout.
    llm.enqueue(failure('TIMEOUT'), failure('TIMEOUT'), failure('TIMEOUT'));
    source.setDefault('acme-crm', listing({ ...ACME, price: '$29/mo' }));
    await snapshotsOf('acme-crm', 2);
    const timedOut = await summaryOfLastChange('acme-crm');
    expect(timedOut).toMatchObject({
      price: '$29/mo',
      changed: true,
      changes: [{ field: 'price', from: '$39/mo', to: '$29/mo' }],
      summary: null,
      summaryStatus: 'FAILED',
      summaryError: 'TIMEOUT',
    });
    expect(llm.calls).toHaveLength(3);

    // The calls of the day reach the cap. The fake connector stores no usage record, so the
    // test stores the records of those calls.
    await app.knex('llm_usage').insert(
      [0, 1, 2].map(() => ({
        called_at: app.clock.now(),
        operation: 'CHANGE_SUMMARY' as const,
        model: 'fake',
        item_count: 1,
        result: 'TIMEOUT' as const,
      })),
    );
    const status = await request(app.server).get('/api/status').expect(200);
    expect(status.body).toMatchObject({ llm: { callsToday: 3, dailyCap: 3 } });

    source.setDefault('acme-crm', listing({ ...ACME, price: '$19/mo' }));
    await advanceUntil(
      async () => (await timeline('acme-crm')).some((snapshot) => snapshot.price === '$19/mo'),
      'the poll of the new price',
    );
    const capped = await summaryOfLastChange('acme-crm');
    expect(capped).toMatchObject({
      price: '$19/mo',
      changed: true,
      changes: [{ field: 'price', from: '$29/mo', to: '$19/mo' }],
      summary: null,
      summaryStatus: 'CAP_REACHED',
      summaryError: null,
    });
    expect(llm.calls).toHaveLength(3);

    // Polling continues at the cap (R6.11a), and the timeline keeps both snapshots.
    const count = (await timeline('acme-crm')).length;
    const all = await snapshotsOf('acme-crm', count + 1);
    expect(all[0]).toMatchObject({ changed: false, summaryStatus: 'NOT_NEEDED' });
    expect(all.filter((snapshot) => snapshot.changed).map((s) => s.summaryStatus)).toEqual([
      'CAP_REACHED',
      'FAILED',
    ]);
  });
});
