import type { Knex } from 'knex';
import {
  createTestDatabase,
  type TestDatabase,
} from '../../../../test/utils/database/test-database';

const TABLES = ['competitors', 'listings', 'llm_usage', 'snapshots'];

const UNIQUE_VIOLATION = '23505';
const CHECK_VIOLATION = '23514';

const T0 = new Date('2026-09-10T12:00:00.000Z');

/** The one row that an insert returns. */
function only<T>(row: T | undefined): T {
  if (row === undefined) {
    throw new Error('The insert returned no row');
  }
  return row;
}

async function tableNames(knex: Knex): Promise<string[]> {
  const rows = await knex<{ table_schema: string; table_name: string }>('information_schema.tables')
    .select('table_name')
    .where({ table_schema: 'public' })
    .whereIn('table_name', TABLES)
    .orderBy('table_name');
  return rows.map((row) => row.table_name);
}

async function indexDefinitions(knex: Knex, table: string): Promise<string[]> {
  const rows = await knex<{ schemaname: string; tablename: string; indexdef: string }>('pg_indexes')
    .select('indexdef')
    .where({ schemaname: 'public', tablename: table });
  return rows.map((row) => row.indexdef);
}

async function insertCompetitor(knex: Knex, publicId: string): Promise<string> {
  const [row] = await knex('competitors')
    .insert({ public_id: publicId, created_at: T0, due_at: T0 })
    .returning('id');
  return only(row).id;
}

async function insertListing(knex: Knex, competitorId: string): Promise<string> {
  const [row] = await knex('listings')
    .insert({
      competitor_id: competitorId,
      title: 'Acme CRM',
      tagline: 'Simple CRM for small teams',
      description: 'Track leads and deals in one place.',
      price_original_text: '$29/mo',
      price_amount_cents: 2900,
      price_currency: 'USD',
      price_period: 'MONTH',
      created_at: T0,
    })
    .returning('id');
  return only(row).id;
}

async function insertSnapshot(
  knex: Knex,
  competitorId: string,
  listingId: string | null,
): Promise<string> {
  const [row] = await knex('snapshots')
    .insert({
      competitor_id: competitorId,
      fetched_at: T0,
      status: listingId === null ? 'FAILED' : 'OK',
      error: listingId === null ? 'TIMEOUT' : null,
      listing_id: listingId,
      changed: false,
      first_listing: false,
      changes: '[]',
      summary_status: 'NOT_NEEDED',
    })
    .returning('id');
  return only(row).id;
}

/** Sets one column of all rows of a table. The table name is a `string`, so Knex applies no row type. */
async function setColumn(
  knex: Knex,
  table: string,
  column: string,
  value: string,
): Promise<number> {
  return knex(table).update({ [column]: value });
}

async function countRows(knex: Knex, table: string): Promise<number> {
  const [row] = await knex(table).count<{ count: string }[]>({ count: '*' });
  return Number(row?.count);
}

describe('migrations', () => {
  it('apply to an empty database, and a second run changes nothing', async () => {
    const database = await createTestDatabase({ migrate: false });
    try {
      expect(await tableNames(database.knex)).toEqual([]);

      await database.knex.migrate.latest();
      expect(await tableNames(database.knex)).toEqual(TABLES);

      await database.knex.migrate.latest();
      expect(await countRows(database.knex, 'knex_migrations')).toBe(1);
    } finally {
      await database.destroy();
    }
  });

  it('remove the four tables on a rollback', async () => {
    const database = await createTestDatabase();
    try {
      await database.knex.migrate.rollback(undefined, true);

      expect(await tableNames(database.knex)).toEqual([]);
    } finally {
      await database.destroy();
    }
  });
});

