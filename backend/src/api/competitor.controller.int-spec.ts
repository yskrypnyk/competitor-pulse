import { createServer, type Server } from 'node:http';
import request from 'supertest';
import { createTestApp, TEST_START_TIME, type TestApp } from '../../test/utils/app/test-app';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** The objects of a list answer. */
function recordsOf(body: unknown): Record<string, unknown>[] {
  if (!Array.isArray(body)) {
    throw new Error('The answer is not a list');
  }
  const items: unknown[] = body;
  return items.filter(isRecord);
}

describe('CompetitorController', () => {
  let app: TestApp;
  let source: Server;
  let sourceRequests: number;

  beforeAll(async () => {
    // A server at the source address that counts its requests, for R1.7.
    sourceRequests = 0;
    source = createServer((_request, response) => {
      sourceRequests += 1;
      response.statusCode = 404;
      response.end();
    });
    await new Promise<void>((resolve) => source.listen(0, '127.0.0.1', resolve));
    const address = source.address();
    if (address === null || typeof address === 'string') {
      throw new Error('The test source has no port');
    }

    app = await createTestApp({ SOURCE_BASE_URL: `http://127.0.0.1:${address.port}` });
  });

  afterAll(async () => {
    await app.close();
    await new Promise((resolve) => source.close(resolve));
  });

  beforeEach(async () => {
    await app.knex('competitors').delete();
  });

  const add = (body: string | object | undefined): request.Test => {
    const post = request(app.server).post('/api/competitors');
    return body === undefined ? post : post.send(body);
  };

  describe('POST /api/competitors (R1.1 to R1.8, R8.3)', () => {
    it('answers 201 with the id, and stores an ACTIVE competitor that is due at once', async () => {
      const now = app.clock.now();

      const response = await add({ id: 'acme-crm' });

      expect(response.status).toBe(201);
      expect(response.body).toEqual({ id: 'acme-crm' });
      const rows = await app.knex('competitors').select();
      expect(rows[0]?.id).toMatch(UUID);
      expect(rows).toEqual([
        {
          id: rows[0]?.id,
          public_id: 'acme-crm',
          state: 'ACTIVE',
          created_at: now,
          due_at: now,
          last_listing_id: null,
          listed: null,
          last_polled_at: null,
          last_status: null,
          last_changed_at: null,
        },
      ]);
    });

    it('takes the creation time and the due time from the clock (R1.8)', async () => {
      await app.clock.advance(90_000);
      const now = app.clock.now();

      await add({ id: 'acme-crm' });

      const row = await app.knex('competitors').first();
      expect(now.getTime()).toBeGreaterThan(TEST_START_TIME.getTime());
      expect(row?.created_at).toEqual(now);
      expect(row?.due_at).toEqual(now);
    });

    it('gives each competitor its own internal identity, which is not the id', async () => {
      await add({ id: 'acme-crm' });
      await add({ id: 'globex-crm' });

      const identities = await app.knex('competitors').pluck('id');
      expect(new Set(identities).size).toBe(2);
      expect(identities).not.toContain('acme-crm');
    });

    it('removes whitespace from the ends of the id (R1.2)', async () => {
      const response = await add({ id: '  acme-crm\n' });

      expect(response.status).toBe(201);
      expect(response.body).toEqual({ id: 'acme-crm' });
      expect(await app.knex('competitors').pluck('public_id')).toEqual(['acme-crm']);
    });

    it('accepts an id that the source does not know, and sends no request to the source (R1.7)', async () => {
      const response = await add({ id: 'not-at-the-source' });

      expect(response.status).toBe(201);
      expect(sourceRequests).toBe(0);
    });

    it('ignores other fields of the body', async () => {
      const response = await add({ id: 'acme-crm', state: 'PAUSED', createdAt: '2000-01-01' });

      expect(response.status).toBe(201);
      expect(response.body).toEqual({ id: 'acme-crm' });
      const row = await app.knex('competitors').first();
      expect(row?.state).toBe('ACTIVE');
    });

    describe('400: the id is not valid, and the system stores nothing (R1.4)', () => {
      it.each<[string, object]>([
        ['an uppercase letter', { id: 'Acme-crm' }],
        ['an empty text', { id: '' }],
        ['whitespace only', { id: '   ' }],
        ['65 characters', { id: 'a'.repeat(65) }],
        ['a hyphen first', { id: '-acme' }],
        ['a space in the id', { id: 'acme crm' }],
        ['a number', { id: 42 }],
        ['null', { id: null }],
        ['a list', { id: ['acme-crm'] }],
        ['an object', { id: { id: 'acme-crm' } }],
        ['a body with no id', {}],
        ['a body with a different field', { name: 'acme-crm' }],
        ['a JSON list as the body', [{ id: 'acme-crm' }]],
      ])('%s', async (_name, body) => {
        const response = await add(body);

        expect(response.status).toBe(400);
        expect(await app.knex('competitors').select()).toEqual([]);
      });

      it('no body', async () => {
        const response = await add(undefined);

        expect(response.status).toBe(400);
      });

      it('a body that is not JSON', async () => {
        const response = await request(app.server)
          .post('/api/competitors')
          .set('Content-Type', 'application/json')
          .send('{"id": "acme-crm"');

        expect(response.status).toBe(400);
      });

      it('a text body that is not JSON content', async () => {
        const response = await request(app.server)
          .post('/api/competitors')
          .set('Content-Type', 'text/plain')
          .send('acme-crm');

        expect(response.status).toBe(400);
        expect(await app.knex('competitors').select()).toEqual([]);
      });

      it('gives the status and a message in the answer', async () => {
        const response = await add({ id: 'Acme' });

        expect(response.body).toEqual({
          statusCode: 400,
          error: 'Bad Request',
          message: 'The id is not valid.',
        });
      });
    });

    describe('409: the system already tracks the id (R1.5)', () => {
      it('answers 409 for a second add, and keeps the first competitor', async () => {
        await add({ id: 'acme-crm' });
        const [first] = await app.knex('competitors').select();
        await app.clock.advance(60_000);

        const response = await add({ id: 'acme-crm' });

        expect(response.status).toBe(409);
        expect(response.body).toEqual({
          statusCode: 409,
          error: 'Conflict',
          message: 'This competitor is already tracked.',
        });
        expect(await app.knex('competitors').select()).toEqual([first]);
      });

      it('answers 409 when the second id has whitespace at its ends', async () => {
        await add({ id: 'acme-crm' });

        const response = await add({ id: ' acme-crm ' });

        expect(response.status).toBe(409);
      });

      it('stores one competitor for ten add requests at the same time', async () => {
        const responses = await Promise.all(
          Array.from({ length: 10 }, () => add({ id: 'acme-crm' })),
        );

        const statuses = responses.map((response) => response.status).sort();
        expect(statuses).toEqual([201, ...Array<number>(9).fill(409)]);
        expect(await app.knex('competitors').pluck('public_id')).toEqual(['acme-crm']);
      });
    });
  });

  describe('GET /api/competitors (R8.1, R8.2)', () => {
    const list = (): request.Test => request(app.server).get('/api/competitors');
    const HOUR = 3_600_000;
    const MINUTE = 60_000;

    it('answers 200 with an empty list when the system tracks no competitor', async () => {
      const response = await list();

      expect(response.status).toBe(200);
      expect(response.body).toEqual([]);
    });

    it('gives the Competitor object with null values before the first poll', async () => {
      const now = app.clock.now();
      await add({ id: 'acme-crm' });

      const response = await list();

      expect(response.status).toBe(200);
      expect(response.body).toEqual([
        {
          id: 'acme-crm',
          state: 'ACTIVE',
          createdAt: now.toISOString(),
          lastPolledAt: null,
          lastStatus: null,
          lastChangedAt: null,
          changedInLast24h: false,
        },
      ]);
    });

    it('gives the competitors in the order of their ids', async () => {
      for (const id of ['zeta', 'acme-crm', 'b2', 'acme', '9lives', 'a_b', 'a.b', 'a-b', 'ab']) {
        await add({ id });
      }

      const response = await list();

      const ids = recordsOf(response.body).map((competitor) => competitor.id);
      expect(ids).toEqual(['9lives', 'a-b', 'a.b', 'a_b', 'ab', 'acme', 'acme-crm', 'b2', 'zeta']);
    });

    it('gives the values of the last poll and of the last change', async () => {
      await add({ id: 'acme-crm' });
      const polledAt = new Date(app.clock.now().getTime() - 5 * MINUTE);
      const changedAt = new Date(app.clock.now().getTime() - 3 * HOUR);
      await app.knex('competitors').update({
        last_polled_at: polledAt,
        last_status: 'NOT_LISTED',
        last_changed_at: changedAt,
      });

      const response = await list();

      expect(response.body).toMatchObject([
        {
          id: 'acme-crm',
          lastPolledAt: polledAt.toISOString(),
          lastStatus: 'NOT_LISTED',
          lastChangedAt: changedAt.toISOString(),
          changedInLast24h: true,
        },
      ]);
    });

    it('sets changedInLast24h from the clock: true at 23 h 59 min, false at 24 h 1 min', async () => {
      await add({ id: 'acme-crm' });
      const changedAt = app.clock.now();
      await app.knex('competitors').update({ last_changed_at: changedAt });
      const flags = async (): Promise<unknown[]> =>
        recordsOf((await list()).body).map((competitor) => competitor.changedInLast24h);

      await app.clock.advance(23 * HOUR + 59 * MINUTE);
      expect(await flags()).toEqual([true]);

      await app.clock.advance(2 * MINUTE);
      expect(await flags()).toEqual([false]);
    });

    it('does not send the internal identity or other stored values', async () => {
      await add({ id: 'acme-crm' });
      const [internalId] = await app.knex('competitors').pluck('id');

      const response = await list();

      const [competitor] = recordsOf(response.body);
      expect(internalId).toMatch(UUID);
      expect(Object.keys(competitor ?? {}).sort()).toEqual([
        'changedInLast24h',
        'createdAt',
        'id',
        'lastChangedAt',
        'lastPolledAt',
        'lastStatus',
        'state',
      ]);
      expect(JSON.stringify(response.body)).not.toContain(String(internalId));
    });
  });

  describe('DELETE /api/competitors/:id (R1.17 to R1.19, R1.21, R8.4)', () => {
    const remove = (id: string): request.Test =>
      request(app.server).delete(`/api/competitors/${encodeURIComponent(id)}`);
    const listedIds = async (): Promise<unknown[]> =>
      recordsOf((await request(app.server).get('/api/competitors')).body).map((c) => c.id);

    /** Stores a listing and two snapshots for a competitor, as two polls do. */
    const storeHistory = async (publicId: string): Promise<void> => {
      const fetchedAt = app.clock.now();
      const competitorId: string = await app
        .knex('competitors')
        .where({ public_id: publicId })
        .first()
        .then((row) => row?.id ?? '');
      const [listing] = await app
        .knex('listings')
        .insert({
          competitor_id: competitorId,
          title: 'Acme CRM',
          tagline: 'Simple CRM for small teams',
          description: 'Track leads and deals in one place.',
          price_original_text: '$29/mo',
          price_amount_cents: 2900,
          price_currency: 'USD',
          price_period: 'MONTH',
          created_at: fetchedAt,
        })
        .returning('id');
      const snapshot = {
        competitor_id: competitorId,
        fetched_at: fetchedAt,
        changed: false,
        first_listing: false,
        changes: '[]',
        summary_status: 'NOT_NEEDED',
      } as const;
      await app.knex('snapshots').insert([
        { ...snapshot, status: 'OK', listing_id: listing?.id ?? null, first_listing: true },
        { ...snapshot, status: 'FAILED', error: 'TIMEOUT' },
      ]);
      await app
        .knex('competitors')
        .where({ id: competitorId })
        .update({ last_listing_id: listing?.id ?? null, listed: true });
    };

    it('answers 204 with no body, and the competitor is not in the list', async () => {
      await add({ id: 'acme-crm' });
      await add({ id: 'globex-crm' });

      const response = await remove('acme-crm');

      expect(response.status).toBe(204);
      expect(response.text).toBe('');
      expect(await listedIds()).toEqual(['globex-crm']);
    });

    it('removes the snapshots and the listings of the competitor, and no other rows (R1.18)', async () => {
      await add({ id: 'acme-crm' });
      await add({ id: 'globex-crm' });
      await storeHistory('acme-crm');
      await storeHistory('globex-crm');

      await remove('acme-crm');

      const [kept] = await app.knex('competitors').select();
      expect(kept?.public_id).toBe('globex-crm');
      expect(await app.knex('listings').pluck('competitor_id')).toEqual([kept?.id]);
      expect(await app.knex('snapshots').pluck('competitor_id')).toEqual([kept?.id, kept?.id]);
    });

    it('removes an ACTIVE competitor, with no pause first (R1.17)', async () => {
      await add({ id: 'acme-crm' });
      expect(await app.knex('competitors').pluck('state')).toEqual(['ACTIVE']);

      const response = await remove('acme-crm');

      expect(response.status).toBe(204);
    });

    it('answers 404 for an id that the system does not track (R1.19)', async () => {
      await add({ id: 'acme-crm' });

      const response = await remove('globex-crm');

      expect(response.status).toBe(404);
      expect(response.body).toEqual({
        statusCode: 404,
        error: 'Not Found',
        message: 'The system does not track this competitor.',
      });
      expect(await listedIds()).toEqual(['acme-crm']);
    });

    it('answers 404 for a second remove of the same id', async () => {
      await add({ id: 'acme-crm' });
      await remove('acme-crm');

      const response = await remove('acme-crm');

      expect(response.status).toBe(404);
    });

    it.each(['Acme-CRM', 'acme crm', '-acme', 'a'.repeat(65)])(
      'answers 404 for the id %p, which is not a valid id',
      async (id) => {
        const response = await remove(id);

        expect(response.status).toBe(404);
      },
    );

    it('a second add of the removed id gives a new internal identity and no snapshots (R1.21)', async () => {
      await add({ id: 'acme-crm' });
      await storeHistory('acme-crm');
      const [first] = await app.knex('competitors').pluck('id');
      await remove('acme-crm');
      await app.clock.advance(60_000);
      const now = app.clock.now();

      const response = await add({ id: 'acme-crm' });

      expect(response.status).toBe(201);
      const rows = await app.knex('competitors').select();
      expect(rows).toHaveLength(1);
      expect(rows[0]?.id).toMatch(UUID);
      expect(rows[0]?.id).not.toBe(first);
      expect(rows[0]).toMatchObject({
        public_id: 'acme-crm',
        state: 'ACTIVE',
        created_at: now,
        due_at: now,
        last_listing_id: null,
        listed: null,
      });
      expect(await app.knex('snapshots').select()).toEqual([]);
      expect(await app.knex('listings').select()).toEqual([]);
    });
  });
});
