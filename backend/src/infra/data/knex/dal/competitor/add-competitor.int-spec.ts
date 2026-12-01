import type { Knex } from 'knex';
import {
  createTestDatabase,
  type TestDatabase,
} from '../../../../../../test/utils/database/test-database';
import type { NewCompetitor } from '../../../../../domain/value-objects/new-competitor.value-object';
import { addCompetitor } from './add-competitor';
import { listCompetitors } from './list-competitors';

const T0 = new Date('2026-09-10T12:00:00.000Z');

const newCompetitor = (publicId: string, time = T0): NewCompetitor => ({
  publicId,
  state: 'ACTIVE',
  createdAt: time,
  dueAt: time,
});
const T1 = new Date('2026-09-10T12:05:00.000Z');

describe('addCompetitor', () => {
  let database: TestDatabase;
  let services: { knex: Knex };

  beforeAll(async () => {
    database = await createTestDatabase();
    services = { knex: database.knex };
  });

  afterAll(async () => {
    await database.destroy();
  });

  beforeEach(async () => {
    await database.knex('competitors').delete();
  });

  it('stores the competitor and gives the entity with a new internal identity', async () => {
    const competitor = await addCompetitor(services, { competitor: newCompetitor('acme-crm') });

    expect(competitor).toEqual({
      internalId: competitor?.internalId,
      publicId: 'acme-crm',
      state: 'ACTIVE',
      createdAt: T0,
      dueAt: T0,
      lastListingId: null,
      listed: null,
      lastPolledAt: null,
      lastStatus: null,
      lastChangedAt: null,
    });
    expect(competitor?.internalId).toMatch(/^[0-9a-f-]{36}$/);
    expect(await database.knex('competitors').pluck('id')).toEqual([competitor?.internalId]);
  });

  it('gives null for a public id that exists, and does not change the stored row', async () => {
    const first = await addCompetitor(services, { competitor: newCompetitor('acme-crm', T0) });

    const second = await addCompetitor(services, { competitor: newCompetitor('acme-crm', T1) });

    expect(second).toBeNull();
    expect(await listCompetitors(services)).toEqual([first]);
  });

  it('stores one row for many calls at the same time', async () => {
    const results = await Promise.all(
      Array.from({ length: 20 }, () =>
        addCompetitor(services, { competitor: newCompetitor('acme-crm') }),
      ),
    );

    expect(results.filter((result) => result !== null)).toHaveLength(1);
    expect(await database.knex('competitors').pluck('public_id')).toEqual(['acme-crm']);
  });

  it('works in a transaction, and stores nothing when the transaction does not commit', async () => {
    const transaction = await database.knex.transaction();
    const competitor = await addCompetitor(
      { knex: transaction },
      { competitor: newCompetitor('acme-crm') },
    );
    await transaction.rollback();

    expect(competitor?.publicId).toBe('acme-crm');
    expect(await listCompetitors(services)).toEqual([]);
  });
});