describe('schema', () => {
  let database: TestDatabase;
  let knex: Knex;

  beforeAll(async () => {
    database = await createTestDatabase();
    knex = database.knex;
  });

  afterAll(async () => {
    await database.destroy();
  });

  beforeEach(async () => {
    // The removal of the competitors also removes their listings and snapshots.
    await knex('competitors').delete();
    await knex('llm_usage').delete();
  });

  describe('columns (plan section 4)', () => {
    it.each([
      [
        'competitors',
        [
          'id',
          'public_id',
          'created_at',
          'due_at',
          'last_listing_id',
          'listed',
          'last_polled_at',
          'last_status',
          'last_changed_at',
        ],
      ],
      [
        'llm_usage',
        ['id', 'called_at', 'model', 'result', 'duration_ms', 'prompt_tokens', 'completion_tokens'],
      ],
    ])('%s has these columns in this order', async (table, columns) => {
      const rows = await knex<{
        table_schema: string;
        table_name: string;
        column_name: string;
        ordinal_position: number;
      }>('information_schema.columns')
        .where({ table_schema: 'public', table_name: table })
        .orderBy('ordinal_position')
        .pluck('column_name');

      expect(rows).toEqual(columns);
    });
  });

  describe('indexes (plan section 4)', () => {
    it.each([
      ['competitors', '(due_at)'],
      ['competitors', '(last_listing_id)'],
      ['snapshots', '(competitor_id, fetched_at DESC)'],
      ['snapshots', "(fetched_at) WHERE (summary_status = 'PENDING'::text)"],
      ['snapshots', '(fetched_at)'],
      ['snapshots', '(listing_id)'],
      ['llm_usage', '(called_at)'],
    ])('%s has an index on %s', async (table, definition) => {
      const definitions = await indexDefinitions(knex, table);

      expect(definitions.filter((text) => text.endsWith(`USING btree ${definition}`))).toHaveLength(
        1,
      );
    });
  });

  describe('competitors', () => {
    it('gives each row its own internal identity', async () => {
      const first = await insertCompetitor(knex, 'acme-crm');
      const second = await insertCompetitor(knex, 'globex-crm');

      expect(first).toMatch(/^[0-9a-f-]{36}$/);
      expect(second).not.toBe(first);
    });

    it('refuses a second row with the same public_id', async () => {
      await insertCompetitor(knex, 'acme-crm');

      await expect(insertCompetitor(knex, 'acme-crm')).rejects.toMatchObject({
        code: UNIQUE_VIOLATION,
      });
    });

    it('accepts a removed public_id again, with a new internal identity (R1.21)', async () => {
      const first = await insertCompetitor(knex, 'acme-crm');
      await knex('competitors').where({ id: first }).delete();

      const second = await insertCompetitor(knex, 'acme-crm');

      expect(second).not.toBe(first);
    });

    it('reads a new row with the listed flag not set and no last listing', async () => {
      const id = await insertCompetitor(knex, 'acme-crm');

      const row = await knex('competitors').where({ id }).first();

      expect(row).toEqual({
        id,
        public_id: 'acme-crm',
        created_at: T0,
        due_at: T0,
        last_listing_id: null,
        listed: null,
        last_polled_at: null,
        last_status: null,
        last_changed_at: null,
      });
    });
  });

  describe('removal of a competitor', () => {
    it('removes its snapshots and its listings, also when one is the last listing', async () => {
      const removed = await insertCompetitor(knex, 'acme-crm');
      const removedListing = await insertListing(knex, removed);
      await insertSnapshot(knex, removed, removedListing);
      await insertSnapshot(knex, removed, null);
      await knex('competitors').where({ id: removed }).update({ last_listing_id: removedListing });

      const kept = await insertCompetitor(knex, 'globex-crm');
      const keptListing = await insertListing(knex, kept);
      const keptSnapshot = await insertSnapshot(knex, kept, keptListing);

      await knex('competitors').where({ id: removed }).delete();

      expect(await knex('competitors').pluck('id')).toEqual([kept]);
      expect(await knex('listings').pluck('id')).toEqual([keptListing]);
      expect(await knex('snapshots').pluck('id')).toEqual([keptSnapshot]);
    });

    it('keeps the usage records (R11.8)', async () => {
      const id = await insertCompetitor(knex, 'acme-crm');
      await knex('llm_usage').insert({
        called_at: T0,
        model: 'mock-llm',
      });

      await knex('competitors').where({ id }).delete();

      expect(await countRows(knex, 'llm_usage')).toBe(1);
    });
  });

  describe('listings and snapshots', () => {
    it('refuse a row for a competitor that does not exist', async () => {
      const unknown = '00000000-0000-4000-8000-000000000000';

      await expect(insertListing(knex, unknown)).rejects.toMatchObject({ code: '23503' });
      await expect(insertSnapshot(knex, unknown, null)).rejects.toMatchObject({ code: '23503' });
    });

    it('read the stored types: ids as text, the change list as objects, attempts 0', async () => {
      const competitorId = await insertCompetitor(knex, 'acme-crm');
      const listingId = await insertListing(knex, competitorId);
      const changes = [{ field: 'price', from: '$39/mo', to: '$29/mo' }];
      const [inserted] = await knex('snapshots')
        .insert({
          competitor_id: competitorId,
          fetched_at: T0,
          status: 'OK',
          listing_id: listingId,
          changed: true,
          first_listing: false,
          changes: JSON.stringify(changes),
          summary_status: 'PENDING',
        })
        .returning('id');

      const snapshot = await knex('snapshots')
        .where({ id: only(inserted).id })
        .first();
      const listing = await knex('listings').where({ id: listingId }).first();

      expect(listingId).toMatch(/^\d+$/);
      expect(snapshot?.id).toMatch(/^\d+$/);
      expect(snapshot).toEqual({
        id: only(inserted).id,
        competitor_id: competitorId,
        fetched_at: T0,
        status: 'OK',
        error: null,
        listing_id: listingId,
        partial_listing: null,
        changed: true,
        first_listing: false,
        changes,
        summary: null,
        summary_status: 'PENDING',
        summary_error: null,
        summary_attempts: 0,
        summary_retry_at: null,
      });
      expect(listing).toMatchObject({
        id: listingId,
        price_amount_cents: 2900,
        price_currency: 'USD',
        price_period: 'MONTH',
      });
    });

    it('accept the maximum amount of R4.6a', async () => {
      const competitorId = await insertCompetitor(knex, 'acme-crm');
      const listingId = await insertListing(knex, competitorId);

      await knex('listings').where({ id: listingId }).update({ price_amount_cents: 2147483647 });

      const listing = await knex('listings').where({ id: listingId }).first();
      expect(listing?.price_amount_cents).toBe(2147483647);
    });
  });

  describe('CHECK constraints', () => {
    it.each([
      ['competitors', 'last_status', 'DONE'],
      ['listings', 'price_period', 'WEEK'],
      ['listings', 'price_currency', 'usd'],
      ['listings', 'price_currency', 'US'],
      ['snapshots', 'status', 'ok'],
      ['snapshots', 'status', 'DELISTED'],
      ['snapshots', 'error', 'CRASH'],
      ['snapshots', 'summary_status', 'DONE'],
      ['snapshots', 'summary_error', 'CRASH'],
    ])('%s.%s does not accept %p', async (table, column, value) => {
      const competitorId = await insertCompetitor(knex, 'acme-crm');
      const listingId = await insertListing(knex, competitorId);
      await insertSnapshot(knex, competitorId, listingId);

      await expect(setColumn(knex, table, column, value)).rejects.toMatchObject({
        code: CHECK_VIOLATION,
      });
    });

    it.each([['result', 'CRASH']])('llm_usage.%s does not accept %p', async (column, value) => {
      await knex('llm_usage').insert({
        called_at: T0,
        model: 'mock-llm',
      });

      await expect(setColumn(knex, 'llm_usage', column, value)).rejects.toMatchObject({
        code: CHECK_VIOLATION,
      });
    });

    it.each([
      ['competitors', 'last_status', 'NOT_LISTED'],
      ['listings', 'price_period', 'SEAT_YEAR'],
      ['snapshots', 'status', 'INCOMPLETE'],
      ['snapshots', 'error', 'INVALID_BODY'],
      ['snapshots', 'summary_status', 'CAP_REACHED'],
      ['snapshots', 'summary_error', 'INVALID_RESPONSE'],
    ])('%s.%s accepts %p', async (table, column, value) => {
      const competitorId = await insertCompetitor(knex, 'acme-crm');
      const listingId = await insertListing(knex, competitorId);
      await insertSnapshot(knex, competitorId, listingId);

      await expect(setColumn(knex, table, column, value)).resolves.toBeDefined();
    });
  });
});
