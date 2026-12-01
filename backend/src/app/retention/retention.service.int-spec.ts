import { Logger } from '@nestjs/common';
import { createTestApp, TEST_START_TIME, type TestApp } from '../../../test/utils/app/test-app';
import { waitFor } from '../../../test/utils/wait-for';
import { parsePrice } from '../../domain/listing/parse-price';
import type { PollResult } from '../../domain/value-objects/poll-result.value-object';
import type { CompetitorRow, SnapshotRow } from '../../infra/data/knex/knex.tables';
import { PollService } from '../polling/poll.service';
import { RetentionService } from './retention.service';

const DAY_MS = 24 * 60 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;
const RETENTION_DAYS = 90;

/** A time `days` days before the start of the test. */
const daysAgo = (days: number): Date => new Date(TEST_START_TIME.getTime() - days * DAY_MS);
/** Older than the limit of the retention. */
const OLD = daysAgo(RETENTION_DAYS + 1);
/** Newer than the limit of the retention. */
const NEW = daysAgo(1);

const ok = (price: string): PollResult => ({
  status: 'OK',
  listing: {
    title: 'Acme CRM',
    tagline: 'Simple CRM for small teams',
    price: parsePrice(price),
    description: 'Track leads and deals in one place.',
  },
});

describe('RetentionService (R7.2, R7.3, R11.9, R1.14, plan 3.5)', () => {
  let app: TestApp;
  let retention: RetentionService;
  let errorLog: jest.SpyInstance;

  const startApp = async (startBackgroundWork = false): Promise<void> => {
    app = await createTestApp(
      { RETENTION_DAYS: String(RETENTION_DAYS), POLL_INTERVAL_SECONDS: '60' },
      { startBackgroundWork },
    );
    retention = app.get(RetentionService);
  };

  beforeEach(async () => {
    errorLog = jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    await startApp();
  });

  afterEach(async () => {
    await app.close();
    jest.restoreAllMocks();
  });

  const track = async (publicId: string, values: Partial<CompetitorRow> = {}): Promise<string> => {
    const [row] = await app
      .knex('competitors')
      .insert({
        public_id: publicId,
        state: 'ACTIVE',
        created_at: daysAgo(200),
        due_at: daysAgo(-1),
        ...values,
      })
      .returning('id');
    return row?.id ?? '';
  };

  const storeListing = async (competitorId: string, createdAt: Date): Promise<string> => {
    const [row] = await app
      .knex('listings')
      .insert({
        competitor_id: competitorId,
        title: 'Acme CRM',
        tagline: 'Simple CRM for small teams',
        description: 'Track leads and deals in one place.',
        price_original_text: '$39/mo',
        price_amount_cents: 3900,
        price_currency: 'USD',
        price_period: 'MONTH',
        created_at: createdAt,
      })
      .returning('id');
    return row?.id ?? '';
  };

  const storeSnapshot = async (
    competitorId: string,
    fetchedAt: Date,
    values: Partial<Pick<SnapshotRow, 'listing_id' | 'changed' | 'summary_status'>> = {},
  ): Promise<string> => {
    const [row] = await app
      .knex('snapshots')
      .insert({
        competitor_id: competitorId,
        fetched_at: fetchedAt,
        status: 'OK',
        changed: false,
        first_listing: false,
        changes: '[]',
        summary_status: 'NOT_NEEDED',
        ...values,
      })
      .returning('id');
    return row?.id ?? '';
  };

  const storeUsage = async (calledAt: Date): Promise<void> => {
    await app.knex('llm_usage').insert({
      called_at: calledAt,
      operation: 'CHANGE_SUMMARY',
      model: 'mock-llm',
      item_count: 1,
      result: 'OK',
    });
  };

  const snapshotIds = async (): Promise<string[]> =>
    app.knex('snapshots').orderBy('id').pluck('id');
  const listingIds = async (): Promise<string[]> => app.knex('listings').orderBy('id').pluck('id');
  const competitor = async (id: string): Promise<CompetitorRow | undefined> =>
    app.knex('competitors').where({ id }).first();

  describe('snapshots (R7.2)', () => {
    it('removes the snapshots older than RETENTION_DAYS and keeps the newer ones', async () => {
      const id = await track('acme-crm');
      await storeSnapshot(id, OLD);
      const kept = await storeSnapshot(id, NEW);

      await retention.runOnce();

      expect(await snapshotIds()).toEqual([kept]);
    });

    it('keeps a snapshot of exactly RETENTION_DAYS days, and removes one a millisecond older', async () => {
      const id = await track('acme-crm');
      const atLimit = await storeSnapshot(id, daysAgo(RETENTION_DAYS));
      await storeSnapshot(id, new Date(daysAgo(RETENTION_DAYS).getTime() - 1));

      await retention.runOnce();

      expect(await snapshotIds()).toEqual([atLimit]);
    });

    it('removes all old snapshots in groups: five snapshots with a group size of 2', async () => {
      const id = await track('acme-crm');
      for (let i = 0; i < 5; i += 1) {
        await storeSnapshot(id, daysAgo(RETENTION_DAYS + 1 + i));
      }
      const kept = await storeSnapshot(id, NEW);

      await retention.runOnce({ groupSize: 2 });

      expect(await snapshotIds()).toEqual([kept]);
    });

    it('removes the old snapshots of a PAUSED competitor (R1.14)', async () => {
      const id = await track('paused-crm', { state: 'PAUSED' });
      await storeSnapshot(id, OLD);

      await retention.runOnce();

      expect(await snapshotIds()).toEqual([]);
    });

    it('removes an old snapshot that waits for its summary', async () => {
      const id = await track('acme-crm');
      await storeSnapshot(id, OLD, { changed: true, summary_status: 'PENDING' });
      await storeSnapshot(id, OLD, { changed: true, summary_status: 'CAP_REACHED' });

      await retention.runOnce();

      expect(await snapshotIds()).toEqual([]);
    });
  });

  describe('the copies of the list view (plan 3.5 step 2)', () => {
    it('sets the three copies to null when they are older than the limit', async () => {
      const id = await track('acme-crm', {
        last_polled_at: OLD,
        last_status: 'OK',
        last_changed_at: OLD,
      });

      await retention.runOnce();

      expect(await competitor(id)).toMatchObject({
        last_polled_at: null,
        last_status: null,
        last_changed_at: null,
      });
    });

    it('clears only lastChangedAt when the last change is old and a newer poll stays', async () => {
      const id = await track('acme-crm', {
        last_polled_at: NEW,
        last_status: 'NOT_LISTED',
        last_changed_at: OLD,
      });
      await storeSnapshot(id, OLD, { changed: true });
      const kept = await storeSnapshot(id, NEW);

      await retention.runOnce();

      expect(await snapshotIds()).toEqual([kept]);
      expect(await competitor(id)).toMatchObject({
        last_polled_at: NEW,
        last_status: 'NOT_LISTED',
        last_changed_at: null,
      });
    });

    it('keeps the copies that are newer than the limit', async () => {
      const id = await track('acme-crm', {
        last_polled_at: NEW,
        last_status: 'OK',
        last_changed_at: NEW,
      });

      await retention.runOnce();

      expect(await competitor(id)).toMatchObject({
        last_polled_at: NEW,
        last_status: 'OK',
        last_changed_at: NEW,
      });
    });

    it('clears the copies of a PAUSED competitor (R1.14)', async () => {
      const id = await track('paused-crm', {
        state: 'PAUSED',
        last_polled_at: OLD,
        last_status: 'OK',
      });

      await retention.runOnce();

      expect(await competitor(id)).toMatchObject({ last_polled_at: null, last_status: null });
    });
  });

  describe('listings (R7.3, plan 3.5 step 3)', () => {
    it('removes an old listing that no snapshot uses and that is not a last listing', async () => {
      const id = await track('acme-crm');
      await storeListing(id, OLD);
      const last = await storeListing(id, OLD);
      await app.knex('competitors').where({ id }).update({ last_listing_id: last, listed: true });

      await retention.runOnce();

      expect(await listingIds()).toEqual([last]);
    });

    it('keeps the last listing and the listed flag when its snapshots are gone', async () => {
      const id = await track('acme-crm');
      const last = await storeListing(id, OLD);
      await app.knex('competitors').where({ id }).update({ last_listing_id: last, listed: false });
      await storeSnapshot(id, OLD, { listing_id: last });

      await retention.runOnce();

      expect(await snapshotIds()).toEqual([]);
      expect(await listingIds()).toEqual([last]);
      expect(await competitor(id)).toMatchObject({ last_listing_id: last, listed: false });
    });

    it('keeps an old listing that a newer snapshot uses', async () => {
      const id = await track('acme-crm');
      const used = await storeListing(id, OLD);
      await storeSnapshot(id, NEW, { listing_id: used });

      await retention.runOnce();

      expect(await listingIds()).toEqual([used]);
    });

    it('keeps a newer listing that no snapshot uses', async () => {
      const id = await track('acme-crm');
      const recent = await storeListing(id, NEW);

      await retention.runOnce();

      expect(await listingIds()).toEqual([recent]);
    });

    it('removes old unused listings in groups', async () => {
      const id = await track('acme-crm');
      for (let i = 0; i < 5; i += 1) {
        await storeListing(id, OLD);
      }

      await retention.runOnce({ groupSize: 2 });

      expect(await listingIds()).toEqual([]);
    });

    it('lets the next poll compare with a last listing that no snapshot uses (R7.3, R5.2)', async () => {
      const polls = app.get(PollService);
      const id = await track('acme-crm');
      await polls.record({
        competitorId: id,
        fetchedAt: new Date(OLD.getTime() - DAY_MS),
        result: ok('$39/mo'),
      });

      await retention.runOnce();
      expect(await snapshotIds()).toEqual([]);
      expect(await listingIds()).toHaveLength(1);

      await polls.record({ competitorId: id, fetchedAt: TEST_START_TIME, result: ok('$39/mo') });
      await polls.record({ competitorId: id, fetchedAt: TEST_START_TIME, result: ok('$29/mo') });

      const [same, changed] = await app.knex('snapshots').orderBy('id');
      expect(same).toMatchObject({ changed: false, first_listing: false, changes: [] });
      expect(changed).toMatchObject({
        changed: true,
        changes: [{ field: 'price', from: '$39/mo', to: '$29/mo' }],
      });
    });
  });

  describe('usage records (R11.9)', () => {
    it('removes the usage records older than the limit and keeps the newer ones', async () => {
      await storeUsage(OLD);
      await storeUsage(NEW);
      await storeUsage(TEST_START_TIME);

      await retention.runOnce();

      expect(await app.knex('llm_usage').orderBy('called_at').pluck('called_at')).toEqual([
        NEW,
        TEST_START_TIME,
      ]);
    });
  });

  describe('the loop (R7.2)', () => {
    const loopWaits = (): Promise<void> =>
      waitFor(() => app.clock.pendingSleeps === 1, 'the wait of the retention job');

    it('runs at the start and then one time each hour', async () => {
      const id = await track('acme-crm');
      retention.start();
      await loopWaits();

      await storeSnapshot(id, OLD);
      await app.clock.advance(HOUR_MS - 1);
      expect(await snapshotIds()).toHaveLength(1);

      await app.clock.advance(1);
      await waitFor(async () => (await snapshotIds()).length === 0, 'the second run');
    });

    it('logs an error of one run and does the next run', async () => {
      const id = await track('acme-crm');
      await storeSnapshot(id, OLD);
      await app.knex.raw('ALTER TABLE snapshots RENAME TO snapshots_moved');
      retention.start();
      await waitFor(() => errorLog.mock.calls.length === 1, 'the error of the first run');
      await loopWaits();

      await app.knex.raw('ALTER TABLE snapshots_moved RENAME TO snapshots');
      await app.clock.advance(HOUR_MS);

      await waitFor(async () => (await snapshotIds()).length === 0, 'the run after the error');
    });

    it('starts with the application when the background work is on', async () => {
      await app.close();
      await startApp(true);
      const id = await track('acme-crm');
      await storeSnapshot(id, OLD);

      await app.clock.advance(HOUR_MS);

      await waitFor(async () => (await snapshotIds()).length === 0, 'a run of the job');
    });

    it('stops cleanly, also two times and before a start', async () => {
      await retention.stop();
      retention.start();
      await loopWaits();

      await retention.stop();
      await retention.stop();

      expect(app.clock.pendingSleeps).toBe(0);
    });
  });
});
