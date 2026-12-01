import request from 'supertest';
import { PollingScheduler } from '../app/polling/polling-scheduler.service';
import { createTestApp, TEST_START_TIME, type TestApp } from '../../test/utils/app/test-app';
import { FakeSourceServer, listing } from '../../test/utils/fakers/fake-source-server';
import { waitFor } from '../../test/utils/wait-for';

const at = (ms: number): Date => new Date(TEST_START_TIME.getTime() + ms);

describe('StatusController: GET /api/status (R8.8)', () => {
  let app: TestApp;
  let source: FakeSourceServer;

  beforeEach(async () => {
    source = await FakeSourceServer.start();
    app = await createTestApp({ SOURCE_BASE_URL: source.url, LLM_DAILY_CAP: '2000' });
  });

  afterEach(async () => {
    await app.close();
    await source.close();
  });

  const track = async (
    publicId: string,
    dueAt: Date,
    state: 'ACTIVE' | 'PAUSED' = 'ACTIVE',
  ): Promise<void> => {
    await app.knex('competitors').insert({
      public_id: publicId,
      state,
      created_at: at(-60 * 60 * 1000),
      due_at: dueAt,
    });
  };
  const storeUsage = async (calledAt: Date, count = 1): Promise<void> => {
    await app.knex('llm_usage').insert(
      Array.from({ length: count }, () => ({
        called_at: calledAt,
        operation: 'CHANGE_SUMMARY' as const,
        model: 'mock-llm',
        item_count: 1,
      })),
    );
  };
  const status = async (): Promise<unknown> => {
    const response = await request(app.server).get('/api/status').expect(200);
    return response.body;
  };

  it('gives 0 due competitors and a lag of 0 when no competitor is due', async () => {
    await track('later-crm', at(1000));

    expect(await status()).toEqual({
      scheduler: { dueCount: 0, lagSeconds: 0 },
      llm: { callsToday: 0, dailyCap: 2000 },
    });
  });

  it('counts the due competitors and gives the lag of the earliest due time', async () => {
    await track('late-crm', at(-40_000));
    await track('later-crm', at(-10_500));
    await track('now-crm', at(0));
    await track('future-crm', at(1));

    expect(await status()).toMatchObject({ scheduler: { dueCount: 3, lagSeconds: 40 } });
  });

  it('does not count a PAUSED competitor (R2.2)', async () => {
    await track('paused-crm', at(-90_000), 'PAUSED');
    await track('acme-crm', at(-5000));

    expect(await status()).toMatchObject({ scheduler: { dueCount: 1, lagSeconds: 5 } });
  });

  it('does not count a competitor with a poll in progress', async () => {
    const held = source.hold('slow-crm');
    await track('slow-crm', at(-60_000));
    await track('acme-crm', at(-5000));
    const scheduler = app.get(PollingScheduler);
    scheduler.start();
    try {
      await held.arrived;
      // The fake clock does not move, so the rate gate holds the request of acme-crm.
      await waitFor(() => app.clock.pendingSleeps === 1, 'the wait of the scheduler at the gate');

      expect(scheduler.pollsInProgress).toBe(1);
      expect(await status()).toMatchObject({ scheduler: { dueCount: 1, lagSeconds: 5 } });
    } finally {
      held.release(listing({ title: 'A', tagline: 'B', price: '$1/mo', description: 'C' }));
      await scheduler.stop();
    }
  });

  it('gives the number of usage records of the current UTC day and the cap (R6.10)', async () => {
    await storeUsage(new Date('2026-09-09T23:59:59.999Z'), 4);
    await storeUsage(new Date('2026-09-10T00:00:00.000Z'), 2);
    await storeUsage(at(0), 1);

    expect(await status()).toMatchObject({ llm: { callsToday: 3, dailyCap: 2000 } });
  });

  it('counts a usage record of a call that has no result yet', async () => {
    await app.knex('llm_usage').insert({
      called_at: at(0),
      operation: 'CHANGE_SUMMARY',
      model: 'mock-llm',
      item_count: 1,
      result: null,
    });

    expect(await status()).toMatchObject({ llm: { callsToday: 1 } });
  });

  it('gives the cap of the configuration', async () => {
    await app.close();
    app = await createTestApp({ LLM_DAILY_CAP: '7' });

    expect(await status()).toMatchObject({ llm: { dailyCap: 7 } });
  });
});
