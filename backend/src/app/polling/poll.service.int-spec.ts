import { createTestApp, TEST_START_TIME, type TestApp } from '../../../test/utils/app/test-app';
import { parsePrice } from '../../domain/listing/parse-price';
import type { Listing } from '../../domain/value-objects/listing.value-object';
import type { PollResult } from '../../domain/value-objects/poll-result.value-object';
import type { CompetitorRow, ListingRow, SnapshotRow } from '../../infra/data/knex/knex.tables';
import { PollService } from './poll.service';

const INTERVAL_SECONDS = 60;
const at = (seconds: number): Date => new Date(TEST_START_TIME.getTime() + seconds * 1000);

const listing = (fields: Partial<Record<keyof Listing, string>> = {}): Listing => ({
  title: fields.title ?? 'Acme CRM',
  tagline: fields.tagline ?? 'Simple CRM for small teams',
  price: parsePrice(fields.price ?? '$39/mo'),
  description: fields.description ?? 'Track leads and deals in one place.',
});
const ok = (fields: Partial<Record<keyof Listing, string>> = {}): PollResult => ({
  status: 'OK',
  listing: listing(fields),
});
const NOT_LISTED: PollResult = { status: 'NOT_LISTED' };

describe('PollService: the poll transaction (R3.3 to R3.6, R5, R2.1, R1.20a)', () => {
  let app: TestApp;
  let polls: PollService;
  let competitorId: string;

  beforeAll(async () => {
    app = await createTestApp({ POLL_INTERVAL_SECONDS: String(INTERVAL_SECONDS) });
    polls = app.get(PollService);
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(async () => {
    await app.knex('competitors').delete();
    const [row] = await app
      .knex('competitors')
      .insert({
        public_id: 'acme-crm',
        state: 'ACTIVE',
        created_at: TEST_START_TIME,
        due_at: TEST_START_TIME,
      })
      .returning('id');
    competitorId = row?.id ?? '';
  });

  const record = (seconds: number, result: PollResult): Promise<void> =>
    polls.record({ competitorId, fetchedAt: at(seconds), result });
  const competitor = async (): Promise<CompetitorRow | undefined> =>
    app.knex('competitors').where({ id: competitorId }).first();
  const snapshots = async (): Promise<SnapshotRow[]> => app.knex('snapshots').orderBy('id');
  const listings = async (): Promise<ListingRow[]> => app.knex('listings').orderBy('id');

  describe('a first OK poll', () => {
    it('stores one listing and one snapshot that refers to it', async () => {
      await record(0, ok({ price: 'USD 39 per month' }));

      const [stored, ...otherListings] = await listings();
      expect(otherListings).toEqual([]);
      expect(stored).toEqual({
        id: stored?.id,
        competitor_id: competitorId,
        title: 'Acme CRM',
        tagline: 'Simple CRM for small teams',
        description: 'Track leads and deals in one place.',
        price_original_text: 'USD 39 per month',
        price_amount_cents: 3900,
        price_currency: 'USD',
        price_period: 'MONTH',
        created_at: at(0),
      });
      const [snapshot, ...otherSnapshots] = await snapshots();
      expect(otherSnapshots).toEqual([]);
      expect([snapshot]).toEqual([
        {
          id: snapshot?.id,
          competitor_id: competitorId,
          fetched_at: at(0),
          status: 'OK',
          error: null,
          listing_id: stored?.id,
          partial_listing: null,
          changed: false,
          first_listing: true,
          changes: [],
          summary: null,
          summary_status: 'NOT_NEEDED',
          summary_error: null,
          summary_attempts: 0,
          summary_retry_at: null,
        },
      ]);
    });

    it('sets the last listing, the listed flag and the values of the list view', async () => {
      await record(0, ok());

      const [stored] = await listings();
      expect(await competitor()).toMatchObject({
        last_listing_id: stored?.id,
        listed: true,
        last_polled_at: at(0),
        last_status: 'OK',
        last_changed_at: null,
      });
    });
  });

  describe('a second OK poll with four equal fields', () => {
    it('stores a snapshot that refers to the same listing, and no new listing (R5.4)', async () => {
      await record(0, ok({ price: '$39/mo' }));
      await record(60, ok({ price: 'USD 39 per month', title: 'ACME CRM' }));

      const [stored, ...otherListings] = await listings();
      const [, second] = await snapshots();
      expect(otherListings).toEqual([]);
      expect(stored?.price_original_text).toBe('$39/mo');
      expect(second).toMatchObject({
        fetched_at: at(60),
        status: 'OK',
        listing_id: stored?.id,
        changed: false,
        first_listing: false,
        changes: [],
        summary_status: 'NOT_NEEDED',
      });
      expect(await competitor()).toMatchObject({
        last_listing_id: stored?.id,
        last_polled_at: at(60),
        last_changed_at: null,
      });
    });
  });

  describe('an OK poll with a field that is not equal', () => {
    it('stores a new listing, a change list and a summary that waits', async () => {
      await record(0, ok({ price: '$39/mo' }));
      await record(60, ok({ price: '$29/mo' }));

      const [first, second, ...otherListings] = await listings();
      const [, changed] = await snapshots();
      expect(otherListings).toEqual([]);
      expect(second).toMatchObject({ price_amount_cents: 2900, created_at: at(60) });
      expect(changed).toMatchObject({
        status: 'OK',
        listing_id: second?.id,
        changed: true,
        first_listing: false,
        changes: [{ field: 'price', from: '$39/mo', to: '$29/mo' }],
        summary: null,
        summary_status: 'PENDING',
      });
      expect(second?.id).not.toBe(first?.id);
      expect(await competitor()).toMatchObject({
        last_listing_id: second?.id,
        listed: true,
        last_changed_at: at(60),
      });
    });

    it('keeps the listing of the snapshot before', async () => {
      await record(0, ok({ price: '$39/mo' }));
      await record(60, ok({ price: '$29/mo' }));

      const [first] = await listings();
      const [firstSnapshot] = await snapshots();
      expect(firstSnapshot?.listing_id).toBe(first?.id);
      expect(first?.price_amount_cents).toBe(3900);
    });
  });

  describe('NOT_LISTED polls', () => {
    it('before a first listing: a snapshot with no change, and the state stays not set', async () => {
      await record(0, NOT_LISTED);

      expect(await listings()).toEqual([]);
      expect(await snapshots()).toMatchObject([
        {
          status: 'NOT_LISTED',
          listing_id: null,
          changed: false,
          first_listing: false,
          changes: [],
          summary_status: 'NOT_NEEDED',
        },
      ]);
      expect(await competitor()).toMatchObject({
        last_listing_id: null,
        listed: null,
        last_status: 'NOT_LISTED',
        last_changed_at: null,
      });
    });

    it('after a listing: an availability change with its sentence, and the last listing stays', async () => {
      await record(0, ok());
      await record(60, NOT_LISTED);
      await record(120, NOT_LISTED);

      const [stored] = await listings();
      const [, gone, stillGone] = await snapshots();
      expect(gone).toMatchObject({
        status: 'NOT_LISTED',
        listing_id: null,
        changed: true,
        changes: [{ field: 'availability', from: 'LISTED', to: 'NOT_LISTED' }],
        summary: 'The listing is no longer available at the source.',
        summary_status: 'READY',
      });
      expect(stillGone).toMatchObject({
        changed: false,
        changes: [],
        summary_status: 'NOT_NEEDED',
      });
      expect(await competitor()).toMatchObject({
        last_listing_id: stored?.id,
        listed: false,
        last_changed_at: at(60),
      });
    });

    it('a listing that comes back with equal fields refers to the last listing again', async () => {
      await record(0, ok());
      await record(60, NOT_LISTED);
      await record(120, ok({ title: 'ACME CRM' }));

      const allListings = await listings();
      const [, , back] = await snapshots();
      expect(allListings).toHaveLength(1);
      expect(back).toMatchObject({
        status: 'OK',
        listing_id: allListings[0]?.id,
        changed: true,
        changes: [{ field: 'availability', from: 'NOT_LISTED', to: 'LISTED' }],
        summary: 'The listing is available at the source again.',
        summary_status: 'READY',
      });
      expect(await competitor()).toMatchObject({ listed: true, last_changed_at: at(120) });
    });

    it('a listing that comes back with a new price stores a new listing and waits for a summary', async () => {
      await record(0, ok({ price: '$39/mo' }));
      await record(60, NOT_LISTED);
      await record(120, ok({ price: '$29/mo' }));

      const [, second] = await listings();
      const [, , back] = await snapshots();
      expect(back).toMatchObject({
        listing_id: second?.id,
        changes: [
          { field: 'availability', from: 'NOT_LISTED', to: 'LISTED' },
          { field: 'price', from: '$39/mo', to: '$29/mo' },
        ],
        summary: null,
        summary_status: 'PENDING',
      });
    });
  });

  describe('INCOMPLETE and FAILED polls (R3.4, R3.5)', () => {
    it('an INCOMPLETE poll stores its present fields, and does not change the last listing', async () => {
      await record(0, ok());
      const before = await competitor();
      const partial = {
        title: 'A new title',
        tagline: null,
        price: parsePrice('$1/mo'),
        description: null,
      };

      await record(60, { status: 'INCOMPLETE', listing: partial });

      const [, incomplete] = await snapshots();
      expect(await listings()).toHaveLength(1);
      expect(incomplete).toMatchObject({
        status: 'INCOMPLETE',
        error: null,
        listing_id: null,
        partial_listing: partial,
        changed: false,
        first_listing: false,
        changes: [],
        summary_status: 'NOT_NEEDED',
      });
      expect(await competitor()).toMatchObject({
        last_listing_id: before?.last_listing_id,
        listed: true,
        last_polled_at: at(60),
        last_status: 'INCOMPLETE',
        last_changed_at: null,
      });
    });

    it.each(['TIMEOUT', 'NETWORK', 'HTTP_ERROR', 'INVALID_BODY'] as const)(
      'a FAILED poll with %s stores the error, and does not change the last listing',
      async (error) => {
        await record(0, ok());
        const before = await competitor();

        await record(60, { status: 'FAILED', error });

        const [, failed] = await snapshots();
        expect(await listings()).toHaveLength(1);
        expect(failed).toMatchObject({
          status: 'FAILED',
          error,
          listing_id: null,
          partial_listing: null,
          changed: false,
          changes: [],
          summary_status: 'NOT_NEEDED',
        });
        expect(await competitor()).toMatchObject({
          last_listing_id: before?.last_listing_id,
          listed: true,
          last_status: 'FAILED',
        });
      },
    );

    it('a change after an INCOMPLETE poll is compared with the last listing (R5.2)', async () => {
      await record(0, ok({ price: '$39/mo' }));
      await record(60, { status: 'FAILED', error: 'TIMEOUT' });
      await record(120, ok({ price: '$29/mo' }));

      const [, , changed] = await snapshots();
      expect(changed?.changes).toEqual([{ field: 'price', from: '$39/mo', to: '$29/mo' }]);
    });

    it('a FAILED poll before a first listing leaves the state not set', async () => {
      await record(0, { status: 'FAILED', error: 'NETWORK' });

      expect(await competitor()).toMatchObject({ last_listing_id: null, listed: null });
    });
  });

  describe('the due time (R2.1)', () => {
    it.each<[string, PollResult]>([
      ['OK', ok()],
      ['NOT_LISTED', NOT_LISTED],
      ['FAILED', { status: 'FAILED', error: 'TIMEOUT' }],
    ])('is the start time of the poll plus the interval, for %s', async (_name, result) => {
      // The poll started 7 seconds after the start of the test. The clock is later when it ends.
      await app.clock.advance(30_000);

      await record(7, result);

      expect((await competitor())?.due_at).toEqual(at(7 + INTERVAL_SECONDS));
    });
  });

  describe('a removed competitor (R1.20a, R1.21)', () => {
    it('stores nothing for an internal identity that the system removed', async () => {
      await app.knex('competitors').where({ id: competitorId }).delete();

      await expect(record(0, ok())).resolves.toBeUndefined();

      expect(await snapshots()).toEqual([]);
      expect(await listings()).toEqual([]);
    });

    it('does not give a late result to a new competitor with the same id', async () => {
      await app.knex('competitors').where({ id: competitorId }).delete();
      await app.knex('competitors').insert({
        public_id: 'acme-crm',
        state: 'ACTIVE',
        created_at: at(10),
        due_at: at(10),
      });

      await record(0, ok());

      expect(await snapshots()).toEqual([]);
      expect(await app.knex('competitors').first()).toMatchObject({
        last_listing_id: null,
        listed: null,
        last_polled_at: null,
        due_at: at(10),
      });
    });
  });

  describe('two results at the same time', () => {
    it('stores one first listing for two first OK polls', async () => {
      await Promise.all([record(0, ok()), record(1, ok())]);

      const stored = await snapshots();
      expect(await listings()).toHaveLength(1);
      expect(stored.map((snapshot) => snapshot.first_listing).sort()).toEqual([false, true]);
    });
  });
});
