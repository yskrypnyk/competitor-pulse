import request from 'supertest';
import { createTestApp, TEST_START_TIME, type TestApp } from '../../test/utils/app/test-app';
import { PollService } from '../app/polling/poll.service';
import { parsePrice } from '../domain/listing/parse-price';
import type { Listing } from '../domain/value-objects/listing.value-object';
import type { PollResult } from '../domain/value-objects/poll-result.value-object';

const at = (seconds: number): Date => new Date(TEST_START_TIME.getTime() + seconds * 1000);
const iso = (seconds: number): string => at(seconds).toISOString();

const ok = (fields: Partial<Record<keyof Listing, string>> = {}): PollResult => ({
  status: 'OK',
  listing: {
    title: fields.title ?? 'Acme CRM',
    tagline: fields.tagline ?? 'Simple CRM for small teams',
    price: parsePrice(fields.price ?? '$39/mo'),
    description: fields.description ?? 'Track leads and deals in one place.',
  },
});

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function recordsOf(body: unknown): Record<string, unknown>[] {
  if (!Array.isArray(body)) {
    throw new Error('The answer is not a list');
  }
  const items: unknown[] = body;
  return items.filter(isRecord);
}

describe('SnapshotController: GET /api/competitors/:id/snapshots (R8.5 to R8.7)', () => {
  let app: TestApp;
  let polls: PollService;

  beforeAll(async () => {
    app = await createTestApp();
    polls = app.get(PollService);
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(async () => {
    await app.knex('competitors').delete();
  });

  const track = async (publicId: string): Promise<string> => {
    const [row] = await app
      .knex('competitors')
      .insert({
        public_id: publicId,
        state: 'ACTIVE',
        created_at: TEST_START_TIME,
        due_at: TEST_START_TIME,
      })
      .returning('id');
    return row?.id ?? '';
  };
  const record = (competitorId: string, seconds: number, result: PollResult): Promise<void> =>
    polls.record({ competitorId, fetchedAt: at(seconds), result });
  const get = (publicId: string, query: Record<string, string> = {}): request.Test =>
    request(app.server).get(`/api/competitors/${publicId}/snapshots`).query(query);
  const timesOf = (body: unknown): unknown[] =>
    recordsOf(body).map((snapshot) => snapshot.fetchedAt);
  /** Stores `count` snapshots with no change, one each minute, for a test of the pages. */
  const storeMany = async (competitorId: string, count: number): Promise<void> => {
    await app.knex('snapshots').insert(
      Array.from({ length: count }, (_unused, index) => ({
        competitor_id: competitorId,
        fetched_at: at(index * 60),
        status: 'FAILED' as const,
        error: 'TIMEOUT' as const,
        changed: false,
        first_listing: false,
        changes: '[]',
        summary_status: 'NOT_NEEDED' as const,
      })),
    );
  };

  it('answers 404 for an id that the system does not track', async () => {
    const response = await get('unknown-crm');

    expect(response.status).toBe(404);
    expect(response.body).toEqual({
      statusCode: 404,
      error: 'Not Found',
      message: 'The system does not track this competitor.',
    });
  });

  it('answers 200 with an empty list before the first poll', async () => {
    await track('acme-crm');

    const response = await get('acme-crm');

    expect(response.status).toBe(200);
    expect(response.body).toEqual([]);
  });

  describe('the Snapshot object', () => {
    it('has each field of R8 for a first OK snapshot', async () => {
      const id = await track('acme-crm');
      await record(id, 0, ok({ price: 'USD 39 per month' }));

      const response = await get('acme-crm');

      const [stored] = await app.knex('snapshots').select();
      expect(response.status).toBe(200);
      expect(response.body).toEqual([
        {
          id: stored?.id,
          fetchedAt: iso(0),
          status: 'OK',
          error: null,
          title: 'Acme CRM',
          tagline: 'Simple CRM for small teams',
          price: '$39/mo',
          priceDetail: {
            originalText: 'USD 39 per month',
            amountCents: 3900,
            currency: 'USD',
            period: 'MONTH',
          },
          description: 'Track leads and deals in one place.',
          changed: false,
          firstListing: true,
          changes: [],
          summary: null,
          summaryStatus: 'NOT_NEEDED',
          summaryError: null,
        },
      ]);
      expect(typeof recordsOf(response.body)[0]?.id).toBe('string');
    });

    it('has the change list and a summary that waits for a changed snapshot', async () => {
      const id = await track('acme-crm');
      await record(id, 0, ok({ price: '$39/mo' }));
      await record(id, 60, ok({ price: '$29/mo' }));

      const response = await get('acme-crm');

      expect(recordsOf(response.body)[0]).toMatchObject({
        fetchedAt: iso(60),
        status: 'OK',
        price: '$29/mo',
        priceDetail: {
          originalText: '$29/mo',
          amountCents: 2900,
          currency: 'USD',
          period: 'MONTH',
        },
        changed: true,
        firstListing: false,
        changes: [{ field: 'price', from: '$39/mo', to: '$29/mo' }],
        summary: null,
        summaryStatus: 'PENDING',
        summaryError: null,
      });
    });

    it('shows the values of the last listing for an unchanged snapshot (R5.4, R5.4a)', async () => {
      const id = await track('acme-crm');
      await record(id, 0, ok({ price: '$29/mo', title: 'Acme CRM' }));
      await record(id, 60, ok({ price: 'USD 29 per month', title: 'ACME CRM' }));

      const response = await get('acme-crm');

      const [second, first] = recordsOf(response.body);
      expect(second).toMatchObject({
        fetchedAt: iso(60),
        title: 'Acme CRM',
        price: '$29/mo',
        priceDetail: {
          originalText: '$29/mo',
          amountCents: 2900,
          currency: 'USD',
          period: 'MONTH',
        },
        changed: false,
        firstListing: false,
        changes: [],
        summaryStatus: 'NOT_NEEDED',
      });
      expect(first).toMatchObject({ fetchedAt: iso(0), firstListing: true });
    });

    it('shows the present fields of an INCOMPLETE snapshot, and null for the other fields', async () => {
      const id = await track('acme-crm');
      await record(id, 0, ok());
      await record(id, 60, {
        status: 'INCOMPLETE',
        listing: {
          title: 'Acme CRM 2',
          tagline: null,
          price: parsePrice('USD 49 per seat per month'),
          description: null,
        },
      });

      const response = await get('acme-crm');

      const [incomplete] = recordsOf(response.body);
      expect(incomplete).toEqual({
        id: incomplete?.id,
        fetchedAt: iso(60),
        status: 'INCOMPLETE',
        error: null,
        title: 'Acme CRM 2',
        tagline: null,
        price: '$49/seat/mo',
        priceDetail: {
          originalText: 'USD 49 per seat per month',
          amountCents: 4900,
          currency: 'USD',
          period: 'SEAT_MONTH',
        },
        description: null,
        changed: false,
        firstListing: false,
        changes: [],
        summary: null,
        summaryStatus: 'NOT_NEEDED',
        summaryError: null,
      });
    });

    it('has a null price and a null priceDetail for an INCOMPLETE snapshot with no price', async () => {
      const id = await track('acme-crm');
      await record(id, 0, {
        status: 'INCOMPLETE',
        listing: { title: 'Acme CRM', tagline: 'Simple CRM', price: null, description: 'Text.' },
      });

      const response = await get('acme-crm');

      expect(recordsOf(response.body)[0]).toMatchObject({
        title: 'Acme CRM',
        price: null,
        priceDetail: null,
      });
    });

    it('shows a price that is not parsed and a free price (R4.8)', async () => {
      const id = await track('acme-crm');
      await record(id, 0, ok({ price: 'Contact us' }));
      await record(id, 60, ok({ price: '$0/mo' }));

      const response = await get('acme-crm');

      const [free, notParsed] = recordsOf(response.body);
      expect(free).toMatchObject({
        price: 'Free',
        priceDetail: { originalText: '$0/mo', amountCents: 0, currency: null, period: null },
      });
      expect(notParsed).toMatchObject({
        price: 'Contact us',
        priceDetail: {
          originalText: 'Contact us',
          amountCents: null,
          currency: null,
          period: null,
        },
      });
    });

    it('has null listing fields and the error for a FAILED snapshot', async () => {
      const id = await track('acme-crm');
      await record(id, 0, ok());
      await record(id, 60, { status: 'FAILED', error: 'HTTP_ERROR' });

      const response = await get('acme-crm');

      expect(recordsOf(response.body)[0]).toMatchObject({
        status: 'FAILED',
        error: 'HTTP_ERROR',
        title: null,
        tagline: null,
        price: null,
        priceDetail: null,
        description: null,
        changed: false,
        changes: [],
        summaryStatus: 'NOT_NEEDED',
      });
    });

    it('has the availability entry and its sentence for a NOT_LISTED snapshot', async () => {
      const id = await track('acme-crm');
      await record(id, 0, ok());
      await record(id, 60, { status: 'NOT_LISTED' });

      const response = await get('acme-crm');

      expect(recordsOf(response.body)[0]).toMatchObject({
        status: 'NOT_LISTED',
        error: null,
        title: null,
        price: null,
        priceDetail: null,
        changed: true,
        changes: [{ field: 'availability', from: 'LISTED', to: 'NOT_LISTED' }],
        summary: 'The listing is no longer available at the source.',
        summaryStatus: 'READY',
      });
    });

    it('does not send the internal identity or other stored values', async () => {
      const id = await track('acme-crm');
      await record(id, 0, ok());

      const response = await get('acme-crm');

      expect(Object.keys(recordsOf(response.body)[0] ?? {}).sort()).toEqual([
        'changed',
        'changes',
        'description',
        'error',
        'fetchedAt',
        'firstListing',
        'id',
        'price',
        'priceDetail',
        'status',
        'summary',
        'summaryError',
        'summaryStatus',
        'tagline',
        'title',
      ]);
      expect(JSON.stringify(response.body)).not.toContain(id);
    });
  });

  describe('the order and the competitor', () => {
    it('gives the snapshots newest first', async () => {
      const id = await track('acme-crm');
      await record(id, 0, ok());
      await record(id, 120, { status: 'FAILED', error: 'TIMEOUT' });
      await record(id, 60, { status: 'NOT_LISTED' });

      const response = await get('acme-crm');

      expect(timesOf(response.body)).toEqual([iso(120), iso(60), iso(0)]);
    });

    it('gives only the snapshots of the competitor of the request', async () => {
      const acme = await track('acme-crm');
      const globex = await track('globex-crm');
      await record(acme, 0, ok({ title: 'Acme CRM' }));
      await record(globex, 30, ok({ title: 'Globex CRM' }));

      const response = await get('globex-crm');

      expect(recordsOf(response.body).map((snapshot) => snapshot.title)).toEqual(['Globex CRM']);
    });
  });

  describe('limit (R8.6)', () => {
    it('gives a maximum of 50 snapshots by default, the newest ones', async () => {
      await storeMany(await track('acme-crm'), 55);

      const response = await get('acme-crm');

      const times = timesOf(response.body);
      expect(times).toHaveLength(50);
      expect(times[0]).toBe(iso(54 * 60));
      expect(times[49]).toBe(iso(5 * 60));
    });

    it('gives a maximum of `limit` snapshots', async () => {
      await storeMany(await track('acme-crm'), 5);

      expect(timesOf((await get('acme-crm', { limit: '2' })).body)).toEqual([
        iso(4 * 60),
        iso(3 * 60),
      ]);
      expect(timesOf((await get('acme-crm', { limit: '1' })).body)).toHaveLength(1);
      expect(timesOf((await get('acme-crm', { limit: '200' })).body)).toHaveLength(5);
    });

    it('gives 200 snapshots for a limit of 200', async () => {
      await storeMany(await track('acme-crm'), 205);

      const response = await get('acme-crm', { limit: '200' });

      expect(timesOf(response.body)).toHaveLength(200);
    });

    it.each(['0', '201', '-1', '1.5', 'ten', ''])(
      'answers 400 for limit=%p (R8.7)',
      async (limit) => {
        await track('acme-crm');

        const response = await get('acme-crm', { limit });

        expect(response.status).toBe(400);
        expect(response.body).toMatchObject({ statusCode: 400, error: 'Bad Request' });
      },
    );
  });

  describe('before (R8.6)', () => {
    it('gives only the snapshots that are earlier than `before`', async () => {
      await storeMany(await track('acme-crm'), 5);

      const response = await get('acme-crm', { before: iso(2 * 60) });

      expect(timesOf(response.body)).toEqual([iso(60), iso(0)]);
    });

    it('gives each snapshot one time when each page uses the oldest fetchedAt as `before`', async () => {
      await storeMany(await track('acme-crm'), 7);
      const pages: unknown[][] = [];
      let before: string | undefined;

      for (;;) {
        const query = before === undefined ? { limit: '3' } : { limit: '3', before };
        const times = timesOf((await get('acme-crm', query)).body);
        if (times.length === 0) {
          break;
        }
        pages.push(times);
        before = String(times.at(-1));
      }

      expect(pages.map((page) => page.length)).toEqual([3, 3, 1]);
      expect(pages.flat()).toEqual([6, 5, 4, 3, 2, 1, 0].map((minute) => iso(minute * 60)));
    });

    it('accepts a time with an offset', async () => {
      await storeMany(await track('acme-crm'), 3);

      const response = await get('acme-crm', { before: '2026-09-10T14:01:00+02:00' });

      expect(timesOf(response.body)).toEqual([iso(0)]);
    });

    it('gives an empty list when no snapshot is earlier', async () => {
      await storeMany(await track('acme-crm'), 3);

      const response = await get('acme-crm', { before: iso(0) });

      expect(response.status).toBe(200);
      expect(response.body).toEqual([]);
    });

    it.each(['yesterday', '', '2026-09-10', '2026-13-10T12:00:00Z', '2026-09-10T12:00:00'])(
      'answers 400 for before=%p (R8.7)',
      async (before) => {
        await track('acme-crm');

        const response = await get('acme-crm', { before });

        expect(response.status).toBe(400);
      },
    );

    it('answers 400 for a parameter that is not valid also when the id is unknown', async () => {
      const response = await get('unknown-crm', { limit: '0' });

      expect(response.status).toBe(400);
    });
  });
});
